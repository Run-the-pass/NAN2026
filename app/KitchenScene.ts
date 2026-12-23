// 주방 지도. 상태를 받아 그리고, 무엇을 눌렀는지만 알려 준다. 규칙은 모른다.
//
// 좌표는 전부 아트 픽셀이다(한 칸 32px). 카메라가 정수배로 확대하고, 움직이는
// 것은 늘 정수 자리에 그린다. 그래야 모든 그림의 픽셀 크기가 하나로 보인다.
import * as Phaser from "phaser";
import {
  KITCHEN_ROWS,
  isBesideStation,
  isCooktop,
  isDish,
  interactActor,
  moveOptions,
  recipes,
  stationInstances,
  type ActorId,
  type ActorState,
  type Carried,
  type GameState,
  type ItemId,
  type SlimeTypeId,
  type StationInstance,
  type StationInstanceId,
  type TilePosition,
} from "../game/core";
import { heldAt, passed, stationClip, stationEffects, waitingFor, type FxName, type StationEffect } from "./kitchen-view";
import { rotatedPointerPosition } from "./pointer-position";
import { activeActorIds, tutorialAllowsStation, tutorialMoveOptions, type TutorialCue } from "./tutorial";
import { arrowLayoutFor, type TutorialArrowLayout } from "./tutorial-arrow-layout";

export type Inspected = { kind: "actor"; id: ActorId } | { kind: "station"; id: StationInstanceId };
export type KitchenFrame = {
  state: GameState;
  selected: ActorId | null;
  inspected: Inspected | null;
  cue: TutorialCue | null;
  // 대사가 짚는 슬라임. 나머지를 어둡게 덮는다.
  spotlight: ActorId | null;
};
export type KitchenHandlers = {
  onActor: (id: ActorId) => void;
  onStation: (id: StationInstanceId, pointer: { x: number; y: number }) => void;
  onTile: (tile: TilePosition) => void;
  onFloor: () => void;
};
export type Kitchen = {
  sync: (frame: KitchenFrame) => void;
  setPaused: (paused: boolean) => void;
  destroy: () => void;
};

const T = 32;
// 바깥벽은 그리지 않는다. 주방만 크게 보여 주고 둘레는 화면 바탕이 비친다.
const used = KITCHEN_ROWS.flatMap((row, y) => [...row].flatMap((tile, x) => (tile === "#" ? [] : [{ x, y }])));
const ROOM = {
  left: Math.min(...used.map(({ x }) => x)) * T,
  // 위쪽 벽은 창문과 선반이 보이는 만큼만 남긴다.
  top: Math.min(...used.map(({ y }) => y)) * T - 26,
  right: (Math.max(...used.map(({ x }) => x)) + 1) * T,
  bottom: (Math.max(...used.map(({ y }) => y)) + 1) * T,
};
const RIM = 5;
const WIDTH = ROOM.right - ROOM.left + RIM * 2;
const HEIGHT = ROOM.bottom - ROOM.top + RIM * 2;
const STEP_MS = 160;
const TOSS_MS = 170;
const WORK_MS = 520;
const SHAKE = [-2, 2, -2, 2, 0];
// 깊이. 바닥 0, 설비와 슬라임은 발밑 y(0~256), 그 위로 표시들이 온다.
const DEPTH = { mark: 1, trail: 2, shadow: 3, fx: 400, badge: 500, coach: 600, shade: 700, front: 800 };
const CURSOR = {
  arrow: 'url("/ui/cursor.png") 2 2, auto',
  hand: 'url("/ui/cursor-hand.png") 9 3, pointer',
  use: 'url("/ui/cursor-energy.png") 9 3, pointer',
  deny: 'url("/ui/cursor-deny.png") 2 2, not-allowed',
};
const INK = 0x1a1423;
const LEMON = 0xfde65a;
export const slimeColors: Record<SlimeTypeId, number> = {
  water: 0x38b5e0, fire: 0xf58a2c, lightning: 0xfde65a, earth: 0x86c440,
};
const needIcon: Record<SlimeTypeId, string> = {
  water: "ui-water", fire: "ui-flame", lightning: "ui-energy", earth: "ui-leaf",
};

type Facing = "down" | "side" | "up";
type Puppet = {
  typeId: SlimeTypeId;
  sprite: Phaser.GameObjects.Sprite;
  held: Phaser.GameObjects.Image[];
  // tween이 옮기는 실제 자리. 그릴 때 정수로 맞춘다.
  at: { x: number; y: number };
  facing: Facing;
  flip: boolean;
  acts: number;
  mood: string;
  walk?: Phaser.Tweens.TweenChain;
  // 손으로 날아오는 것이 있으면 닿을 때까지 손을 그대로 둔다.
  catching: boolean;
  // 거절당해 고개를 젓기 시작한 시각.
  refusedAt: number;
};
type Furniture = {
  station: StationInstance;
  art: Phaser.GameObjects.Sprite;
  held: Phaser.GameObjects.Image[];
  need: Phaser.GameObjects.Image;
  count: Phaser.GameObjects.Text;
  knife?: Phaser.GameObjects.Sprite;
  // 날아오는 것이 있으면 닿은 뒤에 새 모습으로 바꾼다.
  landing: boolean;
  // 만드는 동안 보여 줄 재료.
  raw: ItemId | null;
};
type Spot = { x: number; y: number };
type Toss = { tween: Phaser.Tweens.Tween; images: Phaser.GameObjects.Image[] };

const center = ({ col, row }: TilePosition) => ({ x: col * T + T / 2, y: row * T + T / 2 });
// 발바닥이 닿는 자리. 칸 가운데보다 조금 아래다.
const footOf = (tile: TilePosition) => ({ x: center(tile).x, y: center(tile).y + 10 });
const boundsOf = ({ tiles }: StationInstance) => {
  const cols = tiles.map(({ col }) => col);
  const rows = tiles.map(({ row }) => row);
  const [left, top] = [Math.min(...cols) * T, Math.min(...rows) * T];
  return { left, top, width: (Math.max(...cols) + 1) * T - left, height: (Math.max(...rows) + 1) * T - top };
};

// 슬라임이 바라보는 설비.
const FRONT = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
const facedBy = ({ col, row, facing }: ActorState) => {
  const [x, y] = FRONT[facing];
  return stationInstances.find(({ tiles }) => tiles.some((tile) => tile.col === col + x && tile.row === row + y));
};

// 규칙을 흉내내지 않고 코어에 한 번 물어본다.
const canUse = ({ state, selected, cue }: KitchenFrame, station: StationInstance) => {
  if (!selected) return undefined;
  const actor = state.actors[selected];
  if (!actor || !isBesideStation(actor, station) || !tutorialAllowsStation(state, cue, selected, station.id)) return false;
  return interactActor(state, selected, station.id).refusal === null;
};

class KitchenScene extends Phaser.Scene {
  private shown: KitchenFrame | null = null;
  private puppets = new Map<ActorId, Puppet>();
  private furniture = new Map<StationInstanceId, Furniture>();
  private marks!: Phaser.GameObjects.Graphics;
  private highlights!: Phaser.GameObjects.Graphics;
  private pips!: Phaser.GameObjects.Graphics;
  private shade!: Phaser.GameObjects.Graphics;
  private shadows!: Phaser.GameObjects.Graphics;
  private arrow!: Phaser.GameObjects.Image;
  private arrowAt: { x: number; y: number; bobX: number; bobY: number } | null = null;
  private tosses = new Set<Toss>();
  // 새 턴이 시작된 시각. 행동력 점이 하나씩 다시 찬다.
  private refilledAt = -Infinity;
  private readonly reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  ready = false;

  constructor(
    private latest: () => { frame: KitchenFrame; handlers: KitchenHandlers },
    private fit: () => void,
  ) {
    super("kitchen");
  }

  preload() {
    this.load.atlas("kitchen", "/art/kitchen.png", "/art/kitchen.json");
  }

  create() {
    this.unrotatePointer();
    this.input.setDefaultCursor(CURSOR.arrow);
    this.input.setPollAlways();
    this.input.mouse?.disableContextMenu();
    this.makeAnimations();
    this.drawRoom();
    this.marks = this.add.graphics().setDepth(DEPTH.mark);
    this.highlights = this.add.graphics().setDepth(DEPTH.badge - 1);
    this.pips = this.add.graphics().setDepth(DEPTH.badge);
    this.shadows = this.add.graphics().setDepth(DEPTH.shadow);
    this.arrow = this.add.image(0, 0, "kitchen", "ui-arrow:still:0").setVisible(false);
    for (const station of stationInstances) this.placeStation(station);
    const { frame } = this.latest();
    for (const [id, actor] of Object.entries(frame.state.actors)) this.placeSlime(id, actor!.typeId);
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointAt(this.under(pointer)));
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.accepts(pointer)) return;
      const { handlers } = this.latest();
      const spot = this.under(pointer);
      if (spot.actor) handlers.onActor(spot.actor);
      else if (spot.station) handlers.onStation(spot.station.id, { x: pointer.x, y: pointer.y });
      else if (spot.reachable) handlers.onTile(spot.tile);
      else handlers.onFloor();
    });
    // 갓 만든 뜨거운 음식은 가져갈 때까지 김이 오른다.
    this.time.addEvent({
      delay: 900,
      loop: true,
      callback: () => {
        if (this.reduced || !this.shown) return;
        for (const { station, landing } of this.furniture.values()) {
          if (landing || !["oven", "fryer"].includes(station.type)) continue;
          if (this.shown.state.workstations[station.id]!.status !== "COMPLETE") continue;
          const { left, top, width } = boundsOf(station);
          this.fx("steam", left + width / 2, top - 6);
        }
      },
    });
    this.ready = true;
    this.fit();
    this.sync(frame);
  }

  // 누른 자리에 있는 것. 그림이 아니라 칸으로 따진다. 걷는 중인 슬라임이나
  // 옆 칸으로 삐져나온 머리가 엉뚱한 클릭을 가로채지 않는다.
  private under(pointer: Phaser.Input.Pointer) {
    const { x, y } = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tile = { col: Math.floor(x / T), row: Math.floor(y / T) };
    const here = ({ col, row }: TilePosition) => col === tile.col && row === tile.row;
    const { state, selected, cue } = this.latest().frame;
    return {
      tile,
      actor: activeActorIds(state).find((id) => here(state.actors[id]!)),
      station: stationInstances.find(({ tiles }) => tiles.some(here)),
      reachable: Boolean(selected) && tutorialMoveOptions(state, selected!, cue).some(here),
    };
  }

  // 쓸 수 있으면 번개, 없으면 X. 고른 슬라임이 없으면 정보만 보는 화살표다.
  private pointAt({ actor, station, reachable }: ReturnType<KitchenScene["under"]>) {
    const usable = station && canUse(this.latest().frame, station);
    this.input.setDefaultCursor(
      actor || reachable ? CURSOR.hand : usable === undefined ? CURSOR.arrow : usable ? CURSOR.use : CURSOR.deny,
    );
  }

  // 세로 화면은 CSS로 90도 돌려 보여 준다. 누른 자리를 되돌려 놓고 판정한다.
  private unrotatePointer() {
    const manager = this.input.manager;
    const transform = manager.transformPointer.bind(manager);
    manager.transformPointer = (pointer, pageX, pageY, wasMove) => {
      if (window.matchMedia("(orientation: portrait)").matches) {
        const spot = rotatedPointerPosition(
          { x: pageX - window.scrollX, y: pageY - window.scrollY },
          this.game.canvas.getBoundingClientRect(),
          this.scale,
        );
        pageX = this.scale.canvasBounds.left + spot.x / this.scale.displayScale.x;
        pageY = this.scale.canvasBounds.top + spot.y / this.scale.displayScale.y;
      }
      transform(pointer, pageX, pageY, wasMove);
    };
  }

  // Phaser는 캔버스를 덮은 DOM을 눌러도 좌표를 받는다. 캔버스에서 시작한 것만 쓴다.
  // 떠 있는 만드는 법 창을 닫으려고 누른 것도 지도 조작으로 치지 않는다.
  private accepts(pointer: Phaser.Input.Pointer) {
    return pointer.event?.target === this.game.canvas && pointer.leftButtonDown() && !document.querySelector(":popover-open");
  }

  // 아틀라스의 "파일:태그:번호"를 태그마다 애니메이션 하나로 묶는다.
  private makeAnimations() {
    const texture = this.textures.get("kitchen");
    const clips = new Map<string, string[]>();
    for (const name of texture.getFrameNames()) {
      const clip = name.slice(0, name.lastIndexOf(":"));
      clips.set(clip, [...(clips.get(clip) ?? []), name]);
    }
    for (const [key, names] of clips) {
      if (names.length < 2) continue;
      const { duration } = texture.get(names[0]).customData as { duration: number };
      this.anims.create({
        key,
        frames: names.map((frame) => ({ key: "kitchen", frame })),
        frameRate: 1000 / duration,
      });
    }
  }

  private show(sprite: Phaser.GameObjects.Sprite, clip: string, loop = true) {
    if (!this.reduced && this.anims.exists(clip)) sprite.play({ key: clip, repeat: loop ? -1 : 0 }, loop);
    else sprite.stop().setFrame(`${clip}:0`);
    return sprite;
  }

  private text(color: string) {
    return this.add.text(0, 0, "", {
      color, stroke: "#1a1423", strokeThickness: 2, fontFamily: "Jua, sans-serif", fontSize: "8px", resolution: 6,
    });
  }

  private drawRoom() {
    // 벽 두께. 주방이 식탁보 위에 놓인 모형처럼 보인다.
    const wall = this.add.graphics();
    for (const [color, out] of [[INK, 5], [0xb56f45, 4], [0x8a4b3c, 3], [INK, 1]] as const) {
      wall.fillStyle(color).fillRect(ROOM.left - out, ROOM.top - out, ROOM.right - ROOM.left + out * 2, ROOM.bottom - ROOM.top + out * 2);
    }
    this.shade = this.add.graphics().fillStyle(INK, 0.66).setDepth(DEPTH.shade).setVisible(false);
    KITCHEN_ROWS.forEach((row, y) => [...row].forEach((tile, x) => {
      const below = KITCHEN_ROWS[y + 1]?.[x];
      if (x * T < ROOM.left || x * T >= ROOM.right || y * T >= ROOM.bottom) return;
      const hidden = Math.max(0, ROOM.top - y * T);
      this.shade.fillRect(x * T, y * T + hidden, T, T - hidden);
      const pick = (x * 7 + y * 13) % 4;
      const wall = y > 0 ? (x === 2 || x === 11 ? "window" : "wall")
        : x === 6 ? "shelf" : x === 7 ? "herbs" : "wall";
      const name = tile !== "#" ? `floor-${pick}` : (y + 1) * T >= ROOM.bottom ? "plant" : below === "#" ? "wall-high" : wall;
      this.add.image(x * T, y * T, "kitchen", `tiles:${name}:0`).setOrigin(0).setCrop(0, hidden, T, T - hidden);
      if (name === "wall-high" && (x === 5 || x === 8)) {
        this.add.image(x * T + T / 2, ROOM.top + 12, "kitchen", "lantern:glow:0");
      }
    }));
  }

  private placeStation(station: StationInstance) {
    const { id, type } = station;
    const { left, top, width, height } = boundsOf(station);
    const depth = top + height;
    const art = this.add.sprite(left, top - 8, "kitchen").setOrigin(0).setDepth(depth);
    const held = [0, 1, 2, 3].map((order) =>
      this.add.image(0, 0, "kitchen").setDepth(depth + 0.1 * (order + 1)).setVisible(false));
    const knife = type === "stove"
      ? this.add.sprite(left, top - 8, "kitchen", "knife:rest:0").setOrigin(0).setDepth(depth + 0.6)
      : undefined;
    this.furniture.set(id, {
      station, art, held, knife, landing: false, raw: null,
      need: this.add.image(left + width - 5, 0, "kitchen").setDepth(DEPTH.badge).setVisible(false),
      count: this.text("#ffffff").setOrigin(0.5, 0.5).setPosition(left + width / 2, top + 27).setDepth(DEPTH.badge),
    });
  }

  private placeSlime(id: ActorId, typeId: SlimeTypeId) {
    const sprite = this.add.sprite(0, 0, "kitchen", `slime-${typeId}:idle-down:0`).setOrigin(0.5, 0.9);
    const puppet: Puppet = {
      typeId, sprite, at: { x: 0, y: 0 }, facing: "down", flip: false, acts: -1, mood: "",
      catching: false, refusedAt: -Infinity,
      held: [0, 1].map(() => this.add.image(0, 0, "kitchen").setVisible(false)),
    };
    this.puppets.set(id, puppet);
    // 한 번짜리 동작이 끝나면 쉬는 모습으로 돌아간다.
    sprite.on("animationcomplete", () => this.rest(id));
    this.time.addEvent({
      delay: { water: 3400, fire: 2800, lightning: 2200, earth: 4600 }[typeId],
      loop: true,
      callback: () => { if (!this.reduced && puppet.mood === "idle") this.play(puppet, "blink", false); },
    });
  }

  private play(puppet: Puppet, mood: string, loop = true) {
    puppet.mood = mood;
    const clip = mood === "happy" ? mood : `${mood}-${puppet.facing}`;
    this.show(puppet.sprite.setFlipX(puppet.flip), `slime-${puppet.typeId}:${clip}`, loop);
  }

  // 판이 끝나면 이긴 판은 기뻐하고, 행동력이 없으면 축 늘어진다.
  private rest(id: ActorId) {
    const puppet = this.puppets.get(id)!;
    const { state } = this.shown!;
    const spent = state.phase === "lost" || state.actors[id]!.actionPoints === 0;
    this.play(puppet, state.phase === "won" ? "happy" : spent ? "tired" : "idle");
  }

  private turn(puppet: Puppet, facing: "down" | "up" | "left" | "right") {
    puppet.facing = facing === "left" || facing === "right" ? "side" : facing;
    puppet.flip = facing === "left";
  }

  private fx(name: FxName, x: number, y: number, delay = 0, depth = DEPTH.fx) {
    this.time.delayedCall(delay, () => {
      const sprite = this.add.sprite(Math.round(x), Math.round(y), "kitchen").setDepth(depth);
      this.show(sprite, `fx:${name}`, false).once("animationcomplete", () => sprite.destroy());
    });
  }

  // 손에 든 물건은 4분의 3쯤으로 줄인다. 그림 한 칸이 기기 픽셀의 정수배여야 지글거리지 않는다.
  private small() {
    const { zoom } = this.cameras.main;
    return Math.max(1, Math.round(zoom * 0.75)) / zoom;
  }

  // 물건 하나를 손과 설비 사이로 옮긴다. 낮은 활을 그리고 자리는 늘 정수다.
  private toss(item: Carried, from: Spot, to: Spot, land: () => void) {
    const images = [0, 1].map((order) =>
      this.add.image(from.x, from.y, "kitchen").setScale(this.small()).setDepth(DEPTH.fx - 1 + order / 2));
    this.drawCarried(images, item);
    const at = { t: 0 };
    const move = () => images.forEach((image, order) => image.setPosition(
      Math.round(from.x + (to.x - from.x) * at.t),
      Math.round(from.y + (to.y - from.y) * at.t - Math.sin(at.t * Math.PI) * 8) - (order && images[0]!.visible ? 4 : 0),
    ));
    const one: Toss = {
      images,
      tween: this.tweens.add({
        targets: at, t: 1, duration: TOSS_MS, onUpdate: move,
        onComplete: () => { this.drop(one); land(); },
      }),
    };
    move();
    this.tosses.add(one);
  }

  private drop(one: Toss) {
    this.tosses.delete(one);
    one.tween.stop();
    for (const image of one.images) image.destroy();
  }

  // 접시는 접시 그림 위에 음식을 얹어 두 장으로, 재료는 한 장으로 그린다.
  private drawCarried([plate, food]: Phaser.GameObjects.Image[], carried: Carried | null | undefined) {
    const dish = carried && isDish(carried) ? carried : null;
    const item = dish ? dish.content : (carried as string | null | undefined);
    plate.setVisible(Boolean(dish));
    if (dish) plate.setFrame(`food-${dish.status === "dirty" ? "dirty-plate" : "plate"}:still:0`);
    food.setVisible(Boolean(item));
    if (item) food.setFrame(`food-${item}:still:0`);
  }

  sync(frame: KitchenFrame) {
    if (!this.ready) return;
    const before = this.shown;
    this.shown = frame;
    // 되돌리기·재도전·다음 스테이지는 걸어가지 않고 그 자리에 바로 놓는다.
    const jumped = this.reduced || !before || before.state.stageIndex !== frame.state.stageIndex ||
      Object.entries(frame.state.actors).some(([id, actor]) => actor!.acts < this.puppets.get(id)!.acts);
    const visible = activeActorIds(frame.state);
    if (jumped) {
      for (const one of this.tosses) this.drop(one);
      for (const puppet of this.puppets.values()) puppet.catching = false;
      for (const furniture of this.furniture.values()) Object.assign(furniture, { landing: false, raw: null });
    } else if (before!.state.turn < frame.state.turn) this.refilledAt = this.time.now;
    for (const [id, puppet] of this.puppets) this.syncSlime(id, puppet, visible.includes(id), jumped, before);
    const effects = before && !jumped ? stationEffects(before.state, frame.state) : [];
    for (const { id, work } of effects) {
      const made = work && frame.state.stoves[id]?.[0];
      if (made) this.furniture.get(id)!.raw = recipes[made]!.ingredients[0]!.itemId;
    }
    for (const furniture of this.furniture.values()) this.syncStation(furniture, frame);
    // 날아오는 것이 있는 설비는 닿은 다음에 일한다.
    for (const effect of effects) {
      this.time.delayedCall(this.furniture.get(effect.id)!.landing ? TOSS_MS : 0, () => this.playEffect(effect));
    }
    this.drawMarks(frame);
    this.pointCoach(frame);
    this.shade.setVisible(Boolean(frame.spotlight));
  }

  private syncSlime(id: ActorId, puppet: Puppet, visible: boolean, jumped: boolean, before: KitchenFrame | null) {
    const { state } = this.shown!;
    const actor = state.actors[id]!;
    puppet.sprite.setVisible(visible);
    const drawHand = () => this.drawCarried(puppet.held, visible ? this.shown!.state.actors[id]!.carrying[0] : null);
    if (!puppet.catching) drawHand();
    const refusal = before && !jumped && this.shown!.selected === id && state.refusal;
    if (refusal && refusal.seq !== before.state.refusal?.seq) puppet.refusedAt = this.time.now;
    const moved = actor.acts > puppet.acts;
    puppet.acts = actor.acts;
    if (jumped) {
      puppet.walk?.stop();
      puppet.at = footOf(actor);
      this.turn(puppet, actor.facing);
      this.rest(id);
      return;
    }
    if (!moved) {
      if (["idle", "tired", "happy", "blink"].includes(puppet.mood)) this.rest(id);
      return;
    }
    const was = before!.state.actors[id]!;
    if (actor.col !== was.col || actor.row !== was.row) {
      const path = moveOptions(before!.state, id).find(({ col, row }) => col === actor.col && row === actor.row)?.path;
      this.walkAlong(id, puppet, path ?? [was, actor]);
      return;
    }
    puppet.walk?.stop();
    puppet.at = footOf(actor);
    this.turn(puppet, actor.facing);
    const station = facedBy(actor);
    const move = station && passed(was.carrying[0], actor.carrying[0]);
    if (move) {
      const { left, top, width } = boundsOf(station);
      const hand = { x: puppet.at.x + 4, y: puppet.at.y - 21 };
      const spot = { x: width > T ? Math.max(left + 16, Math.min(left + width - 16, puppet.at.x)) : left + 16, y: top + 10 };
      if (move.toHand) {
        puppet.catching = true;
        this.drawCarried(puppet.held, null);
        this.toss(move.item, spot, hand, () => {
          puppet.catching = false;
          drawHand();
          this.fx("lift", puppet.at.x, puppet.at.y - 22);
        });
      } else {
        const furniture = this.furniture.get(station.id)!;
        furniture.landing = true;
        this.toss(move.item, hand, spot, () => {
          furniture.landing = false;
          this.syncStation(furniture, this.shown!);
        });
      }
    }
    const served = state.filled > before!.state.filled;
    const worked = stationEffects(before!.state, state).some(({ id: used, work }) => work && used === station?.id);
    this.play(puppet, served ? "happy" : worked ? "work" : "pick", false);
  }

  private walkAlong(id: ActorId, puppet: Puppet, path: TilePosition[]) {
    puppet.walk?.stop();
    puppet.at = footOf(path[0]!);
    puppet.walk = this.tweens.chain({
      targets: puppet.at,
      tweens: path.slice(1).map((tile, index) => {
        const from = path[index]!;
        return {
          ...footOf(tile),
          duration: STEP_MS,
          onStart: () => {
            this.turn(puppet, tile.col > from.col ? "right" : tile.col < from.col ? "left" : tile.row < from.row ? "up" : "down");
            this.play(puppet, "walk");
            this.fx(`trail-${puppet.typeId}`, footOf(from).x, footOf(from).y - 10, STEP_MS / 2, DEPTH.trail);
          },
        };
      }),
      // 멈춘 뒤에는 남은 힘으로 출렁이다 가라앉는다.
      onComplete: () => this.play(puppet, "settle", false),
    });
  }

  private syncStation({ station, art, held, need, count, landing, raw }: Furniture, { state }: KitchenFrame) {
    if (landing) return;
    const { id, type } = station;
    const { left, top, width } = boundsOf(station);
    // 일하는 동작이 도는 중이면 끝난 뒤에 갈아 끼운다.
    if (!art.getData("busy")) this.show(art, stationClip(state, station));
    const done = isCooktop(type) && state.workstations[id]!.status === "COMPLETE" && !raw;
    const item = done || !raw || !state.stoves[id]![0] ? heldAt(state, id) : raw;
    if (type === "washer") {
      // 왼쪽은 건조대, 오른쪽은 물이 든 개수대다.
      const { dishes } = state.washers[id]!;
      this.drawCarried(held, dishes.find(({ status }) => status === "clean"));
      this.drawCarried(held.slice(2), dishes.find(({ status }) => status === "dirty"));
      held.forEach((image, index) => image.setPosition(left + (index < 2 ? 16 : 48), top + 11));
    } else if (type === "table" || isCooktop(type)) {
      this.drawCarried(held, item);
      const dish = item && isDish(item);
      held[0]!.setPosition(left + width / 2, top + 13);
      held[1]!.setPosition(left + width / 2, top + (dish ? 8 : 10));
    }
    const stock = type === "dish-rack" ? state.dishRacks[id]!.length
      : type === "dish-return" ? state.dishReturns[id]!.length || null
      : type === "trash" ? state.incinerators[id]!.count || null : null;
    count.setText(done ? "완성!" : String(stock ?? "")).setColor(done ? "#fde65a" : "#ffffff");
    const waiting = waitingFor(state, station);
    need.setVisible(Boolean(waiting));
    if (waiting) need.setFrame(`${needIcon[waiting]}:still:0`);
  }

  private playEffect({ id, fx, work }: StationEffect) {
    const furniture = this.furniture.get(id)!;
    const { station, art, knife } = furniture;
    const { left, top, width } = boundsOf(station);
    const x = left + (station.type === "washer" ? width - 16 : station.type === "submission" ? 16 : width / 2);
    fx.forEach((name, order) => this.fx(name, x, top + 6, order * WORK_MS));
    if (!work) return;
    // 다 만들 때까지는 재료로 보인다.
    const finish = () => {
      furniture.raw = null;
      if (this.shown) this.syncStation(furniture, this.shown);
    };
    if (knife) {
      this.show(knife, "knife:chop", false).once("animationcomplete", () => { this.show(knife, "knife:rest"); finish(); });
      return;
    }
    art.setData("busy", true);
    const once = this.anims.get(`station-${station.type}:${work}`)!;
    art.play({ key: once.key, repeat: Math.max(0, Math.round(WORK_MS / once.duration) - 1) });
    art.once("animationcomplete", () => { art.setData("busy", false); finish(); });
  }

  // 네 귀퉁이만 두른 표시. 속을 칠하지 않아 아래 그림을 가리지 않는다.
  private brackets(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, color: number, arm = 6) {
    for (const [tint, grow] of [[INK, 1], [color, 0]] as const) {
      g.fillStyle(tint, 1);
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const) {
        const across = (length: number, thick: number) => g.fillRect(
          Math.min(cx, cx + sx * length) - grow, Math.min(cy, cy + sy * thick) - grow, length + grow * 2, thick + grow * 2,
        );
        across(arm, 2);
        g.fillRect(Math.min(cx, cx + sx * 2) - grow, Math.min(cy, cy + sy * arm) - grow, 2 + grow * 2, arm + grow * 2);
      }
    }
  }

  private drawMarks(frame: KitchenFrame) {
    const { state, selected, cue, inspected } = frame;
    this.marks.clear();
    this.highlights.clear();
    const actor = selected ? state.actors[selected] : null;
    if (actor && state.phase === "playing") {
      const color = slimeColors[actor.typeId];
      for (const { col, row, cost } of tutorialMoveOptions(state, selected!, cue)) {
        const [x, y] = [col * T, row * T];
        this.marks.fillStyle(color, 0.22).fillRect(x + 2, y + 2, T - 4, T - 4);
        // 가운데 점의 수가 그 칸까지 드는 행동력이다.
        for (let dot = 0; dot < cost; dot += 1) {
          const left = x + T / 2 - cost * 3 + dot * 6 + 1;
          this.marks.fillStyle(INK, 1).fillRect(left - 1, y + 14, 6, 6).fillStyle(color, 1).fillRect(left, y + 15, 4, 4);
        }
      }
      const spot = { x: actor.col * T, y: actor.row * T };
      this.brackets(this.marks, spot.x + 1, spot.y + 1, T - 2, T - 2, color, 8);
      for (const station of stationInstances) {
        if (!canUse(frame, station)) continue;
        const { left, top, width, height } = boundsOf(station);
        this.brackets(this.highlights, left, top, width, height, LEMON);
      }
    }
    const named = inspected?.kind === "station" ? stationInstances.find(({ id }) => id === inspected.id) : null;
    // 설비 이름은 설명 창에 있다. 지도에는 위치만 짚어 아래 칸과 재고를 가리지 않는다.
    if (named && !selected) {
      const { left, top, width, height } = boundsOf(named);
      this.brackets(this.highlights, left, top, width, height, 0x82e0ec);
    }
  }

  // 튜토리얼이 짚는 자리. 어느 쪽에서 짚을지는 tutorial-arrow-layout.ts가 정한다.
  private pointCoach({ state, cue, spotlight }: KitchenFrame) {
    const station = cue?.station && stationInstances.find(({ id, type }) => id === cue.station || type === cue.station);
    const target = spotlight ?? (cue && !cue.station ? cue.actor : null);
    const tiles = station ? station.tiles : target ? [state.actors[target]!] : [];
    const layout: TutorialArrowLayout | undefined = arrowLayoutFor(spotlight ? "SELECT_EARTH" : cue?.id ?? "");
    this.arrow.setVisible(Boolean(tiles.length && layout));
    this.arrowAt = null;
    if (!tiles.length || !layout) return;
    const cols = tiles.map(({ col }) => col);
    const rows = tiles.map(({ row }) => row);
    let x = (Math.min(...cols) + Math.max(...cols) + 1) / 2;
    let y = (Math.min(...rows) + Math.max(...rows) + 1) / 2;
    if (layout.side === "top") y = Math.min(...rows) - 0.4;
    if (layout.side === "bottom") y = Math.max(...rows) + 1.4;
    if (layout.side === "left") x = Math.min(...cols) - 0.4;
    if (layout.side === "right") x = Math.max(...cols) + 1.4;
    this.arrow.setAngle(layout.rotate).setDepth(spotlight ? DEPTH.front : DEPTH.coach);
    this.arrowAt = {
      x: (x + layout.offsetCol) * T, y: (y + layout.offsetRow) * T,
      bobX: Math.sign(layout.bobX) * 4, bobY: Math.sign(layout.bobY) * 4,
    };
    if (station) {
      const { left, top, width, height } = boundsOf(station);
      this.brackets(this.highlights, left, top, width, height, LEMON, 10);
    }
  }

  // 몸은 tween이 옮기고 딸린 것들은 매 프레임 그 자리에 붙는다.
  update(time: number) {
    if (!this.shown) return;
    const { state, spotlight } = this.shown;
    const beat = this.reduced ? 0 : Math.sin(time / 260);
    this.pips.clear();
    this.shadows.clear().fillStyle(INK, 0.3);
    // 새 턴에는 행동력 점이 하나씩 찬다. 방금 찬 점은 하얗다.
    const refilled = this.reduced ? Infinity : (time - this.refilledAt) / 80;
    for (const [id, { sprite, held, at, refusedAt }] of this.puppets) {
      const shake = this.reduced ? 0 : SHAKE[Math.floor((time - refusedAt) / 50)] ?? 0;
      const [x, y] = [Math.round(at.x) + shake, Math.round(at.y)];
      const depth = spotlight === id ? DEPTH.front : y;
      sprite.setPosition(x, y).setDepth(depth);
      for (const image of held) image.setScale(this.small());
      held[0]!.setPosition(x + 6, y - 23 + Math.round(beat)).setDepth(depth + 0.1);
      held[1]!.setPosition(x + 6, y - (held[0]!.visible ? 27 : 26) + Math.round(beat)).setDepth(depth + 0.2);
      if (!sprite.visible) continue;
      this.shadows.fillRect(x - 15, y - 1, 30, 3).fillRect(x - 13, y + 2, 26, 1);
      if (state.phase !== "playing") continue;
      // 발밑의 점이 남은 행동력이다.
      const { actionPoints } = state.actors[id]!;
      for (let pip = 0; pip < Math.min(actionPoints, refilled); pip += 1) {
        const left = x - actionPoints * 3 + pip * 6 + 1;
        this.pips.fillStyle(INK, 1).fillRect(left - 1, y + 1, 6, 5)
          .fillStyle(refilled - pip < 2 ? 0xffffff : LEMON, 1).fillRect(left, y + 2, 4, 3);
      }
    }
    for (const { need, station } of this.furniture.values()) {
      if (need.visible) need.setY(boundsOf(station).top + Math.round(beat));
    }
    if (this.arrowAt) {
      const swing = this.reduced ? 0 : (1 + Math.sin(time / 180)) / 2;
      this.arrow.setPosition(
        Math.round(this.arrowAt.x + this.arrowAt.bobX * swing), Math.round(this.arrowAt.y + this.arrowAt.bobY * swing),
      );
    }
  }
}

export function openKitchen(
  parent: HTMLElement,
  latest: () => { frame: KitchenFrame; handlers: KitchenHandlers },
): Kitchen {
  // 캔버스는 자리를 꽉 채우고 그림은 기기 픽셀의 정수배로만 키운다. 배율이 어중간하면
  // 픽셀마다 크기가 달라져 뭉개져 보인다. 남는 둘레에는 화면 바탕이 비친다.
  const size = () => {
    const ratio = window.devicePixelRatio * ((parent as { currentCSSZoom?: number }).currentCSSZoom ?? 1);
    const [width, height] = [Math.round(parent.clientWidth * ratio), Math.round(parent.clientHeight * ratio)];
    const best = Math.min(width / WIDTH, height / HEIGHT) || 1;
    const whole = Math.floor(best + 0.02);
    // 휴대폰은 픽셀이 촘촘해 어긋남이 보이지 않는다. 너무 작아질 때도 크기를 먼저 챙긴다.
    return { width, height, zoom: ratio >= 2.5 || whole < best * 0.7 ? best : whole };
  };
  const fit = () => {
    if (!scene.ready || !parent.clientWidth) return;
    const { width, height, zoom } = size();
    if (game.scale.width !== width || game.scale.height !== height) game.scale.setGameSize(width, height);
    game.scale.setParentSize(parent.clientWidth, parent.clientHeight);
    // 카메라 귀퉁이도 기기 픽셀에 맞춘다.
    const snap = (middle: number, span: number) => (Math.round(middle * zoom - span / 2) + span / 2) / zoom;
    scene.cameras.main.setZoom(zoom).centerOn(
      snap((ROOM.left + ROOM.right) / 2, width), snap((ROOM.top + ROOM.bottom) / 2, height),
    );
  };
  const scene = new KitchenScene(latest, fit);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: size().width,
    height: size().height,
    transparent: true,
    pixelArt: true,
    // 소리는 React <audio>가 낸다.
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
    scene,
  });
  // CSS 회전 뒤의 외접 사각형 대신 실제 배치 크기로 맞춘다.
  game.scale.getParentBounds = () => {
    const { parentSize } = game.scale;
    const changed = parentSize.width !== parent.clientWidth || parentSize.height !== parent.clientHeight;
    parentSize.setSize(parent.clientWidth, parent.clientHeight);
    return changed;
  };
  const watch = new ResizeObserver(fit);
  watch.observe(parent);
  return {
    sync: (frame) => scene.sync(frame),
    setPaused: (paused) => { if (scene.ready) scene.scene[paused ? "pause" : "resume"](); },
    destroy: () => {
      watch.disconnect();
      game.destroy(true);
    },
  };
}

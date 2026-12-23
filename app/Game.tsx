"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  RUSH_TURNS_LEFT,
  currentStage,
  interactActor,
  moveActor,
  stageRank,
  stationLabels,
  type GameState,
} from "../game/core";
import Dialogue, { Hint } from "./Dialogue";
import type { DialogueFocus } from "./dialogue-script";
import Inspector, { Energy } from "./Inspector";
import Kitchen from "./Kitchen";
import type { Inspected, KitchenFrame, KitchenHandlers } from "./KitchenScene";
import Music, { SettingsButton } from "./Music";
import { gameMusicSource } from "./music-source";
import Notice from "./Notice";
import Orders from "./Orders";
import { pointerToastAnchor } from "./pointer-position";
import { readProgress, withResult, writeProgress } from "./progress";
import Result from "./Result";
import { SEED, act, acted, cueOf, finishScene, openNextStage, openRound, passTurn, sceneOf, type Round } from "./round";
import SlimeSprite from "./SlimeSprite";
import { GameSoundEffects } from "./SoundEffects";
import StageSelect from "./StageSelect";
import { activeActorIds, onTutorialStage, roundRank, tutorialAllowsStation } from "./tutorial";

const opened = (round: Round | null) =>
  Boolean(round && round.state.phase === "playing" && !sceneOf(round)?.opening);

// 무한 모드는 판마다 주문 순서를 새로 섞는다. 스테이지는 주문이 정해져 있어 늘 같다.
const openAgain = (id: string, retry = false) =>
  openRound(id, retry, id === "endless" ? Math.floor(Math.random() * 2 ** 31) : SEED);

const BANNER_MS = 1600;
const TOAST_MS = 2200;

// 상단 표시. 남은 턴과, 별까지 몇 건 남았는지를 늘 보여 준다.
function Status({ state }: { state: GameState }) {
  const stage = currentStage(state);
  const next = stage.stars.find((need) => need > state.filled);
  const progress: ReactNode = state.mode === "endless" ? <>낸 주문 <b>{state.filled}</b></>
    : onTutorialStage(state) ? "첫 주문을 내 봐요"
    : (
      <>
        <span className="stars">
          {stage.stars.map((need, at) => <img key={need} src={at < stageRank(state) ? "/ui/star-on.png" : "/ui/star-off.png"} alt="" />)}
        </span>
        {next ? <span>다음 별까지 <b>{next - state.filled}</b>건</span> : <span>별을 다 땄어요</span>}
      </>
    );
  return (
    <div className="status" data-coach="clock" data-warn={state.turnsLeft <= RUSH_TURNS_LEFT ? "" : undefined}>
      <p className="turns"><img src="/ui/clock.png" alt="" /><b>{state.turnsLeft}</b>턴 남음</p>
      <progress max={stage.turnLimit} value={state.turnsLeft} aria-hidden />
      <p className="goal">{progress}</p>
    </div>
  );
}

export default function Game() {
  const router = useRouter();
  // 이 화면은 브라우저에서만 뜨므로 저장된 별을 바로 읽어도 된다.
  const [progress, setProgress] = useState(readProgress);
  const [round, setRound] = useState<Round | null>(null);
  const [undo, setUndo] = useState<Round | null>(null);
  const [inspected, setInspected] = useState<Inspected | null>(null);
  const [focus, setFocus] = useState<DialogueFocus>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; x: number; y: number } | null>(null);
  const [banner, setBanner] = useState<"start" | "closing" | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // 지도와 단축키는 React 밖에서 들어온다. 늘 최신 판을 보도록 따로 들고 있는다.
  const current = useRef<Round | null>(null);
  const saved = useRef<GameState | null>(null);
  const closingShown = useRef(false);
  const commands = useRef(0);

  // 캔버스 글자는 웹폰트를 스스로 받아 오지 못한다. 쓸 글자를 미리 받아 둔다.
  useEffect(() => {
    document.fonts?.load("12px Jua", `${Object.values(stationLabels).join("")}퐁당이글번쩍푸름완성!0123456789`).catch(() => {});
  }, []);

  const commit = useCallback((next: Round | null) => {
    if (next?.selected !== current.current?.selected) {
      setInspected(next?.selected ? { kind: "actor", id: next.selected } : null);
    }
    // 인사가 끝나면 "영업 시작", 턴이 얼마 안 남으면 "마감 임박"을 한 번씩 띄운다.
    if (opened(next)) {
      if (!opened(current.current)) setBanner("start");
      else if (next!.state.turnsLeft <= RUSH_TURNS_LEFT && !closingShown.current) {
        closingShown.current = true;
        setBanner("closing");
      }
    }
    current.current = next;
    setRound(next);
  }, []);

  const begin = useCallback((next: Round) => {
    setUndo(null);
    setInspected(null);
    setToast(null);
    setBanner(null);
    setSettingsOpen(false);
    closingShown.current = false;
    commands.current = 0;
    current.current = null;
    commit(next);
  }, [commit]);

  const scene = round && sceneOf(round);
  const cue = useMemo(() => (round ? cueOf(round) : null), [round]);
  // 이야기를 듣거나 설정을 여는 동안에는 조작을 받지 않는다.
  const playable = useCallback(() => {
    const now = current.current;
    return now && !settingsOpen && now.state.phase === "playing" && !sceneOf(now) ? now : null;
  }, [settingsOpen]);

  const perform = useCallback((change: (state: GameState) => GameState) => {
    const before = playable();
    if (!before) return;
    commands.current += 1;
    const after = act(before, change);
    if (acted(before, after)) setUndo(before);
    commit(after);
  }, [playable, commit]);

  const endTurn = useCallback(() => {
    const now = playable();
    const guide = now && cueOf(now);
    if (now && (!guide || guide.endTurn)) commit(passTurn(now));
  }, [playable, commit]);

  const undoLast = useCallback(() => {
    if (!undo || !playable()) return;
    setUndo(null);
    setToast(null);
    commit(undo);
  }, [undo, playable, commit]);

  const handlers: KitchenHandlers = {
    onActor: (id) => {
      const now = playable();
      if (now) commit({ ...now, selected: now.selected === id ? null : id });
    },
    onStation: (id, pointer) => {
      const now = playable();
      const canvas = frameRef.current?.querySelector("canvas");
      if (!now || !canvas || !tutorialAllowsStation(now.state, cueOf(now), now.selected, id)) return;
      const { selected } = now;
      if (selected) perform((state) => interactActor(state, selected, id));
      // 잘 된 행동은 결과가 지도에 보인다. 안 됐거나 고른 슬라임이 없을 때만 설비를 설명한다.
      const message = selected && current.current!.state.refusal?.message;
      if (selected && !message) return setToast(null);
      setInspected({ kind: "station", id });
      if (!message) return;
      setToast({
        message,
        ...pointerToastAnchor(
          pointer,
          canvas,
          { left: canvas.offsetLeft, top: canvas.offsetTop, width: canvas.clientWidth, height: canvas.clientHeight },
          { left: 0, top: 0, width: frameRef.current!.clientWidth, height: frameRef.current!.clientHeight },
        ),
      });
    },
    onTile: (tile) => {
      const selected = current.current?.selected;
      if (selected) perform((state) => moveActor(state, selected, tile));
    },
    onFloor: () => {
      const now = playable();
      if (!now || cueOf(now)) return;
      commit({ ...now, selected: null });
      setInspected(null);
    },
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  // 한 판이 끝나면 별과 요약 지표를 한 번만 남긴다.
  useEffect(() => {
    const state = round?.state;
    if (!state || state.phase === "playing" || state.mode !== "shift" || saved.current === state) return;
    saved.current = state;
    const stage = currentStage(state);
    setProgress((known) => {
      const next = { stars: withResult(known.stars, stage.id, roundRank(state)) };
      writeProgress(next);
      return next;
    });
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "true") return;
    fetch("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        seed: SEED,
        result: state.phase,
        booksSubmitted: state.filled,
        goal: state.goal,
        // 턴제라 벽시계 시간이 없다. 소모한 턴 수를 그대로 보낸다.
        elapsedMs: stage.turnLimit - state.turnsLeft,
        voiceCommands: 0,
        buttonCommands: commands.current,
        voiceFailures: 0,
        avgConfidence: null,
      }),
    }).catch(() => {});
  }, [round]);

  const playing = Boolean(round);
  useEffect(() => {
    if (!playing) return;
    const down = (event: KeyboardEvent) => {
      if (event.repeat || settingsOpen || document.querySelector(":popover-open") || (event.target instanceof HTMLElement && event.target.closest("input"))) return;
      const command = ({ Escape: () => setSettingsOpen(true), KeyZ: undoLast, Space: endTurn } as Record<string, () => void>)[event.code];
      if (!command || (event.code === "Space" && !playable())) return;
      // 버튼에 초점이 남아 있으면 스페이스가 그 버튼까지 누른다.
      event.preventDefault();
      if (event.code === "Space") (document.activeElement as HTMLElement | null)?.blur();
      command();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [playing, settingsOpen, undoLast, endTurn, playable]);

  if (!round) {
    return (
      <>
        <Music src="/music/home.mp3" />
        <StageSelect progress={progress.stars} onPick={(id) => begin(openAgain(id))} onBack={() => router.push("/")} />
      </>
    );
  }

  const { state, selected } = round;
  const busy = settingsOpen || Boolean(scene) || state.phase !== "playing";
  const frame: KitchenFrame = {
    state, selected, inspected, cue,
    spotlight: focus === "earth" ? "earth-1" : null,
  };
  const shownInfo: Inspected | null = focus === "inspector" ? { kind: "actor", id: "earth-1" } : inspected;

  return (
    <main className="stage" ref={frameRef} data-focus={focus} data-inspected={inspected?.kind === "station" && !selected ? "" : undefined}>
      <Music src={gameMusicSource(state.turnsLeft, state.phase)} />
      <GameSoundEffects state={state} selected={selected} />
      <Kitchen frame={frame} handlers={handlers} paused={settingsOpen} />
      <Orders state={state} />
      <Status state={state} />
      <Notice state={state} />
      <SettingsButton
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onRetry={() => begin(openAgain(currentStage(state).id, true))}
      />

      <div className="roster" data-coach="roster" aria-label="슬라임 고르기">
        {activeActorIds(state).map((id) => {
          const actor = state.actors[id]!;
          return (
            <button
              type="button"
              className="roster-button"
              key={id}
              data-type={actor.typeId}
              aria-label={`${actor.name} 고르기, 남은 행동력 ${actor.actionPoints}`}
              aria-pressed={selected === id}
              onClick={() => handlers.onActor(id)}
            >
              <Energy actor={actor} />
              <SlimeSprite who={actor.typeId} mood={actor.actionPoints ? "idle" : "tired"} />
              <b>{actor.name}</b>
            </button>
          );
        })}
      </div>
      <div className="actions">
        <button type="button" className="button" data-coach="undo" disabled={!undo || busy} onClick={undoLast} aria-label="마지막 행동 되돌리기, Z">
          <img src="/ui/undo.png" alt="" /><span>되돌리기<kbd>Z</kbd></span>
        </button>
        <button type="button" className="button button-go" disabled={busy || Boolean(cue && !cue.endTurn)} data-pulse={cue?.endTurn ? "" : undefined} onClick={endTurn} aria-label="턴 종료, 스페이스">
          <img src="/ui/next.png" alt="" /><span>턴 종료<kbd>Space</kbd></span>
        </button>
      </div>

      <div className="rail" data-coach="inspector">
        {inspected && (
          <button type="button" className="close" aria-label="선택 정보 닫기" onClick={() => setInspected(null)} />
        )}
        <Inspector state={state} target={shownInfo} />
      </div>

      {cue && <Hint line={cue} top={cue.id === "TAKE_CLEAN_DISH" || cue.id === "SUBMIT_ORDER"} />}
      {toast && <p className="toast" role="status" aria-live="polite" style={{ left: toast.x, top: toast.y }}>{toast.message}</p>}
      {banner && (
        <img
          className="banner"
          key={banner}
          src={`/text/${banner === "start" ? "business-start" : "closing-soon"}-title.png`}
          alt={banner === "start" ? "영업 시작" : "마감 임박"}
        />
      )}
      {scene && (
        <Dialogue
          key={scene.id}
          lines={scene.lines}
          narration={scene.narration}
          paused={settingsOpen}
          onFocusChange={setFocus}
          onDone={() => commit(finishScene(round))}
        />
      )}
      {state.phase !== "playing" && !scene && (
        <Result
          round={round}
          onNext={() => begin(openNextStage(round))}
          onRetry={() => begin(openAgain(currentStage(state).id, true))}
          onLeave={() => commit(null)}
        />
      )}
    </main>
  );
}

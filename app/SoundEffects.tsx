"use client";

import { useEffect, useRef } from "react";
import type { ActorId, GameState, SlimeTypeId } from "../game/core";
import { gameSoundCues, type GameSoundCue } from "./sound-events";
import { clampVolume, readSound } from "./sound-settings";

const root = "/sfx/";

const files: Record<GameSoundCue, string | string[]> = {
  "round-start": "05_round_start.mp3",
  "game-over": "06_game_over.mp3",
  "round-clear": "07_round_clear.mp3",
  "low-time": "08_only_have_little_time.mp3",
  chop: ["A04_chopping_0.mp3", "A05_chopping_1.mp3"],
  grill: "A01_grill.mp3",
  wash: "A00_washing_dish.mp3",
  "pick-item": ["A02_pick_item_0.mp3", "A03_pick_item_1.mp3"],
  "food-submit": "A07_food_ready.mp3",
  "order-success": "01_order_success.mp3",
  "new-order": "00_new_order.mp3",
  trash: "A08_trash.mp3",
  incinerate: "A09_trash_burning.mp3",
  move: "S00_move.mp3",
};

const slimeSounds: Record<SlimeTypeId, string[]> = {
  water: ["S01_water_0.mp3", "S02_water_1.mp3", "S03_water_2.mp3", "S08_water_3.mp3"],
  fire: ["S04_fire_0.mp3", "S05_fire_1.mp3", "S06_fire_2.mp3", "S07_fire_3.mp3"],
  lightning: ["S09_lightning_0.mp3", "S10_lightning_1.mp3", "S11_lightning_2.mp3", "S12_lightning_3.mp3"],
  earth: ["S13_earth_0.mp3", "S14_earth_1.mp3", "S15_earth_2.mp3", "S16_earth_3.mp3"],
};

const choose = (value: string | string[]) =>
  Array.isArray(value) ? value[Math.floor(Math.random() * value.length)] : value;

export function play(file: string, gain = 0.8) {
  const { sfxEnabled, sfxVolume } = readSound();
  if (!sfxEnabled) return;
  const audio = new Audio(root + file);
  audio.volume = clampVolume(sfxVolume * 1.6 * gain);
  void audio.play().catch(() => undefined);
}

export function GlobalSoundEffects() {
  useEffect(() => {
    let lastHover = 0;
    const click = (event: MouseEvent) => {
      const control = event.target instanceof Element
        ? event.target.closest<HTMLElement>("button, a")
        : null;
      if (!control) return;
      play("02_click.mp3", 0.45);
    };
    const hover = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || performance.now() - lastHover < 80) return;
      const control = event.target instanceof Element
        ? event.target.closest<HTMLElement>("button, a")
        : null;
      if (!control || (event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) return;
      lastHover = performance.now();
      play("04_hover.mp3", 0.25);
    };
    window.addEventListener("click", click);
    window.addEventListener("pointerover", hover);
    return () => {
      window.removeEventListener("click", click);
      window.removeEventListener("pointerover", hover);
    };
  }, []);
  return null;
}

export function GameSoundEffects({ state, selected }: { state: GameState; selected: ActorId | null }) {
  const previous = useRef<GameState | null>(null);
  const spoke = useRef<ActorId | null>(null);

  useEffect(() => {
    for (const cue of gameSoundCues(previous.current, state)) {
      play(choose(files[cue]), cue === "move" ? 0.45 : 0.8);
    }
    previous.current = state;
  }, [state]);

  // 고른 슬라임이 한마디 한다.
  useEffect(() => {
    const typeId = selected && state.actors[selected]?.typeId;
    if (typeId && spoke.current !== selected) play(choose(slimeSounds[typeId]), 0.65);
    spoke.current = selected;
  }, [selected, state.actors]);

  return null;
}

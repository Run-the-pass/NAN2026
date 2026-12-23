"use client";

import { useSyncExternalStore } from "react";

// 음악과 효과음을 따로 끄고 조절한다. 한 벌로 저장해 이벤트도 하나만 쓴다.
const KEY = "slime-restaurant-music";
const CHANGED = "slime-restaurant-music-change";
const defaults = { enabled: true, volume: 0.35, sfxEnabled: true, sfxVolume: 0.35 };
export type SoundSettings = typeof defaults;

const parse = (stored: string | null): SoundSettings => {
  try {
    return { ...defaults, ...JSON.parse(stored ?? "{}") };
  } catch {
    return defaults;
  }
};
const stored = () => {
  try { return localStorage.getItem(KEY); } catch { return null; }
};
export const readSound = () => parse(stored());

export function saveSound(settings: SoundSettings) {
  localStorage.setItem(KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event(CHANGED));
}

export function onSoundChange(notify: () => void) {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", notify);
  };
}

export const useSound = () => parse(useSyncExternalStore(onSoundChange, stored, () => null));

export const clampVolume = (volume: number) => Math.min(1, Math.max(0, Number(volume) || 0));

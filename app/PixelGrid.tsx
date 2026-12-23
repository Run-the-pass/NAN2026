"use client";

import { useEffect } from "react";

// 그림 한 칸이 기기 픽셀 몇 개인지를 정수로 맞춘다. 배율이 1.5나 2.6인 화면에서도
// 칸마다 크기가 같아 뭉개지지 않는다. globals.css가 --dot-*와 --ratio를 쓴다.
export default function PixelGrid() {
  useEffect(() => {
    let watch: MediaQueryList;
    const fit = () => {
      const ratio = window.devicePixelRatio;
      const { style } = document.documentElement;
      style.setProperty("--ratio", String(ratio));
      for (const [name, size] of [["big", 2], ["small", 1.5], ["tiny", 1.25], ["one", 1]] as const) {
        style.setProperty(`--dot-${name}`, String(Math.max(1, Math.round(size * ratio)) / ratio));
      }
      watch = window.matchMedia(`(resolution: ${ratio}dppx)`);
      watch.addEventListener("change", fit, { once: true });
    };
    fit();
    return () => watch.removeEventListener("change", fit);
  }, []);
  return null;
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { clampVolume, onSoundChange, readSound, saveSound, useSound } from "./sound-settings";
import { SPLASH_END_EVENT } from "./Splash";

export default function Music({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = audioRef.current!;
    const apply = () => {
      const { enabled, volume } = readSound();
      audio.volume = clampVolume(volume);
      // 로고가 덮여 있는 동안은 조용히 기다린다.
      if (enabled && !document.querySelector(".splash:not([data-leaving])")) void audio.play().catch(() => undefined);
      else audio.pause();
    };
    const restart = () => {
      audio.currentTime = 0;
      apply();
    };
    audio.load();
    apply();
    const forget = onSoundChange(apply);
    window.addEventListener(SPLASH_END_EVENT, restart);
    // 브라우저는 첫 입력 전에는 소리를 막는다.
    window.addEventListener("pointerdown", apply, { once: true });
    window.addEventListener("keydown", apply, { once: true });
    return () => {
      forget();
      window.removeEventListener(SPLASH_END_EVENT, restart);
      window.removeEventListener("pointerdown", apply);
      window.removeEventListener("keydown", apply);
      audio.pause();
    };
  }, [src]);

  return <audio ref={audioRef} src={src} loop preload="auto" hidden />;
}

// 앞의 그림이 켜기·끄기를 겸한다. 음량은 홈을 따라 손잡이를 민다.
function SoundRow({ label, art, on, volume, onToggle, onVolume }: {
  label: string;
  art: string;
  on: boolean;
  volume: number;
  onToggle: () => void;
  onVolume: (volume: number) => void;
}) {
  const percent = Math.round(clampVolume(volume) * 100);
  return (
    <div className="sound-row" data-off={on ? undefined : ""}>
      <button type="button" className="sound-toggle" aria-pressed={on} aria-label={`${label} ${on ? "끄기" : "켜기"}`} onClick={onToggle}>
        <img src={`/ui/${art}${on ? "" : "-off"}.png`} alt="" />
      </button>
      <label>
        <span>{label}<b>{on ? percent : "꺼짐"}</b></span>
        <input
          type="range" min="0" max="1" step="0.05" value={volume} disabled={!on}
          style={{ "--value": `${percent}%` } as CSSProperties}
          onChange={(event) => onVolume(Number(event.target.value))}
        />
      </label>
    </div>
  );
}

// 설정. 가스레인지 손잡이를 돌려 연다. 초점 가두기와 Esc 닫기는 브라우저의 <dialog>가 맡는다.
export function SettingsButton({ home = false, open, onOpenChange, onRetry }: {
  // 첫 화면에는 홈 링크가 필요 없다.
  home?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onRetry?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const change = onOpenChange ?? setOwn;
  const sound = useSound();

  useEffect(() => {
    if (shown && !dialog.current!.open) dialog.current!.showModal();
    if (!shown) dialog.current!.close();
  }, [shown]);

  return (
    <>
      <button type="button" className="knob" aria-haspopup="dialog" aria-expanded={shown} onClick={() => change(true)}>
        <i aria-hidden />설정
      </button>
      <dialog
        ref={dialog}
        className="settings"
        aria-label="설정"
        onClose={() => change(false)}
        onClick={(event) => { if (event.target === event.currentTarget) change(false); }}
      >
        <div className="window">
          <button type="button" className="close" aria-label="설정 닫기" onClick={() => change(false)} />
          <h2><img src="/text/setting.png" alt="설정" /></h2>
          <SoundRow
            label="음악" art="music" on={sound.enabled} volume={sound.volume}
            onToggle={() => saveSound({ ...sound, enabled: !sound.enabled })}
            onVolume={(volume) => saveSound({ ...sound, volume })}
          />
          <SoundRow
            label="효과음" art="sfx" on={sound.sfxEnabled} volume={sound.sfxVolume}
            onToggle={() => saveSound({ ...sound, sfxEnabled: !sound.sfxEnabled })}
            onVolume={(sfxVolume) => saveSound({ ...sound, sfxVolume })}
          />
          {!home && (
            <div className="settings-actions">
              {onRetry && <button type="button" className="button button-retry" onClick={onRetry}><img src="/ui/retry.png" alt="" />처음부터</button>}
              <Link className="button button-leave" href="../"><img src="/ui/house.png" alt="" />홈 화면으로</Link>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

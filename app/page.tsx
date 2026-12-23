"use client";

import Link from "next/link";
import { useRef } from "react";
import Music, { SettingsButton } from "./Music";
import SlimeSprite from "./SlimeSprite";

const tools = [["음악 제작", "Suno", "https://suno.com/"], ["효과음 제작", "ElevenLabs", "https://elevenlabs.io/"]];

export default function Home() {
  const credits = useRef<HTMLDialogElement>(null);
  return (
    <main className="scene home">
      <Music src="/music/home.mp3" />
      <h1><img src="/text/logo.png" alt="슬라임 레스토랑" /></h1>
      <nav aria-label="메인 메뉴">
        <Link className="sign" href="/game"><img src="/text/start.png" alt="시작하기" /></Link>
        <SettingsButton home />
        <button type="button" className="button button-retry" aria-haspopup="dialog" onClick={() => credits.current?.showModal()}>
          <img src="/ui/star-on.png" alt="" />크레딧
        </button>
      </nav>

      {/* 주방 식구들이 가마솥 곁에서 논다. */}
      <div className="home-crew" aria-hidden>
        <SlimeSprite who="water" /><SlimeSprite who="earth" />
        <i className="cauldron" />
        <SlimeSprite who="chief" mood="happy" /><SlimeSprite who="lightning" /><SlimeSprite who="fire" />
      </div>

      <dialog
        ref={credits}
        className="credits"
        aria-labelledby="credits-title"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      >
        <form method="dialog" className="window">
          <button type="submit" className="close" aria-label="크레딧 닫기" />
          <h2><img src="/text/credits-button-text.png" alt="크레딧" /></h2>
          <img className="credits-logo" src="/team-logo.png" width={1024} height={1722} alt="슬라임 노동조합 로고" />
          <p id="credits-title"><b>슬라임 노동조합</b>이정민 · 윤정호</p>
          <dl>
            {tools.map(([what, name, href]) => (
              <div key={name}>
                <dt>{what}</dt>
                <dd><a href={href} target="_blank" rel="noreferrer">{name} <img src="/ui/link.png" alt="" /></a></dd>
              </div>
            ))}
          </dl>
        </form>
      </dialog>
    </main>
  );
}

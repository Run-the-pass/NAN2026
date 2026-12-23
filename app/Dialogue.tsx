"use client";

import { useCallback, useEffect, useState } from "react";
import { dialogueParts, speakerName, type DialogueFocus, type DialogueLine } from "./dialogue-script";
import SlimeSprite from "./SlimeSprite";

// 한 글자씩 찍는 속도(ms). 다 찍히기 전에 누르면 남은 글자가 한 번에 나온다.
const LETTER_MS = 28;

const Speech = ({ text }: { text: string }) =>
  dialogueParts(text).map((part, index) =>
    part.tone
      ? <strong className={`term-${part.tone}`} key={`${index}-${part.text}`}>{part.text}</strong>
      : part.text);

// 조작하면서 보는 한 줄 안내. 누를 것도 넘길 것도 없다.
export const Hint = ({ line, top }: { line: DialogueLine; top: boolean }) => (
  <p className="hint" data-top={top || undefined} role="status" aria-live="polite">
    {line.speaker === "chief" ? null : <SlimeSprite who={line.speaker} />}
    <span><Speech text={line.text} /></span>
  </p>
);

export default function Dialogue({
  lines,
  onDone,
  onFocusChange,
  paused = false,
  narration = false,
}: {
  lines: DialogueLine[];
  onDone: () => void;
  onFocusChange: (focus: DialogueFocus | undefined) => void;
  paused?: boolean;
  narration?: boolean;
}) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(0);
  const line = lines[at]!;
  const done = shown >= line.text.length;

  useEffect(() => {
    onFocusChange(line.focus);
    return () => onFocusChange(undefined);
  }, [line, onFocusChange]);

  useEffect(() => {
    if (paused || done) return;
    const timer = setTimeout(() => setShown((count) => count + 1), LETTER_MS);
    return () => clearTimeout(timer);
  }, [shown, done, paused]);

  const advance = useCallback(() => {
    if (paused) return;
    if (!done) return setShown(line.text.length);
    if (at + 1 >= lines.length) return onDone();
    setAt(at + 1);
    setShown(0);
  }, [paused, done, line, at, lines.length, onDone]);

  useEffect(() => {
    if (paused) return;
    const down = (event: KeyboardEvent) => {
      if (event.repeat || !["Space", "Enter", "NumpadEnter"].includes(event.code)) return;
      event.preventDefault();
      event.stopPropagation();
      advance();
    };
    // 캡처 단계에서 받아 게임 조작(스페이스=턴 종료)까지 가지 않게 한다.
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [advance, paused]);

  const name = speakerName(line.speaker);
  return (
    <div
      className="dialogue"
      inert={paused}
      role="dialog"
      aria-live="polite"
      aria-label={`${name}: ${line.text}`}
      onClick={advance}
    >
      <div className="dialogue-bar" data-narration={narration ? "" : undefined}>
        {!narration && (
          <span className="dialogue-cast">
            <SlimeSprite who={line.speaker} mood={done ? "idle" : "happy"} />
            {line.companions?.map((typeId) => <SlimeSprite key={typeId} who={typeId} />)}
          </span>
        )}
        {!narration && <b className="dialogue-name">{name}</b>}
        <p className="dialogue-text">
          <Speech text={line.text.slice(0, shown)} />
          {done && <img className="dialogue-more" src="/ui/arrow.png" alt="" />}
          <button type="button" className="button dialogue-skip" onClick={(event) => { event.stopPropagation(); onDone(); }}>
            건너뛰기
          </button>
        </p>
      </div>
    </div>
  );
}

import type { TutorialCue } from "./tutorial.js";

// 지도 위 화살표가 목표의 어느 쪽에서 짚을지. 슬라임 몸을 가리지 않는 쪽을 고른다.
// 자리와 흔들림은 이 파일의 숫자만 바꾸면 된다.
export type TutorialArrowLayout = {
  side: "top" | "right" | "bottom" | "left" | "center";
  offsetCol: number;
  offsetRow: number;
  rotate: number;
  bobX: number;
  bobY: number;
};

const top = (offsetCol = 0, offsetRow = 0): TutorialArrowLayout => ({
  side: "top", offsetCol, offsetRow, rotate: 0, bobX: 0, bobY: 12,
});
const left = (offsetCol = 0, offsetRow = 0): TutorialArrowLayout => ({
  side: "left", offsetCol, offsetRow, rotate: -90, bobX: 12, bobY: 0,
});
const bottom = (offsetCol = 0, offsetRow = 0): TutorialArrowLayout => ({
  side: "bottom", offsetCol, offsetRow, rotate: 180, bobX: 0, bobY: -12,
});

export const tutorialArrowLayout: Record<TutorialCue["id"], TutorialArrowLayout> = {
  SELECT_EARTH: left(0, -0.2),
  // 상자는 지도 맨 왼쪽이라 옆에 자리가 없다. 위에서 짚는다.
  MOVE_TO_CABBAGE: top(),
  PICK_CABBAGE: top(),
  MOVE_TO_CUTTING_BOARD: top(),
  PLACE_CABBAGE: top(),
  CHOP_CABBAGE: top(),
  TAKE_FINISHED_FOOD: top(),
  PUT_FOOD_ON_TABLE: bottom(0, 0),
  // 그릇 상자와 제출대 바로 위에는 접시를 든 퐁당이가 선다.
  TAKE_CLEAN_DISH: { side: "right", offsetCol: 0, offsetRow: 0, rotate: 90, bobX: -12, bobY: 0 },
  // 테이블 오른쪽은 퐁당이의 자연스러운 접근 칸이다. 아래쪽에서 한 칸가량
  // 왼쪽으로 빼 두면 어느 단계에서도 슬라임 몸을 덮지 않는다.
  PLATE_AT_TABLE: bottom(),
  TAKE_PLATED_FOOD: bottom(),
  SUBMIT_ORDER: left(),
};

// END_TURN_은 지도 대신 턴 종료 버튼을 짚는다. 원래 목표 배치를 돌려줘도
// 짚을 설비가 없으면 KitchenScene이 화살표를 그리지 않는다.
export const arrowLayoutFor = (id: string) =>
  tutorialArrowLayout[id.replace(/^END_TURN_/, "")];

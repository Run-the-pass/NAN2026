// 게임 코어의 입구. 렌더링 없이 돌아가며 화면·CLI·테스트·QA가 함께 쓴다.
//   data.ts    이름, 밸런스 수치, 레시피
//   kitchen.ts 맵과 칸
//   state.ts   한 판의 상태, 주문, 스테이지
//   rules.ts   이동, 상호작용, 턴 종료
export * from "./data.js";
export * from "./kitchen.js";
export * from "./state.js";
export * from "./rules.js";

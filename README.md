# 슬라임 레스토랑

네 속성 슬라임을 한 마리씩 움직여 제한된 턴 안에 주문을 완성하는 턴제 식당
운영 게임입니다. Phaser 3와 Next.js로 만들었습니다.

**[브라우저에서 플레이](https://run-the-pass.github.io/NAN2026/)**

## 게임 흐름

재료를 꺼내 설비로 손질·조리하고, 완성한 음식을 접시에 담아 주문대로
제출합니다. 돌아온 더러운 접시는 씻어서 다시 사용해야 합니다.

첫 스테이지는 양배추 주문으로 조작을 익히는 튜토리얼입니다. 이후 스테이지에서
새 슬라임과 화로, 튀김기, 믹서기가 차례로 열립니다. 아르바이트 진행도와 별은
쿠키에 저장되며 마지막 스테이지를 마치면 무한 모드로 이어집니다.

## 조작

| 입력 | 동작 |
| --- | --- |
| 슬라임이나 슬라임 카드 누르기 | 슬라임 한 마리 선택·해제 |
| 색이 깔린 바닥 | 선택한 슬라임 이동. 점의 수가 드는 행동력 |
| 설비 | 옆에 선 슬라임으로 사용. 고른 슬라임이 없으면 설명 보기 |
| 주문표 | 만드는 순서 보기 |
| `Space` 또는 `턴 종료` | 남은 행동력을 버리고 다음 턴 시작 |
| `Z` 또는 `되돌리기` | 마지막 행동 한 번 되돌리기 |
| `Esc` | 설정 |

모든 슬라임이 행동력을 다 쓰면 턴은 자동으로 넘어갑니다.

## 슬라임

| 속성 | 턴당 행동력 | 담당 작업 |
| --- | ---: | --- |
| 물 | 2 | 믹서기 물 공급, 접시 세척 |
| 불 | 2 | 화로 조리, 소각 |
| 번개 | 4 | 튀김기 조리, 믹서기 가동 |
| 땅 | 2 | 도마에서 재료 손질 |

현재 메뉴는 채썬 감자·당근·양배추, 구운 감자·버섯, 튀긴 감자·버섯,
바나나·딸기 스무디와 샐러드입니다.

## 로컬 실행

Node.js 22.13 이상이 필요합니다.

```bash
npm ci
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. macOS에서는
`./play-local.sh`로 개발 서버와 게임 화면을 한 번에 열 수 있습니다.

## 검증

```bash
npm test
npm run typecheck
npm run lint
npm run build
npm run build:pages
node art/build.mjs --check   # 그림의 팔레트, 반투명 픽셀, 지글거리는 칸 검사
```

## 밸런스 QA

```bash
npm run qa                  # 배워 둔 에이전트로 지금 밸런스를 잰다 (10분 남짓)
npm run qa -- --games 60    # 빨리 훑어보기
npm run qa -- --train 40    # 규칙이나 레시피를 바꿨을 때 다시 배우기 (5분 남짓 더)
npm run qa:check            # 목표에서 벗어났거나 다시 재지 않았으면 실패한다
npm run qa:advise           # 목표에 가장 가까운 제한 턴과 별 기준 추천
npm run qa:orders -- 1      # 스테이지 1의 주문 순서를 바꿔 가며 찾기
```

게임 규칙을 그대로 돌리는 강화학습 에이전트가 스테이지마다 실력별로 판을 두고 결과를
`tools/qa/result.json`에 남깁니다. 바라는 난이도는 `tools/qa/targets.json`에 적습니다. 같은 씨앗이면 같은 결과가 나옵니다. 2026년 12월
결과는 `wiki/report-balance-2026-12.html`에 그래프로 정리했습니다.

배치나 레시피 후보를 견줄 때는 PPO로 배운 에이전트 다섯과 위 에이전트에게 같은 후보를 맡깁니다.
게임 데이터는 사본에서만 바꿉니다. 결과는 `wiki/report-ppo-2026-12.html`에 있습니다.

```bash
npm run qa:ppo -- screen tools/qa/ppo/models outputs/screen.json 60   # 후보 132개를 60판씩 훑기
npm run qa:ppo -- rank outputs/screen.json                            # 난이도 순서로 줄 세우기
```

다른 명령은 `tools/qa/ppo/evaluate.ts` 맨 위에 적혀 있습니다.

## 주요 파일

- `app/`: 화면, Phaser 게임, 튜토리얼과 다이얼로그
- `game/`: 렌더링과 분리된 게임 규칙, 맵과 밸런스 데이터
- `art/`: 그림 원본(Aseprite)과 생성 스크립트. `node art/build.mjs`로 `public/`에 내보냄
- `public/`: 게임에서 사용하는 이미지와 음원
- `tools/qa/`: 강화학습 밸런스 QA
- `wiki/`: 확정된 기획, 구현 계획과 작업 기록
- `raw/`: 사용자 제공 원문과 원본 에셋 — 읽기 전용

밸런스와 레시피, 스테이지는 각각 `game/balance.json`,
`game/recipes.json`, `game/stages.json`에서 관리합니다. `npm run balance:edit`로
로컬 편집기를 열 수 있습니다.

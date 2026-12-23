---
type: plan
status: current
updated: 2026-08-25
sources:
  - wiki/project.md
  - game/core.ts
  - game/balance.json
  - game/recipes.json
  - game/stages.json
  - game/map-data.ts
  - app/Game.tsx
  - tests/game.test.ts
  - https://github.com/google/fonts/tree/main/ofl/jua
---

# Unity 모바일 포트 계획

## 전제

현재 게임은 규칙(`game/`)과 화면(`app/`)이 완전히 분리돼 있다. 옮길 것은
`game/core.ts` 하나이고 `app/`은 전부 뷰라 Unity에서 새로 만든다.

| 영역 | 파일 | 줄 | 처리 |
|---|---|---:|---|
| 게임 규칙 | `game/core.ts` | 2099 | C#으로 이식 |
| 밸런스·레시피·스테이지 | `game/*.json` | - | 그대로 복사 |
| 맵 | `game/map-data.ts` | 31 | `map.json`으로 변환 |
| 코어 테스트 | `tests/game.test.ts` | 1593 (67케이스) | Unity Test Framework로 이식 |
| Phaser 렌더링·DOM UI | `app/Game.tsx` | 2752 | 버리고 Unity로 재작성 |
| 튜토리얼·대사 | `app/tutorial.ts`, `dialogue-script.ts` | 442 | 이식 |
| 에셋 | `public/` | 149개 | PNG·MP3 그대로 사용, 슬라임 SVG만 재작업 |

## 확정된 전제

- **저장소를 분리한다.** Unity 프로젝트는
  `~/Desktop/2_충동적인 개발/11_SlimeRestaurant`의 별도 git 저장소다.
  이 저장소는 웹판 제출본으로 동결한다.
- **웹 버전은 공모전 제출본으로 동결한다.** Unity가 새 본선이며 두 코어를
  동기화하는 계층은 만들지 않는다. 데이터는 한 번만 Unity로 옮겼고 그 뒤로는
  Unity 쪽이 원본이다.
- 모바일 **가로 전용**. 세로 대응과 데스크톱 대응은 하지 않는다.
- 게임 규칙·스테이지·레시피는 그대로 옮긴다. 이번 작업에 신규 콘텐츠는 없다.

## 하지 않는 것

- 웹↔Unity 코어 동기화, 공용 데이터 링크
- Addressables, DOTween, UniTask, Zenject, 상태머신·MVVM 프레임워크 — 새 의존성 없음
- 로컬라이제이션(한국어 고정), 세로 모드, 서버 플레이 기록(D1)
- 신규 스테이지·레시피·업그레이드

## 단계

### Phase 0 — 프로젝트 셋업 (설정 복구 2026-08-25)

- `unity/SlimeRestaurant/`, Unity 6000.5.4f1, 2D 템플릿 기본값
- Player Settings: Android + iOS, Landscape Left/Right만 허용
- Graphics: Transparency Sort Mode = Custom Axis `(0,1,0)`
  → `app/Game.tsx`의 y좌표 깊이 정렬 코드가 통째로 필요 없어진다
- `.gitignore`에 Unity 표준 항목 추가
- `public/{food,stations,tiles,ui,text}` → `Assets/Art/`, `public/{sfx,music}` → `Assets/Audio/` 복사

**완료 조건**: 빈 씬이 안드로이드 실기기에서 가로로 실행된다.

**결과**: `Game.unity`를 첫 빌드 씬으로 추가하고 가로 회전 제한과 Custom Axis를
실제 프로젝트 설정에 반영했다. Mac Player 빌드는 통과했지만 Android·iOS 모듈과
실기기가 없어 이 완료 조건의 실기기 검증은 남아 있다.

### Phase 1 — 코어 이식 (완료 2026-08-24)

- `Assets/Scripts/Core/*.cs` — MonoBehaviour 없는 순수 C#. 씬 없이 테스트에서 돌아야 한다.
- `GameState`는 mutable class + `[Serializable]`. 되돌리기(`Z`)는 행동 직전
  상태를 JSON 스냅샷으로 복제한다 (불변 구조 이식보다 코드가 적다).
- JSON 3개 + `map.json`은 `Resources/`에 TextAsset으로 두고 Newtonsoft
  (`com.unity.nuget.newtonsoft-json`, Unity 기본 제공)로 읽는다.
- `checkBalance` / `checkStages` / `validateKitchenMap`은 신뢰 경계 검증이므로
  단순화하지 않고 그대로 옮긴다. 데이터가 규칙에 어긋나면 시작 시 예외.
- 결정론: `advanceSeed`를 그대로 이식한다. `UnityEngine.Random`을 쓰지 않는다.
- `tests/game.test.ts`의 67개 케이스를 EditMode 테스트로 이식한다.
  **이식이 맞았는지 증명하는 유일한 장치라 축약하지 않는다.**

**결과**: 코어 테스트 53개 통과. 웹판 `npm run simulate`와 28스텝 시나리오를
맞춰 최종 seed·슬라임별 행동 수·그릇 ID까지 일치하는 것을 확인했다.

- 테스트는 Unity Test Framework가 아니라 `dotnet`으로 돈다. 코어가 UnityEngine을
  참조하지 않아 에디터 없이 검증할 수 있고, Unity 배치모드 라이선스가 없어도 막히지 않는다.
- 67개 중 뷰 계층(슬라임 아트, 대사, 효과음, 에셋 목록, 쿠키 진행도, 화살표 좌표)과
  CLI 인자 파싱 테스트는 각 Phase로 미뤘다. 서버 플레이 기록(`parseSession`)은 범위 밖이다.
- 레시피의 `count`·`submissionStation`은 읽는 곳이 없어 뺐다.

### Phase 2 — 게임 화면 (구현 완료 2026-08-25)

- `Grid` + `Tilemap` 하나로 바닥·벽을 맵 rows에서 생성
- 설비·슬라임·소지품은 `SpriteRenderer`. 깊이는 Phase 0의 Custom Axis가 처리
- 입력: `Camera.ScreenToWorldPoint` → 타일 좌표 계산. **콜라이더를 쓰지 않는다.**
  탭 한 번으로 슬라임 선택 / 이동 / 설비 상호작용을 모두 처리하고, 판정은
  코어의 `moveOptions`·`interactActor`가 한다
- 슬라임: 몸통 스프라이트 + 눈·입 자식 스프라이트. 깜빡임은 스프라이트 교체,
  방향은 flip X, 숨쉬기·걷기·작업 모션은 Coroutine + `Mathf.Lerp`
- 이동 가능 칸 하이라이트는 반투명 스프라이트 풀 하나

**완료 조건**: 스테이지 1을 탭만으로 처음부터 끝까지 클리어할 수 있다.

**결과**: 빈 씬에서 `GameView` 하나가 맵·설비·슬라임·소지품·이동 하이라이트를
만들고 터치/마우스 좌표를 코어 타일 행동으로 연결한다. Mac Universal Player에서
스테이지 1·슬라임 4마리·설비 24대 초기화를 확인했고, 같은 이동·상호작용 규칙의
회귀 검사는 14턴에 목표 2건을 채우고 마감 때 `Won`이 됐다. 실제 모바일 터치
확인은 Phase 6에서 진행한다.

### Phase 3 — UI (구현 완료 2026-08-25)

- uGUI Canvas(Screen Space Overlay), Canvas Scaler `Scale With Screen Size`
- 기존 목재·종이 패널은 9-slice `Image`로 재현 (`panel-base2.png` 등이 이미 9분할 전제)
- 상단 주문 카드 2장 + 턴 시계, 하단 슬라임 로스터 + 턴 종료, 우측 정보 패널
  — 배치는 웹 모바일 가로 레이아웃을 그대로 따른다
- 터치 타겟 최소 44dp
- 홈 / 모드·스테이지 선택 / 설정 / 정산 화면

**완료 조건**: 실기기 가로에서 모든 화면을 스크롤 없이 읽고 조작할 수 있다.

**결과**: 960×540 기준 uGUI에 홈→모드→스테이지→게임 흐름, 설정·정산 모달,
주문 2장·턴 시계·슬라임 4명·턴 종료·정보 패널을 구현했다. 기존 목재·종이
스프라이트를 9-slice로 사용하고 safe area와 최소 48px 터치 타겟을 적용했으며,
스크롤 컴포넌트 없이 Mac Player에서 모든 화면과 버튼 콜백을 검증했다. 코어 테스트
54/54, Unity 배치 컴파일, Mac Player 빌드를 통과했다. Android·iOS 실기기에서의
가독성·터치·노치·한국어 글꼴 확인은 Phase 6에 남아 있어 엄격한 완료 조건은 미검증이다.

#### Phase 3.1 — 웹 시각 구성 이식 (구현 완료 2026-08-25)

- 웹판 960×540 구성을 기준으로 홈·모드·스테이지·HUD·설정·정산 화면에 기존
  아트와 Jua 글꼴을 적용한다. 모바일 safe area와 48px 터치 타겟은 유지한다.
- uGUI가 직접 표시하지 못하는 SVG는 사용하는 것만 PNG로 파생한다. 원본은 보존하고,
  슬라임·턴 시계처럼 독립된 그림만 알파 경계에 약 4% 동작 여백을 남겨 자른다.
  버튼·패널·종이 프레임의 내부 여백은 9-slice와 터치 영역의 일부이므로 자르지 않는다.
- 콘텐츠 간격은 8px, 패널 안쪽 여백은 12px을 기본값으로 통일한다.
- SVG의 움직임은 새 렌더러나 셰이더 없이 기존 Transform 애니메이션으로 옮긴다.
  이번 단계에는 홈 슬라임 숨쉬기, 가마솥 호흡, 거품 상승만 추가한다.
- 진행 저장·잠금·별 산정·오디오·튜토리얼은 각각 Phase 4~5 범위로 남긴다.

**완료 조건**: Mac Player 960×540에서 웹판과 같은 화면 계층을 알아볼 수 있고,
홈→모드→스테이지→게임→설정→정산 흐름이 스크롤 없이 동작한다. 번들 글꼴의 한글이
빠지지 않고, 파생 아트의 가장자리와 애니메이션이 잘리지 않으며, 코어 54개 검사·Unity
컴파일·Mac Player 빌드가 모두 통과한다. 노치 가로 화면과 실제 터치는 Phase 6에서
최종 판정한다.

**결과**: 홈 SVG 7개, 슬라임 4종과 턴 시계를 uGUI용 PNG로 파생하고 원본은
그대로 보존했다. 독립 그림 6개만 알파 경계에 맞춰 정리했으며 사방 33~39px의
동작 여백과 바깥 픽셀 접촉 0건을 확인했다. 패널·버튼·종이 프레임은 자르지 않고
설정 프레임에 72px 9-slice를 적용했다. Jua 글꼴과 OFL을 앱에 포함했고 현재
C#·JSON에서 쓰는 한글 394자를 전부 포함하는지 검사했다.

홈 레이어, 모드·스테이지 전용 제목과 카드, 음식 주문표, 슬라임 로스터, 턴 시계,
설정·크레딧·정산 프레임을 웹판 구성으로 바꿨다. 맵의 설비·운반 음식·슬라임도
기존 실제 아트를 사용하며, 원본 SVG의 움직임은 기존 슬라임 Transform과 홈의
숨쉬기·거품 상승으로 옮겼다. 셰이더와 새 패키지는 추가하지 않았다.

960×540에서 전체 화면과 콜백을 순서대로 확인했고 빌드된 Mac Player에서도 홈을
실행했다. 코어 54/54, 별도 Unity 컴파일, 씬 무결성, 170.36MB Mac Player 빌드가
오류·경고 없이 통과했다. 노치·실제 모바일 터치 최종 판정은 Phase 6에 남아 있다.

#### Phase 3.2 — 직렬화 씬·해상도 재구성 (구현 완료 2026-08-25)

- 고정 UI와 맵은 Edit Mode에서 보이도록 `FrontEnd.unity`와 `Game.unity`에
  직렬화하고, 게임 데이터 객체인 설비·슬라임만 두 프리팹으로 생성한다.
- 112개 이동 표시 오브젝트는 Highlight Tilemap 하나로 바꾼다.
- 314×225 홈 배경은 색면과 선으로 재구성하고, SVG 파생 런타임 PNG는 약 2배
  해상도로 다시 출력한다. 실제 사용 Sprite는 mipmap 없이 무손실로 임포트한다.

**결과**: `FrontEnd`에는 홈·모드·스테이지·설정·크레딧만, `Game`에는
Camera·2520×1440 맵·Highlight Tilemap·HUD·결과·설정·오류 패널만 남겼다.
런타임 UI·맵 빌더와 Boot·`DontDestroyOnLoad`를 제거했고, `GameUI.cs`는
894줄에서 459줄로 줄었다. Game 씬 진입 뒤에만 StationView 24개와 SlimeView
4개가 생기며, 홈으로 돌아오면 GameView와 동적 객체가 0개다.

SVG 파생 PNG 12개를 약 2배로 다시 출력하고, 실제 사용 Sprite 74개의 mipmap과
압축을 제거했다. 전체 맵은 PPU 180·max texture 4096으로 원본 2520×1440을
그대로 쓴다. 해상도 문제를 가리는 셰이더나 새 패키지는 추가하지 않았다.

홈→모드→스테이지→게임→설정→재도전→홈을 실제 Play로 왕복했고, 코어 54/54,
Unity 컴파일·씬 무결성 검사, 2940×1846 surface의 Mac Player 실행과 296.75MB
빌드가 경고·오류 없이 통과했다. Android·iOS 실기기 검증은 Phase 6에 남아 있다.

#### Phase 3.3 — 모바일 UI·9-slice·설정 경계 보정 (계획 2026-08-25)

- 가로 전용 Canvas는 높이를 기준으로 스케일해 16:9보다 넓은 화면에서도 540 기준
  높이를 유지한다. Safe Area 안에서 상·하단 HUD와 우측 정보 레일을 앵커로
  늘리고, 게임 카메라는 남은 `World Viewport` 영역만 렌더링한다.
- 크기가 변하는 공용 `button.png`에 Sprite border를 지정하고 해당 버튼 Image를
  9-slice로 사용한다. 글자가 박힌 홈 버튼, 모드 카드, 정사각형 스테이지 카드와
  아이콘은 원본 비율을 유지하며 억지로 9-slice하지 않는다.
- FrontEnd와 Game에 복제된 설정 계층은 `SettingsPanel.prefab` 하나로 교체한다.
  설정은 현재 화면과 게임 상태를 보존하는 모달이므로 별도 Scene이나 additive
  로더를 추가하지 않는다.
- 게임 규칙, 설정 기능, 오디오, 신규 UI 프레임워크와 외부 패키지는 추가하지 않는다.

**완료 조건**: 960×540과 대표 모바일 가로 화면에서 Safe Area 안에 HUD·설정·정산이
들어오고, 월드 카메라가 HUD와 겹치거나 빈 틈을 만들지 않는다. 공용 버튼의 모서리가
크기 변화에도 찌그러지지 않고, 두 씬이 동일한 설정 프리팹을 사용한다. 홈→게임→설정
→재도전→홈 흐름, 코어 검사, Unity 컴파일·씬 무결성 검사와 Player 빌드가 통과한다.

### Phase 4 — 진행 저장·오디오

- 별 진행도: 쿠키 → `PlayerPrefs`
- `AudioSource` 2개(음악·효과음) + 볼륨 `PlayerPrefs`. 오디오 매니저 만들지 않음

**완료 조건**: 앱을 껐다 켜도 별과 음량이 유지된다.

### Phase 5 — 튜토리얼·대사

- `app/tutorial.ts`(단계 판정) + `dialogue-script.ts` 이식
- 화살표는 uGUI `Image` + 앵커. `tutorial-arrow-layout.ts`의 좌표 값을 옮긴다

**완료 조건**: 튜토리얼 스테이지 0을 안내대로 끝까지 진행할 수 있다.

### Phase 6 — 빌드·검증

- Android APK, iOS 시뮬레이터 빌드
- 실기기 터치·성능 확인

**완료 조건**: 두 플랫폼 빌드가 나오고 스테이지 0~3 + 무한 모드가 실기기에서 돈다.

## 리스크

1. **코어 이식 정확도** — 2099줄 상태 전이. 방어선은 67개 테스트뿐이라
   Phase 1을 먼저·완전히 끝내고 화면을 시작한다.
2. **SVG 파생 아트** — uGUI가 현재 SVG `VectorImage`를 직접 표시하지 못해 사용하는
   원본만 PNG로 파생했다. SVG를 고치면 `Assets/Art/runtime/`도 다시 만들고 4% 동작
   여백과 바깥 픽셀 접촉을 재검사해야 한다.
3. **음원 라이선스** — `wiki/project.md`의 미해결 항목. 웹 제출과 달리 앱
   배포는 조건이 더 빡빡하므로 Phase 6 전에 정리해야 한다.
4. **모바일 빌드 모듈이 없다** — Unity Personal 라이선스와 Mac Standalone 모듈은
   정상 동작한다. Android·iOS 모듈과 실기기가 없어 Phase 0 실기기 완료 조건과
   Phase 6 모바일 빌드는 아직 검증할 수 없다.
5. **IL2CPP 리플렉션** — 되돌리기(Z)가 상태를 JSON으로 통째 복제한다.
   빌드 때 잘려 나가면 `link.xml`이 필요할 수 있다.

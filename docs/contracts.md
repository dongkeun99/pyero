# 기계적 계약

이 문서는 콘텐츠와 UI가 Codex 소유 엔진·빌드에 연결될 때 지켜야 할 M0 계약의 초판이다. 사용자 문구나 시각 디자인이 아니라 기계적으로 검증 가능한 경계를 정의한다.

## HTML 템플릿

Claude 소유 `index.html`은 다음 세 토큰을 각각 한 번 이상 포함해야 한다.

- `{{PYERO_SCRIPT}}`: 고정 엔트리에서 생성된 해시 JavaScript의 상대 URL로 치환된다. `<script type="module" src="{{PYERO_SCRIPT}}"></script>`처럼 사용한다.
- `{{PYERO_STYLES}}`: `styles/**/*.css`를 경로순으로 결합한 해시 CSS의 상대 URL로 치환된다. `<link rel="stylesheet" href="{{PYERO_STYLES}}">`처럼 사용한다.
- `{{PYERO_BUILD_ID}}`: 화면과 오류 로그에 표시할 빌드 식별자로 치환된다. `<meta name="pyero-build" content="{{PYERO_BUILD_ID}}">`처럼 사용한다. 빌드는 `PYERO_BUILD_ID` 환경변수를 사용하며, 로컬에서 변수가 없을 때만 `dev`를 주입한다. 값은 HTML 속성에 안전한 1~128자의 영문자·숫자·`. _ : + -`로 제한한다. CI는 git을 다시 조회하지 않고 워크플로가 알고 있는 전체 커밋 SHA와 콘텐츠 버전을 `<sha>+content-<version>` 형식으로 넘긴다. 현재 초기 콘텐츠 버전은 `m0-bootstrap`이다. Artifact 빌드도 동일 커밋·동일 콘텐츠라면 같은 값을 넘겨야 한다.

빌드는 템플릿 원본을 수정하지 않고 `dist/index.html`만 생성한다. 필수 토큰이 없거나 고정 엔트리가 없으면 안내와 함께 실패하며, `{{PYERO_*}}` 형태의 미치환 토큰이 남아도 산출물을 쓰기 전에 실패한다. 생성되는 모든 내부 URL은 `./` 또는 파일 기준 상대경로이며 저장소 서브경로 `/pyero/`에서도 동작해야 한다.

## 파일 수집과 복사

- `public/**`는 디렉터리 구조와 바이트를 그대로 `dist/` 루트에 복사한다. `public/index.html`과 `public/assets/**`는 빌드 예약 경로이므로 존재하면 복사 전에 명확히 실패한다. 이 두 경로는 템플릿 산출물과 해시 JS/CSS 전용이다.
- `src/**/*.ts`는 경로를 열거하지 않고 glob 범위 전체를 ESM으로 컴파일한다.
- 브라우저 고정 엔트리는 오직 `src/ui/main.ts`다. 엔트리를 늘리려면 먼저 이 계약을 교차검토로 변경한다.
- `styles/**/*.css`는 사전 처리 없이 경로의 대소문자를 보존해 결합한다. CSS 안의 `url(...)`은 원본 CSS 파일별 기준이 아니라 최종 `dist/assets/` CSS 기준 상대경로여야 한다.
- JavaScript와 CSS 파일명에는 결정론적 SHA-256 축약 해시가 포함된다. `index.html`은 이 불변 파일명을 참조한다.

## 콘텐츠 선언형 제약

- `src/content/**`는 데이터 선언만 내보낸다. 임의 콜백, 시간·난수 접근, DOM 접근, 상태 직접 변경 코드를 넣지 않는다.
- 콘텐츠는 core가 공개한 타입과 effect primitive만 조합한다. 새 primitive가 필요하면 core 계약과 결정론 테스트가 먼저 추가되어야 한다.
- 사용자 표시 문자열은 데이터로 취급하며 `innerHTML`로 삽입하지 않는다.
- 식별자는 표시 문구와 분리된 안정적인 영문 ID를 사용한다. 파일명과 import 경로는 대소문자를 정확히 일치시킨다.

## M0 선언 단위와 수치

`src/core/types.ts`의 Card, Enemy, Relic, Encounter와 `src/core/map.ts`의 Campaign을 type-only import한다. 일반 JSON 값과 배열 리터럴을 사용한다. 각 정의 배열 내 id와 한 조우 내 슬롯 id는 각각 유일하다. 슬롯에는 player, self, all을 쓰지 않는다. 정의 ID와 인스턴스 ID를 구별한다. 한국어 이름·설명은 정의 ID로 연결한 별도 표시 데이터다. 문구나 연출 값을 효과 안에 넣지 않는다. 플레이에 영향을 주는 선언 변경은 contentVersion을 올린다.

정수는 JS 안전 정수 범위다. HP 최대치·가중치·임계·상한은 양수, 효과량·비용·드로우 수·에너지는 0 이상이다. 백분율은 정수 0~100, 보스 전환은 1~100이다. 중간 계산도 안전 범위 안에 둔다. 방벽·과열에는 게임상의 상한이 없다. 예시의 수치는 조정 가능하다. 엔진은 소형 시험 설정도 받으므로 출시 수량은 콘텐츠 테스트가 별도로 검사한다.

### 상태와 방벽

부여는 생존자에게 즉시 합산한다. cap 초과분은 버린다. 0은 삭제하고 해시에서도 부재와 같다. 감소 시점의 전체 중첩에 같은 phase의 신규분도 포함한다. 이미 지난 감소 단계를 다시 실행하지 않는다.

| 키 | 대상 | 중첩 의미 · 상한 | 발동 및 감소 |
|---|---|---|---|
| leak 누출 | 양쪽 | 남은 턴이자 피해량 · cap(99) | 플레이어 종료 ②에 전원 한 번, 현재 수치 피해 직후 생존자만 −1. 사망하면 수치 보존 |
| overheat 과열 | 플레이어 | 누적 · 무제한 | 플레이어 종료 ⑤ 한 번, threshold(6) 이상이면 전량 피해 후 생존 시 제거. 자연 감소 없음 |
| power 출력 | 양쪽 | 효과 누적 · cap | 일반 공격에 중첩당 +1, 전투 내 영구 |
| weak 약화 | 양쪽 | 지속 턴 · cap | 공격자 양수면 ×3/4 한 번, 소유자 종료 −1 |
| vulnerable 취약 | 양쪽 | 지속 턴 · cap | 대상 양수면 ×3/2 한 번, 소유자 종료 −1 |

barrier는 플레이어와 각 적이 전투마다 0으로 시작하는 별도 필드다. 획득량은 누적되며 턴 시작과 종료에 잔량을 유지한다. **방벽이 줄어드는 유일한 경로는 일반 공격(사망 폭발 포함)의 피해 흡수**다. 일반 공격은 기본값에 출력을 더하고 약화와 취약을 곱한 후 **한 번만** 내린다. 방벽에서 min(잔량, 보정 후 피해)만큼 빼고 잔여분으로 HP를 0까지 차감한다. trace의 damage는 흡수 전 정수, absorbed는 흡수량이다. 누출·과열은 세 보정과 방벽을 모두 무시한다.

사망 폭발은 죽은 발생원의 남은 누출을 기본값으로 쓰는 일반 공격이다. REQ-53에 따라 폭발을 포함한 모든 공격은 **각 피해 해결 시점**에 발생원의 출력·약화와 대상의 취약·방벽 잔량을 읽는다. 등록 시 값을 고정하지 않는다. ②에서 만료된 취약은 ③의 폭발에 적용되지 않으며, 앞선 유물 효과가 새로 부여한 취약은 다음 폭발부터 적용된다.

### Effect와 대상

```ts
type Target = "self" | "chosen" | "all" | "player"
type Effect =
  | { kind: "attack" | "barrier", target: Target, amount: number }
  | { kind: "status", target: Target, status: Status, amount: number }
  | { kind: "draw", amount: number }
  | { kind: "heal", target: "self", amount: number }
  | { kind: "cleanse", target: "self" }
```

단일 전투 Battle은 양의 안전 정수 playerHp와 maxHp를 요구한다. playerHp > maxHp는 거부한다. 캠페인은 현재 HP로 전투를 시작하고 고정 상한은 항상 Campaign.maxHp를 사용한다.

아래 두 효과는 카드의 기본·강화 배열에서만 허용한다. 적·유물과 self 외 대상은 거부한다. 각 효과는 FIFO 한 작업이다. 생존 확인 후 effect:resolve에 effect(종류), source(카드 인스턴스 ID), target="player"를 남긴다. 플레이어 사망으로 폐기된 작업에는 이 행도 없다.

| 종류 | 검증과 해결 순서 | trace |
|---|---|---|
| heal | amount는 0 이상 안전 정수. actual = min(amount, maxHp − hp)를 먼저 계산한 후 hp에 더한다 | effect:resolve에 요청량 amount를 포함한다. 이어 heal에 before, actual, after를 기록한다. 만피도 actual=0으로 기록한다 |
| cleanse | 공통 수량 검사 전에 분기한다. amount 필드가 있으면 0도 거부한다. removableStatuses 순서대로 leak → overheat → weak → vulnerable 중 있는 키만 삭제한다. retainedStatuses의 power와 방벽은 유지한다. 감소 단계를 실행하지 않으며 후속 부여는 정상 처리한다 | effect:resolve에 amount가 없다. 삭제마다 status:remove에 actor="player", status, before, after=0을 기록한다. 비어 있으면 resolve로 끝난다 |

- attack은 일반 공격, barrier는 방벽 획득, status는 양의 방향 합산, draw는 플레이어가 amount장 뽑기다. 복합 행동은 effects 배열로 표현한다. 임의 콜백·지연·재추첨·카드 복제·탐색·비용 변경은 없다.
- self는 발생원(카드·유물은 플레이어), player는 플레이어다. chosen은 target이 chosen인 카드에 한해 입력으로 지정한 생존 적이다. all은 해결 시 생존 적 전원에게 배치순 적용한다. 적 행동에는 self와 player만 쓰며 draw는 금지한다. 과열은 플레이어에게만 부여한다.
- 카드 target은 입력 방식이다. self와 all은 명령 target에 같은 문자열을 넣고 chosen이면 슬롯 ID를 넣는다. 복합 카드의 개별 효과에는 별도로 대상을 지정한다. draw에는 대상이 없다.

### 선언 예시

```ts
const card: Card = {
  id: "pulse", cost: 2, target: "chosen",
  effects: [{ kind: "attack", target: "chosen", amount: 6 }],
  upgraded: [{ kind: "attack", target: "chosen", amount: 9 }]
}
const guard: Card = {
  id: "guard", cost: 0, target: "self", exhaust: true,
  effects: [{ kind: "barrier", target: "self", amount: 5 }],
  upgraded: [{ kind: "barrier", target: "self", amount: 8 }, { kind: "draw", amount: 1 }]
}
const colony: Enemy = {
  id: "colony", hp: 12, death: "leak_burst",
  pattern: { mode: "cycle", actions: [
    { id: "strike", effects: [{ kind: "attack", target: "player", amount: 3 }] },
    { id: "brace", effects: [{ kind: "barrier", target: "self", amount: 2 }] }
  ] },
  second: { percent: 50, pattern: { mode: "weighted", actions: [
    { id: "hot", weight: 2, effects: [{ kind: "status", target: "player", status: "overheat", amount: 1 }] },
    { id: "blow", weight: 1, effects: [{ kind: "attack", target: "player", amount: 5 }] }
  ] } }
}
const circuit: Relic = { id: "circuit", triggers: [
  { on: "death", effects: [{ kind: "draw", amount: 1 }] }
] }
const core: Relic = { id: "core", triggers: [
  { on: "player_turn_end", effects: [{ kind: "status", target: "self", status: "overheat", amount: 1 }] }
] }
const shield: Relic = { id: "shield", triggers: [
  { on: "death", effects: [{ kind: "barrier", target: "self", amount: 2 }] }
] }
const placement: Encounter = [{ id: "z", enemy: "colony" }, { id: "a", enemy: "colony" }]
// 축소 예시. 실제 M0는 카드 18종, 적 4종, 유물 3종, 일반 보상 후보 3장이다.
const example: Campaign = {
  contentVersion: "example-v1", rules: { energy: 3, draw: 5, cap: 99, threshold: 6 },
  cards: [card, guard], enemies: [colony], relics: [circuit, core, shield],
  maxHp: 30, startingDeck: ["pulse","pulse","pulse","pulse","pulse","guard","guard","guard","guard","guard"],
  startingRelic: "circuit", relicPool: ["core","shield"],
  rewardPool: ["pulse","guard"], rewardCount: 2, healPercent: 30,
  map: [
    { node: "N1", placement }, { node: "N2", placement },
    { node: "N3", choices: ["reward","rest"] }, { node: "N4", placement },
    { node: "N5", choices: ["rest","reward"] }, { node: "N6", placement }
  ]
}
```

- upgraded는 강화 후 효과 **전체 배열**이다. cost와 target, exhaust(기본 false)는 공통이다. 비용 확인 후 한 번 지불하고 hand → resolving으로 옮긴다. 파생 효과까지 끝나면 discard 또는 exhaust로 보낸다. 패배로 폐기할 때도 해결 중인 카드는 정리한다.
- 조우는 1~3개 슬롯이다. 같은 정의의 적도 독립 상태를 가진다. 사망해도 배열을 재정렬하지 않는다. death와 second는 생략 가능하다. actions는 비어 있을 수 없고 intent ID는 패턴 내 유일하다. 전투 시작과 적 종료 ②에서 생존 슬롯마다 배치순으로 intent 스트림을 정확히 1회 소비한다. intent:set.draws는 이 스트림의 누적 횟수다. HP 비율이 percent 이하가 된 다음 선택 시 second로 한 번 전환하고 cursor와 intentBag을 초기화한다. 전환 전에 예고한 intent.effects는 그대로 실행한다.

| Pattern.mode | 선택 규칙 |
| --- | --- |
| cycle | 첫 항목부터 선언순으로 순환한다. 난수 값은 버린다. |
| weighted | 양의 정수 weight(기본 1)의 합에 난수를 곱해 내리고 선언순 누적 구간을 고른다. 연속 선택이 가능하다. |
| shuffle | weight를 생략한다. 슬롯별 intentBag이 비면 actions의 0 기반 인덱스를 선언순으로 채운다. floor(난수 × 남은 수) 위치를 선택하고 그 자리를 마지막 원소로 채운 뒤 끝을 제거한다. 한 바퀴에 각 행동이 한 번씩 나오며 바퀴 경계에서는 같은 행동이 이어질 수 있다. |

위 예제의 첫 패턴에서 `mode: "cycle"`을 `mode: "shuffle"`로 바꾸면 된다. second.pattern에도 같은 규칙이 적용된다.

- 유물 triggers의 on은 적 개별 사망 death 또는 플레이어 종료 player_turn_end다. 시험의 드로우 후 피해는 선언 대상에서 제외한다. 카드의 지속 트리거 슬롯은 M0에 없다.

## 완전순서와 종료

한 명령에 FIFO 하나를 쓴다. 행동의 효과 배열을 선언순으로 먼저 등록한다. 전체 대상 하나는 한 작업이다. 발생한 사망마다 즉시 확정하고 누출 감소 생략을 표시한 뒤 본인 폭발 → 유물 획득순 → 각 triggers 및 effects 배열순으로 꼬리에 붙인다. 기존 대기분이 모두 먼저다. 사망한 대상·죽은 발생원의 일반 행동은 취소한다. 본인 폭발만 사망 후 한 번 허용한다. HP 0인 플레이어는 모든 단계에서 즉시 패배하고 대기 목록을 폐기한다. 이후 단계 트리거는 등록하지 않는다. 승리보다 패배가 우선이다.

동시 대기 64개, 명령 전체 최대 256회 dequeue다. 소진 단계 사이에도 예산을 공유한다. 재귀 drain이나 상한 초과는 운영·시험 모두 effect loop 오류로 중단하며 미완료 명령은 반영하지 않는다.

1. 전투 시작에 덱 전부를 shuffle로 한 번 섞고 첫 intent를 정한다. 플레이어 턴 시작마다 새로고침 잔여 횟수를 3으로, 에너지를 rules.energy로 재설정, rules.draw장 추가 순이다. 첫 턴도 같고 손패 제한은 없다. 배열 앞이 맨 위다. draw를 먼저 소진하고 부족할 때만 discard 전체를 최대 한 번 섞는다. 둘 다 비면 종료한다. resolving과 exhaust는 섞지 않는다.
2. 플레이어 행동은 카드별 파생 큐 소진·카드 정리 직후 승리 검사한다. end_turn은 바로 player_turn_end에 진입한다.
3. 플레이어 종료 ① 손패 순서대로 전부 버림 → ② 플레이어, 적 배치순 누출 및 사망 확정·등록 후 플레이어 약화, 취약 감소 → ③ 등록된 큐 전부 해결 → ④ 생존 플레이어 유물 종료 트리거 등록·소진 → ⑤ 과열 → ⑥ 판정 후 exit. 전멸해도 ⑥까지 진행한다. 종료 중 뽑은 손패는 다음 턴까지 남는다.
4. 계속이면 적 턴 시작 단계를 거쳐 적 행동으로 넘어간다. 적 행동은 생존자 배치순으로 한 명씩 완결하고 매번 파생 큐 소진 후 판정한다. 적 종료 ① 생존 적별 약화, 취약 감소 → ② 다음 intent → ③ 판정 후 exit. 누출과 과열은 처리하지 않는다.
5. 승리 시 판정 → exit → combat:end, 패배 시 즉시 combat:end다. 다음 턴으로 가면 증가 전에 종료 턴 해시를 남긴다. 같은 end_turn 명령의 뒤쪽은 다음 턴 번호로 기록된다.

## 런·UI 경계

`createRun(campaign)`은 map.ts에서 가져온다. UI는 snapshot()의 분리된 읽기 전용 Snapshot과 고정 선언만 참조하고 dispatch(command)로만 조작한다. 시작 전 snapshot은 undefined다. 성공 true, 잘못된 입력·단계·중복 id·해결 중 재진입·잔액 부족은 false이며 상태·RNG·로그가 유지된다. 모든 입력은 비어 있지 않은 고유 문자열 id와 type을 가진다. record()는 적용된 정규 입력만 반환한다. 연출·시간·자동 사건은 명령에 넣지 않는다.

| type | 추가 필드와 가능 시점 |
|---|---|
| run_start | `startCommand(campaign, seed, id)` 사용. uint32 seed, 시작 덱 순서의 deck=[{id:"c01",card:"pulse",upgraded:false},…], relics=[시작 유물 ID]. 선언과 일치해야 한다 |
| map_select | map에서 다음 node("N1"~"N6")만. N3·N5에만 choice="rest" 또는 "reward" 필수 |
| play_card | battle의 player_action에서 card=손패 인스턴스 ID, target=슬롯 ID 또는 self/all |
| hand_refresh | battle의 player_action에서 battle.handRefreshRemaining > 0일 때 턴당 최대 3회. 추가 필드 없음 |
| end_turn | 같은 행동 단계, 추가 필드 없음 |
| reward_reroll | reward에서 rewardRerollUsed=false이고 기존 후보 제외 후 rewardCount개 이상일 때만. 추가 필드 없음 |
| reward_pick / reward_skip | 일반 승리 후 reward. pick에만 card=후보 정의 ID |
| relic_pick / relic_skip | 분기 reward 선택 후 relic. pick에만 relic=후보 정의 ID |
| rest_choose | rest에서 action="heal" 또는 action="upgrade"와 card=미강화 인스턴스 ID |

```ts
const game = createRun(example)
game.dispatch(startCommand(example, 11, "start"))
game.dispatch({ type: "map_select", id: "go", node: "N1" })
game.dispatch({ type: "end_turn", id: "end1" })
```

### 새로고침과 기록

- 전투 초기화와 매 player_turn_start에 handRefreshRemaining을 src/core/types.ts의 handRefreshLimit(3)으로 설정한다. UI는 run.snapshot()?.battle?.handRefreshRemaining에서 남은 횟수(0~3)를 읽는다. 0이면 상태·RNG·로그·명령 ID 소비 없이 거절한다. 현재 턴 command:accepted 한 행 뒤 손패 순서로 전부 discard 뒤에 붙이고 같은 장수를 뽑는다. draw가 부족하면 남은 draw 소진 직후 방금 버린 카드까지 포함해 discard 전체를 shuffle stream으로 한 번 섞는다. 같은 카드가 돌아올 수 있다. zone:move와 필요한 zone:shuffle 뒤 잔여 횟수를 1 줄이고 hand:refresh에 discarded, drawn, shuffled(섞음 1, 그 외 0)를 남긴다. 한 장도 섞으면 1이다. 빈 손패도 0장 교환으로 사용한다. 전력·턴·phase·intent는 유지한다.
- reward_reroll은 run_start에서만 false로 초기화하는 rewardRerollUsed를 쓴다. rewardPool 선언순에서 options를 제외한다. 부족하면 소비 없이 거절한다. 최초 추첨과 같이 매번 floor(next(reward) × 남은 수) 위치를 꺼내고 정확히 rewardCount회 추출한 순서로 options를 교체한다. 사용 표시를 true로 바꾸고 화면은 유지한다. 턴 0 command:accepted 뒤 reward:reroll에 options(JSON 배열 문자열), draws(reward 누적 소비량)를 남긴다. screen 행은 없다.
- 손패 새로고침 잔여 횟수와 보상 사용 표시는 각각 전투·런 해시에 포함된다. 보상은 현재 확정 런 로그당 한 번이며 다음 보상에서도 유지된다. D-10 구역 안에서 명령을 제거하고 로그를 재생하면 사용권과 RNG가 함께 복원된다. 재실행 결과도 같다. 맵에서 선택한 길은 되돌리지 않는다. 별도 차감이나 저장 필드 없이 commands로 복원한다.

### 상태와 저장

- Snapshot은 screen(map/battle/reward/relic/rest/victory/defeat), index(0 기반 현재 또는 진입할 슬롯), hp, deck, relics, rewardRerollUsed, options(후보 ID 배열), streams, battle(null 또는 BattleState)을 준다. 최대 HP와 분기 표시는 선언의 maxHp, map[index]에서 읽는다. 승패 화면은 입력이 닫힌다.
- BattleState는 turn(1부터), phase, result(continue/victory/defeat), handRefreshRemaining, hp, energy, barrier, statuses(양수만 있는 상태 사전), deck, relics, streams, zones(draw/hand/discard/resolving/exhaust별 인스턴스 ID 배열), enemies를 준다. 각 적은 id, enemy(정의 ID), hp, barrier, statuses, intent(선택한 선언), cursor, intentBag(미선택 인덱스 배열), second를 가진다. 전투 중 입력 가능한 안정 단계는 player_action뿐이다.
- N1·N2·N4 승리 시 rewardPool에서 rewardCount개를 reward stream으로 순차 비복원 추출한다. 선택하면 다음 c번호로 미강화 카드 한 장을 추가한다. N6 승리는 즉시 런 승리다. N3·N5는 각각 독립 선택이다. 유물 후보는 relicPool 순서에서 보유분을 제외하고 난수를 쓰지 않는다. 휴식은 최대 HP × healPercent / 100 올림만큼 최대치까지 회복하거나 한 장을 1회 강화한다. HP·덱과 강화·유물 순서·stream은 유지하고 전투 상태는 매번 새로 만든다. 소모 카드도 돌아온다.
- save.ts의 save(campaign, storage, game, savedAt)와 load(campaign, storage)는 map, battle(player_action), reward, relic, rest에서 마지막으로 확정된 명령까지 저장·복원한다. 시작 전과 victory·defeat는 이어서 입력할 수 없어 save가 저장소 접근 전에 Error("Run is not resumable")를 던진다. 같은 지점으로 끝나는 로그는 load가 damaged로 거부한다.
- dispatch는 동기적으로 효과를 모두 해결한 뒤 상태를 확정한다. 처리 중 재진입한 save는 직전 확정 상태를 본다. 새 수를 포함하려면 dispatch가 true를 반환한 뒤 저장한다. UI의 대상 지정 대기 등 명령 전 선택은 기록되지 않는다. 짧은 로그로 되돌린 런도 저장할 수 있으며, 다시 저장하기 전까지 저장소에는 이전 로그가 남는다.
- 저장 키는 pyero:save:v1, 백업은 뒤에 :backup을 붙인다. gameId=pyero, schemaVersion=1, engineVersion, savedAt(외부 문자열), payload(contentVersion, rngVersion, commands, deck, finalHash), checksum(나머지 필드의 canonical 지문)이다. 로그 재실행으로 전체 상태를 복원하고 덱과 해시를 대조한다. engineVersion=m0-2b-v4에서 턴별 새로고침과 shuffle 패턴을 도입했다. intent 스트림을 추가해 rngVersion은 mulberry32-fnv32-v3이다. 이전 엔진 v1~v3 저장본은 version_mismatch로 거부한다.
- engineVersion이 달라지면 이전 엔진으로 저장한 판은 이어할 수 없다. 불러오기는 version_mismatch로 거부하며 원본과 백업은 그대로 둔다.
- load는 저장 키가 없으면 undefined를 반환한다. 읽기는 기본 키와 백업을 변경하지 않는다. save.ts에서 내보내는 SaveError의 code로 원인을 구분한다. 미지원 스키마는 본문 해석 전에 version_mismatch로 거부한다. 스키마 1에서는 봉투와 checksum을 확인한 뒤 engineVersion, contentVersion, rngVersion 불일치를 version_mismatch로 보고한다. JSON·형식·checksum·로그 재실행·체크포인트 오류는 damaged다. 저장소 접근 예외는 그대로 전달한다.
- save는 새 봉투를 복원 검증한 뒤 기본 키가 있으면 읽을 수 없는 값까지 원문 그대로 pyero:save:v1:backup에 복사하고 기본 키를 쓴다. 백업 쓰기가 실패하면 기본 키는 유지된다. 백업은 한 세대만 유지하므로 다음 저장 때 교체된다.
- tests/_fixtures/save-v1.json은 영구 동결한다. 스키마 전환 시 구버전 로더와 변환 검증이 필요하다. 방벽 유지 규칙은 engineVersion=m0-2b-v2부터 적용한다. 스키마는 그대로이며 m0-2b-v1 로그는 새 규칙으로 재해석하지 않는다.

## 재현과 golden 변경 절차

- 런당 한 번 `십진 seed:stream명`의 ASCII 바이트를 FNV-1a 32로 파생한다. map과 combat은 예약, intent·reward·shuffle은 각각 위 소비 지점에서만 Mulberry32를 전진시킨다. 카드 Fisher–Yates는 끝에서 앞으로, n장에 max(0,n−1)회 소비한다. streams에 state와 누적 draws를 기록한다. 시작점 해시는 주기 분리를 보장하지 않는다.
- record()의 engineVersion, rngVersion, contentVersion, commands, streams, trace, turns, finalHash를 모두 비교한다. 객체 키 정렬·배열순 유지 JSON의 UTF-8 FNV-1a 64 지문을 쓴다. UI·시각·로그는 상태에서 제외한다. 런은 전투 상태를 해당 전투 해시로 치환한다. 턴 번호는 전투별로 재시작하고 전투 밖 입력은 0이다. 최초 trace 차이는 턴과 0 기반 인덱스 또는 레코드 끝으로, 상태 단독 차이는 턴별 비교와 최종 해시로 진단한다.
- 단일 전투는 replay(battle, victory), 전체 런은 replayRun(campaign, expected), 합성은 interaction(key).record로 검사한다. 합성 seed=1, turn=1에서 end_turn 하나를 입력하고 다음 적 시작 진입, 승리 exit 또는 즉시 패배까지 관찰한다. 합성의 trace에는 승리 exit 뒤 알림을 포함하지 않는다.
- 갱신 전 기존 파일의 해시와 최초 차이를 남긴다. 변경한 요구와 버전, 수치 손계산, 추가·삭제·수정한 행별 이유를 먼저 확인한다. 독립 입력으로 후보를 메모리에 생성하고 기존 trace·턴별 해시·stream·명령을 대조한 후에만 작성자가 의도한 파일에 반영한다. 테스트·CI는 기대 파일을 읽기만 하며 자동 갱신하지 않는다.
- 각 기대 trace 한 행 변조 → 해당 테스트 종료 1과 최초 턴·인덱스 확인 → finally에서 바이트 복원 및 SHA-256 대조 → 전체 테스트와 npm run replay:golden 재실행 순이다. FIFO 변경은 V-7 재귀 반례까지 검증한다. **golden 갱신은 R-4 교차검토 대상이며 변경 사유 없는 갱신은 반려한다.**

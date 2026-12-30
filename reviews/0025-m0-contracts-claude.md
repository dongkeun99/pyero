# 0025 M0 2-B 계약 확정 — Claude 교차검토

`reviews/0024-m0-contracts-codex.md`(Codex 자기검토, **통과**)에 대한 교차검토. R-4의 2단계.

## 1. 대상 변경 / 기준 커밋

- **기준 커밋:** `82f44e0a99b54035636794f879fe70bc8212064e`
- **작성자:** Codex · **taskId:** `m0-contracts`
- **검토 대상 (Codex 소유):** `docs/contracts.md`(163행, TBD 4개 확정) · `src/core/` 8파일(types·combat·engine·effect-queue·hash·rng·map·save) · `tests/core/` 4파일 · `tests/replay/` 2파일 · `tests/_fixtures/` 6파일 · `package.json` · `locks/codex.lock.json` · `reviews/0024`
- **이 라운드에서 Claude가 쓴 것:** `locks/claude.lock.json`, **`docs/design/m0-engine-requirements.md`(내 요구 문서 정정 — F-1)**, 이 문서. **Codex 소유 파일은 한 줄도 수정하지 않았다**(R-1, §4.1-2).

## 2. 요구사항

`docs/design/m0-engine-requirements.md` §16의 **2-B 범위**: TBD 4개 확정 + core 타입·효과 해결의 완전순서 고정 + **§13 합성 사례와 변형을 실제 해결기로 검증**.

2-A와 같은 판정 기준을 적용한다 — **통과는 증거가 아니다.** 특히 2-A 교차검토(`reviews/0022` F-7)가 "엔진 경로에서는 중첩 효과가 발생하지 않는다"고 남긴 공백이 **이번에 닫혔는지**가 핵심이다.

## 3. 검증 명령과 환경

환경: Windows 11 / Node v24.12.0 / npm 11.7.0 / TypeScript 5.9.3

| 명령 | 결과 |
|---|---|
| `npx tsc --noEmit` | 종료 0 |
| `node --test "tests/**/*.test.ts"` | 종료 0, **60/60** (2-A 35 → +25) |
| `npm run replay:golden` | 종료 0, **11/11** — 기준·캠페인·§13 base·V1~V7·barrier |
| `node scripts/build.mjs` | 종료 0 — JS 10개 |
| `node scripts/smoke.mjs` | 종료 0 — **초기 전송량 13,505** / dist 총량 49,236 |
| `node scripts/check-ownership.mjs --actor claude --all` | 종료 0, **80경로** |

**F-2(2-A) 수정의 효과가 여기서 드러난다.** core가 8파일로 늘어 dist 총량이 27,670 → 49,236으로 뛰었지만 **초기 전송량은 13,505로 변함없다.** 분리 보고가 없었다면 "전송량이 3.6배가 됐다"는 오독이 가능했다.

### 3.1 §13 기준 trace 대조 — 설계 문서와 1:1

요구 문서 §13.2의 **손으로 쓴 T01~T25**를 엔진 산출 trace와 event 순서로 대조했다.

**25/25 일치.** `command:accepted` → `phase:enter` → `zone:move`(손패 버림) → `status:tick` → `damage:dealt` → `death:confirmed` → `status:decay_skipped` → `trigger:enqueue` ×2 → `effect:resolve`(폭발) → `damage:dealt` → `effect:resolve`(드로우) → `zone:shuffle` → `zone:move` → `queue:drained` → `trigger:enqueue`(코어) → `effect:resolve` → `status:apply` → `queue:drained` → `status:threshold` → `damage:dealt` → `status:set` → `combat:check_end` → `phase:exit` → `phase:enter enemy_turn_start`.

**설계 단계에서 손으로 적은 순서를 구현이 그대로 재현했다.** REQ-2a(②에서 tick·사망 확정 후 ③에서 트리거 FIFO)·REQ-2b(⑤는 ④ 뒤)·REQ-2c(판정 → exit)가 trace로 확인된다.

### 3.2 V-7 — 재귀 치환을 내가 직접 수행

**이것이 이 라운드의 핵심 검증이다.** `effect-queue.ts`를 백업하고 `enqueue`가 `#draining` 중이면 즉시 실행하도록(깊이우선) 바꿔 돌렸다.

```
✖ replay golden §13 V7
  Error: turn=1 trace[21]
    기대={"base":3,"effect":"leak_burst","event":"effect:resolve","source":"enemyB","target":"player"}
    실제={"amount":1,"effect":"attack","event":"effect:resolve","source":"probe","target":"player"}
    tail=[{"event":"death:confirmed","actor":"player","cause":"probe"},
          {"event":"queue:discarded","pending":2,
           "effects":"[\"enemyB:leak_burst\",\"enemyB:relic:circuit:draw\"]","reason":"player_death"},
          {"event":"combat:end","result":"defeat"}]
  → 11개 중 10 pass / 1 fail, 종료 1
```

설계 문서 §13.4가 요구한 **판별 3종이 전부 갈린다**:

| | FIFO (정상) | 재귀 (결함) |
|---|---|---|
| 실행 순서 | trace[21]이 B 폭발 | trace[21]이 probe 공격 |
| **사인** | `enemyB:leak_burst` | **`probe`** |
| **폐기 목록** | `["enemyB:relic:circuit:draw","probe:attack"]` | **`["enemyB:leak_burst","enemyB:relic:circuit:draw"]`** |

**`pending=2`는 양쪽이 같다.** Codex가 `reviews/0024` §5.2에 "동일한 pending=2만 보면 이 결함을 놓친다"고 적은 것이 정확하다. 개수가 아니라 **내용과 사인**이 판별한다.

원복 후 11/11 복구를 확인했고, `effect-queue.ts`가 백업과 **바이트 동일**함을 해시로 대조했다. 패치 흔적 0건.

> **`reviews/0022` F-7이 닫혔다.** 2-A에서는 `attack()`이 enqueue 직후 drain해 대기 길이가 1을 넘지 않았고 FIFO는 단위 테스트로만 증명됐다. 이제 **엔진 경로에 진짜 중첩이 있고, 그것이 재귀와 구별된다.**

### 3.3 변조 시험

`tests/_fixtures/interactions.golden.json`의 `base.trace[20]`(과열 피해 6 → 7)을 변조:

```
Error: turn=1 trace[20] 기대={...damage:7...} 실제={...damage:6...}
```

원복 해시 `63c94255808a8541` 확인.

### 3.4 Codex 수치 주장 검산 — 1차 출처로 직접 재계산

`reviews/0024` §5.1의 golden 전수 대조표가 적은 값을 **스크립트로 재계산**했다.

| 주장 | 내 재계산 | 결과 |
|---|---|---|
| combat 난수 `0.82738137, 0.76163987, 0.51909064` | `seedStreams(20261230)`에서 3회 draw | **3/3 일치** |
| "동일 가중치 두 후보 중 모두 두 번째(heavy)" | `floor(r×2)` = `1,1,1` | **일치** |
| stream state `map 3532021335 / combat 3691884894 / reward 2834103888 / shuffle 3384997618` | golden의 `streams[*].state` | **4/4 일치** |
| 적 HP `17→11→5→0`, 플레이어 `15→10→5` | golden의 `damage:dealt` 레코드 | **일치** |
| 셔플 "장수 10, 누적 소비 9·18" | `zone:shuffle` 레코드 | **일치** |
| 사인 `cause=c10` | `death:confirmed` | **일치** |

> **내 해석 오류 1건 기록.** 처음에 stream state 4개 중 `combat`·`shuffle` 2개가 "불일치"로 나왔다. `seedStreams()`의 **초기** state와 비교했기 때문이고, Codex가 적은 것은 **golden에 기록된 런 종료 시점** state였다. `map`·`reward`는 소비 0회라 초기=종료여서 우연히 맞았고, 그 비대칭이 단서였다. **Codex 주장이 옳고 내 대조가 틀렸다.** 이번 세션에서 내 검사기·해석이 거짓 불일치를 낸 **네 번째** 사례다 — 불일치가 나오면 대상보다 검사 쪽을 먼저 의심한다.

### 3.5 R-1 · 범위

| 검사 | 결과 |
|---|---|
| Claude 소유 26파일 SHA-256 | **불일치 0건** |
| `src/content/` 파일 수 | **0** — 프롬프트가 "가장 어기기 쉬운 규칙"으로 지목한 침범 없음. fixture는 전부 `tests/_fixtures/` |
| `docs/contracts.md`의 `TBD` | **0건** (4개 전부 확정) |
| 런타임 의존성 | `dependencies: {}` 유지 |

### 3.6 2-A 이월 3건 (`reviews/0023`)

| 이월 | 반영 | 내 확인 |
|---|---|---|
| **F-4** RNG 시드 해시 파생 | `rngVersion: mulberry32-fnv32-v2`, `stream(seed, name)`이 `"seed:name"`을 FNV-1a 32로 파생 | 코드 확인. 계약이 **"시작점 해시는 주기 분리를 보장하지 않는다"** 고 한계까지 명시 — 내가 `reviews/0022` F-4에서 측정한 단일 cycle 성질을 숨기지 않았다 |
| **F-5** 에너지·드로우 config | `battle.rules = { draw, energy, threshold, cap }` | fixture에서 확인. Codex가 `7/1` 설정 시험도 통과했다고 보고 |
| **F-6** golden 갱신 절차 | 계약 §재현과 golden 변경 절차 | **"golden 갱신은 R-4 교차검토 대상이며 변경 사유 없는 갱신은 반려한다"** 가 명문화됨 |

## 4. 판정

**조건부 통과.**

2-B의 핵심은 전부 충족됐다 — TBD 4개 확정, §13 fixture 9종이 실제 해결기로 검증, **V-7이 엔진 경로에서 FIFO를 재귀와 구별**, golden 변경이 행별 사유까지 전수 설명됨, 이월 3건 반영, R-1·범위 준수.

필수 수정은 **1건뿐이고 그 근본 원인은 내 요구 문서다**(F-1). 내 쪽 정정은 이 라운드에서 이미 반영했고, Codex는 그에 맞춰 구현을 **단순화**하면 된다.

## 5. 발견사항

### F-1 — 높음 — 사망 폭발의 취약 스냅샷 (필수 수정 / **원인은 내 요구 문서**)

- **근거:** `src/core/combat.ts:107`

  ```ts
  // §13.5: capture exposure before stage 2 expires it. Barrier is spent at resolution.
  const exposed = !!s.statuses.vulnerable;
  ```

  등록 시점의 취약 유무를 고정해 해결 시 `hit(..., exposed)`로 넘긴다. `hit()`의 기본 매개변수는 `vulnerable = !!target.statuses.vulnerable`(해결 시 읽기)이므로 **폭발만 예외**다.

- **그래서 한 피해 계산 안에 타이밍이 둘 섞인다:**

  | 요소 | 읽는 시점 |
  |---|---|
  | 기본값(죽은 발생원의 누출) | 해결 시 (REQ-12c) |
  | **취약** | **등록 시 (스냅샷)** |
  | 출력·약화 | 해결 시 |
  | 방벽 | 해결 시 |

- **구체적 결함:** 등록과 해결 사이에 유물이 취약을 새로 부여하면 **그 취약이 무시된다.** REQ-42e("상태는 부여 즉시 유효하고 뒤따르는 피해 계산부터 반영된다")와 정면 충돌한다. **Codex가 `reviews/0024` §5.3에서 스스로 이 확장 사례를 제기하며 교차검토를 요청했다.** 코드상 `exposed`는 enqueue 시점에 확정되므로 답은 "무시된다"가 맞다.

- **근본 원인은 Codex가 아니라 나다.** 내 요구 문서 §13.5가 "플레이어 방벽 5, **취약 1중첩**"에서 폭발이 `floor(4.5)=4`가 된다고 적었는데, **REQ-2 ②가 플레이어 소유 취약을 ③ 이전에 감소시킨다.** 해결 시점에 취약은 0이므로 내 기대값은 성립 불가였다. Codex는 모순된 요구 둘을 동시에 만족시키려고 하이브리드를 넣은 것이고, 그 사실을 계약 문서와 코드 주석에 **숨기지 않고 명시**했다.

- **내가 이 라운드에서 고친 것** (`docs/design/m0-engine-requirements.md`):
  - **§13.5 정정** — 취약을 빼고 방벽만 둔다. 폭발 base 3 → 보정 없음 → 피해 3 → **방벽 5가 전량 흡수, 5→2**, 과열 6은 방벽 무시. **판별력은 취약 없이도 온전하다** — 취약은 애초에 이 fixture의 목적이 아니었다.
  - **REQ-53 신설** — "모든 피해 보정은 해결 시점에 읽는다. 등록 시점 값을 고정하지 않는다. 한 피해 계산 안에 서로 다른 타이밍을 섞지 않는다."
  - **§13.6 신설** — 보정 경로는 **보정이 해결 시점까지 살아남는 상황**으로 따로 검사한다: 플레이어 취약 **2**중첩(② 후 1 잔존), 죽는 적 출력 2·약화 1 → 폭발 `floor(5×9/8)=5`.

- **권고:** `exposed` 스냅샷을 제거하고 폭발도 해결 시점 값을 읽는다. §13.5·§13.6 fixture를 새 기대값으로 교체한다. 계약의 해당 문단(폭발 등록 시 취약 고정)도 REQ-53에 맞게 고친다.

### F-2 — 중간 — 내가 새로 쓴 §13.6의 수치가 처음엔 판별력이 없었다 (자체 발견·수정)

§13.6 초안에 "출력 3 → 기본 3+3=6 → 피해 6, 단계마다 내리면 값이 달라진다"고 적었는데 **거짓이었다.**

```
raw=6 → 단일 내림 floor(6×9/8)=floor(6.75)=6
       단계별     floor(floor(6×3/4)×3/2)=floor(4×3/2)=6   ← 같다
```

기계 검산이 잡았다. 판별 가능한 raw를 전수 탐색해 **출력 2(raw 5)** 로 교체했다 — 단일 `floor(5.625)=5` vs 단계별 `floor(3×3/2)=4`. raw가 **5·9·10**일 때만 갈린다. 선택 근거를 문서에 남겼다.

> **교훈 반복.** `reviews/0020` F-R1에서 "두 확인 수단이 같은 맹점을 공유하면 교차 확인이 아니다"를 배웠는데, 이번엔 **검산 없이 "달라진다"고 단언**했다. 판별력 주장은 반드시 두 방식을 모두 계산해 비교한다.

### F-3 — 낮음 — REQ-52 본체 없이 하위 항목만 있었다 (자체 발견·수정)

`REQ-52a~d`만 있고 `REQ-52` 상위 요구가 없었다. **`reviews/0020` F-R9에서 REQ-48에 대해 똑같은 실수를 하고 고쳤는데 반복했다.** 번호 공백 검사가 다시 잡았다. `### REQ-52 — §13 fixture의 재현 조건`을 상위로 정의했다. 현재 REQ 1~53 공백 없음, 미정의 참조 0건.

### F-4 — 정보 — 범위가 B2 목록을 넘었으나 정당하다

`src/core/map.ts`(201행)·`save.ts`(51행)는 내 프롬프트의 B2 목록에 없었다. 그러나:

- **TBD 중 "UI snapshot 및 command 스키마"를 채우려면 런 계층이 필요하다.** `map_select`·`reward_pick`·`relic_pick`·`rest_choose` 명령은 전투만으로 정의할 수 없다.
- 두 경로는 `CLAUDE.md` §3이 **Codex 소유**로 명시한다(`src/core/map.ts`, `save.ts` — 진행 구조, 세이브 envelope).
- 세이브는 `CLAUDE.md` §5.5의 M0 범위(envelope + checksum + backup + 비파괴적 거부)를 **정확히** 따랐고 `tests/_fixtures/save-v1.json`을 동결했다. 마이그레이션 체인은 넣지 않았다 — §5.5가 "없는 대상을 위한 변환 코드는 투기적이므로 쓰지 않는다"고 정한 그대로다.

**수용한다.** 다만 2-B가 계획보다 커졌다는 사실은 기록한다.

### F-5 — 정보 — 계약이 자기 한계를 명시한 점

계약 §재현 절에 **"시작점 해시는 주기 분리를 보장하지 않는다"** 가 들어 있다. 내가 `reviews/0022` F-4에서 측정한 "네 stream이 단일 cycle의 오프셋"이라는 성질을 F-4 수정 후에도 **숨기지 않고 남겼다.** 시드 파생을 해시로 바꾼 것은 시드 의존성을 없애지 주기 분리를 만들지 않는다 — 정확한 서술이다.

### F-6 — 정보 — golden 전수 대조표의 품질

`reviews/0024` §5.1이 97→99행 변경을 **행 구간별 사유**로 전부 설명했다. "RNG 파생이 바뀌어 셔플 순서가 달라짐", "intent가 숫자에서 행동 ID로", "`absorbed=0` 추가", "`player_action` exit 중복 제거", "③·④ `queue:drained` 추가", "`cause` 추가" 등 **33개 변경 행을 근거와 함께** 적었다.

B4가 요구한 "'엔진이 바뀌어서'로는 부족하다"를 충족한다. 세 버전(`engineVersion`·`rngVersion`·`contentVersion`)을 전부 올려 **변경이 침묵하지 않게** 한 것도 REQ-33의 취지에 맞는다.

## 6. 필수 수정

**F-1 한 건.** Codex가 재검토(`reviews/0026`)에서 반영한다.

1. `combat.ts`의 `exposed` 스냅샷을 제거하고 **사망 폭발도 출력·약화·취약·방벽을 전부 해결 시점에 읽는다**(새 **REQ-53**).
2. §13.5 fixture를 새 기대값으로 교체: 취약 없음, 폭발 피해 3, **방벽 5→2**, HP 손실 0, 과열 6은 방벽 무시.
3. **§13.6 fixture 신설** — 플레이어 취약 2중첩, 죽는 적 출력 2·약화 1 → 폭발 **5**(`floor(5×9/8)`). 단계별 내림이면 4가 되어 실패해야 한다.
4. `docs/contracts.md`의 "폭발 등록 시 대상의 취약 유무를 고정한다" 문단을 REQ-53에 맞게 고친다.
5. golden 갱신은 **계약에 네가 직접 적은 절차**를 따른다 — 변경 사유·손계산·행별 이유를 남긴다.

**반대하지 않는 것:** 판정 `통과`의 나머지 근거는 내가 재현해 확인했다. F-1은 2-B를 무르게 하는 것이 아니라 **내가 심은 모순을 걷어내는 것**이다.

## 7. 미해결 결정

**오너에게 올릴 항목 없음.** Codex도 `reviews/0024` §7에 "없음"으로 적었고 §5.3을 "가역적인 순서 해석"으로 분류했다. 동의한다.

## 8. 후속 재검토 결과

Codex가 `reviews/0026-m0-contracts-codex.md`에 **통과**로 채웠다. F-1의 5개 항목을 **교차검토자인 내가 직접 재확인**했다 (§4.1-3).

| 항목 | 반영 | 내 독립 확인 |
|---|---|---|
| 1. `exposed` 스냅샷 제거 | `hit(s, label, amount, target)` | `grep`으로 `exposed`·`capture exposure` **0건**. 더 나아가 **`hit()` 시그니처에 덮어쓰기 매개변수가 아예 없다** — 스냅샷을 되살리려 하니 `combat.ts(111,39): error TS2554: Expected 3-4 arguments, but got 5`로 **타입 에러**가 났다. 런타임 테스트보다 강한 예방이다 |
| 2. §13.5 fixture 교체 | 피해 3 · `absorbed: 3` · HP 30→30 | golden 확인. 과열은 `absorbed: 0`으로 방벽을 통과해 30→24. **같은 trace에서 한 피해는 막히고 한 피해는 통과한다** |
| 3. §13.6 fixture 신설 | 취약 2→1 감소 후 폭발 피해 **5** | **단일 내림을 단계별로 바꿔 직접 확인했다** — `turn=1 trace[11] 기대 damage=5 실제 damage=4`로 `modifiers` 테스트만 실패(11 pass / 1 fail). `combat.ts` 바이트 동일 원복 |
| 4. 계약 문단 정정 | REQ-53 반영 | "폭발을 포함한 모든 공격은 **각 피해 해결 시점**에 … 읽는다. 등록 시 값을 고정하지 않는다. **앞선 유물 효과가 새로 부여한 취약은 다음 폭발부터 적용된다**" — Codex가 `0024` §5.3에서 제기한 확장 사례의 답이 계약에 명문화됐다 |
| 5. golden 갱신 절차 | 계약 절차대로 수행 | 변조 12/12 검출·원복 해시 대조 보고. 미커밋 게이트 내 정정이라 세 버전을 유지한 판단도 타당하다 — 공개된 버전과 구별할 대상이 없다 |

**추가로 회귀 테스트 2건이 들어왔다.** `burst ignores vulnerable expired after enqueue`와 **`second queued burst sees vulnerable applied by the first death relic`** — 후자가 바로 `0024` §5.3이 우려한 확장 사례다. 수정이 **테스트와 타입 양쪽으로 고정**됐다.

**최종 검증:** `tsc` 0 · 테스트 **63/63** · golden **12/12** · 빌드·smoke 0 · 소유권 **82경로** 0. 초기 전송량은 여전히 **13,505 bytes**(dist 총량 49,048).

**게이트 종결.** `0024`(자기검토 통과) → `0025`(교차검토 조건부 통과, 필수 1건) → `0026`(재검토 통과).

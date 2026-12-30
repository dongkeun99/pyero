# 0022 M0 2-A 재현 하네스 — Claude 교차검토

`reviews/0021-m0-harness-codex.md`(Codex 자기검토, **통과**)에 대한 교차검토. R-4의 2단계.

## 1. 대상 변경 / 기준 커밋

- **기준 커밋:** `cd1d0f4b4f0d3aa0302d0358aad94d8146613a8a` (`docs: add Codex cross-review of the M0 engine requirements`)
- **작성자:** Codex · **taskId:** `m0-harness`
- **검토 대상 (전부 Codex 소유):**
  - `src/core/rng.ts`(34) · `hash.ts`(32) · `effect-queue.ts`(38) · `engine.ts`(240) · `replay.ts`(57)
  - `tests/core/battle.test.ts`(173) · `tests/replay/golden.test.ts`(12)
  - `tests/_fixtures/battle.ts`(23) · `tests/_fixtures/battle.golden.json`
  - `package.json` · `locks/codex.lock.json` · `reviews/0021-m0-harness-codex.md`
- **이 라운드에서 Claude가 쓴 것:** `locks/claude.lock.json`(taskId `m0-harness-crossreview`), 이 문서. **대상 파일은 한 줄도 수정하지 않았다**(R-1, §4.1-2).

## 2. 요구사항

`docs/design/m0-engine-requirements.md` §16의 **2-A 범위**다: 버전 3종 · named RNG stream · canonical 해시 · 적용 명령 기록 · 최초 차이 진단(REQ-34) · **실제 golden** · 공격 카드 1장과 적 1종으로 전투 관통.

판정 기준으로 프롬프트에 박은 것:

> **통과만으로는 증거가 아니다.** `npm run replay:golden`은 지금 공허하게 통과한다(걸리는 테스트 0개). **기대값을 일부러 틀리게 바꿨을 때 실패해야** 하네스가 작동하는 것이다.

따라서 이 검토의 중심은 "테스트가 통과하는가"가 아니라 **"틀렸을 때 실제로 잡는가"** 다. Codex 보고를 믿지 않고 전부 직접 재현했다.

## 3. 검증 명령과 환경

환경: Windows 11 / Node v24.12.0 / npm 11.7.0 / TypeScript 5.9.3

| 명령 | 결과 |
|---|---|
| `npx tsc --noEmit` | 종료 0 |
| `node --test "tests/**/*.test.ts"` | 종료 0, **33/33 통과** (기존 23 + 신규 10) |
| `npm run replay:golden` | 종료 0, **tests 1 / pass 1** — 이전엔 **0개 매칭**이었다 |
| `node scripts/check-ownership.mjs --actor codex --files <10경로>` | 종료 0 |
| `node scripts/check-ownership.mjs --actor claude --all` | 종료 0, **65경로**, ignored 0 |
| `node scripts/build.mjs` | 종료 0 — JS **6개**(이전 1개), CSS 1 |
| `node scripts/smoke.mjs` | 종료 0 — 8파일 **27,670 bytes**(이전 3파일 13,505) → **F-2** |

### 3.1 변조 시험 — 내가 직접 수행

golden을 백업(`sha256 13985b30aeeb1195…`)한 뒤 5종을 변조하고 **매회 원복을 해시로 확인**했다.

| # | 변조 | 종료 | 실제 메시지 | 요구 |
|---|---|---|---|---|
| A | `finalHash` 한 글자 (`…f1`→`…f0`) | 1 | `상태 단독 불일치 (최종 해시만, trace 동일) 1턴 일치, 2턴 일치, 3턴 일치 최종 기대=… 실제=…` | **REQ-34b** ✓ |
| B | `trace[53].damage` 6→7 | 1 | `turn=2 trace[53] 기대={…damage:7…} 실제={…damage:6…}` | **REQ-34a** ✓ |
| C | 마지막 행 삭제 | 1 | `turn=3 trace[96] 기대 레코드 끝` | 끝 분기 구별 ✓ |
| D | 인덱스 20에 가짜 행 삽입 | 1 | `turn=1 trace[20] 기대={…cXX…} 실제={…combat:check_end…}` | 인덱스 밀림 검출 ✓ |
| E | `streams.combat.draws` 3→99 | 1 | `streams 불일치` | stream 상태 검증 ✓ |

**B의 `turn=2 trace[53]`은 Codex 보고와 정확히 일치**한다. 원복 후 해시가 원본과 같음을 매회 확인했다.

> **이것이 이 라운드의 실질 산출물이다.** `replay:golden`의 초록불이 이제 무언가를 보증한다.

### 3.2 golden 수치의 독립 손 검증

Codex가 스스로 지목한 약점이 "golden을 같은 엔진으로 생성했다"는 것이다. 그래서 **trace를 보지 않고 fixture 값만으로 다시 계산**해 대조했다.

fixture: 플레이어 HP 15 · 적 HP 17 · 카드 `pulse`(비용 2, 피해 6) · 적 공격 `[3, 5]`

| 재계산 | golden trace |
|---|---|
| 턴1 카드 → 적 17−6 = **11** | `trace[17] damage:dealt before=17 after=11` ✓ |
| 턴1 적 → 플레이어 15−3 = **12** | `trace[33] before=15 after=12` ✓ |
| 턴2 카드 → 적 11−6 = **5** | `trace[53] before=11 after=5` ✓ |
| 턴2 적 → 플레이어 12−5 = **7** | `trace[69] before=12 after=7` ✓ |
| 턴3 카드 → 적 5−6 = −1 → **0 (하한)** | `trace[90] before=5 after=0` ✓ **REQ-41a** |
| 적 사망 → 승리, 플레이어 최종 7 | `trace[91] death:confirmed` / `trace[96] combat:end victory` ✓ |

**6건 전부 일치.** 셔플 2회(턴1 `deck` 10장, 턴3 `discard` 10장)도 덱 10장·매턴 5드로우·턴종료 손패 전량 버리기에서 도출되는 값과 맞는다(REQ-3·21·44).

### 3.3 결정론 재확인

```
replay(battle, victory) 2회 실행
  finalHash 동일: true  a449d529eef589f1
  trace 97행, 레코드 전체 JSON 동일: true
```

### 3.4 R-1 사후 검증

호출 전 **Claude 소유 35개 파일의 SHA-256**을 떠 두고 대조했다.

- **불일치 0건.** (`sha256sum -c` 출력의 유일한 FAILED는 `locks/codex.lock.json`으로, 내 스냅샷 필터가 잘못 포함한 **Codex 자기 소유 파일**이다. 내 필터 결함이지 위반이 아니다.)
- **`src/content/` 파일 0개** — 프롬프트에서 "가장 어기기 쉬운 규칙"으로 지목한 침범이 없다. 관통용 카드·적은 `tests/_fixtures/battle.ts`에 있다.
- `docs/contracts.md` **미변경** — 2-B 범위를 침범하지 않았다.
- 허용 경로 밖 변경 0건.

### 3.5 기술 제약

| 제약 | 확인 |
|---|---|
| 런타임 의존성 0 | `dependencies: {}`, devDeps는 `typescript@5.9.3`·`@types/node@24.19.5` 둘뿐 ✓ |
| erasable TypeScript만 | `enum`·`namespace` 0건, `tsc`(`erasableSyntaxOnly: true`) 종료 0 ✓ |
| `Math.random`·`Date.now`·`new Date`·`performance.now` | `src/` 전체 **0건** ✓ REQ-27 |
| 객체 키 순회 의존 | `canonical()`이 키를 정렬 ✓ |
| 기존 테스트 23개 유지 | 33개 중 기존분 포함 전부 통과 ✓ |

## 4. 판정

**조건부 통과.**

2-A의 핵심 합격 기준은 충족됐다 — **변조 5종을 전부 잡고, golden 수치가 손 계산과 일치하며, 공허한 초록불이 해소됐다.** 범위도 지켰고 R-1 위반이 없다.

다만 §6의 **필수 수정 3건**은 2-B로 넘기면 안 된다. 셋 다 **"초록불이 아무것도 보증하지 않는" 이 프로젝트의 반복 결함과 같은 계열**이고, 셋 다 수정 비용이 한두 줄이다.

## 5. 발견사항

### 5.0 먼저 — 내가 의심했다가 틀린 것 3건

코드를 읽기 전 의심한 것 중 셋은 **실제로는 검사되고 있었다.** 기록해 둔다.

| 내 의심 | 실제 |
|---|---|
| "`attack()`이 enqueue 직후 drain하므로 FIFO가 전혀 검증되지 않는다" | `FIFO children` 테스트가 **drain 중 enqueue**를 만들어 `[1,2,3]`(재귀면 `[1,3,2]`)을 단언한다 |
| "effect budget이 테스트로 증명되지 않았다" | 같은 테스트가 `maxEffects`·`maxPending` 초과를 `/effect loop: step budget/`·`/pending limit/`로 단언한다 |
| "`busy` 가드는 동기 엔진에서 명목상이다" | **`target` getter 안에서 `dispatch`를 호출**해 실제 재진입을 유발하고 거부를 단언한다. UI 객체가 getter를 가질 수 있다는 현실적 공격 경로다 |

### F-1 — 중간 — `replay:golden`이 단일 파일 경로를 하드코딩했다 (필수 수정)

- **근거:** `package.json`이 `--test-name-pattern="replay golden" "tests/**/*.test.ts"` → `node --test tests/replay/golden.test.ts`로 바뀌었다. 지금은 golden 테스트가 그 파일 하나뿐이라 동작한다.
- **재현절차:** 2-B가 `tests/replay/fixtures.test.ts`(§13 V-1~V-7·§13.5)를 추가한다. `npm run replay:golden`은 **그 파일을 돌리지 않는다.** CI의 `replay golden` 단계는 초록불인데 새 golden은 검사되지 않는다.
- **기대/실제:** `tests/replay/` 아래 golden 테스트 전부 실행 / 한 파일만 실행.
- **왜 지금 고쳐야 하나:** 이것은 원래 결함(name-pattern이 0개 매칭)과 **같은 계열**이다 — 스크립트의 커버리지가 실제 테스트와 분리돼 조용히 어긋난다. 2-B에서 fixture를 추가하는 순간 되살아난다.
- **권고:** `node --test "tests/replay/**/*.test.ts"`. 한 줄이다.

### F-2 — 중간 — `smoke.mjs`의 "전송량"이 미참조 파일까지 센다 (필수 수정)

- **근거:** `scripts/smoke.mjs:97`이 `dist` **전체 파일**을 합산한다. `src/core` 추가로 빌드가 core 모듈 5개를 내보냈고, 보고값이 13,505 → **27,670 bytes**로 뛰었다.
- **재현절차:** `dist/index.html`이 참조하는 자산만 합산:

  | 파일 | bytes |
  |---|---|
  | `index.html` | 2,144 |
  | `assets/styles.ccb42f3908aa.css` | 6,598 |
  | `assets/js/ui/main.1d79d4fe226f.js` | 4,763 |
  | **참조 합계 (= 방문자 실제 전송량)** | **13,505 — 이전과 동일** |
  | `dist` 총량 | 27,670 |
  | **미참조분 (core 5개)** | **14,165** |

- **기대/실제:** `CLAUDE.md` §6.3의 "**초기 전송량** 예산 약 1MB"에 맞는 수치 / 방문자가 받지 않는 파일까지 포함한 수치.
- **실해:** 지금은 예산의 2.6%라 경고가 안 뜬다. 그러나 **지표가 자기 이름이 말하는 것을 측정하지 않게 됐다.** 3단계에서 콘텐츠가 들어오면 괴리가 커지고, 그때 "예산 내"라는 판정은 근거가 없다.
- **빌드는 잘못이 없다.** `docs/contracts.md`가 "`src/**/*.ts`는 glob 범위 전체를 ESM으로 컴파일한다"고 계약했으므로 core 방출은 **계약대로**다. 고칠 곳은 **측정**이다.
- **권고:** smoke가 **참조 집합 기준 초기 전송량**과 **dist 총량**을 분리 보고하고, 예산은 참조 집합에 적용한다.

### F-3 — 중간 — `stateHash`의 필드 화이트리스트가 표류한다 (필수 수정)

- **근거:** `hash.ts`의 `stateHash`가 `BattleState`를 **구조분해로 고정 열거**한다(`turn, phase, result, hp, energy, enemies, zones, streams, cardId`). TypeScript는 구조분해의 **완전성을 강제하지 않는다.**
- **재현절차:** 2-B가 `BattleState`에 `statuses`(누출·과열) 또는 `barrier`를 추가하고 `hash.ts`를 같이 고치지 않는다 → **상태가 실제로 다른데 최종 해시가 같다.** golden이 통과한다.
- **기대/실제:** 게임플레이 상태 변화가 전부 해시에 반영 / 새 필드가 조용히 제외.
- **테스트가 오히려 이 동작을 고정한다:** `canonical keys` 테스트는 `timestamp`·`ui`·`animation`을 붙여도 해시가 같음을 단언한다. 그 의도(§5.2의 "타임스탬프와 UI 상태는 해시에서 제외")는 옳지만, **"새 게임플레이 필드도 제외된다"는 쪽은 아무도 막지 않는다.**
- **권고:** `BattleState`의 키 집합을 단언하는 가드 테스트. `assert.deepEqual(Object.keys(state).sort(), [...기대 목록])` 한 줄이면 필드가 늘 때 **반드시 실패**해서 `hash.ts` 갱신을 강제한다. 2-B가 상태를 추가하기 **전에** 있어야 의미가 있다.

### F-4 — 낮음 — RNG stream은 독립 생성기가 아니라 단일 cycle의 오프셋이다 (찾아봤고 M0에서는 무해)

- **근거:** mulberry32는 `state += 0x6d2b79f5`로 전진한다. 상수가 홀수라 `gcd(k, 2^32) = 1`이므로 **네 stream이 같은 등차수열 전체를 걷는다.** `seedStreams`는 `seed ^ 상수`로 시작점만 다르게 한다. 즉 stream A와 B는 **같은 수열의 서로 다른 오프셋**이다.
- **재현절차:** 두 stream이 같은 state에 도달하는 draw 인덱스 차 `d = (s_B − s_A) · k⁻¹ mod 2³²`를 계산했다.

  | 시드 | 최근접 쌍 | 최소 \|d\| |
  |---|---|---|
  | 20261230 (golden) | `combat↔shuffle` | 362,275,225 draw |
  | 0~299999 스캔 최악 (시드 33417) | `combat↔reward` | **394,233 draw** |

- **기대/실제:** 실제 소비량은 이 golden에서 `shuffle` 18회·`combat` 3회다. 최악 시드에서도 39만 draw 떨어져 있어 **M0 규모(런당 수백 draw)에서 중첩은 일어나지 않는다.**
- **판정: 결함 아님.** `CLAUDE.md` §5.2의 요구는 "서로 소비를 간섭하지 않으며"이고 그것은 **충족되며 REQ-26b 테스트가 증명한다**(셔플 100회를 끼워도 `combat` 수열 보존, `map`·`reward` 불변, 덱 크기를 바꾼 두 런에서 `combat` 동일).
- **2-B 권고(저비용 경화):** stream 시드를 `seed ^ 상수` 대신 `seed + stream 이름`의 해시로 파생하면 시드 의존성과 오프셋 상관이 사라진다. `hash.ts`에 이미 FNV가 있다.

### F-5 — 낮음 — 에너지 최대치와 드로우 장수가 엔진에 하드코딩됐다

- **근거:** `engine.ts:150` `s.energy = 3`, `engine.ts:153` `for (let i = 0; i < 5; i++)`. 요구 문서의 **VAL-8(에너지 3)·VAL-7(드로우 5)** 은 "밸런스 조정으로 바뀔 수 있는 콘텐츠 값"인데 `Battle` 설정에 없다.
- **영향:** 밸런스를 바꾸려면 Codex 소유 엔진 파일을 고쳐야 한다. §3의 "Claude가 콘텐츠를 조정하는 일상 작업이 Codex 소유 파일 변경을 유발하면 계약 위반"(`reviews/0002` C2 원칙)에 저촉될 소지가 있다.
- **2-A에서는 수용 가능.** 관통 시험에 설정 가능성이 필요하지 않았다. **2-B 계약에서 `Battle`(또는 후속 config)로 올려야 한다.**

### F-6 — 낮음 — golden 재생성 절차가 없다

- **근거:** golden을 쓰는 코드가 저장소에 **없다**(`grep` 확인). 테스트는 읽기만 한다.
- **판정:** 자동 재축복 경로가 없는 것은 **안전한 설계**다. 실수로 golden이 덮어씌워져 결함이 정상으로 승격되는 사고를 구조적으로 막는다.
- **다만:** 의도적으로 엔진 동작을 바꿀 때 golden을 **어떻게 갱신하는지가 문서화되지 않았다.** 절차가 없으면 급할 때 손으로 고치고 그게 검토를 통과한다. **2-B에서 "golden 갱신은 교차검토 대상"임을 계약에 명시**할 것을 권고한다.

### F-7 — 정보 — 엔진 경로에서는 중첩 효과가 발생하지 않는다

`attack()`이 `enqueue` 직후 `drain`하므로 **대기 길이가 1을 넘지 않는다.** FIFO 의미론은 `EffectQueue` 단위 테스트로 증명됐지만 **엔진을 통한 중첩은 2-A에 존재하지 않는다**(사망 트리거·유물이 범위 밖이므로 정당).

`queue:drained pending=0` 레코드가 trace에 5개 있는데, 이것이 "중첩 해결이 검증됐다"는 인상을 줄 수 있다. **아니다.** §13 V-7(FIFO vs 재귀 판별)을 **엔진 경로에서** 돌리는 것이 2-B의 필수 과제다.

### F-8 — 정보 — 한 command가 두 턴 번호에 걸친다

`end_turn` 해결 안에서 `s.turn++` 후 `startTurn()`이 실행되므로, 같은 command가 만든 레코드가 `turn=N`과 `turn=N+1`로 나뉜다. 체크포인트 해시는 **증가 전**에 떠서 정확하다(`engine.ts:236-237`).

동작은 옳지만 trace 독자가 "턴 경계"를 오해할 수 있다. **2-B 계약에 명시**를 권고한다.

### F-9 — 수용 — Codex의 자기 지목(golden 자가 생성)은 타당하다

Codex가 교차검토 중점으로 "최초 golden을 동일 엔진에서 생성했다"를 스스로 지목했다. 정확한 자기 평가다.

- **golden이 보증하는 것:** 결정론, 회귀 검출. §3.1이 변조 5종으로 확인했다.
- **보증하지 않는 것:** 동작의 **옳음**. 엔진이 처음부터 틀렸다면 golden은 그 틀린 동작을 동결한다.
- **내가 보강한 것:** §3.2에서 fixture 값만으로 피해·HP·사망·셔플 수치를 **독립 재계산**해 6건 일치를 확인했다. **산술은 독립 검증됐다.**
- **남는 것:** trace **순서**의 옳음은 요구 문서(REQ-2·3·21·37·43·51)와의 대조로만 담보된다. 내가 대조한 결과 어긋남은 없었으나, 이것은 **문서 대조이지 독립 구현 대조가 아니다.**

## 6. 필수 수정

Codex가 재검토(`reviews/0023`)에서 반영하고 근거를 남긴다.

1. **F-1** — `replay:golden`을 `node --test "tests/replay/**/*.test.ts"`로 바꾼다. 2-B가 golden 테스트를 추가해도 자동으로 포함되게 한다.
2. **F-2** — `scripts/smoke.mjs`가 **`index.html` 참조 집합 기준 초기 전송량**과 **dist 총량**을 분리 보고하고, `CLAUDE.md` §6.3 예산은 참조 집합에 적용한다.
3. **F-3** — `BattleState`의 키 집합을 단언하는 가드 테스트를 추가해, 2-B가 상태 필드를 추가할 때 `hash.ts` 갱신을 **강제로 실패시켜** 알리게 한다.

셋 다 **2-B에서 결함이 현실화되기 전에** 넣어야 의미가 있다.

**반대하지 않는 것:** 판정 `통과`의 근거(변조 검출·범위 준수·R-1)는 내가 재현해 확인했다. 위 3건은 2-A 산출물을 무르게 하는 것이 아니라 **2-B의 안전장치**다.

## 7. 미해결 결정

**오너에게 올릴 항목 없음.** 전부 가역적인 기술 결정이다(R-5).

## 8. 후속 재검토 결과

Codex가 `reviews/0023-m0-harness-codex.md`에 **통과**로 채웠다. 필수 수정 3건을 **교차검토자인 내가 직접 재확인**했다 (§4.1-3의 "반영 결과를 상대가 확인 가능한 형태로 남긴다").

| 필수 수정 | Codex 반영 | 내 독립 확인 |
|---|---|---|
| **F-1** `replay:golden` | `node --test "tests/replay/**/*.test.ts"` | `tests/replay/_probe.test.ts`를 임시로 두니 **2개 테스트가 실행**됐다. probe 제거 확인 |
| **F-2** smoke 지표 | 두 수치 분리 출력 | `smoke 통과: 8개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 27670 bytes` — **참조 집합 수치가 이전과 동일**함이 드러난다 |
| **F-3** 해시 화이트리스트 | `satisfies Record<keyof BattleState, unknown>` | **내가 제안한 런타임 가드보다 낫다.** `BattleState`에 `statuses`를 임시 추가하니 `tsc`가 `hash.ts(26,5): error TS1360 ... Property 'statuses' is missing`로 **컴파일 타임에** 실패했다(종료 2). 테스트처럼 건너뛸 수 없고 CI 타입검사가 막는다. `engine.ts` 원복 후 종료 0 확인 |

**회귀 확인:** 변조 시험 A(해시)·B(trace[53])를 다시 돌려 동일하게 검출됨을 확인하고 golden을 원복했다(`sha256 13985b30aeeb1195`). 전체 테스트 **35/35**(33 → +2).

**권고 처리:** F-4는 2-B 이월, F-5~F-8은 수용. 미해결 결정 없음.

**게이트 종결.** `0021`(자기검토 통과) → `0022`(교차검토 조건부 통과, 필수 3건) → `0023`(재검토 통과).

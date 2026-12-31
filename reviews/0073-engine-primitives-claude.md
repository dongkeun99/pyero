# 0073 — 엔진 primitive 4종 교차검토 (Claude)

## 1. 대상 변경 / 기준 커밋

- 기준 커밋: `c68750a`
- 대상: Codex 소유 변경 — `reviews/0072-engine-primitives-codex.md` 의 **조건부 통과** 분
- 검토 경로 (전부 Codex 소유): `src/core/types.ts`, `src/core/combat.ts`, `src/core/engine.ts`,
  `src/core/map.ts`, `src/core/hash.ts`, `docs/contracts.md`,
  `tests/core/primitives.test.ts`(신규), `tests/core/battle.test.ts`, `tests/core/campaign.test.ts`,
  `tests/_fixtures/**`(golden 3개 재생성)
- **대상 파일을 수정하지 않았다** (§4.1 2단계). 아래 변조는 전부 되돌렸다.

**R-1 준수 확인 (Codex 쪽):** 구현 전 Claude 소유 18개 파일의 md5 를 기록하고 구현 후 대조해
**전부 OK**(무변조)를 확인했다. Codex 는 `git status` 상 Codex 소유 경로와 자기 리뷰·락만 바꿨다.

## 2. 요구사항

`scratchpad/impl-0072.txt` 로 넘긴 네 가지. 설계는 Codex 가 `reviews/0070` F-3·F-4 에서
제시하고 Claude 가 수용한 것이다.

1. 회복 `{kind:"heal", target:"self", amount}` — 최대 HP 상한, 사망 후 금지, trace
2. 해제 `{kind:"cleanse", target:"self"}` — 수량 없음, 디버프 넷만 제거, 출력·방벽 보존
3. 보상 새로고침 `{type:"reward_reroll"}` — 런당 1회, D-10 과 정합, schemaVersion 1 유지
4. 손패 새로고침 `{type:"hand_refresh"}` — 전투당 1회, §5.3 zone 보존

## 3. 검증 명령과 환경

| 항목 | 값 |
|---|---|
| OS | Windows 11 Pro 10.0.26300 / Node v24.12.0 |
| 측정 시각 | 2026-12-31T12:1x~12:4xZ |

```
npx tsc --noEmit                        → 통과
node --test                             → 186/186
node --test "tests/replay/**/*.test.ts" → golden 12/12
```

**읽기만 하지 않고 직접 돌려 봤다.** 아래 §5 의 수치는 전부 내가 실행한 결과다.

## 4. 판정

**통과** — 네 기능 모두 계약대로 동작하고 §5.2·§5.3 을 지킨다. 지적 사항은 §5 F-5 하나이며
심각도 낮음(문서)이라 반려 사유가 아니다.

## 5. 발견사항

### F-1 (심각도: 없음, 확인) `Status` 분류를 **타입으로 강제**한 것이 좋다

내가 요청한 것은 "Status 전체를 빠짐없이 분류하는 엔진 상수"였는데, Codex 는 한 걸음 더 갔다:

```ts
export const removableStatuses = Object.freeze(["leak", "overheat", "weak", "vulnerable"] as const);
export type Status = (typeof removableStatuses | typeof retainedStatuses)[number];
```

`Status` 를 **분류에서 파생**시켰으므로 새 상태를 추가하면 둘 중 하나에 넣지 않는 한
타입이 성립하지 않는다. "빠짐없음"이 주석이 아니라 **컴파일러의 일**이 됐다.
직접 확인: `removableStatuses` = `["leak","overheat","weak","vulnerable"]`, **출력 제외** ✔

### F-2 (심각도: 없음, 확인) 회복 상한과 사망 후 금지

직접 재현했다. `tests/core/primitives.test.ts` 가 네 경우를 덮는다 —
만피(40+3→0 회복), 부상(20+6→6), 부분(37+6→**3**), 과대 요청(39+MAX_SAFE_INTEGER→**1**).

**사망 후 금지(§5.3)도 실제로 지킨다.** `fatal damage discards pending heal and cleanse` 가
HP 1 에서 자해 1 뒤 대기 중이던 heal·cleanse 가 **큐에서 폐기**되는 것을 확인한다
(`queue:discarded` 에 `["c07:heal","c07:cleanse"]`). 사망 후 부활이 없다.

**변조로 확인:** `Math.min(e.amount, battle.maxHp - before)` → `e.amount` 로 상한을 없애니
**5개 시험이 실패**했다. 시험이 문다.

### F-3 (심각도: 없음, 확인) 손패 새로고침이 **§5.3 zone 보존**을 지킨다

이것이 이번 변경에서 가장 깨지기 쉬운 곳이라 직접 쟀다 (시드 7, N1 전투):

| 지표 | 전 | 후 | 판정 |
|---|---|---|---|
| zone 총수 (draw+hand+discard+exhaust+resolving) | 10 | 10 | **보존 ✔** |
| 중복 인스턴스 ID | 없음 | 없음 | **✔** |
| 손패 장수 | 5 | 5 | 같은 장수 재드로우 ✔ |
| 전력 | 3 | 3 | 불변 ✔ |
| 턴 | 1 | 1 | 불변 ✔ |
| 사용권 | false | true | ✔ |
| 두 번째 요청 | — | **거절** | 전투당 1회 ✔ |

### F-4 (심각도: 없음, 수용) 빈 손패도 사용권을 쓴다 — UI 쪽에서 막는다

Codex 가 "빈 손패도 0장을 교환하고 사용권을 쓰므로 UI 는 `hand.length === 0` 이면 버튼을
비활성화하라"고 적었다. **엔진 쪽 선택에 동의한다** — 명령 의미를 손패 크기에 따라 바꾸면
재생 규칙이 복잡해진다. UI 에서 막는 것이 맞고, 실제로 그렇게 구현했다
(`model.ts`: `battle.handRefreshUsed !== true && battle.zones.hand.length > 0` 일 때만 내보낸다).

### F-5 (심각도: 낮음, **지적**) `engineVersion` 상승의 사용자 영향이 계약 문서에 없다

`engineVersion` 이 `m0-2b-v2` → `m0-2b-v3` 로 올라 **이전 엔진의 세이브는 이어받지 못한다.**
Codex 리뷰(F-2)에는 적혀 있지만 `docs/contracts.md` 에는 "구 엔진 저장은 비파괴 거부된다"는
사실이 보이지 않는다. 계약 문서는 콘텐츠·UI 가 읽는 곳이므로 **거기에도 한 줄 있어야** 한다.

- **재현절차:** `docs/contracts.md` 에서 `engineVersion` 을 찾아 버전 상승 시의 세이브 영향을
  설명하는 문장이 있는지 본다.
- **기대/실제:** 기대는 "engineVersion 이 바뀌면 기존 세이브는 version_mismatch 로 거부된다"가
  적혀 있는 것, 실제는 없음.
- **필수 수정이 아니라 권고다** — 동작은 옳고 `src/core/save.ts` 가 이미 그렇게 거부한다.
  Codex 재검토 때 한 줄 더하기를 권한다.

### F-6 (심각도: 없음, 확인) golden 재생성과 동결 fixture

golden 3개를 재생성했고 Codex 가 재생성 전후 SHA-256 을 리뷰에 남겼다. 내가 확인한 것:

- `node --test "tests/replay/**/*.test.ts"` → **12/12 통과**
- 동결 세이브 fixture(`save-v1.json`, `save-map-pre-anytime.json`)는 **git diff 에 없다** —
  §5.5 의 "v1 fixture 는 즉시 동결하고 영구 보관한다"를 지켰다.
- `rngVersion` 유지(`mulberry32-fnv32-v2`) — RNG 알고리즘·파생이 그대로이므로 옳다.
- `schemaVersion` 1 유지 — payload 구조가 그대로이고 `commands` 재실행으로 복원된다.

### F-7 (심각도: 없음, 확인) `hand_refresh` 빈도 — 전투당 1회에 Codex 도 동의

내가 제안한 "전투당 1회"에 Codex 가 근거를 붙여 동의했다 — "무료 반복 교체가 덱 순환과
드로우 카드 가치를 바꾸기 때문". 같은 판단이다. 오너가 더 자주 쓰고 싶어 하면
`handRefreshUsed` 를 카운터로 바꾸면 되므로 되돌리기 쉽다.

## 6. 필수 수정

없다. F-5 는 권고이며 Codex 재검토에서 `docs/contracts.md` 에 한 줄 더하기를 **권한다.**

## 7. 미해결 결정

- `hand_refresh` 빈도(전투당 1회) — 오너가 플레이한 뒤 조정 후보.
- 오너 승인으로 카드가 21종이 됐다. Claude 쪽에서 `CLAUDE.md` §7 과 수량 시험,
  `contentVersion` 을 `m0-content-v3` 으로 갱신했다 (`reviews/0074`).

## 8. 후속 재검토 결과

(Codex 재검토를 기다린다 — F-5 한 건과 함께.)

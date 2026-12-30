# 0023 M0 2-A 재현 하네스 — Codex 재검토

## 1. 대상 변경 / 기준 커밋

- `git log -1 --format=%H` 결과는 `cd1d0f4b4f0d3aa0302d0358aad94d8146613a8a`이다.
- R-4 3단계 · `m0-harness-rereview` · [0021 자기검토](0021-m0-harness-codex.md) → [0022 Claude 교차검토](0022-m0-harness-claude.md) → 이 문서.
- 이번 변경 7개 경로는 §3의 `--files` 인자와 같다. 락에는 변조 후 복구할 `src/core/engine.ts`와 임시 시험 디렉터리도 사전 선언했다.

## 2. 요구사항

2-A에서 새 replay 파일의 자동 실행, §6.3 초기 전송량 예산의 적용 범위, §5.2 전투 상태 해시의 최상위 키 누락 검출을 보장한다. 0022의 변조 5종 검출과 독립 손 계산 6건 일치에 동의한다. 기존 golden과 `docs/contracts.md`의 2-B TBD 4개는 유지했다.

## 3. 검증 명령과 환경

Windows PowerShell · Node v24.12.0 · npm 11.7.0 · TypeScript 5.9.3. PowerShell 실행 정책에 따라 npm과 npx는 각각 npm.cmd와 npx.cmd로 실행했다. 아래는 원복 후 종료코드와 핵심 출력이다. 색상 코드는 생략했다.

```text
npx tsc --noEmit
exit=0

node --test "tests/**/*.test.ts"
✔ BattleState keys must match the stateHash projection in hash.ts (0.3313ms)
✔ 초기 전송량은 정적 참조만 한 번씩 세고 dist 총량과 별도로 예산을 검사한다 (252.7181ms)
ℹ tests 35
ℹ suites 0
ℹ pass 35
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
exit=0

npm run replay:golden
> pyero@0.0.0 replay:golden
> node --test "tests/replay/**/*.test.ts"
✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.2328ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
exit=0

node scripts/build.mjs
빌드 완료: dist/index.html, JS 6개, CSS 1개
exit=0

node scripts/smoke.mjs
smoke 통과: 8개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 27670 bytes
exit=0

node scripts/check-ownership.mjs --actor codex --all
통과: 67개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
exit=0

node scripts/check-ownership.mjs --actor codex --files "locks/codex.lock.json,package.json,scripts/smoke.mjs,src/core/hash.ts,tests/core/battle.test.ts,tests/core/smoke.test.ts,reviews/0023-m0-harness-codex.md"
통과: 7개 경로 검사, 0개 ignored 제외 (actor codex).
exit=0
```

### 3.1 F-1 추가 파일 탐색

루트의 `tests/replay/`는 이번 쓰기 범위 밖이다. `tests/core/replay-probe/`에 수정한 package.json, src/core, battle fixture 두 파일과 기존 golden.test.ts를 같은 구조로 복사했다. 그 프로젝트의 `tests/replay/fixtures.test.ts`에 이름이 다른 테스트를 하나 추가한 뒤 프로젝트 루트에서 실행했다. 임시 디렉터리는 제거하고 `Test-Path` 결과 `False`를 확인했다.

```text
npm run replay:golden
> pyero@0.0.0 replay:golden
> node --test "tests/replay/**/*.test.ts"
✔ F-1 fixtures.test.ts discovered (0.5281ms)
✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (18.5523ms)
ℹ tests 2
ℹ suites 0
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
exit=0
```

### 3.2 F-3 고의 누락과 원복

`engine.ts`의 BattleState에 `barrier: number`, initial 반환값에 `barrier: 0`을 임시 추가했다. hash.ts와 기대 키 목록은 그대로 두었다.

```text
node --test --test-name-pattern 'BattleState keys' tests/core/battle.test.ts
✖ BattleState keys must match the stateHash projection in hash.ts (2.6841ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
test at tests\core\battle.test.ts:27:1
✖ BattleState keys must match the stateHash projection in hash.ts (2.6841ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected

    [
  +   'barrier',
      'cardId',
      'enemies',
      'energy',
      'hp',
      'phase',
exit=1

npx tsc --noEmit
src/core/hash.ts(26,5): error TS1360: Type '{ turn: number; phase: Phase; result: "continue" | "victory" | "defeat"; hp: number; energy: number; cardId: string; enemies: { id: string; hp: number; intent: number; }[]; zones: { draw: string[]; hand: string[]; discard: string[]; resolving: string[]; exhaust: string[]; }; streams: { ...; }[]; }' does not satisfy the expected type 'Record<keyof BattleState, unknown>'.
exit=2
```

finally에서 원본 바이트를 복구하고 같은 테스트를 재실행했다.

```text
engine.ts SHA256 restored=True 7BD75CDF154C7493DF8D4F430D40B7C66C1F35D80837A2834A3C65E9D55E2146
node --test --test-name-pattern 'BattleState keys' tests/core/battle.test.ts
✔ BattleState keys must match the stateHash projection in hash.ts (1.878ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
exit=0
```

## 4. 판정

**통과**. 0022의 조건 세 건을 모두 충족했다.

## 5. 발견사항

| 항목 · 심각도 | 근거와 재현절차 | 기대 / 실제 및 처리 |
|---|---|---|
| F-1 · 중간 | 기존 스크립트는 golden.test.ts만 지정했다. §3.1처럼 형제 파일을 추가한다. | 두 파일 실행 기대. 수정 후 원본 1개, 추가 시 2개 실행을 확인했다. |
| F-2 · 중간 | 빌드 후 smoke를 실행하면 기존 합계에 미참조 core 5개의 14,165 bytes가 포함됐다. | 초기 13,505와 전체 27,670 bytes 분리 기대. 실측 일치. 별도 테스트에서 미참조 JS·동적 import·음원을 각각 1 MiB로 두면 경고가 없고, 참조 이미지도 1 MiB로 키우면 경고가 발생한다. |
| F-3 · 중간 | 구조분해만으로는 필드 누락을 알 수 없었다. §3.2의 barrier를 추가한다. | 키 변경과 투영 누락 모두 검출 기대. 테스트와 타입 검사가 각각 실패했고 복구 후 통과했다. |
| F-4 · 낮음 · **2-B로 이월** | seedStreams와 next의 증가량을 대조하고 REQ-26b를 실행했다. | 소비 격리는 충족한다. 이름 해시로 시작점을 바꿔도 같은 증가량이면 단일 주기는 유지되고 최소 간격도 보장되지 않는다. 파생 방식 변경은 rngVersion과 기존 재현값에 미칠 영향을 함께 검토한다. |
| F-5 · 낮음 · **수용** | startTurn에서 에너지와 드로우 반복 횟수를 확인하면 3과 5가 고정돼 있다. | 콘텐츠 조정만으로 변경할 수 있도록 2-B 설정에 VAL-8·VAL-7을 둔다. |
| F-6 · 낮음 · **수용** | golden.test.ts는 기대 파일을 읽기만 한다. 의도적 변경 시 갱신 절차가 빠져 있다. | 자동 덮어쓰기 금지를 유지하고 2-B 계약에 변경 사유, 최초 차이, 독립 검산과 교차검토를 기록하도록 명시한다. |
| F-7 · 정보 · **수용** | attack의 enqueue 직후 drain과 FIFO 단위 테스트를 대조했다. | 엔진에서 중첩 순서를 판별해야 한다. 현재 pending=0은 소진만 보여 주므로 2-B에서 §13 V-7을 엔진 경로로 실행한다. |
| F-8 · 정보 · **수용** | end_turn에서 체크포인트, 턴 증가, startTurn의 순서를 따라간다. | 종료 턴의 해시는 증가 전에 기록돼 정확하다. 같은 명령에서 다음 턴의 trace도 생기는 경계를 2-B에 명시한다. |

## 6. 필수 수정

1. package.json의 replay:golden을 `node --test "tests/replay/**/*.test.ts"`로 변경했다.
2. scripts/smoke.mjs가 index.html부터 정적 참조를 따라가며 순환과 중복을 한 번만 센다. 전체 파일 경로 검사는 유지한다. 초기 예산은 음원을 제외한 참조 파일의 비압축 크기에만 적용한다. 동적 import는 경로만 검사한다. 런타임 로딩과 HTTP 압축에 따라 실제 네트워크 전송량은 달라질 수 있다. tests/core/smoke.test.ts에 예산 회귀 검사를 추가했다.
3. tests/core/battle.test.ts가 실제 초기 스냅샷의 최상위 키 9개를 단언한다. src/core/hash.ts의 투영 객체에 `satisfies Record<keyof BattleState, unknown>`을 적용해 선택 필드도 누락 시 타입 검사가 실패한다. 중첩 객체 내부 필드는 이 최상위 가드 범위 밖이다. UI·시간 제외 동작과 기존 해시값은 유지했다.

## 7. 미해결 결정

없음. F-4의 검토 시점과 F-5~F-8의 반영 범위는 2-B이며 이번 판정을 막지 않는다.

## 8. 후속 재검토 결과

**최종 판정 — 통과.** F-1~F-3 반영과 실패·복구 시험을 완료했다. 전체 35/35, 기존 golden 1/1, 추가 파일 시험 2/2가 통과했다. 빌드, smoke, 두 소유권 검사도 종료 0이다. R-4의 M0 2-A 하네스 재검토를 마친다.

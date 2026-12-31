# 0078 엔진 10차 피드백 자기검토

## 1. 대상 변경 / 기준 커밋

요청 기준 `cf87ef0`. Codex §4.1 1단계. 엔진 5개 파일(types, engine, combat, rng, hash), 계약, core·replay 시험, golden 3종, 락과 이 리뷰가 대상이다. R-6에 따라 git과 빌드를 실행하지 않았다.

## 2. 요구사항

- `src/core/types.ts`의 `handRefreshLimit = 3`을 전투 초기화 및 첫 턴을 포함한 매 `player_turn_start`에 적용한다. `player_action`에서 잔여 횟수가 양수일 때만 수락한다. 빈 손패도 1회 차감한다. 전력·턴·예고를 보존하며 필요한 카드 섞기는 shuffle 스트림만 쓴다.
- 행동 3개를 같은 가중치로 독립 추첨하면 직전 행동이 다시 나올 확률이 매번 1/3이다. 채택한 shuffle은 세 행동을 한 바퀴에 한 번씩 보장한다. 바퀴 경계에서는 1/3 확률로 반복할 수 있다. 경계까지 막으면 행동 2개짜리 패턴이 항상 교대로 나와 경계 반복을 허용했다.
- 슬롯별 `intentBag`에 남은 인덱스를 두고 예고할 때 한 개씩 비복원 추출한다. 전투 시작과 적 턴 종료에 생존 슬롯마다 배치순으로 intent 스트림만 1회 전진한다. cycle과 마지막 한 항목도 동일하다. 전환 전에 예고한 행동을 실행한 뒤 다음 선택에서 second로 넘어가며 이전 bag을 비운다. 잔여 횟수·bag·intent RNG를 해시에 포함한다.

## 3. 검증 명령과 환경

Windows PowerShell, D:/game, Node v24.12.0, TypeScript 5.9.3.

- `node scripts/check-ownership.mjs --actor codex --files $paths` 통과. $paths는 codex 락의 17개 경로를 쉼표로 연결했다. Claude 지정 경로와 동결 세이브 2개에 대해 작업 전후 Get-FileHash -Algorithm MD5 결과가 같다.
- `node --test "tests/core/*.test.ts" "tests/replay/*.test.ts"` 83/83 통과. tsconfig.json을 읽어 TypeScript API로 core·해당 시험·fixture 21개 파일을 noEmit 검사한 결과 진단 0개.
- `node node_modules/typescript/bin/tsc --noEmit` TS2339 1건. `node --test "tests/content/*.test.ts" "tests/ui/*.test.ts"` 98/108 통과. 아래 F-1, F-2 참조.
- 메모리에서 실제 seeper·warden·coreframe 정의를 복사하고 첫 패턴만 shuffle로 바꿨다. 각각 단독 배치 후 시드 0~31에서 run_start와 end_turn 2회로 첫 예고 3개를 수집했다. 세 적 모두 매번 서로 다른 행동 3개가 나왔고 적별로 순열 6개를 모두 관측했다.
- 변조는 별도 Node 프로세스의 `node:module.registerHooks` load에서 대상 TS 문자열 한 곳씩만 바꿔 해당 시험을 import했다. 디스크 원본은 유지했다. 아래 9건 모두 종료 코드 1로 검출했다.

| 변조 | 검출 시험과 관측 |
| --- | --- |
| startTurn의 잔여 횟수 복원 삭제 | primitives의 다음 턴 기대 3 불일치 |
| 빈 손패 차감 생략 | primitives의 deck 0 상태 불일치 |
| 수락 조건을 >= 0으로 변경 | primitives의 네 번째 거절 실패 |
| bag.pop 삭제 | intent의 남은 개수 불일치 |
| intent 대신 combat 소비 | intent의 스트림 전체 비교 실패 |
| second 전환 시 bag 유지 | intent의 단계 전환에서 이전 인덱스로 새 행동 접근 중 오류 |
| 예고 대신 첫 행동 강제 실행 | intent의 실제 HP 감소량 불일치 |
| 해시에서 bag을 빈 배열로 고정 | intent의 bag 단독 변경 해시 구별 실패 |
| shuffle weight 허용 | intent의 잘못된 선언 거부 실패 |

golden은 `m0-2b-v3 → m0-2b-v4`, `mulberry32-fnv32-v2 → mulberry32-fnv32-v3`으로 올려 재생성했다. battle은 replay(battle, victory), campaign은 기존 commands를 createRun에 순차 dispatch한 record(), interactions는 cases별 interaction(key).record를 사용했다. 기존과 명령 전체 및 trace 길이가 같음을 확인했다. 전투는 intent:set 2행과 damage:dealt 2행, 캠페인은 각각 4행과 1행이 달라졌다. 상호작용 10개 trace는 동일하다. 스트림과 해시가 모두 갱신됐고 전투 밖 런 해시도 바뀐다. schemaVersion 1과 저장 형식은 유지한다. v1~v3 엔진 저장은 version_mismatch로 비파괴 거부하며 교체 시 원문을 백업한다.

## 4. 판정

조건부 통과

## 5. 발견사항

- F-1 높음 · 근거 `src/ui/model.ts:565`가 삭제된 handRefreshUsed를 읽는다. 위 전체 타입 검사와 tests/ui/view.test.ts를 실행하거나 같은 턴에 세 번 교환한다. 기대는 남은 수 0에서 새로고침 입력이 닫히는 것이다. 실제로 TS2339가 발생하고 UI가 거절될 명령을 계속 제시한다. view 시험 9개가 실패했다(31, 50, 75, 302, 346, 569, 592, 622, 971행). 후속 화면 도달 실패도 포함하므로 연동 후 각각 재확인해야 한다.
- F-2 높음 · 근거 `src/content/enemies/index.ts`의 세 첫 패턴은 아직 cycle이다. 현 선언으로 여러 시드를 시작하면 기대한 무작위 순서 대신 선언순으로 나온다. 또한 `node --test tests/content/run.test.ts` 136행 시험은 8/16승을 기대하지만 intent 스트림 분리 후 현재 선언으로 7/16승이다. 최종 콘텐츠 적용 전의 측정치다.

## 6. 필수 수정

Claude 연동 작업이며 Codex는 해당 파일을 수정하지 않았다.

- UI는 `run.snapshot()?.battle?.handRefreshRemaining`에서 0~3을 읽어 표시한다. battle 화면에서 `battle.phase === "player_action" && battle.handRefreshRemaining > 0`으로 수락 가능 여부를 판정한다. 입력은 `dispatch({ type: "hand_refresh", id })`만 사용한다. 빈 손패도 소비된다. 되돌리기와 재접속 후에도 snapshot을 다시 읽는다.
- Claude 락에 적 정의 경로를 추가하고 seeper·warden·coreframe 1단계의 기존 actions를 유지한 채 `pattern: { mode: "shuffle", actions: [strike, seep, lash] }` 형태로 선언한다(각 항목은 기존 행동 객체). weight는 생략한다. arcwisp와 보스 2단계의 가중치 설계는 weighted로 유지할 수 있다. contentVersion과 최종 승률 기준을 검토하고 타입 검사 및 UI·콘텐츠 시험을 다시 실행한다.

## 7. 미해결 결정

오너에게 올릴 결정 없음.

## 8. 후속 재검토 결과

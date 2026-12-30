# 0051 방벽 유지 규칙 자기검토

## 1. 대상 변경 / 기준 커밋

기준 `2c21ebc4fc9bdb014b58dee7ddb4c41013934345` (main). Codex, R-4 1단계, taskId `barrier-persist`.
착수 전부터 `locks/claude.lock.json`, `src/ui/main.ts`에 변경이 있었다. 두 파일 모두 읽기만 했다.
변경 범위는 Codex 락, combat.ts, engine.ts, docs/contracts.md, core의 contracts·campaign 시험, golden 3개와 이 리뷰다.

## 2. 요구사항

오너 결정에 따라 같은 전투에서 플레이어와 적 모두 남은 방벽을 턴 경계에서 유지한다. 획득량은 누적하고 공격 흡수분만 차감한다. 버전 호환성, 사망과 전투 종료, golden 차이, 회귀 시험의 검출력과 자동 플레이 영향을 확인한다. 콘텐츠 수치는 유지한다.

## 3. 검증 명령과 환경

Windows PowerShell, D:\game, Node v24.12.0. PowerShell의 npm.ps1 실행이 정책상 차단되어 npm과 npx는 cmd /d /c로 실행했다. 파이프 없이 각 프로세스 직후 $LASTEXITCODE를 읽었다. 변조 시험은 spawnSync.status를 읽었다. 사용자 지정 읽기 전용 git status --short만 실행했고 최종 검사에는 GIT_OPTIONAL_LOCKS=0을 설정했다. 아래 Claude 소유 경로의 변경은 Codex 작업에 포함되지 않는다.

### 회귀 시험 실패와 원복

기존 엔진에서 새 시험 4개와 변경한 V4 시험이 실패했다. 구현 후에도 combat.ts의 양쪽 턴 시작에 임시로 0 대입을 넣어 같은 실패를 재현했다. node --test tests/core/contracts.test.ts 출력 중 실패 항목과 원복 전후 SHA-256이다.

```text
src/core/combat.ts 1
✖ tick both sides only once, owner decay, barriers and fixed boss transition (3.0246ms)
✖ player barrier survives the next player turn start (2.117ms)
✖ enemy barrier survives its next turn and stacks (1.7053ms)
✖ attack consumes only absorbed barrier and excess reaches HP (1.7551ms)
✖ player barrier accumulates across three turns (3.1461ms)
SHA256 00d694b85cf96d33a74e546bf1aa0e1dab3f36e9864c25a2ae8c76c688cd5329 00d694b85cf96d33a74e546bf1aa0e1dab3f36e9864c25a2ae8c76c688cd5329
```

별도로 contracts.test.ts의 새 기대값 4개를 각각 0, 3, 5, [5,5,5]로 고의 변조했다. 같은 명령이 종료 1을 반환했다. 아래는 실패 출력과 finally에서 원본 바이트를 복원한 뒤 대조한 SHA-256 두 값이다.

```text
✔ immediate cap, single floor, power stacking and zero normalization (4.2538ms)
✔ tick both sides only once, owner decay, barriers and fixed boss transition (2.1924ms)
✖ player barrier survives the next player turn start (2.8256ms)
✖ enemy barrier survives its next turn and stacks (1.6528ms)
✖ attack consumes only absorbed barrier and excess reaches HP (1.6988ms)
✖ player barrier accumulates across three turns (2.3258ms)
✔ dead source and target cancel, all resolves live slots, intent death skips next roll (0.9308ms)
✔ lethal heat overrides last kill, lethal leak interrupts ticks (1.0413ms)
✔ draw excludes resolving, exhaust, barrier addition, retained hand and relic order (0.8766ms)
✔ queue limits abort the whole dispatch without committing (2.1482ms)
✔ burst ignores vulnerable expired after enqueue (0.5353ms)
✔ second queued burst sees vulnerable applied by the first death relic (0.686ms)
✔ burst reads dead source power and weak, heat bypasses still active vulnerable (0.5039ms)
✔ defeat during a card cleans resolving and discards pending draws (0.4695ms)
✔ reverse placement area deaths use placement for both hits and both pairs of triggers (0.5093ms)
ℹ tests 15
ℹ suites 0
ℹ pass 11
ℹ fail 4
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 224.8328

✖ failing tests:

test at tests\core\contracts.test.ts:77:1
✖ player barrier survives the next player turn start (2.8256ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  5 !== 0
  
      at TestContext.<anonymous> (file:///D:/game/tests/core/contracts.test.ts:79:10)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:788:18)
      at Test.postRun (node:internal/test_runner/test:1235:19)
      at Test.run (node:internal/test_runner/test:1163:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:788:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 5,
    expected: 0,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests\core\contracts.test.ts:82:1
✖ enemy barrier survives its next turn and stacks (1.6528ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  6 !== 3
  
      at TestContext.<anonymous> (file:///D:/game/tests/core/contracts.test.ts:85:10)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:788:18)
      at Test.postRun (node:internal/test_runner/test:1235:19)
      at Test.run (node:internal/test_runner/test:1163:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:788:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 6,
    expected: 3,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests\core\contracts.test.ts:88:1
✖ attack consumes only absorbed barrier and excess reaches HP (1.6988ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  2 !== 5
  
      at TestContext.<anonymous> (file:///D:/game/tests/core/contracts.test.ts:90:10)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:788:18)
      at Test.postRun (node:internal/test_runner/test:1235:19)
      at Test.run (node:internal/test_runner/test:1163:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:788:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 2,
    expected: 5,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at tests\core\contracts.test.ts:97:1
✖ player barrier accumulates across three turns (2.3258ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected
  
    [
      5,
  +   10,
  +   15
  -   5,
  -   5
    ]
  
      at TestContext.<anonymous> (file:///D:/game/tests/core/contracts.test.ts:99:10)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:788:18)
      at Test.postRun (node:internal/test_runner/test:1235:19)
      at Test.run (node:internal/test_runner/test:1163:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:788:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: [ 5, 10, 15 ],
    expected: [ 5, 5, 5 ],
    operator: 'deepStrictEqual',
    diff: 'simple'
  }

464fa3cbbb3be81fee66b49e9e9f840e2e0fb70d81a2b0e9b0b2edf0496eafaf 464fa3cbbb3be81fee66b49e9e9f840e2e0fb70d81a2b0e9b0b2edf0496eafaf
```

복원 뒤 같은 명령 종료 0.

```text
✔ immediate cap, single floor, power stacking and zero normalization (4.1748ms)
✔ tick both sides only once, owner decay, barriers and fixed boss transition (2.2249ms)
✔ player barrier survives the next player turn start (1.6672ms)
✔ enemy barrier survives its next turn and stacks (1.4599ms)
✔ attack consumes only absorbed barrier and excess reaches HP (1.9512ms)
✔ player barrier accumulates across three turns (1.5409ms)
✔ dead source and target cancel, all resolves live slots, intent death skips next roll (0.8844ms)
✔ lethal heat overrides last kill, lethal leak interrupts ticks (1.0691ms)
✔ draw excludes resolving, exhaust, barrier addition, retained hand and relic order (1.1885ms)
✔ queue limits abort the whole dispatch without committing (1.7323ms)
✔ burst ignores vulnerable expired after enqueue (0.5057ms)
✔ second queued burst sees vulnerable applied by the first death relic (0.5526ms)
✔ burst reads dead source power and weak, heat bypasses still active vulnerable (0.4754ms)
✔ defeat during a card cleans resolving and discards pending draws (0.4207ms)
✔ reverse placement area deaths use placement for both hits and both pairs of triggers (0.5299ms)
ℹ tests 15
ℹ suites 0
ℹ pass 15
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 206.315
```

### golden 갱신과 변조 시험

변경 전 SHA-256은 다음과 같다.

```text
battle       8e7480e76c3a0c34f512ced62b8412671456ff501f285b95610381e5ae3f4243
campaign     a66395c38abde837e398cd619bba7b4c7dfccbfc647fcb21e5057a4a14e9fd29
interactions 154dcecd0ce249d705aa0c990f8e2d26aeb4a3efe081be3e2784f8249196a219
```

후보 대조 출력은 파일명, 기존 제거 횟수, 버전 변경 개수, 최초 차이 순이다.

```text
battle 0 1 engineVersion 불일치
campaign 0 1 engineVersion 불일치
interactions 0 10 engineVersion 불일치
```

갱신 뒤 파일별로 모든 레코드의 trace[0].event 한 행씩을 broken으로 바꿨다. battle과 campaign은 각각 node --test tests/replay/golden.test.ts, interactions는 node --test tests/replay/interactions.test.ts를 실행했다. 각 파일명 뒤 숫자는 종료코드다. 파일마다 finally에서 바이트를 복원하고 갱신 직후와 복원 직후 SHA-256을 대조했다.

```text
tests/_fixtures/battle.golden.json 1
  Error: turn=1 trace[0] 기대={"event":"broken","id":"start","turn":1,"type":"run_start"} 실제={"event":"command:accepted","id":"start","turn":1,"type":"run_start"}
SHA256 4d0894ade1b645f7a50f5d692dba3e16bd7f8b18985f405649164ffb222ccb12 4d0894ade1b645f7a50f5d692dba3e16bd7f8b18985f405649164ffb222ccb12
tests/_fixtures/campaign.golden.json 1
  Error: turn=0 trace[0] 기대={"event":"broken","id":"start","turn":0,"type":"run_start"} 실제={"event":"command:accepted","id":"start","turn":0,"type":"run_start"}
SHA256 3c724819bcbb56ca853ff1d139125a5369f2fa763736eee51fc311230aba3857 3c724819bcbb56ca853ff1d139125a5369f2fa763736eee51fc311230aba3857
tests/_fixtures/interactions.golden.json 1
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"} tail=[{"turn":1,"event":"death:confirmed","actor":"player","cause":"enemyB:leak_burst"},{"turn":1,"event":"queue:discarded","pending":2,"effects":"[\"enemyB:relic:circuit:draw\",\"probe:attack\"]","reason":"player_death"},{"turn":1,"event":"combat:end","result":"defeat"}]
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
  Error: turn=1 trace[0] 기대={"event":"broken","id":"end","turn":1,"type":"end_turn"} 실제={"event":"command:accepted","id":"end","turn":1,"type":"end_turn"}
SHA256 01e0c282ab709fa7d9f80d9bece749f4a51ed869867cd1627a546bbbf983eaf7 01e0c282ab709fa7d9f80d9bece749f4a51ed869867cd1627a546bbbf983eaf7
```

### 복원 후 최종 실행

`npx tsc --noEmit` 종료 0

출력 없음.

`node --test "tests/**/*.test.ts"` 종료 0

```text
✔ M0 수량: 카드 18 · 적 4 · 유물 3 · 시작 덱 10 (2.0144ms)
✔ 풀과 시작 선언이 전부 실재하는 정의를 가리킨다 (0.5639ms)
✔ 선언 수치는 안전 정수이고 음수가 없다 (0.6913ms)
✔ 과열은 플레이어에게만 부여된다 (1.7746ms)
✔ 적 행동은 self·player 만 대상으로 하고 draw 를 쓰지 않는다 (0.4956ms)
✔ 카드 입력 대상과 효과 대상이 맞물린다 (0.6441ms)
✔ intent ID 는 패턴 안에서 유일하고 보스만 2단계를 가진다 (0.802ms)
✔ 맵은 6노드이고 모든 경로에서 전투가 정확히 4회다 (0.6276ms)
✔ 모든 정의 ID 에 한국어 표시 문구가 있고 이름이 겹치지 않는다 (0.8004ms)
✔ 카드 외 문구에는 수치가 박혀 있지 않다 (0.86ms)
✔ 카드 설명이 효과를 하나도 빠뜨리지 않는다 (1.0884ms)
✔ 소진 카드는 그 사실을 설명한다 (0.312ms)
✔ 내보낸 콘텐츠는 함수 없는 순수 데이터다 (1.9618ms)
✔ 캠페인이 엔진에 들어가고 시작 상태가 선언과 일치한다 (6.3719ms)
✔ 모든 카드가 한 턴 안에 낼 수 있는 비용이다 (0.3812ms)
✔ 런이 완주 가능하고 자동으로는 이기지 못하는 판도 있다 (449.5814ms)
✔ 같은 시드와 같은 정책이면 결과가 같다 (54.8259ms)
✔ 정책을 바꾸면 결과가 달라진다 — 분기와 휴식 선택이 실제로 작동한다 (630.1357ms)
✔ 강화를 고르면 덱의 카드가 실제로 강화된다 (6.9225ms)
✔ 이미 강화된 카드는 다시 강화할 수 없다 (REQ-29b) (14.6224ms)
✔ REQ-26b: extra shuffles preserve the combat sequence (19.2295ms)
✔ BattleState keys must match the stateHash projection in hash.ts (1.0505ms)
✔ canonical keys, ordered arrays, gameplay fields only (4.6001ms)
✔ accepted commands only: busy, duplicate, invalid target, hand, energy and terminal guards (13.0723ms)
✔ three attacks win immediately, displayed intents execute, zones conserve IDs (4.1296ms)
✔ placement order, defeat interrupts enemy actions and next selection (2.1165ms)
✔ zero cost, dead enemy cannot act or be selected again (2.8927ms)
✔ draw remaining cards before one refill, empty piles consume nothing (2.6111ms)
✔ FIFO children, explicit step and pending limits across drains (1.3902ms)
✔ first trace difference, either record end, state checkpoints and versions (16.7534ms)
✔ four battles and node reload reward/reward (108.6801ms)
✔ four battles and node reload reward/rest (77.753ms)
✔ four battles and node reload rest/reward (70.437ms)
✔ four battles and node reload rest/rest (47.4253ms)
✔ schema v1 reload and non-destructive refusal of old engine and invalid saves (7.8315ms)
✔ branch skip and heal clamp leave reward RNG untouched (2.1538ms)
✔ 올바른 소유자 경로는 통과한다 (168.0529ms)
✔ 다른 actor 소유 파일은 실패한다 (119.325ms)
✔ 미지정 경로는 deny 정책으로 실패한다 (93.6831ms)
✔ 상대 actor 락과 prefix 교집합이면 실패한다 (90.2912ms)
✔ ignored 패턴은 검사 대상에서 제외한다 (92.2025ms)
✔ actor 누락은 사용법 오류 2로 종료한다 (77.3927ms)
✔ --all 정책 감사는 actor와 상대 락 교집합을 검사하지 않는다 (76.1533ms)
✔ 만료된 상대 락은 경고하고 해제된 것으로 간주한다 (76.281ms)
✔ 커밋 모드는 Agent 트레일러 actor로 변경 파일을 검사한다 (76.3772ms)
✔ zero base range는 최초 커밋 검사 경로를 허용한다 (76.5387ms)
✔ 커밋 트레일러 actor와 다른 소유 파일은 실패한다 (77.7661ms)
✔ Agent 트레일러가 없으면 커밋 검사가 실패한다 (80.8375ms)
✔ Agent 트레일러 값이 이상하면 커밋 검사가 실패한다 (79.4615ms)
✔ immediate cap, single floor, power stacking and zero normalization (7.6967ms)
✔ tick both sides only once, owner decay, barriers and fixed boss transition (4.2022ms)
✔ player barrier survives the next player turn start (9.3758ms)
✔ enemy barrier survives its next turn and stacks (2.968ms)
✔ attack consumes only absorbed barrier and excess reaches HP (3.7528ms)
✔ player barrier accumulates across three turns (4.4579ms)
✔ dead source and target cancel, all resolves live slots, intent death skips next roll (1.4514ms)
✔ lethal heat overrides last kill, lethal leak interrupts ticks (2.4212ms)
✔ draw excludes resolving, exhaust, barrier addition, retained hand and relic order (2.0776ms)
✔ queue limits abort the whole dispatch without committing (3.0383ms)
✔ burst ignores vulnerable expired after enqueue (0.9297ms)
✔ second queued burst sees vulnerable applied by the first death relic (1.0251ms)
✔ burst reads dead source power and weak, heat bypasses still active vulnerable (1.0902ms)
✔ defeat during a card cleans resolving and discards pending draws (0.9063ms)
✔ reverse placement area deaths use placement for both hits and both pairs of triggers (1.0149ms)
✔ 초기 전송량은 정적 참조만 한 번씩 세고 dist 총량과 별도로 예산을 검사한다 (387.2887ms)
✔ CSS 주석 안의 url()과 @import는 정적 참조가 아니다 (82.7522ms)
✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (19.553ms)
✔ replay golden campaign N1-N6 (15.9416ms)
✔ replay golden §13 base (13.1818ms)
✔ replay golden §13 V1 (8.2515ms)
✔ replay golden §13 V2 (3.5306ms)
✔ replay golden §13 V3 (4.5691ms)
✔ replay golden §13 V4 (1.8746ms)
✔ replay golden §13 V5 (1.7488ms)
✔ replay golden §13 V6 (2.8771ms)
✔ replay golden §13 V7 (2.3219ms)
✔ replay golden §13 barrier (2.3418ms)
✔ replay golden §13 modifiers (2.2072ms)
✔ dark 테마에 필수 색 토큰이 모두 있다 (2.0457ms)
✔ dark 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.6449ms)
✔ dark 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (0.813ms)
✔ dark 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.377ms)
✔ light 테마에 필수 색 토큰이 모두 있다 (0.2181ms)
✔ light 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.2032ms)
✔ light 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (1.8156ms)
✔ light 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.2236ms)
✔ 흰 글자 배경에 --rust 를 직접 쓰지 않는다 (0.6928ms)
✔ paint 가 설명 패널을 실제로 붙인다 (14.2799ms)
✔ paint 가 호버 툴팁을 더 이상 만들지 않는다 (10.0888ms)
✔ 열어 둔 설명은 다시 그려도 열린 채다 (2.7758ms)
✔ 적 예고가 '다음 동작:' 형식으로 그려진다 (4.8978ms)
✔ 플레이어 영역에만 '나' 표시가 붙는다 (2.5168ms)
✔ 뷰모델이 내놓는 모든 행동을 엔진이 받아들인다 (1998.0164ms)
✔ 뷰모델이 제공하는 행동만으로 런을 완주할 수 있다 (139.7264ms)
✔ 대상 지정은 2단계이고 고른 카드만 적용된다 (5.7262ms)
✔ 손패에 없는 카드를 골라도 1단계로 되돌아간다 (0.76ms)
✔ 행동 키가 겹치지 않고 라벨이 비어 있지 않다 (19.1028ms)
✔ 플레이어에게 기계 ID 가 노출되지 않는다 (28.7717ms)
✔ 승리·패배 화면은 게임 입력을 닫는다 (56.2274ms)
✔ 카드 앞면은 짧게, 설명은 문장으로 말한다 (0.724ms)
✔ 표시 데이터가 빠진 정의가 없다 (0.249ms)
✔ index.html 이 §6.3 요건의 구조를 갖춘다 (1.4879ms)
✔ 플레이 화면 스타일이 접근성 규칙을 갖춘다 (0.8107ms)
✔ 저장 → 재접속 → 첫 입력이 바로 먹는다 (명령 ID 충돌 없음) (835.6435ms)
✔ 재접속한 세션만으로 런을 끝까지 진행할 수 있다 (296.4224ms)
✔ 명령 ID 는 런의 순수 함수다 (세션 상태가 섞이지 않는다) (93.7928ms)
✔ 같은 수를 두 군데서 누르게 하지 않는다 (116.3988ms)
✔ run_start 만 있으면 되돌릴 수 없다 (1.5539ms)
✔ 맵 화면에서는 되돌릴 수 없다 — 저장 체크포인트를 거스르지 않는다 (110.1064ms)
✔ 카드를 내고 무르면 내기 직전과 완전히 같아진다 (5.8604ms)
✔ 턴을 종료하고 무르면 손패와 적 예고까지 같아진다 (5.094ms)
✔ 무른 뒤 다른 수를 두면 무른 수가 기록에 남지 않는다 (4.6363ms)
✔ 되돌린 뒤 다음 명령 ID 가 정상 승인된다 (4.0862ms)
✔ 되돌리기를 반복하면 그 구역 입구에서 멈춘다 (12.5219ms)
✔ 되돌린 뒤 저장·재로드하면 짧아진 로그가 그대로다 (47.5686ms)
✔ 적 예고에만 나온 상태도 맞기 전에 설명된다 (184.2751ms)
✔ 보상 후보는 고르기 전에 설명 패널에서 읽을 수 있다 (137.1975ms)
✔ 설명 패널은 언제나 용어 전부를 들고 있다 (52.8011ms)
✔ 용어 설명이 계약과 어긋나지 않는다 (0.6761ms)
✔ 손상된 저장본은 읽기가 거부된다 — 키 존재는 재개를 보장하지 않는다 (0.8717ms)
✔ 설명은 접어 두는 패널이지 호버 툴팁이 아니다 (1.8964ms)
✔ 세로 배치에서 버튼이 칸을 채우지 않는다 (0.8577ms)
✔ 용어 이름은 한 덩어리로 읽힌다 (0.5182ms)
✔ 포인터는 자리를 지키고 키보드는 포커스를 보여 준다 (1.0014ms)
✔ 폭발 설명은 터지는 적이 있을 때만, 그리고 모든 적에 해당하는 것처럼 말하지 않는다 (223.5515ms)
✔ 설명을 읽는 데 호버가 필요하지 않다 (1.5407ms)
✔ 손패 앞면에는 방향 문장이 들어가지 않는다 (50.5526ms)
✔ 숫자 뒤 조사가 끝자리에 맞는다 (1.4943ms)
✔ 설명은 보강본의 수치를 보여 준다 (309.5799ms)
✔ 같은 카드의 기본본과 보강본은 설명에서 따로 선다 (1.4023ms)
✔ 예고는 같은 방향을 두 번 말하지 않는다 (0.7648ms)
✔ 나가기 확인 문구가 바뀌었다 (0.8477ms)
✔ 여백 배치가 화면 안에 들어가는 폭에서만 켜진다 (1.6713ms)
ℹ tests 133
ℹ suites 0
ℹ pass 133
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5493.4741
```

`npm run replay:golden` 종료 0

```text

> pyero@0.0.0 replay:golden
> node --test "tests/replay/**/*.test.ts"

✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (8.3907ms)
✔ replay golden campaign N1-N6 (8.4729ms)
✔ replay golden §13 base (7.1872ms)
✔ replay golden §13 V1 (1.7337ms)
✔ replay golden §13 V2 (1.4591ms)
✔ replay golden §13 V3 (1.9799ms)
✔ replay golden §13 V4 (1.1848ms)
✔ replay golden §13 V5 (0.9923ms)
✔ replay golden §13 V6 (1.7827ms)
✔ replay golden §13 V7 (1.2372ms)
✔ replay golden §13 barrier (1.1029ms)
✔ replay golden §13 modifiers (1.1076ms)
ℹ tests 12
ℹ suites 0
ℹ pass 12
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 293.5685
```

`node scripts/build.mjs` 종료 0

```text
빌드 완료: dist/index.html, JS 17개, CSS 1개
```

`node scripts/check-ownership.mjs --actor codex --all` 종료 0

```text
통과: 119개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
```

`git status --short` 종료 0

```text
warning: unable to access 'C:\Users\user/.config/git/ignore': Permission denied
warning: unable to access 'C:\Users\user/.config/git/ignore': Permission denied
 M docs/contracts.md
 M locks/claude.lock.json
 M locks/codex.lock.json
 M src/content/text/ko.ts
 M src/core/combat.ts
 M src/core/engine.ts
 M src/ui/dom.ts
 M src/ui/main.ts
 M styles/base.css
 M tests/_fixtures/battle.golden.json
 M tests/_fixtures/campaign.golden.json
 M tests/_fixtures/interactions.golden.json
 M tests/core/campaign.test.ts
 M tests/core/contracts.test.ts
 M tests/ui/view.test.ts
?? reviews/0051-barrier-persist-codex.md
```

## 4. 판정

통과

## 5. 발견사항

### F-1 · 높음 · 엔진 버전과 저장 호환성

- 근거와 결정 — engineVersion을 `m0-2b-v1`에서 `m0-2b-v2`로 올렸다. 같은 시드와 명령에서도 턴 시작 trace와 이후 상태 해시, 생존 여부가 달라질 수 있다. 같은 버전을 재사용하면 규칙 차이와 재현 오류를 구별하기 어렵다. RNG, 콘텐츠, 저장 스키마와 키는 그대로다.
- 재현 — replay.ts의 firstDifference는 trace와 상태가 같아도 버전 차이를 검출한다. tests/core/campaign.test.ts에서 동결본의 체크섬과 버전을 확인하고 같은 시작 입력으로 현 버전 payload와 대조했다. 이전 엔진의 정상 세이브를 기본 키에 넣고 load와 save를 각각 시도했다.
- 기대/실제 — 양쪽 모두 거부했다. save.ts가 기존 값을 restore한 뒤에만 백업과 쓰기를 수행하므로 기본 키와 기존 백업이 모두 보존된다. 이전 저장본이 남아 있으면 새 런도 해당 키에 저장할 수 없다. 자동 변환은 없다. 현재 엔진의 schemaVersion 1은 저장·재로드가 된다. save-v1.json의 변경 전후 SHA-256은 `e299854e635ca88237063a6cd35baa3e080ca0ea9738f4c058f2c398315863a3`이다.

### F-2 · 중간 · 턴 경계와 전투 수명

- 근거와 재현 — combat.ts의 clearBarrier 함수 및 양쪽 호출을 제거했다. src/core에서 barrier 대입과 감소, hit, checkEnd, map.ts의 afterCombat, engine.ts의 initial을 따라갔다. 기존 V4의 누출 2와 3은 방벽을 무시하고, 플레이어는 공격 4를 두 번 흡수한다.
- 기대/실제 — V4 잔량은 100−4−4=92, 적은 12다. 일반 공격과 사망 폭발에서만 hit가 min(보정 후 피해, 방벽)을 차감한다. 누출·과열의 흡수량은 0이다. 사망 시 별도 제거는 불필요하다. 사망자는 행동 대상에서 빠지고 폭발은 발생원의 방벽을 쓰지 않는다. 패배와 최종 승리는 종료 상태를 보존하고 일반 승리는 보상 진입 시 battle을 null로 바꾼다. 다음 전투는 양쪽 모두 0에서 새로 시작한다.

### F-3 · 중간 · golden 3개 갱신 사유와 범위

- 근거와 재현 — 0049 F-6을 재검증했다. 버전 변경 전 방벽 코드만 바꾼 상태에서 기존 npm run replay:golden은 종료 0, 12/12 통과했다. 버전 변경 뒤 battle은 victory, campaign은 seed 11로 N2에서 한 번 턴 종료, 전투마다 첫 장 사용, 카드 보상 건너뛰기, N3 second, N5 c03 강화, interactions는 cases별 interaction으로 독립 생성했다.
- 기대/실제 — 기존 파일의 barrier:clear는 각각 0회다. 최초 차이는 모두 engineVersion 불일치였다. 기존 JSON에서 버전만 바꾼 값과 메모리 후보 전체를 deepStrictEqual로 대조한 뒤 해당 문자열만 치환했다. trace 행 추가·삭제·수정 각 0건, commands·streams·turns·finalHash 동일이다.
- `battle.golden.json` — 공격만 있는 3턴 승리로 방벽 잔량이 없어 엔진 버전 1곳만 변경했다.
- `campaign.golden.json` — 공격 카드와 빈 유물 트리거로 방벽 획득이 없어 엔진 버전 1곳만 변경했다.
- `interactions.golden.json` — barrier 사례는 폭발 흡수 후 5−3=2, 과열 6은 HP만 차감하고 적 턴 시작 진입에서 멈춘다. 나머지도 제거 이벤트가 없어 엔진 버전 10곳만 변경했다.

### F-4 · 높음 · 고정 정책 승률 상승

- 근거와 재현 — tests/content/run.test.ts에서 첫 test 이전까지의 코드(전투·분기·drive·outcome·seeds)를 읽어 %TEMP%/barrier0051.mts에 복사했다. import 경로를 절대 URL로 바꾸고 세 정책별 집계만 덧붙였다. 변경 전과 후 같은 파일을 node로 실행해 각각 종료 0을 확인했다.
- 시드 순서는 1, 5, 7, 42, 101, 777, 1009, 2027, 4099, 8191, 12345, 20261230, 31337, 65537, 99991, 123457이다. 각 정책에서 승률은 victory 수 ÷ 16 × 100, 패수는 defeat 수, Nk 도달은 최종 노드 번호 ≥ k인 판수다. 순차 맵이고 guard는 모두 0이다.
- 기대/실제 — 승패가 모두 있는지 확인했다. 기본 정책은 25%에서 81.25%로 56.25%p 올랐다. 모든 정책에서 보스 도달과 승리가 늘었다. 고정 정책 16개 시드의 관측치이며 사람의 승률 추정치는 아니다. 수치 조정은 하지 않았다.

| 분기/휴식 | 전 승/패 | 후 승/패 | 전 N1~N6 도달 | 후 N1~N6 도달 |
|---|---|---|---|---|
| reward/heal | 4/12 | 13/3 | 16 16 16 16 14 14 | 16 16 16 16 16 16 |
| rest/heal | 2/14 | 12/4 | 16 16 16 16 14 14 | 16 16 16 16 16 16 |
| rest/upgrade | 2/14 | 8/8 | 16 16 16 16 13 13 | 16 16 16 16 15 15 |

### F-5 · 중간 · Claude 소유 설명

- 근거와 재현 — ko.ts의 barrier, 유물 주석, 설계서 REQ-40과 콘텐츠 시험 시드 주석을 대조했다.
- 기대/실제 — 턴 유지가 표시되어야 하나 기존 설명은 잔량 소멸을 말한다. Claude 소유 시험 실패는 없었다. 용어 설명 시험은 방벽의 유지 시점을 검증하지 않는다.

## 6. 필수 수정

Codex 소유 범위에 남은 수정은 없다. Claude에게 아래 정합성 수정을 요청한다.

- src/content/text/ko.ts의 방벽 설명을 턴 유지·공격 흡수·누출과 과열 우회에 맞춘다.
- src/content/relics/index.ts의 REQ-40 주석과 docs/design/m0-engine-requirements.md의 용어 정의, REQ-40, OPEN-2에 새 결정을 반영한다. 전투 사이 초기화 규칙은 유효하다.
- tests/content/run.test.ts의 고정 정책 4승 12패 주석은 이전 규칙의 기록으로 구분하고 현재 13승 3패를 표시한다. 다른 시드 집합의 과거 수치는 이번에 재측정하지 않았다.

## 7. 미해결 결정

없음.

## 8. 후속 재검토 결과

Claude 교차검토(0052) 뒤 Codex가 0053에 기록한다.

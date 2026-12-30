# 0024 M0 2-B 계약 확정 — Codex 자기검토

## 1. 대상 변경 / 기준 커밋

기준 커밋 `82f44e0a99b54035636794f879fe70bc8212064e`. 작성자 Codex, taskId `m0-contracts`, R-4 1단계다. CLAUDE.md 전문, 요구표, 0019~0023을 읽었다. ListAgents에는 /root만 보였으며 이 조회만으로 외부 세션 부재까지 증명할 수는 없다. 작업 전 변경은 locks/claude.lock.json 한 건이었다. 상대 락은 그 파일과 0025를 선언했다. 자기 락의 디렉터리 prefix 내 실제 변경 24경로는 §3 --files 인자와 같다. Git은 요청에서 허용한 조회만 사용했다.

## 2. 요구사항

요구 문서 REQ-1~52, VAL-1~10 및 SSOT §5·7에 따라 상태·효과·선언·UI 계약 네 가지를 확정하고 실제 전투·런에서 검사한다. §13 합성 9건과 V-7 재귀 대조, 기존 전투 golden의 변경 설명, 0022 F-4~8, 변조 실패와 해시 원복까지 포함한다. 콘텐츠 정의는 시험용과 계약 예시에 한정한다.

## 3. 검증 명령과 환경

2026-12-30 Windows PowerShell, D:\game, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. npm과 npx는 .cmd로 실행했고 자식 프로세스의 FORCE_COLOR를 해제했다. §9.1 호출자 측 카탈로그·모델 선택·응답 프로브 결과는 이 세션에 전달되지 않아 기재하지 않았다.

### 3.1 원복 후 실행 기록

```text
$ git log -1 --format=%H
82f44e0a99b54035636794f879fe70bc8212064e
exit=0
$ npx tsc --noEmit
exit=0
$ node --test "tests/**/*.test.ts"
✔ REQ-26b: extra shuffles preserve the combat sequence (10.6527ms)
✔ BattleState keys must match the stateHash projection in hash.ts (2.7641ms)
✔ canonical keys, ordered arrays, gameplay fields only (7.9658ms)
✔ accepted commands only: busy, duplicate, invalid target, hand, energy and terminal guards (12.3382ms)
✔ three attacks win immediately, displayed intents execute, zones conserve IDs (4.4709ms)
✔ placement order, defeat interrupts enemy actions and next selection (2.6368ms)
✔ zero cost, dead enemy cannot act or be selected again (3.0311ms)
✔ draw remaining cards before one refill, empty piles consume nothing (2.0346ms)
✔ FIFO children, explicit step and pending limits across drains (1.3796ms)
✔ first trace difference, either record end, state checkpoints and versions (12.3326ms)
✔ four battles and node reload reward/reward (84.3622ms)
✔ four battles and node reload reward/rest (37.7711ms)
✔ four battles and node reload rest/reward (28.863ms)
✔ four battles and node reload rest/rest (24.7136ms)
✔ frozen v1 reload and non-destructive refusal (3.6204ms)
✔ branch skip and heal clamp leave reward RNG untouched (1.8241ms)
✔ 올바른 소유자 경로는 통과한다 (114.1079ms)
✔ 다른 actor 소유 파일은 실패한다 (68.1143ms)
✔ 미지정 경로는 deny 정책으로 실패한다 (61.821ms)
✔ 상대 actor 락과 prefix 교집합이면 실패한다 (58.7245ms)
✔ ignored 패턴은 검사 대상에서 제외한다 (64.0527ms)
✔ actor 누락은 사용법 오류 2로 종료한다 (57.1077ms)
✔ --all 정책 감사는 actor와 상대 락 교집합을 검사하지 않는다 (57.3004ms)
✔ 만료된 상대 락은 경고하고 해제된 것으로 간주한다 (59.0337ms)
✔ 커밋 모드는 Agent 트레일러 actor로 변경 파일을 검사한다 (60.2112ms)
✔ zero base range는 최초 커밋 검사 경로를 허용한다 (55.4921ms)
✔ 커밋 트레일러 actor와 다른 소유 파일은 실패한다 (55.6966ms)
✔ Agent 트레일러가 없으면 커밋 검사가 실패한다 (69.7764ms)
✔ Agent 트레일러 값이 이상하면 커밋 검사가 실패한다 (71.4573ms)
✔ immediate cap, single floor, power stacking and zero normalization (10.0613ms)
✔ tick both sides only once, owner decay, barriers and fixed boss transition (4.0815ms)
✔ dead source and target cancel, all resolves live slots, intent death skips next roll (1.3589ms)
✔ lethal heat overrides last kill, lethal leak interrupts ticks (1.8837ms)
✔ draw excludes resolving, exhaust, barrier addition, retained hand and relic order (1.6195ms)
✔ queue limits abort the whole dispatch without committing (4.8619ms)
✔ burst reads dead source power and weak, heat bypasses still active vulnerable (0.9655ms)
✔ defeat during a card cleans resolving and discards pending draws (0.9524ms)
✔ reverse placement area deaths use placement for both hits and both pairs of triggers (0.9964ms)
✔ 초기 전송량은 정적 참조만 한 번씩 세고 dist 총량과 별도로 예산을 검사한다 (273.4528ms)
✔ CSS 주석 안의 url()과 @import는 정적 참조가 아니다 (56.3191ms)
✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (10.5856ms)
✔ replay golden campaign N1-N6 (10.1381ms)
✔ replay golden §13 base (5.7637ms)
✔ replay golden §13 V1 (1.4846ms)
✔ replay golden §13 V2 (1.2369ms)
✔ replay golden §13 V3 (2.0344ms)
✔ replay golden §13 V4 (1.8255ms)
✔ replay golden §13 V5 (1.1132ms)
✔ replay golden §13 V6 (2.0778ms)
✔ replay golden §13 V7 (1.7689ms)
✔ replay golden §13 barrier (1.4256ms)
✔ dark 테마에 필수 색 토큰이 모두 있다 (1.1731ms)
✔ dark 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.4048ms)
✔ dark 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (0.4072ms)
✔ dark 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.1748ms)
✔ light 테마에 필수 색 토큰이 모두 있다 (0.1078ms)
✔ light 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.087ms)
✔ light 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (0.1554ms)
✔ light 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.1768ms)
✔ 흰 글자 배경에 --rust 를 직접 쓰지 않는다 (0.3434ms)
ℹ tests 60
ℹ suites 0
ℹ pass 60
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 1074.8469
exit=0
$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test "tests/replay/**/*.test.ts"

✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (6.6786ms)
✔ replay golden campaign N1-N6 (5.801ms)
✔ replay golden §13 base (4.3644ms)
✔ replay golden §13 V1 (1.3651ms)
✔ replay golden §13 V2 (1.119ms)
✔ replay golden §13 V3 (1.3201ms)
✔ replay golden §13 V4 (0.7477ms)
✔ replay golden §13 V5 (0.6521ms)
✔ replay golden §13 V6 (1.2808ms)
✔ replay golden §13 V7 (0.8168ms)
✔ replay golden §13 barrier (0.7431ms)
ℹ tests 11
ℹ suites 0
ℹ pass 11
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 172.795
exit=0
$ node scripts/build.mjs
빌드 완료: dist/index.html, JS 10개, CSS 1개
exit=0
$ node scripts/smoke.mjs
smoke 통과: 12개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 49236 bytes
exit=0
$ node scripts/check-ownership.mjs --actor codex --all
통과: 80개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
exit=0
$ node scripts/check-ownership.mjs --actor codex --files "docs/contracts.md,locks/codex.lock.json,src/core/effect-queue.ts,src/core/engine.ts,src/core/hash.ts,src/core/replay.ts,src/core/rng.ts,tests/_fixtures/battle.golden.json,tests/_fixtures/battle.ts,tests/core/battle.test.ts,tests/replay/golden.test.ts,reviews/0024-m0-contracts-codex.md,src/core/combat.ts,src/core/map.ts,src/core/save.ts,src/core/types.ts,tests/_fixtures/campaign.golden.json,tests/_fixtures/campaign.ts,tests/_fixtures/interactions.golden.json,tests/_fixtures/interactions.ts,tests/_fixtures/save-v1.json,tests/core/campaign.test.ts,tests/core/contracts.test.ts,tests/replay/interactions.test.ts"
통과: 24개 경로 검사, 0개 ignored 제외 (actor codex).
exit=0
```

### 3.2 변조 시험 원문

각 파일 원본을 메모리에 보관하고 한 번에 한 곳만 변경했다. 전투는 trace[54], 런은 N2의 trace[78], 합성은 사례별 마지막 damage:dealt 한 행의 damage만 +1했다. 재귀 시험은 effect-queue.ts의 enqueue에서 drain 중이면 effect()를 즉시 호출하도록 바꿨다. 저장 fixture는 trace를 담지 않아 c01 한 곳을 c99로 바꿨다. 각 시험을 독립 프로세스로 실행하고 finally에서 바이트 복원 후 SHA-256 동등성을 검사했다.

```text
campaign tests/_fixtures/campaign.golden.json SHA256 a66395c38abde837e398cd619bba7b4c7dfccbfc647fcb21e5057a4a14e9fd29
node --test "--test-name-pattern=campaign N1" tests/replay/golden.test.ts
✖ replay golden campaign N1-N6 (10.794ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 188.3022

✖ failing tests:

test at tests\replay\golden.test.ts:16:1
✖ replay golden campaign N1-N6 (10.794ms)
  Error: turn=2 trace[78] 기대={"absorbed":0,"after":0,"before":17,"damage":21,"event":"damage:dealt","source":"c10","target":"unitA","turn":2} 실제={"absorbed":0,"after":0,"before":17,"damage":20,"event":"damage:dealt","source":"c10","target":"unitA","turn":2}
      at replayRun (file:///D:/game/src/core/replay.ts:49:25)
      at TestContext.<anonymous> (file:///D:/game/tests/replay/golden.test.ts:18:15)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 a66395c38abde837e398cd619bba7b4c7dfccbfc647fcb21e5057a4a14e9fd29
battle tests/_fixtures/battle.golden.json SHA256 8e7480e76c3a0c34f512ced62b8412671456ff501f285b95610381e5ae3f4243
node --test "--test-name-pattern=3턴 승리" tests/replay/golden.test.ts
✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (7.8276ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 172.2287

✖ failing tests:

test at tests\replay\golden.test.ts:9:1
✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (7.8276ms)
  Error: turn=2 trace[54] 기대={"absorbed":0,"after":5,"before":11,"damage":7,"event":"damage:dealt","source":"c01","target":"unitA","turn":2} 실제={"absorbed":0,"after":5,"before":11,"damage":6,"event":"damage:dealt","source":"c01","target":"unitA","turn":2}
      at replay (file:///D:/game/src/core/replay.ts:20:25)
      at TestContext.<anonymous> (file:///D:/game/tests/replay/golden.test.ts:13:3)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 8e7480e76c3a0c34f512ced62b8412671456ff501f285b95610381e5ae3f4243
base tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 base$" tests/replay/interactions.test.ts
✖ replay golden §13 base (3.7021ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 160.8803

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 base (3.7021ms)
  Error: turn=1 trace[20] 기대={"absorbed":0,"after":21,"before":27,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":21,"before":27,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V1 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V1$" tests/replay/interactions.test.ts
✖ replay golden §13 V1 (3.3315ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 155.901

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V1 (3.3315ms)
  Error: turn=1 trace[10] 기대={"absorbed":0,"after":0,"before":2,"damage":4,"event":"damage:dealt","source":"enemyA:leak_burst","target":"player","turn":1} 실제={"absorbed":0,"after":0,"before":2,"damage":3,"event":"damage:dealt","source":"enemyA:leak_burst","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V2 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V2$" tests/replay/interactions.test.ts
✖ replay golden §13 V2 (3.8254ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 191.0679

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V2 (3.8254ms)
  Error: turn=1 trace[20] 기대={"absorbed":0,"after":21,"before":27,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":21,"before":27,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V3 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V3$" tests/replay/interactions.test.ts
✖ replay golden §13 V3 (3.1793ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 157.6205

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V3 (3.1793ms)
  Error: turn=1 trace[20] 기대={"absorbed":0,"after":18,"before":27,"damage":10,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":18,"before":27,"damage":9,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V4 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V4$" tests/replay/interactions.test.ts
✖ replay golden §13 V4 (3.4818ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 179.7704

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V4 (3.4818ms)
  Error: turn=1 trace[12] 기대={"absorbed":0,"after":24,"before":30,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":24,"before":30,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V5 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V5$" tests/replay/interactions.test.ts
✖ replay golden §13 V5 (4.5952ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 181.4354

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V5 (4.5952ms)
  Error: turn=1 trace[17] 기대={"absorbed":0,"after":21,"before":27,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":21,"before":27,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V6 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V6$" tests/replay/interactions.test.ts
✖ replay golden §13 V6 (4.0742ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 167.5682

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V6 (4.0742ms)
  Error: turn=1 trace[30] 기대={"absorbed":0,"after":18,"before":24,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":18,"before":24,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
V7 tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 V7$" tests/replay/interactions.test.ts
✖ replay golden §13 V7 (3.9789ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 155.9087

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V7 (3.9789ms)
  Error: turn=1 trace[22] 기대={"absorbed":0,"after":0,"before":1,"damage":4,"event":"damage:dealt","source":"enemyB:leak_burst","target":"player","turn":1} 실제={"absorbed":0,"after":0,"before":1,"damage":3,"event":"damage:dealt","source":"enemyB:leak_burst","target":"player","turn":1} tail=[{"turn":1,"event":"death:confirmed","actor":"player","cause":"enemyB:leak_burst"},{"turn":1,"event":"queue:discarded","pending":2,"effects":"[\"enemyB:relic:circuit:draw\",\"probe:attack\"]","reason":"player_death"},{"turn":1,"event":"combat:end","result":"defeat"}]
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
barrier tests/_fixtures/interactions.golden.json SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
node --test "--test-name-pattern=§13 barrier$" tests/replay/interactions.test.ts
✖ replay golden §13 barrier (5.6467ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 172.8166

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 barrier (5.6467ms)
  Error: turn=1 trace[21] 기대={"absorbed":0,"after":24,"before":30,"damage":7,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1} 실제={"absorbed":0,"after":24,"before":30,"damage":6,"event":"damage:dealt","source":"status:overheat","target":"player","turn":1}
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63c94255808a854173881289b073485545604ee9355a80760677ff08c9fe7557
recursive src/core/effect-queue.ts SHA256 63ee4b4337f0d4f876e27f7fcf9a1c677a95466b83d0fd4c51e62e9f4f0d79f0
node --test "--test-name-pattern=§13 V7$" tests/replay/interactions.test.ts
✖ replay golden §13 V7 (4.32ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 157.4652

✖ failing tests:

test at tests\replay\interactions.test.ts:12:26
✖ replay golden §13 V7 (4.32ms)
  Error: turn=1 trace[21] 기대={"base":3,"effect":"leak_burst","event":"effect:resolve","source":"enemyB","target":"player","turn":1} 실제={"amount":1,"effect":"attack","event":"effect:resolve","source":"probe","target":"player","turn":1} tail=[{"turn":1,"event":"death:confirmed","actor":"player","cause":"probe"},{"turn":1,"event":"queue:discarded","pending":2,"effects":"[\"enemyB:leak_burst\",\"enemyB:relic:circuit:draw\"]","reason":"player_death"},{"turn":1,"event":"combat:end","result":"defeat"}]
      at TestContext.<anonymous> (file:///D:/game/tests/replay/interactions.test.ts:16:19)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 63ee4b4337f0d4f876e27f7fcf9a1c677a95466b83d0fd4c51e62e9f4f0d79f0
save tests/_fixtures/save-v1.json SHA256 e299854e635ca88237063a6cd35baa3e080ca0ea9738f4c058f2c398315863a3
node --test "--test-name-pattern=frozen v1" tests/core/campaign.test.ts
✖ frozen v1 reload and non-destructive refusal (2.9083ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 187.1255

✖ failing tests:

test at tests\core\campaign.test.ts:83:1
✖ frozen v1 reload and non-destructive refusal (2.9083ms)
  Error: Unsupported or damaged save
      at restore (file:///D:/game/src/core/save.ts:21:93)
      at load (file:///D:/game/src/core/save.ts:34:38)
      at TestContext.<anonymous> (file:///D:/game/tests/core/campaign.test.ts:87:15)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 e299854e635ca88237063a6cd35baa3e080ca0ea9738f4c058f2c398315863a3
```

## 4. 판정

**통과**

Codex 자기검토에 한한다. 기존 35건을 포함해 60건 통과, replay golden 11건 통과다. §13 미구현 사례는 없다. Claude 교차검토와 Codex 재검토가 남았다.

## 5. 발견사항

### 5.1 높음 · B4 전투 golden 변경 전수 대조

근거와 재현절차 — git show HEAD:tests/_fixtures/battle.golden.json의 SHA-256은 13985b30aeeb11954b18cd9f98c4923c048bbb7552ed2eb889341eeafe024d3b다. seed=20261230과 10장·3턴·비용 2·피해 6을 유지한 채 battle.ts의 victory를 재생한다. 두 JSON의 trace를 아래 삽입·삭제만큼 정렬한 뒤 각 행 JSON을 비교했다. 행 번호는 0부터다. 최초 trace 차이는 1턴 [3]이다.

| 구 → 신 | 기대와 실제 및 변경 근거 |
|---|---|
| 3→3, 38→39, 74→76 | intent가 단일 피해 숫자에서 행동 ID로 바뀌었다. 복합 행동도 표시·실행을 일치시키기 위해서다. 옛 3,5,5에서 새 heavy,heavy,heavy로 변경. 새 combat 난수 0.82738137, 0.76163987, 0.51909064는 동일 가중치 두 후보 중 모두 두 번째다. 세 번째는 실행 전 사망한다. |
| 7~11→7~11 | F-4 해시 시드로 첫 손패 07 08 05 06 09 → 04 10 05 02 07. [9]는 동일하다. c07을 그대로 쓴다. |
| 17→17, 53→54, 90→92 | 일반 피해 파이프라인에 absorbed=0을 기록한다. 적 HP 17→11→5→0, 초과 피해에도 표시 피해 6이다. 마지막 source만 c08→c10이다. |
| 22,58 삭제 | end_turn 직후 player_action exit 중복 표기를 없애고 §13 T01→T02와 같이 바로 player_turn_end 진입을 기록한다. 승리 시 exit는 유지한다. |
| 24~27→23~26 | 첫 손패에서 c07을 뺀 버리기 순서 08 05 06 09 → 04 10 05 02. |
| 신 27·28,64·65 추가 | 각 턴 종료 ③·④를 모두 소진한 증거로 stage와 pending=0을 기록한다. 트리거가 없는 전투에서도 같은 경계를 검사한다. |
| 33→34, 69→71 | 적 공격에도 absorbed=0을 추가했다. 새 첫 intent로 HP 15→12→7이 15→10→5로 바뀐다. 두 번째 피해는 5로 유지된다. |
| 43~47→44~48 | 초기 셔플의 뒤 5장 01 02 10 04 03 → 03 01 08 06 09. c01 사용 유지. |
| 60~63→60~63 | c01 사용 뒤 남은 02 10 04 03 → 03 08 06 09 순으로 버린다. |
| 80~84→82~86 | 보충 셔플 입력은 사용 카드와 잔여 손패를 순차 버린 07 04 10 05 02 01 03 08 06 09다. 새 shuffle 난수로 08 09 04 05 10 → 03 04 10 01 09. |
| 89→91, 93→95 | 세 번째 손패에 c08이 없어 같은 정의의 c10으로 p3를 바꿨다. 두 이동 모두 해당 ID로 일치한다. |
| 91→93 | V-7 사인 추적을 모든 사망에 적용해 cause=c10이 추가됐다. |

두 행 삭제, 네 행 추가로 97→99행이다. 정렬 후 값이 달라진 행은 위 표의 33개다. 다른 행은 위치 이동 외에 동일하다. 셔플은 구 2·79 → 신 2·81로 장수 10, 누적 소비 9·18이 같다. 기존 테스트도 새 인스턴스 구조와 손패, intent ID, 인덱스로 옮겼다. 에너지 거부와 사망 대상 재선택에는 실제 첫 손패에 남은 c04를 써서 손패 부재로 인한 거짓 성공을 피했다.

- engineVersion m0-2a-v1 → m0-2b-v1은 단계·피해·로그·상태 계약 변경, contentVersion fixture-attack-v1 → fixture-attack-v2는 정의와 패턴 배열·설정 변경, rngVersion mulberry32-v1 → mulberry32-fnv32-v2는 XOR 대신 seed와 이름의 FNV-1a 32 파생 때문이다. map 621429734→3532021335, combat 3424161692→3691884894, reward 304915264→2834103888, shuffle 2941513060→3384997618이며 소비 횟수 0/3/0/18은 유지된다. 시작점 변경이 단일 주기 문제나 최소 간격까지 해결하지는 않는다.
- run_start의 단일 cardId와 문자열 배열을 인스턴스별 id/card/upgraded 및 빈 relics로 교체했다. p3 외 나머지 후속 명령은 유지했다. 체크포인트는 23ae56448f6d1ee8→c71611561fcfd056, d32dfe18f4910eff→41cbbc1971688ed8, a449d529eef589f1→0fb828417a81ff9a다. 마지막이 finalHash다. 새 난수 상태·카드 순서·HP 외에도 방벽, 0 제거 상태, 강화, 유물 순서, 적 정의·intent·패턴 위치와 단계가 투영된다.
- 재현 — BattleState 교체 후 기존 hash.ts에서 cardId만 제거하고 npx tsc --noEmit 실행 시 종료 2, hash.ts(26,5) TS1360이 barrier, statuses, deck, relics 누락을 검출했다. satisfies Record<keyof BattleState, unknown>을 유지하고 적에도 같은 가드를 추가했다. hash.ts와 키 테스트를 함께 갱신했다. F-5는 rules.energy/draw로 이동했고 7/1 설정 시험이 통과했다. F-6은 계약의 변경 사유·검산·변조·교차검토 절차로 반영했다.

### 5.2 높음 · V-7 엔진 중첩과 재귀 반례

근거와 재현절차 — interactions.ts의 setup("V7")은 적 두 체를 모두 HP 3·누출 3으로 만들고 플레이어 HP를 4로 둔다. 실제 resolve에 end_turn 하나를 넣고 성공한 드로우마다 시험용 공격 1을 등록한다. 일반 선언과 dispatch는 이 시험 옵션을 받지 않는다.

기대/실제 — 두 사망 확정과 네 등록이 끝난 뒤 A 폭발 4→1, A 드로우, 시험 피해 꼬리 등록, B 폭발 1→0이다. 사인은 enemyB:leak_burst, 폐기는 B 드로우와 probe:attack 두 건이다. 과열 코어는 ④ 자체가 취소되어 등록되지 않는다. 대기 목록에 미등록 코어를 추가하면 V-1의 pending=1 및 REQ-9와 모순된다. §3.2의 recursive 원문에서 turn=1 trace[21]의 실제 source는 probe이고 사인도 probe다. 폐기는 B 폭발과 B 드로우다. 동일한 pending=2만 보면 이 결함을 놓친다. 세 관측값을 각각 단언했다.

### 5.3 높음 · Claude가 우선 확인할 해석

근거와 재현절차 — §13.5는 취약 1을 주고 ②에서 감소시킨 뒤 ③의 폭발에는 배율 적용을 요구한다. 해결 시점 값만 읽으면 floor(3)=3, 방벽 2가 남아 실패한다. 폭발 등록 당시 취약 유무만 보존하고 방벽은 실제 해결 시 읽도록 정했다. 이것이 가장 약한 해석이다. 앞선 유물이 등록과 해결 사이에 취약을 새로 부여하는 확장 사례에서도 이 고정이 타당한지 교차검토가 필요하다.

기대/실제 — barrier에서 ② 취약 1→0, ③ floor(3×1.5)=4 흡수, ⑤ 과열 6 통과로 HP 24·방벽 1이다. 별도 시험은 취약 2에서 시작해 ⑤에도 취약을 남기고 죽은 적 출력 3·약화 2를 더해 폭발 6, 과열 6, HP 23을 확인한다. 치명 과열은 사망 뒤 상태 변경 금지와 즉시 패배를 우선해 초기화를 생략한다.

### 5.4 중간 · 합성 및 런 검증 범위

근거와 재현절차 — §3.1의 replay golden을 실행한다. §13 미구현 항목 없음. seed 1, 합성 턴 1, 실제 해결기에서 다음 적 턴 시작 진입 시 멈춘다. 승리 시 실제 combat:end 알림 직전까지를 비교하고 패배는 끝까지 본다. 합성은 검증과 해결 함수를 직접 호출하고 명령 기록·재진입은 별도 dispatch 시험이 검사한다. 기대 파일은 같은 구현으로 생성했으므로 고정 비교 외에 수치와 순서를 직접 대조했다.

| 사례 | 행 | 기대/실제 |
|---|---:|---|
| 기준 | 25 | 30−3−6=21, 셔플 직후 draw=[c11,c17,c04], hand와 discard는 비고 이후 c11 한 장. 셔플 1회에 난수 2개 |
| V-1 | 14 | 2→0, 드로우 1건 폐기, exit·코어 없음 |
| V-2 | 24 | 마지막 적이어도 21로 승리. 별도 HP 9에서 과열 패배 |
| V-3 | 25 | 30−3−9=18, 과열 제거 |
| V-4 | 17 | A 5→2, 누출 2, 셔플 없이 플레이어 24 |
| V-5 | 22 | 손패·버림 없음, shuffle 소비 0, HP 21 |
| V-6 | 34 | 두 확정 후 A·B 순으로 2회 폭발·2회 드로우, 셔플 1회, 30−6−6=18 승리 |
| V-7 | 26 | §5.2의 사인·순서·폐기 목록 |
| §13.5 | 26 | §5.3의 다른 피해 경로 두 개 |

런 golden은 합성과 별도로 N1~N6를 150행으로 고정했다. 네 전투에서 적 HP 17에 공격 20, N2에서만 적 공격 3으로 플레이어 31→28, reward 9·combat 5·shuffle 36·map 0회다. 다른 경로도 네 조합 모두 일반 전투 3회와 보스 1회를 거쳐 승리한다. 강화 c03만 보존, 재강화 거부, 소모 복귀, 유물 중복·후보 제외, 회복과 건너뛰기, 노드 재개를 검사한다. 저장은 메모리 저장소로 검증했다. v1은 입력 재실행 방식이라 이후 버전 변경 시 기존 입력 호환과 마이그레이션을 별도 검토해야 한다.

### 5.5 정보 · 3단계 착수 가능성 및 경계

근거와 재현절차 — docs/contracts.md의 축소 선언과 입력 코드 블록을 타입 제거 후 실제 createRun으로 실행해 run_start, map_select, end_turn이 기록됨을 확인했다. 카드·적·유물·맵 수량은 콘텐츠 테스트가 확인할 부분이다. 엔진은 소형 조합도 받는다.

기대/실제 — 요구표가 명시한 범위의 18카드·4적·3유물·6노드는 이 계약으로 선언 가능하다. 3단계 선언 자체, 브라우저 UI 배선, 공개 배포·플레이 판정은 이번 작업에 포함하지 않았다. 실제 18장의 효과 목록은 아직 없으므로 새 지속 카드 트리거나 임의 조건부 intent가 필요하다면 먼저 계약 검토가 필요하다. 의존성·툴체인 변경과 src/content 쓰기는 없다.

## 6. 필수 수정

자기검토 기준 없음. 구현 중 기존 테스트의 attack 이름 충돌을 해소했다. 소유자 감소 시험에서 과열 코어가 ④에 부여한 1을 빠뜨린 기대값도 보완하고 재실행했다.

## 7. 미해결 결정

오너에게 올릴 항목 없음. §5.3은 가역적인 순서 해석으로 Claude 교차검토 대상이다.

## 8. 후속 재검토 결과

미실시. 다음은 Claude 교차검토이며 이후 Codex 재검토가 필요하다.

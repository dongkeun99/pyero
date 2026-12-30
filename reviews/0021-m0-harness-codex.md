# 0021 M0 2-A 재현 하네스 자기검토 — Codex

## 1. 대상 변경 / 기준 커밋

`git log -1 --format=%H`로 확인한 HEAD는 `cd1d0f4b4f0d3aa0302d0358aad94d8146613a8a`다. R-4의 1단계이며 작성자는 Codex다. 작업 전 `git status --short`에는 Claude 락 수정만 있었다. ListAgents에는 /root만 보였다. 이 조회만으로 다른 세션의 부재를 증명할 수는 없다. 상대 락의 0022와 Claude 락은 건드리지 않았다.

`m0-harness` 락의 실제 대상은 아래 12경로다.

- `locks/codex.lock.json`
- `package.json`
- `src/core/rng.ts`
- `src/core/hash.ts`
- `src/core/effect-queue.ts`
- `src/core/engine.ts`
- `src/core/replay.ts`
- `tests/_fixtures/battle.ts`
- `tests/_fixtures/battle.golden.json`
- `tests/core/battle.test.ts`
- `tests/replay/golden.test.ts`
- `reviews/0021-m0-harness-codex.md`

## 2. 요구사항

CLAUDE.md §5·7, 요구표 §16, 0019 §5.10, 0020 F-R12에 따라 2-A만 검사한다. A1은 분리 시드·정규화·trace, A2는 적용 입력과 버전·최초 차이, A3은 공격 1종과 적 1종의 승패, A4는 고정 파일을 읽는 실제 golden과 변조 실패, A5는 동일한 운영·테스트 종료성 검사다. §13 합성 사례와 §14 노드 저장은 이번 관통 시험에 포함하지 않는다.

## 3. 검증 명령과 환경

2026-12-30, D:\game, Windows PowerShell 5.1.26100.10248, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. npm.ps1이 실행 정책으로 차단되어 npm·npx는 cmd.exe /d /c로 실행했다. 정책은 변경하지 않았다. 출력 색상은 자식 프로세스의 FORCE_COLOR를 해제했다. §9.1의 호출자 모델 선택·프로브 결과는 이 세션에 전달되지 않아 추정하지 않았다.

### 3.1 파일 변조와 매회 원복

원본 바이트를 메모리에 보관하고 각 회차마다 독립적으로 한 곳만 치환했다. 순서대로 finalHash 첫 글자 a→b, 2턴 c01 피해 6→7, trace를 그대로 두고 finalHash만 0 열여섯 자리로 바꿨다. 각 실행 직후 finally에서 원본 바이트를 다시 쓰고 Get-FileHash로 확인했다. 세 번 모두 종료 1이고 원복 후 SHA-256이 원본과 같다.

```text
original SHA256 13985B30AEEB11954B18CD9F98C4923C048BBB7552ED2EB889341EEAFE024D3B
$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test tests/replay/golden.test.ts

✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.1324ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 136.6863

✖ failing tests:

test at tests\replay\golden.test.ts:7:1
✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.1324ms)
  Error: 상태 단독 불일치 (최종 해시만, trace 동일) 1턴 일치, 2턴 일치, 3턴 일치 최종 기대=b449d529eef589f1 실제=a449d529eef589f1
      at replay (file:///D:/game/src/core/replay.ts:19:25)
      at TestContext.<anonymous> (file:///D:/game/tests/replay/golden.test.ts:11:3)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 13985B30AEEB11954B18CD9F98C4923C048BBB7552ED2EB889341EEAFE024D3B
$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test tests/replay/golden.test.ts

✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.1102ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 135.0449

✖ failing tests:

test at tests\replay\golden.test.ts:7:1
✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.1102ms)
  Error: turn=2 trace[53] 기대={"after":5,"before":11,"damage":7,"event":"damage:dealt","source":"c01","target":"unitA","turn":2} 실제={"after":5,"before":11,"damage":6,"event":"damage:dealt","source":"c01","target":"unitA","turn":2}
      at replay (file:///D:/game/src/core/replay.ts:19:25)
      at TestContext.<anonymous> (file:///D:/game/tests/replay/golden.test.ts:11:3)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 13985B30AEEB11954B18CD9F98C4923C048BBB7552ED2EB889341EEAFE024D3B
$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test tests/replay/golden.test.ts

✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.4246ms)
ℹ tests 1
ℹ suites 0
ℹ pass 0
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 131.8986

✖ failing tests:

test at tests\replay\golden.test.ts:7:1
✖ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.4246ms)
  Error: 상태 단독 불일치 (최종 해시만, trace 동일) 1턴 일치, 2턴 일치, 3턴 일치 최종 기대=0000000000000000 실제=a449d529eef589f1
      at replay (file:///D:/game/src/core/replay.ts:19:25)
      at TestContext.<anonymous> (file:///D:/game/tests/replay/golden.test.ts:11:3)
      at Test.runInAsyncScope (node:async_hooks:214:14)
      at Test.run (node:internal/test_runner/test:1106:25)
      at Test.start (node:internal/test_runner/test:1003:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:358:17)
exit=1
restored SHA256 13985B30AEEB11954B18CD9F98C4923C048BBB7552ED2EB889341EEAFE024D3B
```

### 3.2 원복 후 검증

```text
$ git log -1 --format=%H
cd1d0f4b4f0d3aa0302d0358aad94d8146613a8a
exit=0

$ npx tsc --noEmit
exit=0

$ node --test "tests/**/*.test.ts"
✔ REQ-26b: extra shuffles preserve the combat sequence (6.1996ms)
✔ canonical keys, ordered arrays, gameplay fields only (1.1673ms)
✔ accepted commands only: busy, duplicate, invalid target, hand, energy and terminal guards (3.6706ms)
✔ three attacks win immediately, displayed intents execute, zones conserve IDs (1.2289ms)
✔ placement order, defeat interrupts enemy actions and next selection (0.7716ms)
✔ zero cost, dead enemy cannot act or be selected again (0.7333ms)
✔ draw remaining cards before one refill, empty piles consume nothing (1.1396ms)
✔ FIFO children, explicit step and pending limits across drains (0.5909ms)
✔ first trace difference, either record end, state checkpoints and versions (3.6294ms)
✔ 올바른 소유자 경로는 통과한다 (73.3527ms)
✔ 다른 actor 소유 파일은 실패한다 (54.739ms)
✔ 미지정 경로는 deny 정책으로 실패한다 (54.9815ms)
✔ 상대 actor 락과 prefix 교집합이면 실패한다 (60.6204ms)
✔ ignored 패턴은 검사 대상에서 제외한다 (52.8401ms)
✔ actor 누락은 사용법 오류 2로 종료한다 (52.1674ms)
✔ --all 정책 감사는 actor와 상대 락 교집합을 검사하지 않는다 (55.7578ms)
✔ 만료된 상대 락은 경고하고 해제된 것으로 간주한다 (57.7105ms)
✔ 커밋 모드는 Agent 트레일러 actor로 변경 파일을 검사한다 (56.2468ms)
✔ zero base range는 최초 커밋 검사 경로를 허용한다 (57.0701ms)
✔ 커밋 트레일러 actor와 다른 소유 파일은 실패한다 (54.4644ms)
✔ Agent 트레일러가 없으면 커밋 검사가 실패한다 (54.4767ms)
✔ Agent 트레일러 값이 이상하면 커밋 검사가 실패한다 (53.7438ms)
✔ CSS 주석 안의 url()과 @import는 정적 참조가 아니다 (64.9173ms)
✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (5.443ms)
✔ dark 테마에 필수 색 토큰이 모두 있다 (1.3197ms)
✔ dark 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.4717ms)
✔ dark 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (0.4402ms)
✔ dark 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.1497ms)
✔ light 테마에 필수 색 토큰이 모두 있다 (0.0986ms)
✔ light 테마의 색 토큰 값이 전부 유효한 16진 색이다 (0.0845ms)
✔ light 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다 (1.0914ms)
✔ light 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다 (0.1044ms)
✔ 흰 글자 배경에 --rust 를 직접 쓰지 않는다 (0.3504ms)
ℹ tests 33
ℹ suites 0
ℹ pass 33
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 879.6106
exit=0

$ npm run replay:golden

> pyero@0.0.0 replay:golden
> node --test tests/replay/golden.test.ts

✔ replay golden — 3턴 승리, 보충 셔플과 최종 상태 (4.2641ms)
ℹ tests 1
ℹ suites 0
ℹ pass 1
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 123.7878
exit=0

$ node scripts/check-ownership.mjs --actor codex --all
통과: 65개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
exit=0

$ node scripts/check-ownership.mjs --actor codex --files locks/codex.lock.json,package.json,src/core/rng.ts,src/core/hash.ts,src/core/effect-queue.ts,src/core/engine.ts,src/core/replay.ts,tests/_fixtures/battle.ts,tests/_fixtures/battle.golden.json,tests/core/battle.test.ts,tests/replay/golden.test.ts,reviews/0021-m0-harness-codex.md
통과: 12개 경로 검사, 0개 ignored 제외 (actor codex).
exit=0

$ node scripts/build.mjs
빌드 완료: dist/index.html, JS 6개, CSS 1개
exit=0

$ node scripts/smoke.mjs
smoke 통과: 8개 파일, 음원 제외 27670 bytes
exit=0
```

### 3.3 빌드된 JS 추가 검사

다음 소스를 `node --input-type=module`의 표준 입력으로 넘겼다. 출력의 두 오류는 검사 코드에서 잡았다.

```js
import { readFileSync } from "node:fs";
import { replay } from "./dist/assets/js/core/replay.1d79d4fe226f.js";
import { EffectQueue } from "./dist/assets/js/core/effect-queue.1d79d4fe226f.js";
import { battle, victory } from "./tests/_fixtures/battle.ts";
const expected = JSON.parse(readFileSync("tests/_fixtures/battle.golden.json", "utf8"));
console.log(replay(battle, victory, expected).finalHash);
for (const width of [1, 2]) {
  const q = new EffectQueue();
  function loop() { for (let i = 0; i < width; i++) q.enqueue(loop); }
  q.enqueue(loop);
  try { q.drain(); } catch (e) { console.log(e.message); continue; }
  throw new Error("loop not detected");
}
```

```text
a449d529eef589f1
effect loop: step budget
effect loop: pending limit
exit=0
```

## 4. 판정

**통과**

Codex 자기검토 1단계에 한한다. 전체 33개 중 기존 23개와 신규 10개가 통과했다. 별도 golden 실행은 실제 테스트 **1개**다. Claude 교차검토와 Codex 재검토가 남았다.

## 5. 발견사항

### 5.1 높음 · 기존 golden의 공허한 성공 해소

- 근거와 재현절차 — 0019 §3의 이름 필터는 대상이 없어도 3개 파일을 성공으로 셌다. package.json에서 전용 파일을 직접 지정했다. §3.1처럼 battle.golden.json을 바꾸고 같은 npm 명령을 실행한다.
- 기대/실제 — 기대값이 틀리면 실패해야 한다. 세 번 모두 fail 1, 원복 후 pass 1이다. 0부터 세는 trace[53]의 기대 피해만 7로 바꿨을 때 실제 6과 갈린다. 최종 해시만 바꾸면 턴별 해시는 모두 같아 최초 턴을 꾸며내지 않는다. core 테스트에서 중간 턴 해시 차이와 양방향 끝 잘림도 검사한다.

### 5.2 정보 · REQ-52의 예시와 실제 시드

- 근거와 재현절차 — §13.0의 c11·seq=1을 복사하지 않았다. tests/_fixtures/battle.ts의 시드 20261230, pulse 한 종류의 c01~c10, unitA와 사용자 명령 6건을 재생한다. 덱 배열 앞이 맨 위다. 초기와 보충 셔플은 Fisher–Yates이며 draws는 누적 난수 소비 수다.
- 기대/실제 — 첫 손패는 c07 c08 c05 c06 c09, 두 번째는 c01 c02 c10 c04 c03, 세 번째는 c08 c09 c04 c05 c10이다. 셔플은 trace[2]·[79]에서 각각 10장, draws 9·18이다. c07·c01·c08의 비용은 매번 3에서 2를 지불해 1이 남는다. 피해 6씩으로 적 HP 17→11→5→0, intent 3·5·5 중 앞의 두 번만 실행해 플레이어 HP 15→12→7이다. 3턴 승리로 trace 97행이 끝난다. §13의 독립 합성 초기 상태 자체는 2-B에서 고정한다.

### 5.3 중간 · 재현 경계와 Claude 교차검토 중점

- 근거와 재현절차 — 가장 약한 부분은 **같은 엔진에서 최초 golden을 뽑았다는 점**이다. 변조 실패는 비교기가 작동함을 보인다. Claude는 §5.2의 손계산과 trace[90]~[96]의 사망 확정·큐 소진·resolving 정리·승리 순서를 독립 대조하고, 해시 투영에서 빠진 전투 값이 있는지 먼저 확인해 달라.
- 기대/실제 — 상태 해시는 명령 사이의 안정된 전투 값만 사용한다. 객체 키를 정렬하고 배열 순서를 유지한 UTF-8 JSON의 FNV-1a 64비트 값이다. UI·시간과 로그는 제외한다. 고정 설정은 contentVersion으로 식별하며 명령·버전·stream도 별도로 대조한다. 진행 턴은 현재 상태, 완료 턴은 적 턴 종료 직후 또는 전투 종료 시점이다. 해시는 23ae56448f6d1ee8 → d32dfe18f4910eff → a449d529eef589f1이다. 해시만으로 턴 내부의 정확한 차이 시점은 알 수 없다.
- 추가 재현 — REQ-26b 시험은 같은 시드에서 shuffle 900회 소비와 0회 소비를 비교한다. combat 100개가 전부 일치한다. 실제 전투에서도 2장 덱과 10장 덱의 셔플 소비가 달라도 combat 상태는 일치한다. 고정 공격 후보 한 개도 선택당 1회를 소비하도록 정했다. map·reward는 예약 상태다.

### 5.4 정보 · 종료 상한과 원자적 기록

- 근거와 재현절차 — 한 명령이 공유하는 효과 예산은 256회, 동시에 대기할 수 있는 효과는 64개다. 현재 공격은 행동당 1개, 요구표의 3체가 모두 행동해도 한 턴 종료 명령에 3개다. 대기 64는 3체 각각에 20개씩 파생돼도 수용하고, 256은 그 폭의 네 배까지 처리한다. 2-A에서 선택한 방어 한도이며 2-B 조합 시험에서 재평가한다.
- 기대/실제 — 자식 하나를 계속 붙이면 step budget, 둘씩 붙이면 pending limit 오류로 중단한다. §3.3에서 빌드된 JS로도 확인했다. 큐를 비워도 명령 예산이 갱신되지 않는다. 검증과 해결을 통과한 뒤에만 상태와 입력을 반영한다. 비용 부족 시 snapshot·로그·RNG 불변, 중복·재진입 거부, 자동 사건 미기록을 §3.2에서 확인했다.

### 5.5 정보 · 범위 및 2-B 인계

- 근거와 재현절차 — 작업 전후 `git status --short -uall`과 §3.2의 12경로를 대조했다. Git의 전역 ignore 읽기 권한 경고가 있었으며 기존 Claude 락 변경 외에 Codex 락 선언 밖의 변경은 보이지 않았다. 전투 정의와 기대값은 tests/_fixtures에만 둔다.
- 기대/실제 — 2-A는 기본 공격과 동일 적 종류의 배치순만 처리한다. 상태 5종·방벽 보정·유물·맵·보상·강화·저장·UI 연결을 추가하지 않았다. src/content와 docs/contracts.md는 그대로다. FIFO 단위 검사는 사망 연쇄의 통합 검증까지 보장하지 않는다.
- 2-B에서는 상태표, effect primitive, 카드·적·유물 선언, UI snapshot·command의 네 TBD와 효과 완전순서를 확정한다. §13 기준·V-1~V-7·§13.5를 실제 해결기로 검증하고 특히 V-7 사인과 폐기 목록을 확인한다.

## 6. 필수 수정

없음

## 7. 미해결 결정

없음

## 8. 후속 재검토 결과

Claude 교차검토 뒤 Codex가 3단계 재검토 결과를 채울 자리다.

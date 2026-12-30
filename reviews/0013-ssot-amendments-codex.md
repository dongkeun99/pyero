# 0013 SSOT 개정 4건 — Codex 교차검토

## 1. 대상 변경 / 기준 커밋

기준과 HEAD는 모두 `55437aa3b6af54ac891aceb69106192a6a7081c6` (`docs: add Codex cross-review of the worklog update`)이다. R-4의 2단계로 Claude의 `ssot-amendments` 작업 트리를 검토했다. 대상은 `CLAUDE.md` R-2.1·§3·§9.1·§9.3, `config/ownership.json`, `locks/claude.lock.json`, 미추적 `reviews/0012-ssot-amendments-claude.md`다. SSOT 전문과 0012를 먼저 읽었다.

## 2. 요구사항

0012 §6의 다섯 질문과 추가 질문 6~8을 아래 같은 번호로 판정한다. 0005 F-7의 원문, 검사기 구현, CI, 실제 이력과 작업 일지를 대조한다. 대상은 읽기만 하고 이 리뷰만 작성한다. 모델 호출·재로그인·전역 설정 변경은 하지 않는다.

## 3. 검증 명령과 환경

2026-12-30, D:\game, Windows NT 10.0.26300, Windows PowerShell 5.1, Node v24.12.0 (.nvmrc 일치), npm 11.7.0, TypeScript 5.9.3, codex-cli 0.180.0. 아래 수치는 0013 생성 전이다. Git 조회는 이번 요청에서 명시적으로 허용한 읽기 전용 범위로 제한하고 선택적 인덱스 갱신을 껐다.

| 명령 | 종료 | 실제 출력 |
|---|---:|---|
| `node scripts/check-ownership.mjs --actor claude --all` | 0 | 통과: 46개 경로 검사, 0개 ignored 제외 (전체 정책 감사). |
| `node scripts/check-ownership.mjs --actor codex --all` | 0 | 통과: 46개 경로 검사, 0개 ignored 제외 (전체 정책 감사). |
| `node scripts/check-ownership.mjs --actor claude --files CLAUDE.md,config/ownership.json` | 0 | 통과: 2개 경로 검사, 0개 ignored 제외 (actor claude). |
| `node scripts/check-ownership.mjs --actor codex --files docs/design/x.md` | 1 | 위반: docs/design/x.md: 소유자는 claude이며 현재 actor codex가 수정할 수 없다. |
| `node scripts/check-ownership.mjs --actor claude --files docs/notes/x.md` | 1 | 위반: docs/notes/x.md: 소유자가 지정되지 않은 경로다. config/ownership.json 에 소유자를 먼저 추가하라 (CLAUDE.md §3 동반 갱신). |
| `npx tsc --noEmit` | 0 | 출력 없음. PowerShell에서 npx.ps1 실행이 제한되어 cmd.exe /d /c로 실행 |
| `node --test "tests/**/*.test.ts"` | 0 | tests 23, suites 0, pass 23, fail 0, cancelled 0, skipped 0, todo 0, duration_ms 970.8697 |

Claude의 모든 `--files` 실행에는 `경고: codex 락이 만료되었거나 만료 시각이 잘못되어 해제된 것으로 간주한다.`도 출력됐다. 두 종료 1은 의도한 거부다.

추가 검사에서 같은 검사기의 `--actor <actor> --files <목록>`을 사용했다.

| actor | 목록 | 종료 및 출력 요약 |
|---|---|---|
| claude | `CLAUDE.md,config/ownership.json,locks/claude.lock.json` 및 여기에 0012를 추가한 경우 | 각각 0, 3개·4개 통과, ignored 0 |
| codex | `reviews/0013-ssot-amendments-codex.md` | 0, 1개 통과, ignored 0 |
| claude | `docs/design/x.md,docs/design/a/b.md,docs/design/a.log,root.log,dist/x` | 0, 3개 통과, ignored 2 |
| claude / codex | `docs/design/m0-engine-requirements.md` | 0, 1개 통과 / 1, 소유자는 claude |
| claude | `docs/notes/scratch.md`, `docs/Design/x.md` 각각 | 각 1, 소유자가 지정되지 않은 경로다 |
| claude | `docs/design/x.md`, `docs/user/x.md`, `docs/design/../contracts.md` 각각 | 각 0, 1개 통과 |
| codex / claude | `docs/contracts.md` | 0, 1개 통과 / 1, 소유자는 codex |

- `git status --short -uall`, `git diff --name-only`, `git diff --name-only 55437aa3b6af54ac891aceb69106192a6a7081c6`, 같은 기준의 `git diff`, `git diff --cached --name-only` 모두 종료 0. 두 이름 목록은 아래 M 세 경로와 같고 staged 출력은 비었다. 전역 ignore 접근 거부 및 세 파일의 LF→CRLF 예고 경고가 있었다.

~~~text
 M CLAUDE.md
 M config/ownership.json
 M locks/claude.lock.json
?? reviews/0012-ssot-amendments-claude.md
~~~

- `git log -1 --format='%H %s'` 종료 0, §1과 일치. `git log --format='%h %(trailers:only=true)'` 종료 0, 아래 순서로 6건. 세 번째 줄은 전부 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`이다.

| SHA | Agent | Reviewed-By-Agent |
|---|---|---|
| 55437aa | codex | claude |
| 2e1d4ca | claude | codex |
| c9c8579 | codex | claude |
| 3f556ee | claude | codex |
| 2a56168 | codex | claude |
| 7376b3e | claude | codex |

- `git ls-files --cached`와 `git ls-files --cached --others --exclude-standard` 종료 0, 각각 45·46줄. `Test-Path docs/design`은 False. Node에서 JSON rules 길이와 pattern Set 크기를 출력한 결과는 종료 0, `32 32`다.
- `codex.cmd exec resume --help`, `codex.cmd exec review --help` 각각 종료 0, 둘 다 `-m, --model <MODEL>`, `-o, --output-last-message <FILE>` 지원.
- `node --test --test-name-pattern="replay golden" "tests/**/*.test.ts"` 종료 0, tests 3, pass 3, fail 0. 출력은 check-ownership·smoke·color-tokens 세 파일명뿐이다. tests 아래 .ts에 해당 이름은 0건이다.
- `node scripts/smoke.mjs` 종료 0, `smoke 통과: 3개 파일, 음원 제외 13505 bytes`. 기존 dist의 HTML 2144, CSS 6598, JS 4763바이트와 일치한다. 쓰기 제한 때문에 빌드는 재실행하지 않았고 0012의 빌드 종료코드는 독립 확인하지 않았다.

## 4. 판정

**조건부 통과**. 설계 문서 등록과 트레일러 개정은 수용한다. R-2.1의 실행 책임과 §9.1의 거짓 성공 가능성이 남았다. §6 반영과 Claude의 3단계 재검토 전에는 커밋할 수 없다. 명시 규칙 완화 요청은 없었다.

## 5. 발견사항

### 1. F-1 — 높음 — 문서화는 순이득이나 0005 F-7 이관은 불완전하다

- **근거·재현절차** 0005 87~92행과 R-2.1을 대조하고 `inspectLock`을 따라가면 상대 actor 파일만 읽는다. 같은 actor 두 세션이 사전 조회를 함께 통과한 뒤 번갈아 선언하면 마지막 선언만 남는다. 0012의 “한 파일만 읽는다”는 설명에서 그 파일은 상대 락이다.
- **기대/실제** 별도 runtime lease, 원자적 wx, sessionId, PID/host, 생성·heartbeat·만료 시각, 정상 해제, stale 회수 기록, sessionId 단독의 한계와 별도 게이트는 정확하다. 그러나 원문의 **저장소/worktree당 쓰기 가능한 Claude coordinator 한 명, 나머지 읽기 전용, coordinator가 쓰기 가능한 모든 Codex 실행을 직렬화, 실행 전 wrapper가 lease 획득**이 빠졌다. 동시 쓰기만 금지하면 두 세션이 교대로 락을 덮을 수 있다. 읽기 전용 호출까지 중복 writer로 보는 설명도 과하다.
- **판정** 강제력 부재를 눈에 띄게 밝혀 잘못된 신뢰를 줄이는 효과가 크다. ListAgents는 참고 수단이다. 이 세션의 에이전트 목록에는 root만 보이고 별도 Claude 세션 부재는 입증할 수 없다. 중복 여부를 확인할 수 없을 때의 조정 책임까지 명시한다. worklog 3번의 규칙 추가는 이 보완 후 닫고 구현은 별도 게이트에 둔다.

### 2. F-2 — 낮음 — 머리말 유지에 동의한다

- **근거·재현절차** §2의 최상위 번호를 세면 R-1~R-6이고 R-2.1 제목에 종속 관계가 명시돼 있다.
- **기대/실제** 최상위 규칙 6개와 하위 조항의 구속력이 양립한다. “적용 범위를 좁히는 해설”이라는 0012의 이유는 부정확하다. 같은 actor의 세션까지 금지를 확장하되 상위 번호 수는 유지한다.

### 3. F-3 — 중간 — 이번 등록은 합성 검사로 종결 가능하다

- **근거·재현절차** §3의 양·음성 대조와 `--all` 후보 생성 코드를 비교했다. `--files`는 존재 확인 없이 입력을 검사한다. `--all`은 인덱스와 무시되지 않은 미추적 경로를 합치며 소유자 존재만 확인하고 actor 일치·락은 검사하지 않는다.
- **기대/실제** 등록만 한 가상 경로는 세지 않는다. 다만 디스크에서 지워져도 인덱스에 남은 경로는 셀 수 있다. 45는 추적 수와 같고 현재 감사 수는 0012 포함 46이다. 0012 생성 전 실행 시점은 확인할 수 없다. 더미 파일은 불필요하다. 첫 실제 문서에서 ci.yml의 전체 감사와 commit/range 검사를 확인한다.

### 4. first-match-wins 및 F-5 — 낮음 — 기존 정상 경로의 소유자 변화 없음

- **근거·재현절차** `globMatches`는 구분자를 정리하고 양끝을 고정해 대소문자를 구분한다. 말미 **는 슬래시를 포함하는 `.*`, 단일 별은 `[^/]*`다. `inspect`가 ignored를 먼저 제외한 뒤 `ownerFor`가 `rules.find`로 첫 일치를 택한다. §3의 중첩·대소문자·로그 대조로 확인했다.
- **기대/실제** 1부터 세면 contracts는 20번, public·design·user는 23·24·25번이다. 접두부가 서로 달라 교집합이 없다. 루트 `*.log`는 하위 로그에 매칭되지 않는다. Git의 .gitignore 적용은 별도다. 미등록 거부는 유지된다. JSON note와 표의 의미가 같아 F-5 중복을 수용한다. worklog 1번의 선행조건을 충족하며 §5의 엔진 계약·결정론·UI 경계는 그대로다.

### 4a. 검사기 기존 결함 — 중간 — 상대 경로가 다른 소유자로 판정된다

- **근거·재현절차** §3에서 Claude로 `docs/design/../contracts.md`와 `docs/contracts.md`를 각각 검사했다. `normalizePath`가 내부의 상위 디렉터리 이동을 처리하지 않는다.
- **기대/실제** 같은 파일이므로 둘 다 거부해야 하나 앞은 0, 뒤는 1이다. 직접 입력하는 사전 검사에 한정해 확인했다. Git이 열거하는 정상 경로의 판정에는 영향이 없다. Codex 소유 검사기에서 비정상 경로 거부와 회귀 테스트를 별도 게이트로 다룬다. 이번 Claude 수정 조건에서 제외한다.

### 5. R-1·R-2 — 높음 확인 항목 — Claude 변경 집합 적합

- **근거·재현절차** §3의 status·기준 diff·staged 목록을 JSON과 Claude 락에 대입했다. `ssot-amendments` 락은 2026-12-30 04:05:32 UTC부터 24시간이며 검사 시각 04:24 UTC에 유효했다.
- **기대/실제** 변경 4개 모두 Claude 소유이며 선언 5개 중 나머지 하나는 예정된 0014다. 미선언 변경 0개, Codex 소유 파일의 변경 줄 0개다. 도중 수정 후 복구나 선언 시점까지 현재 diff로 증명할 수는 없다.
- **절차상 한계** 기존 Codex 락은 12월 28일 만료됐고 0013이 없다. 이번 지시가 0013 외 쓰기를 금지해 Codex 락을 갱신하지 못했다. 0013의 소유권·상대 락 검사는 통과했으나 자기 락 선언을 대신하지 않는다. R-6의 전면 금지와 §9.1의 Git 직접 조회 사이 긴장도 기존부터 있다. 이번 읽기 조회 허용을 상시 예외로 해석하지 않는다.

### 6. §9.1 — 높음 — 호출 예시와 성공 조건을 수정해야 한다

- **근거·재현절차** §9.1 예시 네 개와 하단 지침 및 §3 CLI 도움말을 대조했다. 첫 예시는 검토에 read-only를 쓰고 resume·review에는 필수인 -m이 없다. 마지막 두 예시에 -o 적용 여부도 다르다.
- **기대/실제** 전역 설정을 보존하고 호출마다 확인한 모델을 지정하는 방침은 타당하다. 날짜가 붙은 11개 목록은 0012 등 당시 기록에만 보존하는 편이 낫다. §9.3 F-4처럼 예시와 선택 규칙을 분리한다. `gpt-6.3-astra`는 조회 시 존재하고 응답이 확인된 동안의 기본 후보로 수용한다. 영구 고정에는 반대한다. `codex-auto-review`라는 이름만으로 파일 작성과 §4 검토에 적합하다고 판단할 근거는 없다. 후보가 사라지면 현 카탈로그에서 선택하고 응답을 확인한다.
- **성공 조건** 종료 0과 출력 grep을 단독 근거로 배제하는 것은 타당하다. 하지만 이전 실행의 비어 있지 않은 파일이나 “작업 불가” 한 줄도 현 규약을 통과한다. 매번 새 -o 경로를 사용하고 비정상 종료·누락·공백은 실패 처리한다. 프로브는 기대 응답 전체 일치, 실제 검토는 이번 순번·기준 SHA·8절 순서·유효 판정·필수 답변과 허용 경로 외 변경 유무까지 대조한다. 호출 성공과 검토 통과를 분리한다.

### 7. 범위 확대 — 낮음 — §4상 수용한다

- **근거·재현절차** 0012 §1·§2·F-6·F-7과 락을 대조했다. 해명은 F-7 끝에 있다. 실패한 호출은 이미 있었으므로 “시도 전”이라는 표현은 맞지 않는다.
- **기대/실제** 유효한 2단계 산출물 이전에 같은 선언 경로 안에서 1단계 기록과 요청을 갱신했고 이번에 네 건 모두 검토했다. 기존 판정을 사후 전용하지 않았다. 0012 제목·§1·§7의 세 건과 “셋 다 같은 두 파일”은 최종 범위와 다르다. JSON 변경은 소유권 등록 한 건이다.

### 8. F-6 정정·F-7 — 높음 — 원인 범위와 검증 증거를 구분해야 한다

- **근거·재현절차** 제공된 HTTP 400의 `model_not_found / model_not_in_accessible_catalog`는 해당 계정의 당시 카탈로그 제외와 부합한다. 재로그인 뒤에도 같은 거부가 있었다는 기록은 인증 만료 단독 진단을 철회할 근거다. “모든 모델”은 시도한 후보로 한정해야 한다. 스냅샷에도 5.6-luna가 있다. 전면 퇴역이나 인증 상태 불변까지 입증되지 않는다. F-6 재현 명령에는 빈 파일을 확인할 -o가 빠졌다. 원 서버 로그·두 차례의 횟수·카탈로그 실측은 독립 재현하지 않았다.
- **기대/실제** F-7의 `2>&1 | grep`은 stdout과 stderr를 합치므로 프롬프트만으로 참이 될 수 있으나 stdout 단독 에코를 입증하지 못한다. OK를 BANANA로 바꿔도 같은 오류다. 출력 채널을 분리하고 무응답·빈 파일·과거 결과·오류 문구를 음성 대조로 삼아 §5의 6번 판정기를 확인해야 한다.
- **비유 판정** 타당하다. grep은 입력을 응답으로 오인하고 replay는 대상 테스트가 없어도 파일 3개가 통과한다. 메커니즘은 다르지만 목표 결과가 없어도 성공한다는 공통점이 있다. golden은 실제 일치한 테스트와 기대 trace·해시 검증이 실행됐는지 확인해야 한다.

### 9. §9.3·F-4 — 낮음 — 트레일러 개정 수용

- **근거·재현절차** §3의 6개 footer와 `actorFromMessage`를 대조했다. worklog의 4건은 당시 기록이다.
- **기대/실제** 세 줄과 상대 actor 조합이 6/6 일치한다. 작성자와 R-6의 커밋 수행자를 구분하고 실제 모델명·고정 주소·소급 변경 금지를 명시해 worklog 2번을 충족한다. 검사기는 Agent 한 줄만 강제하므로 나머지 두 줄은 수동 확인 대상이다. R-1·R-4·R-6 또는 §5를 완화하지 않는다.

## 6. 필수 수정

1. R-2.1에 0005 F-7의 단일 coordinator, 다른 세션의 읽기 전용, 쓰기 가능한 Codex 호출 직렬화와 실행 전 lease 획득 wrapper의 책임을 복원한다. 세션 확인이 불확실하면 기존 담당자와 조정한 뒤 쓴다고 명시한다. 구현은 별도 게이트다.
2. §9.1의 순수 질의와 파일 작성 검토 예시를 구분하고 resume·review까지 모델·출력 지정 규약을 일치시킨다. 고정 목록은 당시 기록으로 옮기고 현 카탈로그 조회와 후보 교체 절차를 명시한다.
3. §9.1의 “존재와 크기로만”을 폐기하고 §5의 6번처럼 새 출력·응답 내용·실제 리뷰·변경 범위를 검증한다. F-6의 -o 누락과 F-7의 혼합 스트림 근거를 정정하고 실패 대조 사례를 0014에 남긴다.
4. 0012 및 §9.1의 사실 범위를 바로잡는다. 최종 네 건과 파일별 범위, 45와 46의 측정 시점, 재로그인과 당시 계정에서 확인한 모델 거부 범위를 구분한다. 재검토 시점의 경로 수는 새로 측정한다.

## 7. 미해결 결정

없음.

## 8. 후속 재검토 결과

Claude가 채울 자리로 비워 둔다. R-1에 따라 실제 결과는 Claude 소유 `reviews/0014-ssot-amendments-claude.md`에 기록한다.

# 작업 일지 (Worklog)

폐로(廃爐) 개발 기록. **오너와 Claude가 함께 쓴다.** Codex는 읽기 전용이다 (R-1).

## 쓰는 법

- 최신 날짜가 **맨 위**다. 새 작업일은 `## YYYY-MM-DD` 섹션을 위에 추가한다.
- 4개 소제목을 고정으로 쓴다. 쓸 게 없으면 `없음`이라고 적고 섹션을 지우지는 않는다.
  - `### 한 일` — 어디까지 끝냈는지. "작업했다"가 아니라 **완료 상태**를 적는다.
  - `### 막힌 곳 / 에러` — 증상, 원인, 해결 여부. **해결 안 된 것도 적는다.** 오히려 그게 더 중요하다.
  - `### 다음 할 일` — 다음 세션이 이 줄만 읽고 바로 시작할 수 있게 적는다.
  - `### 메모 / 결정` — 왜 그렇게 했는지. 되돌릴 때 근거가 된다.
- 오너가 확정한 결정은 여기 말고 `CLAUDE.md` §10 결정 기록에 박는다. 여기엔 "D-10으로 올림" 정도만 적는다.
- 커밋 SHA, 명령어, 종료코드처럼 재현에 필요한 건 그대로 붙여넣는다. 요약하지 않는다.

---

## 2026-12-27 (일) — 프로젝트 셋업 · 저장소 생성 · 최초 푸시

### 한 일

**협업 규칙 확립**
- `CLAUDE.md` 작성 완료. 절대규칙 R-1~R-6, 소유권 표, 교차검토 프로토콜, 기술 계약, 배포 계약, M0 범위, 결정 기록 D-1~D-9.
- `AGENTS.md`는 `CLAUDE.md`를 가리키는 포인터만. 규칙 복제 없음.
- `config/ownership.json` — 기계가독 소유권 정책. `unmatched.policy: "deny"` (새 경로는 소유자 등록 전엔 통과 못 함).

**M0 툴체인 스캐폴딩 (Codex 소유)**
- `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `.nvmrc`
- `scripts/check-ownership.mjs`, `scripts/build.mjs`, `scripts/smoke.mjs`
- `.github/workflows/ci.yml`, `.github/workflows/deploy-pages.yml`
- `docs/contracts.md`
- `tests/core/check-ownership.test.ts`, `tests/core/node-shim.d.ts`, `tests/_fixtures/ownership/*`

**교차검토 라운드 (R-4)**
- `reviews/0001-m0-toolchain-scaffold-codex.md` — Codex 자기검토. 완료.
- `reviews/0002-m0-toolchain-scaffold-claude.md` — Claude 교차검토. **판정: 반려.** 치명 2건 포함 6건.
- `config/ownership.json`을 F-C1·F-C2 의미론에 맞게 수정 (Codex 요청 반영, Codex 동의).
  - `locks.expiryPolicy.onExpired`: `block-with-warning` → `warn-and-ignore`
  - `locks.scope` 추가: 락 검사는 `staged/files/commit/range`에만, `all`에서 제외
- `reviews/0003-...-codex.md` (Codex 재검토) — **이 세션에서 백그라운드 실행 중. 미완료.**

**GitHub 저장소**
- `gh` 인증 완료: `dongkeun99` (id `189620776`), scopes `repo`/`workflow`/`read:org`/`gist`
- 공개 저장소 생성: https://github.com/dongkeun99/pyero (D-9, `Rag-Project`와 동일하게 PUBLIC)
- `origin` 리모트 연결, homepage를 `https://dongkeun99.github.io/pyero/`로 설정
- 커밋 아이덴티티를 D-7대로 로컬 설정: `dongkeun <189620776+dongkeun99@users.noreply.github.com>`
- **커밋 0개.** §4 게이트 미통과라 아직 아무것도 커밋/푸시하지 않았다.

**상표 1차 검색 (§6.4-4)** — 아래 `메모 / 결정` 참고.

**— 23:45 업데이트: 최초 커밋·푸시 완료**

- actor별 경로 분리 커밋 2개 생성·푸시 (R-6):
  - `7376b3e docs: establish two-agent collaboration rules and project scaffolding` — `Agent: claude`
  - `2a56168 build: add deterministic toolchain, ownership enforcement, and CI` — `Agent: codex`
  - 트레일러 3종 포함: `Agent:` / `Reviewed-By-Agent:` / `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`
- `node scripts/check-ownership.mjs --actor claude --all` → **종료 0, 41개 경로 통과**
- **CI 실제 검증 (run 52121764717).** `reviews/0003`에서 가장 걸렸던 미검증 항목 2개가 실 저장소에서 통과했다:
  - `소유권 정책 감사` ✓ — F-C1 수정이 실제 CI에서 작동한다
  - `커밋별 소유권 강제` ✓ — F-C3의 `--range`가 커밋 2개를 각자 트레일러로 올바로 순회한다. 그전까지는 `--test-*` 플래그로 git을 우회한 검증밖에 없던 경로다
  - `타입검사` ✓ / `core/content/UI 테스트` ✓ / `replay golden` ✓
- GitHub Pages 설정 완료: `build_type: workflow`, source `main`, `https://dongkeun99.github.io/pyero/`. **아직 배포 안 됨** (`status: null`)

### 막힌 곳 / 에러

**1. `gh auth login --web`가 Claude Code 세션 안에서 실패 — 해결됨**
- 증상: `gh auth status` → `You are not logged into any GitHub hosts`
- 원인: 세션 내 `!` 실행은 비대화형(stdin이 null device). `--web`는 1회용 코드 표시 후 Enter를 기다리므로 그 지점에서 끊긴다.
- 해결: **별도 PowerShell 창**에서 직접 실행. `cd`도 `claude` 실행도 불필요 — `gh` 인증은 사용자 단위 keyring에 저장돼 디렉터리/세션과 무관하다.
- 교훈: 대화형 입력이 필요한 명령은 전부 별도 터미널에서.

**2. `check-ownership.mjs --all`이 항상 종료 1 (F-C1, 치명) — Codex 수정 중**
- `node scripts/check-ownership.mjs --actor codex --all` → 종료 1, 위반 7건
- 원인: 락 파일은 `.gitignore` 대상이 아니라 커밋된다. `--all`이 추적 파일 전체를 열거하면 상대 락에 선언된 모든 경로가 자동으로 교집합이 된다.
- 영향: **CI의 "소유권 정책 감사" 단계가 첫 푸시부터 무조건 실패한다.**

**3. 만료된 상대 락이 무관한 작업까지 전면 차단 (F-C2, 치명) — Codex 수정 중**
- 만료 판정이 경로 교집합과 무관하게 `violations`에 push된다.
- 락 `expiresAt`은 생성 +24h라 **설계상 반드시 만료된다.** 만료되는 순간 양쪽 에이전트가 자기 소유 파일조차 커밋 못 하는 자멸적 교착.

**4. CI에 소유권 강제가 전혀 없음 (F-C3, 높음) — Codex 수정 중**
- actor 불일치 판정에 `!options.all` 가드가 걸려 있는데 CI는 `--all`만 돌린다. 로컬 검사는 honor-system이라 실질 강제력 0.

**5. npm script가 actor를 하드코딩 (F-C4, 중간) — Codex 수정 중**
- `"check:ownership": "... --actor codex"`. Claude가 실행하면 **조용히 codex로 검사된다.** 틀린 답을 자신 있게 돌려주는 종류의 버그.

**6. `docs/contracts.md`가 코드와 불일치 (F-C5, 중간) — Codex 수정 중**
- 계약문은 "경로 충돌 시 조용히 덮어쓰지 않고 실패한다"인데 `build.mjs`는 `public → dist` 복사를 `dist/index.html` 작성보다 먼저 한다.
- 실측: **`fs.cp(..., {force:false, errorOnExist:true})`는 디렉터리에 적용되지 않는다.** 조용히 병합된다.

**7. 프로토콜 위반 자진신고 (R-1) — 원복 완료**
- Claude가 F-C2를 재현하려고 Codex 소유인 `locks/codex.lock.json`의 `expiresAt`을 직접 수정했다가 원복했다.
- 설계된 `--test-lock-file` 훅을 썼어야 했다. 이후 락 재현은 픽스처로만 한다.

**8. CI 빌드 단계 실패 — 예상된 것, 미해결**
- run 52121764717, 단계 `빌드`, 종료 1
- 로그: `빌드 준비가 끝나지 않았다. Claude 소유 파일을 추가한 뒤 다시 실행하라: src/ui/main.ts, index.html`
- `reviews/0003`이 예고한 그대로다. Claude 소유 입력이 들어오면 해소된다.
- **여파:** `Deploy GitHub Pages`가 `workflow_run` 트리거라 CI 실패로 **skipped**. 공개 URL은 아직 뜨지 않는다.

**9. Actions deprecation 경고**
- `actions/checkout@v4`, `actions/setup-node@v4`가 Node 20 타깃이라 Node 24로 강제 실행 중. 지금은 경고지만 `@v5`로 올려야 한다. Codex 소유(`.github/**`).

**10. §6.4 공개 게이트 — 부분 수행, 상표 항목만 미해결**

*(정정: 이 항목은 처음에 "push가 먼저 나갔다"로 적혀 있었으나 사실과 다르다. 작성한 세션이 다른 세션의 push 전 작업을 알지 못해 생긴 오류다.)*

- **secret scan은 push 전에 수행했고 실제로 뭔가를 잡았다.** `git grep`으로 토큰·키 패턴과 이메일을 훑어 `CLAUDE.md:319`의 오너 개인 Gmail을 발견했다. D-7이 막으려던 바로 그 노출이다.
  - 아직 push 전이라 `git update-ref -d refs/heads/main`으로 이력을 되돌리고 해당 줄을 고친 뒤 재커밋했다. 공개 이력에 개인 이메일이 올라간 적은 **없다**.
  - 재스캔 결과 noreply 외 이메일 0건, 토큰·키 0건.
- **라이선스·attribution 확인 완료.** 외부 에셋 0개, 제3자 코드 0개. `LICENSE`(MIT) / `LICENSE-assets`(CC BY 4.0) 둘 다 저장소에 있다.
- **미해결: 상표 KIPRIS 수동 조회.** `폐로`/`廃爐`/`PYERO`를 9류·41류로 확인해야 한다. JS 게이트라 자동 조회가 안 된다. USPTO·Steam·itch 1차 검색에서는 충돌이 없었다.
  - 저장소가 아직 거의 비어 있어 이름 변경 비용이 낮은 지금이 확인 적기다.

### 다음 할 일

**진행 중인 라운드 2개** (2026-12-27 23:45 기준 — 락 선언 상태)

| actor | taskId | 선언 경로 |
|---|---|---|
| claude | `m0-ui-bootstrap-rereview` | `index.html`, `styles/base.css`, `src/ui/main.ts`, `tests/ui/color-tokens.test.ts`, `reviews/0004-m0-ui-bootstrap-claude.md` |
| codex | `node-types-contract` | `package.json`, `package-lock.json`, `tests/core/node-shim.d.ts`, `reviews/0007-node-types-codex.md` |

미커밋 리뷰 파일: `0004-claude`, `0005-codex`, `0006-claude`, `0007-codex`.

**1. CI 초록불 만들기 — 최우선**
`src/ui/main.ts` + 템플릿 `index.html`이 들어가면 `빌드`·`정적 smoke test` 단계가 풀린다. 지금 `m0-ui-bootstrap` 라운드가 정확히 그 작업이다. §4 게이트 3단계를 통과한 뒤 커밋·푸시하고 **run 결과를 이 파일에 적는다.** 실패하면 원인도 적는다 — 그게 다음 라운드의 교훈이 된다.

**2. Pages 첫 배포 확인**
CI가 통과하면 `Deploy GitHub Pages`가 `workflow_run`으로 돌고 `https://dongkeun99.github.io/pyero/`가 뜬다.
- `gh api repos/dongkeun99/pyero/pages` 의 `status`가 `null`에서 바뀌는지 확인
- §6.2 실측 항목을 이때 함께 본다: **서브경로(`/pyero/`)에서 모든 URL이 동작하는지**(절대경로 `/assets/...` 금지), **정적 파일 경로 대소문자**(Windows 로컬은 통과하고 Pages에서 깨지는 사고 방지)

**3. 사후 secret scan (§6.4) — 이력이 2커밋뿐인 지금이 가장 싸다**
```
git log -p --all | grep -nEi "(api[_-]?key|secret|token|password|BEGIN .*PRIVATE KEY)"
gh api -X PUT repos/dongkeun99/pyero/vulnerability-alerts
```
GitHub Settings → Code security 에서 **secret scanning**과 **push protection**을 켠다. 공개 저장소는 무료다.

**4. 상표 KIPRIS 수동 조회**
`폐로` / `廃爐` / `PYERO`를 **9류(소프트웨어)·41류(게임 서비스)** 기준으로 http://www.kipris.or.kr 에서 직접 조회. JS 기반이라 자동 조회가 안 된다. 공개 push는 이미 나갔으므로 더 미룰 이유가 없다. 1차 웹 검색 결과는 아래 `메모 / 결정` 참고.

**5. Actions 버전 올리기**
`actions/checkout@v4` → `@v5`, `actions/setup-node@v4` → `@v5`. Node 20 deprecation 경고 해소. Codex 소유(`.github/**`)이므로 Codex에게 요청한다.

**6. `CLAUDE.md` §9.3에 `Co-Authored-By` 명시**
실제 커밋 2개에는 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`가 들어갔는데 §9.3 규약에는 없다. **SSOT와 실태가 어긋난 상태다.** §3이 "표와 JSON이 어긋나면 그 사실 자체를 결함으로 처리한다"고 정한 것과 같은 성격이다. 규칙 변경이므로 §4 게이트 대상.

**7. R-2에 세션 단일성 조항 검토**
오늘 두 Claude 세션이 같은 저장소에 동시 작업한 사고가 있었다. 아래 `메모 / 결정` 참고. 규칙 변경이므로 §4 게이트 대상.

**8. M0 수직 슬라이스 — §7**
**기능이 아니라 재현 하네스가 먼저다.** `시드 + 초기 덱 + 입력 로그 → canonical 해시 + effect trace`를 세우고, **공격 카드 1장 + 적 1종으로 전투를 관통시킨 뒤** 18장 / 4종 / 유물 3종 / 6노드 맵으로 늘린다.

> ⚠️ `npm run replay:golden`은 지금 **실제 golden이 없어 공허하게 통과한다** (`reviews/0003` §3: "현재 이름 필터 하네스 통과(실제 golden 없음)"). 이 하네스가 실제로 생기기 전까지 그 초록불은 아무것도 보증하지 않는다. 초록불을 안전으로 착각하지 말 것.

가장 버그가 숨기 좋은 곳은 §5.3이 지적한 **phase 경계의 중첩 trigger 해결 순서**다 (턴 종료 독 피해로 적 사망 → 사망 유물이 드로우 → 드로우 상태이상이 다시 피해). 개별 기능이 전부 통과해도 조합에서 실패하므로 effect trace와 상호작용 fixture를 먼저 깔아둔다.

**9. 오너 직접 플레이 판정 (§6.3) — M0 완료 조건**
자동 테스트는 정확성만 보증하고 **재미는 보증하지 않는다.** 오너가 직접 3판 이상 플레이해 선택의 명확성·긴장·반복 피로를 판정한다. 이건 에이전트가 대신할 수 없다.

### 메모 / 결정

**상표 1차 검색 결과 (§6.4-4) — 잠정 "충돌 없음", 단 권위 DB 미확인**

확인한 것:
- USPTO에 `PYERO` 정확 일치 없음 (검색 집계 사이트 경유). 유사한 `PYRO` 마크는 플라스틱 완구(만료), 구강청결제, 전자담배 등 **무관한 류**에 존재. 게임/소프트웨어 류(9류·41류) 아님.
- Steam·itch·웹에 `Pyero` 또는 `폐로`라는 제목의 게임 없음. `PYRO`(Yanfer, 2026-08-31, 2D 액션 플랫포머)는 제목·장르 모두 다름.
- 국내 덱빌딩 로그라이크 중 `폐로` 제목 없음 (프로스트 바운드, 로그북, 원 턴 킬, 크로노 아크 등과 충돌 없음).

확인 못 한 것 — **공개 전 수동으로 해야 함**:
- **KIPRIS (국내, 필수)**: http://www.kipris.or.kr → 상표 검색 → `폐로`, `廃爐`, `폐로게임`, `PYERO`를 각각 조회. 특히 **9류(소프트웨어)·41류(게임 서비스)**를 본다. JS 기반이라 자동 조회가 안 된다.
- **USPTO 공식**: https://tmsearch.uspto.gov → `PYERO`, `PYRO` 조회.

위험 평가:
- `폐로(廃爐)`는 "원자로 폐기"를 뜻하는 **일반 산업 용어**다. 기술적·서술적 표현은 특정인이 독점 등록하기 어렵고, 게임 제목으로 선점됐을 가능성도 낮다. **낮음.**
- 로마자 `pyero`가 `피에로(Pierrot/Piero)`와 시각·음성적으로 가깝다. Studio Pierrot은 41류에 마크를 보유한다. 철자가 다르고 장르도 겹치지 않아 **낮음~중간.**
- 지금은 저장소가 비어 있어 **이름 변경 비용이 사실상 0이다.** 충돌이 나오면 그때 바꾸면 된다.

**저장소를 private이 아니라 public으로 만든 이유**
D-5(공개 배포함) + D-9(지금 생성, `Rag-Project`와 같은 방식 — 그쪽도 PUBLIC) + §6.1(GitHub Free는 **공개 저장소에서만** Pages 게시 가능). 최종 상태가 어차피 public이고, 커밋 0개인 지금은 공개해도 노출되는 게 저장소 이름뿐이다. §6.4 공개 게이트는 "최초 공개 **push**" 기준이므로 아직 유효하게 남아 있다.

**이 세션(대화)은 버려도 된다**
진행 상태가 전부 `reviews/`, `locks/`, `config/ownership.json`, 그리고 이 파일에 있다. 대화 맥락에만 있는 정보는 없다. 단 백그라운드 Codex 프로세스는 세션의 자식이라, **돌고 있는 동안에는 세션을 닫으면 안 된다.**

**두 Claude 세션이 같은 저장소에 동시 작업한 사고**

오너가 gh 인증용으로 연 두 번째 세션(`game-08`)이, 진행 중인 세션이 있는 줄 모르고 `codex exec`를 중복 실행했다. `locks/codex.lock.json`의 `m0-toolchain-scaffold-rereview`는 22:58부터 있었고 두 번째 run은 23:04에 걸렸다. 같은 Codex 소유 파일에 run이 둘 걸린 셈이다.

결과적으로 `reviews/0003`은 정상 산출됐고 CI 소유권 검사도 통과했으므로 **실해는 없었다.** 그러나 운이 좋았던 것이지 체계가 막은 게 아니다.

**근본 원인: R-2는 "Claude 세션이 하나"라는 전제로 쓰여 있다.** 락은 actor 단위(claude / codex)이지 세션 단위가 아니다. Claude 세션 둘이 같은 actor 이름으로 동시에 움직이면 `check-ownership.mjs`가 구조적으로 못 잡는다. 락 파일 자체도 같은 경로를 공유하므로 나중에 선언한 쪽이 앞의 선언을 덮어쓴다.

후보 대응 — 어느 쪽이든 §4 게이트 대상:
1. R-2에 "Claude 세션은 동시에 하나만 저장소에 쓴다"를 명시한다. 가장 싸지만 강제력이 없다.
2. 락 스키마에 `sessionId`를 추가한다. 같은 actor라도 다른 세션이면 검출된다.
3. `codex exec` 실행 전에 상대 락의 `taskId` 중복을 검사기가 확인한다.

운영 교훈: **새 Claude 세션을 열기 전에 `ListAgents`로 같은 디렉터리의 다른 세션을 먼저 확인한다.** 오늘은 상대 세션이 먼저 연락해 와서 발견했지, 이쪽이 알아낸 게 아니다.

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

## 2026-12-27 (일) — 프로젝트 셋업 · 저장소 생성 · 최초 푸시 · 공개 배포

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

**— 00:00 업데이트: UI 부트스트랩 라운드 완료, 공개 배포 성공**

**`m0-ui-bootstrap` 라운드 (R-4 대칭 게이트 3단계 수행)**
- `0004-claude`(자기검토, **조건부 통과**) → `0005-codex`(교차검토, **조건부 통과**) → `0006-claude`(재검토, **조건부 통과**)
- **세 판정 모두 '조건부 통과'다.** 0006이 조건부인 이유는 F-C8(타입 shim)이었고, 그건 `0007`~`0009` **별도 게이트**에서 해소됐다. 별도 게이트의 해소가 0006의 형식상 판정을 자동으로 '통과'로 바꾸지는 않는다
- Codex 필수 수정 3건 반영: 빌드 식별자 토큰 미적용 / 대비 WCAG AA 미달 / 터치 영역 20.5px
- 대비는 Codex 보고를 믿지 않고 **WCAG 상대 휘도 공식을 직접 구현해 재계산**했다. 흰 글자 on `--rust`가 `3.70:1`로 Codex 수치와 정확히 일치했다. 수정 후 전 조합이 양 테마에서 4.5:1 이상 (최저: 라이트 `--warn` 4.61, 다크 `--coolant` on `--panel` 4.66)
- 신규 `tests/ui/color-tokens.test.ts` — Codex 권고(0005 F-6)대로 "범용 CSS 검사"가 아니라 **색 토큰 계약 검사**로 한정

**`node-types-contract` 라운드**
- `0007-codex`(자기검토) → `0008-claude`(교차검토, **통과**) → `0009-codex`(재검토, **통과**)
- 발단은 `npm test` 23/23 통과인데 `npx tsc --noEmit`이 **종료 2**였던 것. 손으로 쓴 `tests/core/node-shim.d.ts`에 `node:fs`와 `assert.ok`가 없었다
- 단순 누락이 아니라 구조 문제였다. shim이 Codex 소유 경로에 있으면서 **프로젝트 전역 타입을 지배**해, Claude가 자기 소유 테스트에서 새 Node API를 쓸 때마다 교차 요청이 필요했다. `reviews/0002` C2 원칙("한쪽의 일상 작업이 다른 쪽 소유 파일 변경을 유발하면 계약 위반")에 어긋난다
- Codex가 `@types/node@24.19.5` 도입 + shim 삭제를 선택. **런타임 의존성은 0 유지** (타입 전용 패키지)

**커밋·푸시 (R-6, actor별 분리)**
- `3f556ee feat(ui): add title screen, theme tokens, and color contract tests` — `Agent: claude`, 10경로
- `c9c8579 build: adopt @types/node, add build id token, fix CSS reference scan` — `Agent: codex`, 14경로
- 커밋별 소유권 강제 검사 각각 종료 0

**CI 전 단계 초록불 (run 52125083583, 16초)**
`소유권 정책 감사`(**43경로**) / `커밋별 소유권 강제`(24경로) / `타입검사` / `테스트 23` / `replay golden` / `빌드` / `정적 smoke test` 전부 통과.

> 로컬에서 같은 명령이 44경로로 나온다. `--all`은 `git ls-files --cached --others`라 **미추적 파일까지 센다.** CI는 커밋된 트리만 보므로 43이다(커밋 `c9c8579` 트리 = 43파일). 기록에는 CI 로그 값을 적는다.

**공개 배포 성공 (run 52125143684)**
- https://dongkeun99.github.io/pyero/ **HTTP 200**, 2202 bytes, 0.39s
- **빌드 식별자가 커밋 SHA와 일치**: `c9c8579410343bf147c1be9352e04e57584d62d0+content-m0-bootstrap` = 로컬 HEAD. §6.1 계약이 CI→배포 끝단까지 검증됐다
- 미치환 `{{PYERO_*}}` 토큰 0개
- 자산 2개 모두 서브경로에서 HTTP 200. **배포본 전송량 13,563 bytes** (1MB 예산의 1.3%) — CI·배포 smoke 로그와 실제 응답 합계(2,202 + 6,598 + 4,763)가 모두 일치한다
  - 로컬 빌드는 13,505 bytes다. 빌드 식별자가 `dev`라 HTML이 58바이트 짧다. **로컬 수치를 배포 수치로 적지 않는다**
- 브라우저 실측: 타이틀 화면 정상 렌더, 콘솔 오류 없음

**배포 전 서브경로 검증 (§6.2)**
로컬 정적 서버를 **GitHub Pages와 동일한 `/pyero/` 서브경로**로 띄워 `index.html`·해시 CSS·해시 JS가 전부 HTTP 200인 것을 push 전에 확인했다. 경로 대소문자는 `scripts/smoke.mjs`가 검사한다.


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

**8. CI 빌드 단계 실패 — 해소됨 (run 52125083583 초록불)**
- run 52121764717, 단계 `빌드`, 종료 1
- 로그: `빌드 준비가 끝나지 않았다. Claude 소유 파일을 추가한 뒤 다시 실행하라: src/ui/main.ts, index.html`
- `reviews/0003`이 예고한 그대로다. Claude 소유 입력이 들어오면 해소된다.
- **당시 여파:** `Deploy GitHub Pages`가 `workflow_run` 트리거라 CI 실패로 **skipped**(run 52121811831)되어 공개 URL이 뜨지 않았다.
- **현재:** run 52125083583 통과 → 배포 run 52125143684 성공. 공개 URL은 HTTP 200이다.

**9. Actions deprecation 경고 — 부분 해소**
- `actions/checkout@v4`, `actions/setup-node@v4`가 Node 20 타깃이라 Node 24로 강제 실행 중. `@v5`로 올렸다(커밋 `c9c8579`). 다만 배포 run 52125143684 에서 `configure-pages@v5`·`deploy-pages@v4`·`upload-artifact@v4` 가 여전히 Node 20 타깃이라는 경고가 남아 있다. 다음 할 일 7번.

**10. §6.4 공개 게이트 — 부분 수행, 상표 항목만 미해결**

*(정정: 이 항목은 처음에 "push가 먼저 나갔다"로 적혀 있었으나 사실과 다르다. 작성한 세션이 다른 세션의 push 전 작업을 알지 못해 생긴 오류다.)*

- **secret scan은 push 전에 수행했고 실제로 뭔가를 잡았다.** `git grep`으로 토큰·키 패턴과 이메일을 훑어 `CLAUDE.md:319`의 오너 개인 Gmail을 발견했다. D-7이 막으려던 바로 그 노출이다.
  - 아직 push 전이라 `git update-ref -d refs/heads/main`으로 이력을 되돌리고 해당 줄을 고친 뒤 재커밋했다. 공개 이력에 개인 이메일이 올라간 적은 **없다**.
  - 재스캔 결과 noreply 외 이메일 0건, 토큰·키 0건.
- **라이선스·attribution 확인 완료.** 외부 에셋 0개, 제3자 코드 0개. `LICENSE`(MIT) / `LICENSE-assets`(CC BY 4.0) 둘 다 저장소에 있다.
- **미해결: 상표 KIPRIS 수동 조회.** `폐로`/`廃爐`/`PYERO`를 9류·41류로 확인해야 한다. JS 게이트라 자동 조회가 안 된다. USPTO·Steam·itch 1차 검색에서는 충돌이 없었다.
  - 저장소가 아직 거의 비어 있어 이름 변경 비용이 낮은 지금이 확인 적기다.

### 다음 할 일

> 아래 1~5는 이전 판(23:45)의 1~5였고 **전부 처리되어 내려갔다.** 처리 결과는 `### 한 일`의 00:00 업데이트 참고.
> 남은 것만 다시 번호를 매긴다.

**1. M0 수직 슬라이스 — 다음 세션의 본 작업 (§7)**

**기능이 아니라 재현 하네스가 먼저다.** `시드 + 초기 덱 + 입력 로그 → canonical 해시 + effect trace`를 세우고, **공격 카드 1장 + 적 1종으로 전투를 관통시킨 뒤** 카드 18장 / 적 4종 / 유물 3종 / 6노드 맵으로 늘린다.

> ⚠️ `npm run replay:golden`은 지금 **실제 golden이 없어 공허하게 통과한다** (`reviews/0003` §3). 이 하네스가 생기기 전까지 그 초록불은 아무것도 보증하지 않는다. 초록불을 안전으로 착각하지 말 것.

가장 버그가 숨기 좋은 곳은 §5.3이 지적한 **phase 경계의 중첩 trigger 해결 순서**다. 콘텐츠 설계에서 이 연쇄를 **의도적으로 만들어** fixture로 강제 노출시킨다.

```
턴 종료
  → 누출 피해로 누출 군체 사망
    → 사망 트리거: 남은 누출 ×2 를 플레이어에게
    → 잔류 회로(유물): 카드 1장 드로우
  → 과열 코어(유물): 자신에게 과열 1
  → 과열 >= 6 판정: 피해 + 과열 0 으로 초기화
```

확인할 것: 사망 확정 뒤 누출이 한 번 더 감소하지 않는가 / 드로우로 draw pile이 비면 discard를 **정확히 한 번** 섞는가 / 사망 트리거 피해로 플레이어가 죽으면 이후 트리거가 실행되지 않는가 / 과열 초기화가 지정 phase당 정확히 한 번인가 / 같은 시드에서 동일 effect trace인가.

**착수 순서 — 이 순서를 지킨다 (Codex `0010` F-6 반영)**

전체 콘텐츠 설계를 통째로 먼저 올리면 스키마가 없는 상태에서 구체 선언이 굳어버린다. 반대로 콘텐츠 요구 없이 스키마를 정하면 Codex가 의미 입력을 못 얻는다. 셋으로 나눈다.

1. **Claude: 스키마 비종속 '기계 요구 / use-case 표'** — 구체 선언이 아니라 엔진이 지원해야 할 요구만. 최소한 각 효과의 trigger/phase, target 집합, 수치 연산, 중첩·상한·감소 시점, zone 이동, RNG stream 필요 여부, 적 intent 선택·고정 시점, 사망 후 취소 규칙, 카드 강화 delta, 그리고 **예시 command log와 기대 effect trace 순서**
2. **Codex: `docs/contracts.md` effect primitive 스키마 + core 타입·effect queue 계약 + 최소 replay harness** — 게이트 거침
3. **Claude: 그 계약에 맞춘 선언형 콘텐츠 전체** (카드 18장 / 적 4종 / 유물 3종 / 맵 6노드)

**선행조건:** 1번 산출물을 올릴 `docs/design/**`은 현재 소유자 미지정이라 `unmatched.policy: "deny"`에 걸린다. `config/ownership.json`**과** `CLAUDE.md` §3 소유권 표 **양쪽에** 등록해야 하며(§3이 둘의 불일치를 결함으로 규정한다), 이 등록 자체가 §4 게이트 대상이다.

**2. `CLAUDE.md` §9.3에 `Co-Authored-By` 명시**

실제 커밋 4개 전부에 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`가 들어갔는데 §9.3 규약에는 `Agent:` / `Reviewed-By-Agent:`만 있다. **SSOT와 실태가 어긋난 상태다.** §3이 "표와 JSON이 어긋나면 그 사실 자체를 결함으로 처리한다"고 정한 것과 같은 성격. 규칙 변경이므로 §4 게이트 대상.

**3. R-2에 세션 단일성 조항 추가**

오늘 Claude 세션 2개가 같은 저장소에 동시 작업했고 **같은 Codex 소유 파일에 `codex exec`를 2회 걸었다.** 결과는 일관됐지만(검증으로 확인) 규칙이 막은 게 아니라 운이 좋았다.

Codex가 `reviews/0005` F-7에서 방향에 동의하며 단서를 달았다. **기존 락 파일에 sessionId만 추가하는 것은 덮어쓰기 경쟁(TOCTOU)을 못 막으므로 불충분하다.** 추적되는 actor 락과 **분리된 runtime writer lease**를 원자적 exclusive-create(`wx`)로 획득하는 wrapper가 필요하다. lease에 `sessionId`, PID/host, 생성·heartbeat·만료 시각을 넣고 정상 종료 시 해제, stale 회수는 로그를 남긴다.

규칙 추가(Claude 소유)와 lease 검사기(Codex 소유)를 **별도 게이트**로 진행한다.

**4. 상표 KIPRIS 수동 조회 (§6.4-4) — 사람만 할 수 있음**

`폐로` / `廃爐` / `PYERO`를 **9류(소프트웨어)·41류(게임 서비스)** 기준으로 http://www.kipris.or.kr 에서 직접 조회. JS 기반이라 자동 조회가 안 된다. 1차 웹 검색 결과는 아래 `메모 / 결정` 참고. 저장소 내용이 아직 적어 이름 변경 비용이 낮은 지금이 적기다.

**5. GitHub 보안 기능 켜기 (§6.4 보강)**

`git grep` 기반 스캔은 push 전마다 수행하고 있으나 저장소 차원의 상시 보호는 아직 없다.
- Settings → Code security 에서 **secret scanning**과 **push protection** 활성화. 공개 저장소는 무료다
- `gh api -X PUT repos/dongkeun99/pyero/vulnerability-alerts`

**6. 세로 모바일 폭 실측 (§6.3) — 미검증 상태**

Chrome이 Windows 최소 창 너비 783px 아래로 리사이즈를 거부해 390px 폭을 실측하지 못했다. 레이아웃은 단일 컬럼 + `max-width: 44rem` + `flex-wrap`이라 동작할 것으로 보이나 **추정이므로 통과 처리하지 않았다.** 실제 기기나 다른 수단이 필요하다. M0 완료 조건(§6.3)이다.

**7. 배포 워크플로의 남은 Node 20 deprecation**

`actions/checkout`·`setup-node`는 `@v5`로 올렸으나, 배포 run 52125143684에서 `actions/configure-pages@v5`, `actions/deploy-pages@v4`, `actions/upload-artifact@v4`가 여전히 Node 20 타깃이라는 경고가 남았다. 지금은 경고일 뿐이다. Codex 소유(`.github/**`).

> ⚠️ **수정 대상을 잘못 고르기 쉽다.** 워크플로가 직접 쓰는 것은 `actions/upload-pages-artifact@v3`이고, 경고에 뜬 `actions/upload-artifact@v4`는 **그 composite action 내부 호출**이다. 우리 워크플로에서 직접 올릴 수 있는 것은 `upload-pages-artifact`와 `deploy-pages`뿐이다. (Codex `0010` F-7)

**8. 오너 직접 플레이 판정 (§6.3) — M0 완료 조건**

자동 테스트는 정확성만 보증하고 **재미는 보증하지 않는다.** 오너가 직접 3판 이상 플레이해 선택의 명확성·긴장·반복 피로를 판정한다. 에이전트가 대신할 수 없다.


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

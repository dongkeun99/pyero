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

## 2026-12-27 (일) — 프로젝트 셋업 · 저장소 생성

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

### 다음 할 일

1. **Codex `reviews/0003` 수령** → 백그라운드 완료 알림 대기.
2. **Claude가 `ci.yml` 전 단계를 직접 재실행해 검증.** Codex 보고를 액면가로 받지 않는다 — 0002에서 보고와 코드가 어긋난 전례가 있다. 특히 `--all`과 신규 `--commit`/`--range` 모드를 반드시 직접 돌린다.
3. **최초 커밋.** actor별로 경로 분리 staging해 2개 커밋 (R-6). 트레일러 `Agent:` / `Reviewed-By-Agent:` 필수 — F-C3 수정 후엔 CI가 트레일러 없는 커밋을 실패시킨다.
   - **주의:** 최초 커밋은 부모가 없다. `--range`가 initial commit에서 동작하는지 확인할 것 (빈 트리 `4b825dc642cb6eb9a060e54bf8d69288fbee4904`).
4. **push → CI 확인.** 빨간불이면 커밋 전 검증이 부족했다는 뜻이므로 원인을 여기 적는다.
5. **GitHub Pages 설정** — Settings → Pages → Source를 `GitHub Actions`로. (`deploy-pages.yml`이 이미 있음)
6. **상표 KIPRIS 수동 확인** (아래 메모의 절차).
7. **M0 수직 슬라이스 착수.** §7대로 **기능이 아니라 재현 하네스가 먼저다.** `시드 + 초기 덱 + 입력 로그 → canonical 해시 + effect trace`를 세우고, 공격 카드 1장 + 적 1종으로 전투를 관통시킨 뒤 콘텐츠를 늘린다.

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

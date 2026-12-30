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

## 2026-12-30 (수) — SSOT 개정 4건 · Codex 파이프라인 복구 · M0 1단계~2-B

### 한 일

**상태 점검 (세션 시작)**

저장소 clean, `main` = `origin/main` = `55437aa3b6af54ac891aceb69106192a6a7081c6`. 실행한 명령과 실제 출력:

```
node scripts/check-ownership.mjs --actor claude --all
  → 종료 0 | 통과: 45개 경로 검사, 0개 ignored 제외 (전체 정책 감사).
npx tsc --noEmit            → 종료 0
npm test                    → 종료 0 | tests 23 / pass 23 / fail 0
node scripts/build.mjs      → 종료 0 | 빌드 완료: dist/index.html, JS 1개, CSS 1개
node scripts/smoke.mjs      → 종료 0 | smoke 통과: 3개 파일, 음원 제외 13505 bytes
curl -s -o /dev/null -w '%{http_code} %{size_download}' https://dongkeun99.github.io/pyero/
  → 200 2202
```

- 배포본 `<meta name="pyero-build">` = `55437aa3b6af54ac891aceb69106192a6a7081c6+content-m0-bootstrap` — 당시 HEAD와 **전체 SHA 일치**. 미치환 `{{PYERO_*}}` 토큰 0개.
- **`src/core/` 와 `src/content/` 는 빈 디렉터리이고 구현 파일이 0개다** (2026-12-27 22:43 생성, `find src -type f` 결과는 `src/ui/main.ts` 하나뿐). 처음에 "`src/core/` 는 존재하지 않는다"고 적었으나 **틀렸다** — `-type f` 로만 확인해 빈 디렉터리를 놓쳤다 (`reviews/0016` 4번 지적, `test -d src/core` → TRUE).
- 엔진·RNG·리플레이·효과 큐 구현 0, 콘텐츠 0. 지금까지 완성된 것은 협업 규칙 + 툴체인 + 배포 파이프라인이고 **§7 기준 달성도는 0이다.**
- `npm run replay:golden` 은 여전히 공허하게 통과한다 (`--test-name-pattern="replay golden"` 에 걸리는 테스트 0개, 파일 3개가 그냥 통과로 집계).

**SSOT 개정 4건 — 게이트 `0012` → `0013` → `0014` 통과**

커밋 `0d01e7a`(Agent: claude, 5경로) / `57c2c40`(Agent: codex, 1경로), push 완료. 커밋별 소유권 강제 검사 종료 0 (6경로).

1. **`docs/design/` 소유권 등록** — `config/ownership.json` 과 `CLAUDE.md` §3 표 **양쪽**. `다음 할 일` 1번의 선행조건이 풀렸다.
   - 문구만 고치고 효과를 확인 안 하는 사고를 막으려 프로브 3종으로 검증했다:

     ```
     node scripts/check-ownership.mjs --actor claude --files docs/design/m0-engine-requirements.md
       → 종료 0 | 통과: 1개 경로 검사
     node scripts/check-ownership.mjs --actor claude --files docs/notes/scratch.md
       → 종료 1 | 위반: ... 소유자가 지정되지 않은 경로다
     node scripts/check-ownership.mjs --actor codex  --files docs/design/m0-engine-requirements.md
       → 종료 1 | 위반: ... 소유자는 claude이며 현재 actor codex가 수정할 수 없다
     ```

     즉 `docs/design/` 만 열렸고 **`unmatched: deny` 의 보호 범위는 줄지 않았다.**
2. **R-2.1 신설** — 저장소/worktree당 write-capable Claude coordinator 하나, 다른 세션은 read-only, 쓰기 가능한 `codex exec` 는 전부 coordinator가 직렬화.
3. **§9.3에 `Co-Authored-By` 명시** — 실제 커밋 6개 전부에 있었는데 규약엔 없었다. 이름은 그 커밋을 실제로 생성한 모델을 적고 **과거 커밋에 소급 수정하지 않는다.**
4. **§9.1 Codex 호출 규약 전면 개정** — 아래 `막힌 곳` 1번이 발단. 라운드 중간에 추가된 네 번째 건이다.

**GitHub 보안 상태 확인 (이전 `다음 할 일` 5번)**
- `secret_scanning` **enabled**, `secret_scanning_push_protection` **enabled**. 이전 기록 작성 시점 이후에 켜졌다.
- **남은 것:** `vulnerability-alerts` 는 GET → 404(비활성), `dependabot_security_updates` disabled.

**— 15:45 업데이트: M0 1단계 · 2-A · 2-B 완료**

오늘 커밋 10개 · 푸시 5회. CI·배포 전부 success. **커밋 시각은 15:45, 배포 확인은 15:50 전후다** — 아래 수치는 그 시점 측정값이다.

재현 명령과 종료값 (2-B 완료 시점, 로컬):

```
npx tsc --noEmit                      → 종료 0
node --test "tests/**/*.test.ts"      → 종료 0 | tests 63 / pass 63 / fail 0
npm run replay:golden                 → 종료 0 | tests 12 / pass 12 / fail 0
node scripts/build.mjs                → 종료 0 | JS 10개, CSS 1개
node scripts/smoke.mjs                → 종료 0 | 12개 파일, 초기 전송량 13505 bytes, dist 총량 49048 bytes  (로컬 식별자 dev)
node scripts/check-ownership.mjs --actor claude --all → 종료 0 | 82개 경로
```

CI·배포 근거: **2-A는 CI run `52691253519`(`82f44e0`), 2-B는 CI run `52697280188`(`45f0180`)**. 두 run 모두 전 단계 success이고 각각의 `workflow_run` 배포도 success다. 배포본 `<meta name="pyero-build">`가 매번 그 커밋 SHA와 일치했다.

```
45f0180 15:45 docs: cross-review M0 2-B and correct the contradictory barrier fixture   (claude, 3경로)
e33a2ed 15:45 feat(core): fix the M0 engine contracts and verify every section 13 fixture (codex, 25경로)
82f44e0 15:01 docs: add Claude cross-review of the M0 2-A harness                        (claude, 2경로)
2cc3306 15:01 feat(core): add the deterministic replay harness for M0 stage 2-A          (codex, 15경로)
cd1d0f4 14:27 docs: add Codex cross-review of the M0 engine requirements                 (codex, 2경로)
892d891 14:27 docs(design): specify M0 engine requirements and interaction fixtures      (claude, 4경로)
```

**M0 1단계 — 요구 문서 (`0018` → `0019` 반려 → `0020` 통과)**

`docs/design/m0-engine-requirements.md` 신규. **커밋 `892d891` 시점에는 REQ-1~51과 REQ-52a~d**였고(`git show 892d891:docs/design/...`로 확인), **REQ-52 본체와 REQ-53은 2-B 라운드(`45f0180`)에서 추가**됐다. 현재 REQ-1~53 · VAL-1~10 · OPEN 6건(Codex 전부 인수). `docs/design/**` 소유권 등록 이후 **이 경로의 첫 파일**이고, 등록이 실파일로 CI를 통과한 것도 이때가 처음이다(`reviews/0012` F-3이 "합성 프로브로만 검증됐다"고 남긴 항목).

게이트: `0018`(자기검토 **조건부 통과**) → `0019`(**반려**, 필수 수정 **총 6건**) → `0020`(재검토 통과).

`0019`의 **1번이 차단급이었다**: REQ-15는 누출을 "소유자 턴 종료"에 발동시켜 놓고 §13 fixture는 적의 누출을 **플레이어** 턴 종료에 발동시켰다. 적의 소유자 턴 종료는 적 턴 종료이므로 **계약대로 구현하면 그 계약이 요구하는 golden이 실패한다.** 누출을 플레이어 턴 종료 ②에서 전원 1회 처리로 통일하고 약화·취약 감소만 소유자 기준으로 분리해 해소했다.

나머지 5건: 자원 요구(초기 드로우·에너지·카드 비용·다수 적 행동 순서) **통째 누락**, 플레이어 턴 종료 밖의 승리 판정 시점 **없음**, 맵 분기가 경로마다 전투 횟수를 달라지게 함, REQ-6은 **월권으로 부분 반려**(등록 알고리즘은 Codex 소유), §13 fixture의 재현 조건과 변형 보강, 참조 오류 4건.

> **정정:** 초판에 "차단급 1건 + 그 외 6건"으로 적었는데 **이중 계산**이었다. `0019` §6은 누출 모순을 **포함해** 총 6건이다 (`reviews/0028` 5.3).

**M0 2-A — 재현 하네스 (`0021` 통과 → `0022` 조건부 통과 → `0023` 통과)**

`src/core/` **5파일**(rng·hash·effect-queue·engine·replay), 테스트 **35/35**. (자기검토 `0021` 초안 시점은 33/1이었고 필수 수정 3건 반영 후 `0023`과 2-A CI에서 35/1이 됐다.)

- named RNG stream 4종, canonical 해시(FNV-1a 64, 키 정렬), 레코더(적용된 canonical command만), 최초 차이 진단(턴 + trace 인덱스 + 상태 단독 불일치 구별)
- 공격 카드 1장 + 적 1종으로 3턴 승리 관통. fixture는 `tests/_fixtures/`에 뒀다 — `src/content/**`는 Claude 소유라 침범 0건
- **`npm run replay:golden`의 공허한 통과가 해소됐다.** 이전엔 `--test-name-pattern`에 걸리는 테스트가 0개였다

**변조 5종을 Claude가 직접 재현**(golden 백업 → 변조 → 확인 → 해시로 원복 대조): 최종 해시 한 글자 → `상태 단독 불일치`, `trace[53].damage` 6→7 → `turn=2 trace[53] 기대/실제`, 마지막 행 삭제 → `기대 레코드 끝`, 중간 삽입 → 인덱스 밀림, `streams.combat.draws` → `streams 불일치`.

**golden 수치를 fixture만으로 손 재계산**해 6건 일치 확인: 적 17→11→5→0, 플레이어 15→12→7, `5−6`을 0으로 자르는 HP 하한.

Claude 교차검토 필수 수정 3건 — **셋 다 "초록불이 거짓말하게 되는" 계열**:

1. `replay:golden`이 **단일 파일 경로를 하드코딩**했다. 2-B가 `tests/replay/`에 fixture 테스트를 추가하면 돌지 않는다 → glob으로 교체. probe 파일을 넣어 2개 실행을 확인했다
2. `smoke.mjs`가 **미참조 파일까지 "전송량"으로** 셌다. 13,505 → 27,670으로 뛰었는데 방문자 실제 전송량은 그대로였다 → **초기 전송량 / dist 총량 분리 보고**
3. `stateHash`가 `BattleState`를 **구조분해로 고정 열거**해, 새 게임플레이 필드가 조용히 해시에서 빠질 수 있었다 → Codex가 **`satisfies Record<keyof BattleState, unknown>`** 로 막았다. 제안한 런타임 가드보다 강하다 — `tsc`가 `hash.ts(26,5) TS1360`으로 **컴파일 타임에** 실패한다

**M0 2-B — 계약 확정 (`0024` 통과 → `0025` 조건부 통과 → `0026` 통과)**

`docs/contracts.md`의 **TBD 4개를 전부 확정**(163행). `src/core/`가 **9파일**로 확장(2-A의 rng·hash·effect-queue·engine·**replay** 5개 + types·combat·map·save 4개), 테스트 **63/63**, golden **12/12**. (자기검토 `0024` 초안 시점은 60/11이었고 필수 수정 1건 반영 후 `0026`과 2-B CI에서 63/12가 됐다.)

> **정정:** 초판에 "8파일"로 적고 목록에서 `replay.ts`를 빠뜨렸다 (`reviews/0028` 5.3).

- 상태 5종(누출·과열·출력·약화·취약) · 방벽 · 사망 트리거 · 유물 · 다수 적 배치순 · phase 하위 단계 전체
- 6노드 맵(N3·N5 분기), 카드/유물 보상, 휴식, 세이브 envelope(`pyero:save:v1` + backup + checksum + 비파괴적 거부, `save-v1.json` 동결)
- **§13 fixture 전부가 실제 해결기로 검증된다** — base · V1~V7 · barrier · modifiers

**§13 기준 trace가 설계 문서의 손으로 쓴 T01~T25와 25/25 순서 일치한다.** 요구를 먼저 적고 구현이 따라온 것이 확인됐다.

**V-7 재귀 치환을 Claude가 직접 수행**해 FIFO를 증명했다. `enqueue`가 drain 중 즉시 실행하도록 바꾸니:

| | FIFO (정상) | 재귀 (결함) |
|---|---|---|
| trace[21] | `leak_burst source=enemyB` | `attack source=probe` |
| 사인 | `enemyB:leak_burst` | `probe` |
| 폐기 목록 | `["enemyB:relic:circuit:draw","probe:attack"]` | `["enemyB:leak_burst","enemyB:relic:circuit:draw"]` |

**`pending=2`는 양쪽이 같다.** 개수가 아니라 내용과 사인이 판별한다. 이로써 `reviews/0022` F-7("엔진 경로에서는 중첩 효과가 발생하지 않는다")이 닫혔다 — 2-A에서는 `attack()`이 enqueue 직후 drain해 대기 길이가 1을 넘지 않았고 FIFO는 단위 테스트로만 증명됐다.

**2-A 이월 3건 반영 확인:** RNG 시드를 `"seed:name"`의 FNV-1a 32 파생으로(`rngVersion: mulberry32-fnv32-v2`), 에너지·드로우를 `battle.rules`로, golden 갱신 절차를 계약에 명문화("**변경 사유 없는 갱신은 반려한다**").

**F-2 수정이 여기서 값을 했다.** core가 9파일로 늘어 dist 총량이 크게 뛰었지만 **초기 전송량은 변하지 않았다.** 분리 보고가 없었다면 "전송량 3.6배"로 오독했을 것이다.

**로컬과 배포 수치를 구분해 적는다** (12/27 `메모`가 이미 남긴 교훈인데 초판에서 또 어겼다 — `reviews/0028` 5.3):

| 측정 | 초기 전송량 | dist 총량 | 빌드 식별자 |
|---|---|---|---|
| 로컬 (`npm run smoke`) | **13,505** | 27,670 → **49,048** | `dev` |
| CI·Pages | **13,563** | 27,728 → **49,106** | `<전체 SHA>+content-m0-bootstrap` |

차이 58바이트는 전부 HTML의 빌드 식별자 길이다. 배포본 실측: HTML **2,202** + CSS 6,598 + JS 4,763 = 13,563. **2,202는 HTML 단독 수치이지 전송량 총합이 아니다.**

**GitHub 보안·배포 액션 재확인(15:50):** `secret_scanning`·`push_protection` enabled 유지, `dependabot_security_updates` **disabled**, `vulnerability-alerts` **404(비활성)**. 배포 워크플로는 `configure-pages@v5`·`upload-pages-artifact@v3`·`deploy-pages@v4` 그대로다.

### 막힌 곳 / 에러

**1. Codex 모델 카탈로그가 교체돼 `codex exec` 가 전면 실패 — 해결됨**

- 증상: 교차검토 1·2차 시도가 **종료코드 0 + `-o` 출력 0바이트**로 끝났다. 리뷰 파일이 안 생긴 것으로만 알아챘다.
- 1차 오진: `~/.codex/auth.json` 의 `id_token` 이 3일 전(2026-12-27T14:17:13Z) 만료된 것을 보고 인증 만료로 단정 → **오너에게 재로그인을 요청했다.**
- **재로그인 후에도 똑같이 거부됐다.** 데스크톱 앱 번들 바이너리(0.144.2)로 호출해야 서버 원문이 나왔다:
  `HTTP 400 code: "model_not_found", subreason: "model_not_in_accessible_catalog"`
- 확인된 사실: `codex debug models` 가 반환한 **그 시점 그 계정의 접근 가능 카탈로그에 `gpt-5.6-sol` 이 없다.** 2026-12-30T04:2x UTC 실측 11개: `gpt-6.3-astra` · `gpt-6.2-astra` · `gpt-6.2-sol` · `gpt-6.1-terra` · `gpt-6.1-sol` · `gpt-6-astra` · `gpt-6-sol` · `gpt-6-luna` · `gpt-5.6-luna` · `gpt-reserve` · `codex-auto-review`. (같은 세션 후반 재조회에서도 동일한 11개였다.)
  - `gpt-5.6-luna` 는 남아 있으므로 **"5.6 세대 전면 퇴역"은 입증되지 않았다.**
  - **"전면 실패"는 이 세션에서 시도한 호출로 한정한다.** 시도한 후보는 `gpt-5.6-sol`·`gpt-5.6`·`gpt-5.6-codex`·`gpt-5.1-codex`·`gpt-5.1-codex-max`·`gpt-5.1-codex-mini`·`gpt-5.1`·`gpt-5.2`·`gpt-5.2-codex`·`gpt-5`·`gpt-5-codex`·`gpt-5-codex-mini`·`o3`·`codex-mini-latest` 이고 **전수 조사가 아니다.**
- 12/27 세션 rollout(`~/.codex/sessions/2026/12/27/rollout-2026-12-27T23-53-47-...jsonl`)에는 `payload.cli_version 0.180.0`·`payload.originator codex_exec`(`session_meta` 레코드), `payload.model gpt-5.6-sol`(`turn_context` 레코드)로 **정상 동작한 기록**이 있다.
- **단정하지 않는 것:** 사흘 사이 인증·구독이 불변이었다거나 카탈로그가 **유일한** 변경 원인이라는 것은 **증명되지 않았다.** 확인된 것은 (a) 12/27에 그 모델로 동작한 기록, (b) 12/30에 그 모델이 카탈로그에 없다는 조회 결과, (c) 재로그인으로 토큰을 새로 받아도 시도한 후보가 계속 거부됐다는 사실, (d) 그 시점 토큰의 구독 claim 이 `plus` / 2026-12-09~2027-01-09 였다는 것뿐이다. 서버 측에 다른 변화가 함께 있었을 가능성은 배제하지 못한다.
- 해결: `-m gpt-6.3-astra` 로 호출 성공(응답 실측 확인). **전역 `~/.codex/config.toml` 은 고치지 않았다** — 오너의 데스크톱 앱에 영향을 주고 앱이 다시 덮어쓴다.
- **교훈: 프로젝트 밖 요인으로 협업 파이프라인 전체가 멈출 수 있다. 사흘이면 충분했다.**

**2. 내 검증 프로브가 두 번 거짓 성공을 냈다 — 해결됨**

- 모델 후보를 훑으며 `codex exec` 출력을 `2>&1` 로 합쳐 센티넬을 grep했다. 1차 `OK`, 2차 `BANANA`. **두 번 다 "후보 전부 동작"이라는 정반대 결론**을 냈고, 그 거짓 목록을 §9.1에 적어놨다가 `-o` 재검증으로 발견해 정정했다.
- 원인을 처음엔 "stdout 에코"로 적었으나 **그것도 틀렸다.** 스트림 분리 실측:

  | | 프롬프트의 `France` | 답변 `Paris` |
  |---|---|---|
  | stdout | **0회** | 1회 |
  | stderr | **1회** | 1회 |

  에코는 **stderr**로 간다. 진짜 원인은 `2>&1` 로 stderr를 끌어들인 것이다.
- **교훈: 자동 검증 수단 자체를 검증하지 않으면 초록불이 아무것도 보증하지 않는다.** `replay:golden` 이 공허하게 통과하는 것과 같은 구조다.

**3. 오진으로 오너에게 불필요한 작업을 시켰다 — 교훈**

증상 하나(만료된 `id_token`)를 보고 원인으로 단정해 오너에게 재로그인을 요청했다. 재로그인 후에도 증상이 그대로였으니 **그 요청은 헛수고였다.** 실제 원인에 닿은 것은 `codex debug models` 와 데스크톱 앱 바이너리의 서버 원문이었고, 둘 다 **오너 없이 내가 돌릴 수 있는 명령**이었다. ("10초 만에 끝났다"고 적었던 것은 측정값이 아니라 추정이므로 걷어낸다 — `reviews/0016` 1번.)

**교훈: 오너를 움직이기 전에, 에이전트가 자기 권한으로 끝까지 좁힐 수 있는지부터 확인한다.** 특히 `codex debug models` 처럼 권위 있는 출처를 조회하는 명령이 있는데 증상만 보고 사람에게 넘긴 것이 잘못이다.

**4. heredoc 경유로 백슬래시가 소실 — 우회함**

`node - <<EOF` 로 넘긴 JS 소스에서 역슬래시 두 개가 하나로 접혀 문자열 리터럴이 깨졌다. 매칭 건수 assert를 걸어둔 덕에 **파일이 손상되기 전에 중단**됐다. 우회: 역슬래시를 `@@BS@@` 자리표시자로 넣고 `String.fromCharCode(92)` 로 치환. 긴 한국어 문서를 heredoc로 쓰는 것도 실패했으므로(이 항목을 쓸 때 실제로 겪음) **분량이 크면 파일 쓰기 도구를 쓴다.**

**5. Codex가 자기 락을 선언하지 못했다 (`0013` 라운드) — 다음 라운드에서 해소됨**

- `0013` 당시: 내가 프롬프트에 "네가 쓰는 파일은 리뷰 파일 하나뿐"이라고 못박아 **자기 락 갱신까지 막았다.** 그 시점 `locks/codex.lock.json` 은 12/28 만료 상태 그대로였고, Codex가 `0013` §5-5에 절차상 한계로 보고했다.
- **해소:** 바로 다음 라운드(`0016`) 프롬프트에서 허용 경로를 **자기 리뷰 파일 + `locks/codex.lock.json` 둘**로 바꿨다. Codex가 `taskId: worklog-crossreview` 로 두 경로를 선언하고 락을 갱신한 뒤 리뷰를 작성했다. 이후 교차검토도 이 방식을 따른다.
- **단 `0013` 당시의 선언 누락 자체는 소급 해소되지 않는다** (`reviews/0016` 6번).

**6. `check-ownership.mjs` 의 상대 경로 결함 — 미해결, Codex 소유 별도 게이트**

Codex가 자기 소유 검사기에서 발견: `normalizePath` 가 경로 내부의 상위 디렉터리 이동을 처리하지 않아 **`docs/design/../contracts.md` 와 `docs/contracts.md` 가 다른 소유자로 판정된다**(앞은 종료 0, 뒤는 1). 같은 파일인데 판정이 갈린다. Git이 열거하는 정상 경로에는 영향이 없고 직접 입력하는 사전 검사에 한정된다.

**7. 내가 심은 모순이 구현을 비틀었다 — 해결됨 (2-B)**

요구 문서 §13.5가 "플레이어 방벽 5, **취약 1중첩**"에서 사망 폭발이 `floor(4.5)=4`가 된다고 적었다. 그런데 **REQ-2 ②가 플레이어 소유 취약을 ③ 이전에 감소시킨다.** 해결 시점에 취약은 0이므로 **성립 불가한 기대값**이었다.

Codex는 모순된 요구 둘을 동시에 만족시키려 `combat.ts`에서 **등록 시점의 취약을 스냅샷**했다(`const exposed = !!s.statuses.vulnerable;`). 그 결과 한 피해 계산 안에 타이밍이 둘 섞였고, **등록과 해결 사이에 유물이 취약을 부여하면 무시**된다 — REQ-42e("상태는 부여 즉시 유효")와 충돌한다. Codex는 이 사실을 계약 문서와 코드 주석에 **숨기지 않고 명시**하고 교차검토를 요청했다.

**요구를 고치는 쪽을 택했다.** §13.5에서 취약을 빼고(판별력은 방벽만으로 온전하다 — 취약은 애초에 그 fixture의 목적이 아니었다), **REQ-53**("모든 피해 보정은 해결 시점에 읽는다. 한 피해 계산 안에 서로 다른 타이밍을 섞지 않는다")을 신설하고, 보정 경로는 **§13.6**으로 분리했다.

Codex의 수정이 권고보다 강했다: 스냅샷만 지운 게 아니라 **`hit()` 시그니처에서 덮어쓰기 매개변수를 제거**해, 되살리려 하면 `TS2554: Expected 3-4 arguments, but got 5`로 **타입 에러**가 난다. 회귀 테스트 2건도 추가했고 그중 `second queued burst sees vulnerable applied by the first death relic`는 Codex가 스스로 우려한 확장 사례를 그대로 박은 것이다.

**교훈: 요구 문서의 모순은 구현에서 하이브리드 규칙으로 나타난다.** 구현이 이상하면 요구를 먼저 의심한다.

**8. 내 검증·해석이 거짓 결과를 낸 사례가 누적 6건 — 미해결 습관 문제**

**아래는 전수가 아니라 기록에 남은 표본이다.** 전부 **대상이 아니라 내 검사 쪽**이 틀렸다. (리뷰 산출물 검증에서 정규식이 거짓 ✗를 낸 사례 등 리뷰에만 적힌 것이 더 있다 — `reviews/0028` 5.5가 누락을 지적했다.)

| # | 사례 | 결과 |
|---|---|---|
| 1·2 | `codex exec` 출력을 `2>&1`로 합쳐 센티넬 grep (`OK`, `BANANA`) | "후보 전부 동작" — 전부 거부였다 |
| 3 | 정규식이 굵은 글씨 위치를 놓침 (`**최종 HP 18**`) | 거짓 불일치 |
| 4 | 본문 산문을 trace 레코드로 셈 | "셔플 1회"를 2회로 읽음 |
| 5 | stream state를 **초기값**과 비교 (Codex는 런 종료 시점 값을 적었다) | 거짓 불일치 2건 |
| 6 | 파이프라인에서 `tail`의 종료코드를 읽음 | 종료코드 전부 무의미 |

**5번이 특히 위험했다** — Codex 주장이 틀렸다고 보고할 뻔했다. `map`·`reward`만 맞고 `combat`·`shuffle`만 틀린 **비대칭이 단서**였다(앞의 둘은 소비 0회라 초기=종료).

규칙으로 삼는다: **불일치가 나오면 대상보다 검사 쪽을 먼저 의심한다.** 아직 습관이 되지 않았다.

**9. 판별력 주장을 검산 없이 썼다 — 해결됨 (2-B)**

내가 신설한 §13.6에 "출력 3 → 피해 6, 단계마다 내리면 값이 달라진다"고 적었는데 **거짓**이었다. `floor(6×9/8)=6`이고 단계별 `floor(floor(6×3/4)×3/2)=6`으로 **같다**. 탐색하니 raw가 **5·9·10**일 때만 갈려서 출력 2(raw 5 → 단일 5 / 단계별 4)로 교체했다. **탐색 범위는 `기본 3 + 출력 1~7`, 즉 raw 4~10이다** — 전 구간 전수가 아니므로 그 밖에서도 갈리는 값이 있을 수 있다.

**교훈: 판별력 주장은 두 방식을 모두 계산해 비교한 뒤에 쓴다.**

**10. 하위 항목만 만들고 상위 요구를 빠뜨림 — 반복 실수**

`REQ-52a~d`만 있고 `REQ-52` 본체가 없었다. `reviews/0020` F-R9에서 **REQ-48에 똑같은 실수를 하고 고쳤는데 또 했다.** 번호 공백 검사가 두 번 다 잡았다. 기계 검사가 없었으면 둘 다 통과했을 것이다.

### 다음 할 일

> 15:45 기준으로 전면 갱신했다. 이전 판의 1번(M0 수직 슬라이스)은 1단계·2-A·2-B가 끝나 **3단계만 남았고**, 나머지는 번호가 밀렸다. **다른 문서에서 참조할 때는 날짜와 제목을 함께 적는다**(예: `2026-12-30 다음 할 일 — UI 배선`) — `reviews/0016` F-2가 영구 번호 대신 이 방식을 택했다. **날짜+번호만으로는 식별되지 않는다**: 같은 12/30 안에서도 2번이 이전 판의 lease에서 이번 판의 UI 배선으로 바뀌었다 (`reviews/0028` 5.2).

**1. 3단계: 콘텐츠 선언 (Claude 소유) — 다음 세션의 본 작업**

`docs/contracts.md`의 확정된 네 스키마에 맞춰 `src/content/**`에 선언한다. **기계 스키마는 계약 문서, 콘텐츠 요구(수량·효과 성격·창작 제약)는 `docs/design/m0-engine-requirements.md`와 `CLAUDE.md` §7·§8을 함께 본다** — 계약만이 근거는 아니다. **엔진은 이미 이 수량을 받는다**(계약이 "엔진은 소형 시험 설정도 받으므로 출시 수량은 콘텐츠 테스트가 별도로 검사한다"고 명시).

| 항목 | 수량 (`CLAUDE.md` §7) |
|---|---|
| 고유 카드 | 18장 (시작 덱 10장) |
| 적 | 4종 (일반 3, 보스 1) |
| 유물 | 3종 (시작 1, 획득 후보 2) |
| 맵 | 6노드, N3·N5 분기 |

**§8 하드 제약이 여기서 적용된다** — 카드·적·유물의 이름과 문구, 시각 표현은 **전부 독자 창작**이어야 하고 기존 상용작의 고유명사·문구·에셋을 복제하지 않는다. 한국어 표시 문구는 정의 ID로 연결한 별도 데이터로 둔다(계약 명시).

계약이 닫아 둔 것과 **열어 둔 것을 구분**할 것 (`reviews/0028` 5.2):

- **닫힘:** 지속 카드 트리거, **임의 조건부 intent**(플레이어 상태를 읽어 행동을 고르는 것). 18장 설계에 이게 필요하면 **계약 변경 게이트가 먼저**다.
- **열림:** **자기 HP 기반 보스 단계 전환은 지원한다**(`second` 필드). 보스는 **HP 50% 이하가 된 뒤 다음 intent 선택부터** 전환한다(REQ-25e·VAL-4). 초판에 "조건부 intent는 없다"고만 적은 것은 이 지원을 지워 설계 입력을 좁혔다.

**2. UI 배선 (Claude 소유)**

`src/ui/main.ts`가 `snapshot()`을 렌더하고 `dispatch(command)`로만 입력한다(`CLAUDE.md` §5.4). 현재 배포본은 **타이틀 화면뿐이고 2,202 bytes**다 — 엔진이 `index.html`에 연결돼 있지 않다.

계약의 Snapshot 스키마가 주는 것: `screen`(map/battle/reward/relic/rest/victory/defeat) · `index` · `hp` · `deck` · `relics` · `options` · `streams` · `battle`. 전투 중 입력 가능한 안정 단계는 `player_action`뿐이다.

§6.3 요건이 함께 걸린다: 키보드 조작·보이는 focus·충분한 대비·`prefers-reduced-motion`·semantic button·터치 입력과 최소 터치 영역·세로 모바일 반응형·**오류 화면(세이브 보존 + 커밋 SHA와 재현 로그를 복사 가능하게)**·기본 CSP·콘텐츠 문자열 `innerHTML` 삽입 금지·라이선스와 제3자 attribution 표기.

**3. runtime writer lease wrapper·검사기 (Codex 소유, 별도 게이트) — 미해결**

R-2.1은 여전히 **honor-system이고 기계적 강제력이 0이다.** 실행 전 wrapper가 원자적 exclusive-create로 lease를 획득하고 `sessionId`·PID/host·생성·heartbeat·만료를 담으며 정상 종료 시 해제, stale 회수는 로그를 남긴다. 기존 락에 `sessionId`만 더하는 것은 TOCTOU를 못 막는다 (`reviews/0005` F-7, `0013` F-1).

**4. `normalizePath` 상대 경로 처리 (Codex 소유, 별도 게이트) — 미해결 (실측 재확인 15:50)**

```
node scripts/check-ownership.mjs --actor claude --files docs/design/../contracts.md  → 종료 0  (결함)
node scripts/check-ownership.mjs --actor claude --files docs/contracts.md            → 종료 1  (정상)
```

같은 파일인데 판정이 갈린다. Git이 열거하는 정상 경로에는 영향이 없고 직접 입력하는 사전 검사에 한정된다 (`reviews/0013` §5-4a). **할 일은 비정상 경로 거부와 회귀 테스트 추가**다.

**5. 상표 KIPRIS 수동 조회 (§6.4-4) — 사람만 할 수 있음**

`폐로` / `廃爐` / `PYERO`를 **9류·41류** 기준으로 http://www.kipris.or.kr 에서 직접 조회. JS 기반이라 자동 조회가 안 된다. 1차 웹 검색 결과는 12/27 `메모 / 결정` 참고.

**6. GitHub 보안 — 절반 남음 (실측 재확인 15:50)**

`secret_scanning` **enabled** · `push_protection` **enabled** 유지. 남은 것:
- `gh api -X PUT repos/dongkeun99/pyero/vulnerability-alerts` (현재 GET → **404**)
- Dependabot security updates (현재 **disabled**)

**7. 세로 모바일 폭 실측 (§6.3) — 미검증**

Chrome이 Windows 최소 창 너비 783px 아래로 리사이즈를 거부해 390px를 실측하지 못했다. **UI 배선(2번)이 끝나야 실질적인 검증이 된다** — 지금 재볼 대상은 타이틀 화면뿐이다.

**8. 배포 워크플로의 Node 20 deprecation (Codex 소유) — 미해결 (실측 재확인 15:50)**

`deploy-pages.yml` 40·41·46행의 직접 참조는 `configure-pages@v5` · `upload-pages-artifact@v3` · `deploy-pages@v4` 그대로다.

최신 배포 run 경고 원문: `Node.js 20 but are being forced to run on Node.js 24: actions/configure-pages@v5, actions/deploy-pages@v4, actions/upload-artifact@v4`

**경고 대상과 직접 참조는 집합이 다르다** — 직접 올릴 수 있는 경고 대상은 **`configure-pages`와 `deploy-pages` 둘**이고, `upload-artifact@v4`는 `upload-pages-artifact`의 **내부 호출**, `upload-pages-artifact@v3`는 **경고 대상이 아니다**. 상위 버전 출시 여부는 별도 확인이 필요하다.

**9. 오너 직접 3판 이상 플레이 판정 (§6.3) — M0 완료 조건**

자동 테스트는 정확성만 보증하고 **재미는 보증하지 않는다.** 3단계와 UI 배선이 끝나야 가능하다.

### 메모 / 결정

**`codex exec` 호출 규약이 바뀌었다 — 다음 세션은 §9.1을 먼저 읽을 것**

- **모델 이름을 추측하지 말고 `codex debug models` 로 조회한다.** 그것이 유일한 권위 출처다. 카탈로그는 서버가 정하고 예고 없이 바뀐다.
- **특정 모델 이름을 `CLAUDE.md` 에 고정하지 않는다.** §9.3의 `Co-Authored-By` 모델명과 같은 표류 문제다. 그때그때 실측 결과는 해당 라운드 리뷰 파일에 남긴다.
- **종료코드로도 산출물 크기만으로도 성공을 판정하지 않는다.** 호출마다 새 `-o` 경로를 쓴다. 크기만 보면 직전 실행이 남긴 파일이나 "작업 불가" 한 줄도 통과한다.
- **호출 성공과 검토 통과는 별개다.** 검토 산출물은 순번·기준 SHA·§4.2의 8개 절과 순서·유효 판정 문자열·요청한 필수 답변·허용 경로 밖 변경 유무까지 대조해야 통과다. 이 규약을 `0013` 에 실제로 적용한 결과가 `reviews/0014` §3.1이다.
- 순수 질의(`-s read-only`)와 검토 요청(`-s workspace-write`) 예시를 분리했다. 기존 첫 예시는 `# 검토 요청 (읽기 전용)` 인데 **같은 절의 함정 목록이 "검토에 read-only를 쓰지 말라"고 명시**해 자기모순이었고, 그 상태로 두 라운드를 돌았다.

**교차검토가 실제로 값을 했다**

Codex `0013` 은 **조건부 통과 + 필수 수정 4건**을 냈다. 성격이 다른 둘로 나뉜다 (`reviews/0016` 1번이 내 최초 분류가 틀렸다고 지적해 정정한다).

**요구 이관 누락·표류 위험 (필수 ①②):**

- R-2.1에서 `reviews/0005` F-7의 **조직 규칙 세 가지(coordinator 단일성·다른 세션 read-only·쓰기 가능 호출 직렬화)를 통째로 빠뜨렸다.** lease 기술 요구만 옮겼다. "동시에 쓰지 않는다"만으로는 두 세션이 **교대로** 락을 덮는 경로가 남는다.
- 내가 §9.3에서 "모델명을 SSOT에 박으면 표류한다"고 지적해 놓고 **같은 라운드에서 §9.1에 모델 11개 목록을 박았다.** 동형 결함을 스스로 저질렀다.

**내 사실 오류 (필수 ③④):**

- **"`codex exec` 가 프롬프트를 stdout에 에코한다"가 틀렸다.** 에코는 stderr로 가고 stdout에는 최종 메시지만 나온다. 내 재현 명령이 `2>&1` 이라 스트림을 구분할 근거 자체가 없었다.
- **거부 범위·변경 범위·측정 시점을 과하게 단정했다.** "모든 모델"(실제로는 시도한 후보 한정), "3건"(최종 4건), "45경로"(측정 시점마다 다름).

자기검토만 돌렸으면 넷 다 통과했을 것이다. R-4의 대칭 게이트가 형식이 아니라는 증거다. 이 일지 자체도 `0016` 에서 **반려**를 받아 다섯 건을 고쳤다.

**`ListAgents` 는 부재를 증명하지 못한다**

R-2.1에 "다른 세션 확인"을 적었지만, 이 세션의 목록에는 자기 자신만 보인다. **참고 수단일 뿐이다.** 확인할 수 없으면 기존 담당 세션과 조정한 뒤 쓴다 (`0013` F-1).

**경로 수는 반드시 측정 시점과 함께 적는다**

`--all` 은 인덱스와 미추적 파일을 합쳐 세므로 **리뷰 파일을 쓸 때마다 수가 는다.** 이번 라운드에서 45(0012 전) → 46(0012 후) → 47(0013 후) → 48(0014 후)로 움직였다. 시점 없는 숫자는 다음 세션을 혼란시킨다.

**RNG stream은 시드 파생을 바꿔도 주기 분리가 되지 않는다**

2-A 교차검토에서 측정한 것: mulberry32가 state를 고정 홀수로 전진시키므로 네 stream이 **같은 등차수열의 오프셋**이다. 최근접 쌍이 골든 시드에서 3.6억 draw, 시드 0~299999 스캔 최악이 **39.4만 draw**(시드 33417)였고 실제 소비는 수십 draw라 M0에서는 무해하다.

2-B에서 시드 파생을 `seed ^ 상수`에서 `"seed:name"`의 FNV-1a 32로 바꿨지만(`rngVersion: mulberry32-fnv32-v2`) **이것은 시드 의존성을 없앨 뿐 주기 분리를 만들지 않는다.** 계약도 "시작점 해시는 주기 분리를 보장하지 않는다"고 그대로 적었다. **최소 간격은 시드마다 달라지므로 보장값이 아니다.**

`src/core/` 8파일(types·combat·engine·effect-queue·hash·rng·map·save), 테스트 63, golden 12. **계약(`docs/contracts.md`)의 TBD 4개가 전부 확정됐다.** 3단계 콘텐츠 선언의 유일한 근거는 그 문서다.

단 **UI에 연결돼 있지 않다.** 배포본은 여전히 타이틀 화면뿐이고 **CI·Pages 기준 초기 전송량은 13,563 bytes**(로컬 `dev` 빌드는 13,505)다 — `index.html`이 core를 참조하지 않으므로 빌드가 내보낸 core JS 9개는 방문자가 받지 않는다. `smoke`가 **초기 전송량과 dist 총량을 분리 보고**하므로 이 괴리는 로그에서 바로 보인다.

**게이트가 세 라운드 연속 실질적으로 걸렀다**

| 라운드 | 교차검토 판정 | 걸린 것 |
|---|---|---|
| 1단계 요구 | **반려** (필수 수정 총 6건) | 그중 1번이 REQ-15 ↔ §13 fixture 모순 — 계약대로 구현하면 golden이 실패하는 상태 |
| 2-A 하네스 | 조건부 통과 (3건) | 셋 다 "초록불이 거짓말하게 되는" 계열 |
| 2-B 계약 | 조건부 통과 (1건) | 폭발 취약 스냅샷 — **원인은 내 요구 문서** |

**세 번 다 자기검토를 통과한 뒤에 걸렸다.** 1단계 모순은 내가 `0018`을 조건부 통과로 내보낸 뒤 Codex가 찾았다. 2-B의 하이브리드는 **Codex가 자기검토 `0024` §5.3에서 스스로 "가장 약한 해석"이라 지목하고 교차검토를 요청해** 드러났다 — 작성자가 먼저 신고한 경우다.

> "작성자가 스스로는 못 잡았을 것"이라고 단정하지 않는다. 확인 가능한 것은 **자기검토 단계에서 걸러지지 않았다**는 사실까지다 (`reviews/0028` 5.3).

**"통과는 증거가 아니다"를 판정 기준으로 쓴 결과**

2-A·2-B 프롬프트에 **"기대값을 일부러 틀리게 바꿨을 때 실패해야 한다"** 를 합격 요건으로 박았다. 실제로:

- 2-A: 변조 5종을 Claude가 직접 재현
- 2-B: V-7 재귀 치환, §13.6 단계별 내림 치환을 Claude가 직접 수행
- Codex도 변조 12/12를 수행하고 원복 해시를 대조

**통과만 확인했다면 2-A의 `replay:golden` 하드코딩과 `smoke` 지표 오염은 전부 초록불 아래 숨었을 것이다.**

**요구 문서의 모순은 구현에서 하이브리드 규칙으로 나타난다**

2-B의 폭발 스냅샷이 그 사례다. **구현이 이상하면 요구를 먼저 의심한다.** 고칠 곳이 구현이 아니라 요구인 경우가 있다.

**타입 가드와 런타임 테스트는 막는 대상이 다르다**

`stateHash`의 `satisfies Record<keyof BattleState, unknown>`와 `hit()`의 매개변수 제거 둘 다, 결함을 **그 형태 그대로** 되살리려 하면 `tsc`가 막는다. 내가 제안한 런타임 가드보다 Codex의 선택이 나았다.

**다만 보장 범위를 과장하지 않는다** (`reviews/0028` 5.4):

- 타입검사와 테스트는 **둘 다 CI 단계**다. "테스트는 건너뛸 수 있고 타입검사는 못 건너뛴다"는 초판 서술은 **틀렸다** — 어느 쪽도 CI에서 생략되지 않는다.
- `satisfies`는 **키 집합 누락만** 잡는다. 필드를 `hash.ts`에 추가했지만 **값을 잘못 투영하는 것**은 못 잡는다.
- `hit()` 시그니처는 **인자 개수**를 막는다. 매개변수를 다시 추가하면서 되살리는 것은 막지 못한다. 그래서 회귀 테스트 2건이 함께 필요했다.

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

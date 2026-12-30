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

## 2026-12-30 (수) — SSOT 개정 4건 · Codex 파이프라인 복구 · M0 1단계~3단계 · UI 배선 · Pages 배포와 로컬 플레이 확인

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

**3단계: 콘텐츠 선언 (Claude 소유) — 게이트 `0030` → `0031` → `0032` 통과**

커밋 `10e8a70`(Agent: claude, 10파일 +928/-6) / `f6ee3b2`(Agent: codex, 2파일 +147/-4), push 완료.

`docs/contracts.md`의 네 스키마에 맞춰 `src/content/**`를 선언했다. `campaign.ts`를 직접 로드해 읽은 값이다:

| 항목 | 실측 | §7 요구 |
|---|---|---|
| 고유 카드 | 18 | 18 |
| 적 | 4 (seeper · arcwisp · warden · coreframe) | 4 (일반 3, 보스 1) |
| 유물 | 3 | 3 |
| 맵 노드 | 6 | 6 |
| 전투 | 4 (N1 · N2 · N4 · N6) | 4 |
| 시작 덱 | 10 | 10 |

`startingDeck` 10 · `rewardPool` 14 · `relicPool` 2 · `maxHp` 40 · `rules` `{energy:3, draw:5, threshold:6, cap:99}` · `contentVersion` `m0-content-v1`.

맵 구성 (`campaign.map` 원문):

```
N1 seeper                  N2 arcwisp + seeper
N3 choices[reward, rest]   N4 warden + arcwisp
N5 choices[rest, reward]   N6 coreframe (보스)
```

N3·N5가 §7이 요구한 2개 분기다. **선언형 제약 덕에 콘텐츠 전체가 230줄**이다 (카드 18장이 38줄). 이 줄 수는 UI 라운드에서 `ko.ts`에 `statusText`를 더한 **뒤**의 값이다 — 3단계 종료 시점의 값이 아니다. 임의 실행 코드 없이 지역 헬퍼(`hit` · `heat` · `boost`)로 압축했고, 재귀 순회 + JSON 왕복 비교로 **함수·심볼·순환이 없음을 테스트가 강제**한다.

Codex는 `0031`에서 **조건부 통과**와 필수 수정 3건을 냈고 전부 반영했다:

1. `surge`의 한국어 설명이 "출력을 올린 채로 때린다"였는데 효과 순서가 `attack → power`라 **그 공격에는 출력이 안 실린다.** 수치는 두고 문구를 사실에 맞췄다.
2. 재강화 거부 테스트가 **REQ-29b 때문이 아니라 화면이 `map`으로 넘어가서** 통과하고 있었다. 두 번째 휴식까지 도달해 같은 인스턴스 거부와 다른 미강화 인스턴스 성공을 둘 다 확인하게 고쳤다.
3. 밸런스 근거로 든 40시드 표본을 **기록해 두지 않았다.** 재측정해 `0032`에 시드·산식·정책별 결과를 적었다.

**UI 배선 (Claude 소유) — 게이트 `0033` → `0034`(반려) → `0035` 통과**

커밋 `ac6c555`(Agent: claude, 9파일 +1391/-84) / `ad47164`(Agent: codex, 2파일 +185/-4) / `bf552db`(Agent: claude, 1파일 +211), push 완료.

구조를 셋으로 나눴다. **`tests/ui/**`는 node에서 돌아 DOM이 없다**는 제약을 설계로 돌렸다:

| 파일 | 역할 | 줄 |
|---|---|---|
| `src/ui/model.ts` | 순수 뷰모델. snapshot → 화면 서술. DOM 미접촉 | 313 |
| `src/ui/dom.ts` | 뷰모델을 DOM에 칠하기만 한다 | 161 |
| `src/ui/main.ts` | 수명주기 · 입력 · 저장 · 오류 경계 | 274 |

판단이 전부 순수 모듈에 있으므로 **"UI가 제공하는 행동만으로 런을 끝낼 수 있는가"를 node가 검사**한다. `tests/ui/view.test.ts` 15건이 그 검사다.

Codex는 `0034`에서 **반려**와 필수 수정 5건을 냈다. 1~4는 Claude 소유로 반영했고, 5(C-3)는 Codex 소유라 별도 게이트로 남겼다.

**재검토 `0035`의 판정은 `통과`가 아니라 `조건부 통과`다.** 조건 둘 중 하나가 "C-3을 공개 배포 전에 정정한다"였는데, **그 조건이 충족되기 전에 이미 공개됐다.** 배포본 빌드 ID에 `+content-m0-bootstrap`이 그대로 박혀 있다. 게이트는 커밋을 막지 않았고 조건만 기록으로 남았다 — 조건부 통과의 조건을 **배포 파이프라인이 강제하지 않는다**는 뜻이다.

반영 범위도 한정해 적는다: `nextCommandId`는 **정상 UI가 만드는 연속 로그**에서 충돌하지 않음을 확인한 것이고, `0034` C-1이 함께 요구한 **불연속 ID**는 검증되지 않았다 (`reviews/0037` C-6).

- **C-1 (차단):** 명령 ID를 세션 카운터로 만들어 재접속 시 `u1`부터 다시 매겨졌다. 이어받은 런은 `u1..uN`을 이미 갖고 있어 **seed 101에서 24회의 입력이 조용히 무시**됐다. 엔진이 중복 ID를 거부하는 건 §5.4대로 **정상 동작**이고, 잘못은 UI에 있었다.
- 화면 전환 시 포커스가 `<body>`로 떨어지던 것, `aria-live`가 제목까지 중복 안내하던 것, 대상 버튼에 이름이 없던 것, 비활성 카드에 이유가 안 보이던 것, 대상 버튼이 적 카드를 가득 채우던 것, 재현 로그에 명령열이 없던 것.

**공개 배포본이 조작을 받는다 — 단, 완주는 로컬에서만 확인했다.** 구분해 적는다 (`reviews/0037` C-3):

- **공개 URL에서 확인한 것:** HTTP 응답과 자산 해결. 아래 표가 전부다.
- **로컬에서 확인한 것:** 390×844 iframe 안에서의 조작·키보드·재접속·오류 화면.
- **아직 아무도 안 한 것:** 공개 URL에서 새 사용자가 보스 또는 패배까지 **완주**하고 재접속하는 것(§7 M0 완료 조건), 실기 터치 조작, 목표 플레이 시간 15~25분 대조.

배포 확인(`bf552db`):

```
curl https://dongkeun99.github.io/pyero/        → 200, 2382 bytes
dist 19개 파일 전부                              → 200, 404 0건
절대경로 src/href="/…"                           → 0건 (§6.2)
<meta name="pyero-build">                       → bf552db079129d73faa8989fef973b662e925bc8+content-m0-bootstrap
```

**오늘 누적 (기준 `bf552db`):** 커밋 17개(Agent claude 9 · codex 8), 추적 파일 101개.

소스 줄 수는 **모집단을 분명히 적는다** — 처음에 이것을 섞어 틀렸다(`reviews/0037` C-1):

| 모집단 | 파일 | 줄 |
|---|---|---|
| `src/core/*.ts` | 9 | 888 |
| `src/content/**` | 5 | 230 |
| `src/ui/*.ts` | 3 | 748 |
| `tests/**/*.test.ts` | 11 | 1,720 |
| `tests/**` (fixtures 포함) | 24 | 2,686 |

`npm test` 96/96, `npm run replay:golden` 12/12, `npx tsc --noEmit` 0.
소유권 전체 감사는 **`bf552db` 기준 101경로** 0위반이다. 작업 중 리뷰 파일이 늘어 로컬 값은 계속 변했다 — `0036`·`0037` 추가 시점 **103**, `0038`까지 더해 **104**. 경로 수를 적을 때는 **어느 커밋 기준인지** 같이 적어야 의미가 있다. (처음에 적은 100은 UI 라운드 중간값이었다.)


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

**내가 쓴 C-1 회귀 테스트가 그 버그를 못 잡았다 — 해결**

Codex의 필수 수정 1번대로 회귀 시험을 썼고 통과했다. 그 뒤 **일부러 버그를 되살렸는데도 통과했다.**

```
변조: nextId → 세션 카운터
→ ✔ 저장 → 재접속 → 첫 입력이 바로 먹는다   (통과해 버림)
→ ℹ pass 13 / fail 0
```

코드가 아니라 **시험의 모델링이 틀렸다.** 변조한 카운터를 파일 전역에 둬서 단조 증가만 했고, 실제 버그의 핵심인 **"새로고침 때 카운터만 0으로 돌아간다"**를 재현하지 못했다. 세 단계로 고쳤다:

1. 시험에 `pageLoad()`를 둬 **세션 경계를 명시적으로 모델링**했다.
2. 그래도 규칙을 베껴 쓰면 생산 코드와 갈라진다. `nextId`를 `main.ts`에서 `model.ts`의 `nextCommandId`로 옮기고 시험이 **생산 함수를 직접** 쓰게 했다.
3. 그 구조에서도 `model.ts` 안에 모듈 상태가 생기면 세션 모델이 못 잡는다. **"런의 순수 함수"라는 성질 자체를 단언**하는 시험을 따로 넣었다.

변조 3종으로 각각 실제 실패를 확인하고 SHA-256으로 원복했다:

```
model.ts nextCommandId → 모듈 카운터   → ✖ 명령 ID 는 런의 순수 함수다
model.ts listedActions → 수정 전 규칙  → ✖ 같은 수를 두 군데서 누르게 하지 않는다
테스트 pageLoad → 세션 카운터          → ✖ 2건 (저장→재접속 / 재접속 세션 완주)
```

**교훈:** 시험이 통과했다는 사실만으로 그 시험이 쓸모 있다고 판단하면 안 된다. **변조해서 실패하는 것까지 봐야 시험이 존재하는 것이다.**

**대상 선택 중 같은 수에 버튼이 둘이었다 — 해결, 그런데 node 시험이 못 잡았다**

Codex의 C-4는 "같은 수가 두 군데 있으면 탭 정지가 두 배"를 지적했고, 나는 `play:`만 걸러냈다. 대상 지정 중의 `hit:`은 그대로였다. 390px 브라우저에서 버튼을 전수 조회해서야 나왔다:

```
.field>.unit>.btn--target   "이 대상: 격벽 감시기"
.screen>.actions>.btn       "격벽 감시기 · 봉인 적용"   ← 같은 명령
```

**`tests/ui/**`에 DOM이 없다는 한계가 또 드러났다.** "첫 사례"라고 적었던 것은 틀렸다 — `0033` 자기검토에서도 브라우저에서만 잡힌 것이 둘 있었다(단일 적인데 대상 선택으로 들어가던 것, 대상 버튼이 적 카드를 채우던 것). 이번 것은 `0034` C-4를 **일부만** 반영해 남은 잔여 결함이다 (`reviews/0037` C-4). 규칙을 `dom.ts`에서 `model.ts`의 순수 함수 `listedActions(view)`로 옮겨 node에서 시험 가능하게 만들고 고쳤다. 적 카드에 버튼이 그려지는 조건(`foe.selectable`)에서 집합을 만들므로 그 조건이 바뀌면 규칙도 따라간다.

**390×844 실측 수단 — 해결 (Codex가 제안한 방법)**

`resize_window(390, 844)`를 Chrome이 1061×807로 되돌리는 제약은 그대로다. `0034`에서 Codex가 제안한 **같은 출처 iframe**으로 우회했다. 검증용 부모 페이지를 `127.0.0.1:8765/harness.html`에 두고 `/pyero/`를 390×844 iframe으로 띄워 내부를 측정했다.

```
inner      390x844      ← 진짜 뷰포트
overflowX  0            ← 타이틀 · 경로 · 교전 · 대상 선택에서 측정
mobileMQ   true         ← (max-width: 30rem) 적용됨
under44    []           ← 44px 미만 조작 요소 없음
```

**오류 화면의 폭은 재지 않았다.** 오류 화면 측정 출력에는 `overflowX` 값이 없다 — 그때 확인한 것은 화면 표시 · 세이브 보존 · 재현 로그 내용이다. "전부"라고 적었던 것을 정정한다 (`reviews/0037` C-5).

조작 요소 실측: 노드 버튼 358×74 · 손패 카드 343×71 · 턴 종료 343×74 · 대상 버튼 142×44와 163×44 · 건너뛰기 링크 166×45 · 소스 링크 44×44.
포커스 윤곽 `outline: 1.6px solid rgb(217,164,65)`, `outline-offset: 1.6px`.

키보드 조작 범위를 정확히 적는다 (`reviews/0037` C-5). **iframe에 포커스를 주는 첫 동작은 마우스 클릭이었다.** 그 뒤부터가 키보드다:

| 구간 | 수단 |
|---|---|
| iframe에 포커스 주기 | 마우스 클릭 (비조작 영역) |
| 경로 선택 · 카드 선택 · 대상 선택 · 턴 종료 | Tab / Shift+Tab / Enter |
| 이어서 작업 | 클릭으로 포커스 후 Shift+Tab → Enter |

고른 대상만 피해를 받았다(방전체 34→28, 격벽 감시기 48/48 유지). 턴 종료로 턴 1→2 · 전력 0→3 · 방벽 9→0. 콘솔 오류 조회는 0건이었으나 **그 조회 시점은 이후의 공격·턴 종료보다 앞선다.**

재접속 종단: 저장본 19명령(`u19`) → 새로고침 → 이어서 작업 → **첫 입력 수용** → 계속 진행 후 `u60`까지 **중복 없이 연속**. 버그 상태라면 19회가 무시된다.

오류 화면: 합성 `ErrorEvent`로 4,492자 재현 로그 확인(build · content · url · ua · engine · rng · hash · commands), 세이브 보존. **기록 추출 실패 경로**는 iframe의 `structuredClone`을 던지게 만드는 결함 주입으로 시험했고, `commands: (기록 추출 실패: …)`를 남기면서 **오류 화면 자체는 유지**된다.

**하네스는 저장소 밖에 있어 재현이 자동화되지 않는다** — `reviews/0035` U-3의 미해결 항목이다.

**로컬 전송량과 배포 전송량이 또 58 bytes 달랐다 — 같은 교훈의 재현**

12/30 앞선 기록에서 "로컬 13,505를 배포 수치로 적었다"는 실수를 했었다. 이번엔 처음부터 배포본을 직접 쟀다.

```
로컬  dist 19파일 합계   91,682 bytes
배포  dist 19파일 합계   91,740 bytes
차이  index.html 만      2,324 → 2,382  (+58)
```

원인은 같다. 빌드 ID가 로컬은 `dev`(3자), CI는 `bf552db…+content-m0-bootstrap`(61자)이다. **58 = 61 − 3.** `scripts/smoke.mjs`가 보고하는 초기 전송량 88,415 bytes도 **로컬 기준**이므로 배포 기준은 88,473이다. §6.3 예산은 `scripts/smoke.mjs:7`의 `1024 * 1024` = 1,048,576 bytes이고 그 **8.4%**다.

**C-3: 배포 빌드 ID의 콘텐츠 태그가 사실과 다르다 — 미해결 (Codex 소유)**

```
.github/workflows/ci.yml:45           PYERO_BUILD_ID: ${{ github.sha }}+content-m0-bootstrap
.github/workflows/deploy-pages.yml:38 PYERO_BUILD_ID: ${{ … }}+content-m0-bootstrap
scripts/build.mjs:15                  process.env["PYERO_BUILD_ID"]?.trim() || "dev"
campaign.contentVersion               m0-content-v1
```

커밋 SHA는 들어가므로 §6.3의 "커밋 SHA 복사" 요건 자체는 충족한다. 그러나 **표기된 콘텐츠 태그가 실제와 다르고**, 재현 로그는 campaign에서 읽은 `content: m0-content-v1`을 따로 찍어 **두 값이 한 화면에서 충돌한다.** 공개 전 정정 대상.

**리뷰 템플릿 §8을 상대 소유 파일에 채우게 요구했다 — 절차 결함**

`0034` 프롬프트에 "§8은 비워두고 Claude가 채울 자리라고 적어라"고 썼는데, `reviews/0034-m0-ui-codex.md`는 파일명에 작성자가 박힌 **Codex 소유**라 R-1상 내가 쓸 수 없다. 재검토 결과는 `0035`에 남기고 `0034`는 건드리지 않았다. `CLAUDE.md` §4.2가 §8을 **누가 어느 파일에** 채우는지 정하지 않은 것이 원인이다.


### 다음 할 일

> 18:06~18:07에 재실측해 18:10에 전면 갱신했고, 교차검토(`reviews/0037`) 뒤 6번(불연속 명령 ID)을 끼워 넣어 7~9번이 밀렸다. 이전 판의 1번(3단계 콘텐츠)과 2번(UI 배선)이 끝나 번호가 당겨졌고, 7번(세로 모바일 실측)은 측정이 끝나 목록에서 빠졌다. **다른 문서에서 참조할 때는 날짜와 제목을 함께 적는다**(예: `2026-12-30 다음 할 일 — 오너 3판 플레이`) — 날짜+번호만으로는 식별되지 않는다. 같은 12/30 안에서 2번이 lease → UI 배선 → C-3으로 두 번 바뀌었다.

**1. 오너 직접 3판 이상 플레이 판정 (§6.3) — M0 완료 조건, 지금 할 수 있다**

https://dongkeun99.github.io/pyero/ 에서 설치 없이 바로 된다. 자동 테스트는 정확성만 보증하고 **재미는 보증하지 않는다.** 판정할 것은 세 가지다:

- **선택의 명확성** — 카드 한 장, 분기 한 번을 고를 때 무엇이 걸린 선택인지 읽히는가.
- **긴장** — 체력과 전력이 모자란 순간이 오는가, 아니면 처음부터 끝까지 여유로운가.
- **반복 피로** — 같은 수를 반복하게 되는가. 15~25분 목표 대비 실제 플레이 시간은 얼마인가.

결과는 이 파일 `### 메모 / 결정`에 적고, 수치 조정이 필요하면 콘텐츠 게이트를 새로 연다.

**2. C-3 배포 빌드 ID의 콘텐츠 태그 정정 (Codex 소유, 별도 게이트) — 공개 전 필수**

`+content-m0-bootstrap`이 실제 `m0-content-v1`과 다르다. 두 워크플로 파일과 `scripts/build.mjs` 사이에서 어디를 단일 출처로 삼을지가 설계 질문이다 — 빌드가 `campaign.contentVersion`을 읽게 하면 워크플로에 하드코딩이 사라진다. 상세는 `막힌 곳 / 에러`의 C-3 항목.

**3. runtime writer lease wrapper·검사기 (Codex 소유, 별도 게이트) — 미해결**

R-2.1은 여전히 **honor-system이고 기계적 강제력이 0이다.** 실행 전 wrapper가 원자적 exclusive-create로 lease를 획득하고 `sessionId`·PID/host·생성·heartbeat·만료를 담으며 정상 종료 시 해제, stale 회수는 로그를 남긴다. 기존 락에 `sessionId`만 더하는 것은 TOCTOU를 못 막는다 (`reviews/0005` F-7, `0013` F-1).

**4. `normalizePath` 상대 경로 처리 (Codex 소유, 별도 게이트) — 미해결 (실측 재확인 18:06)**

```
node scripts/check-ownership.mjs --actor claude --files docs/design/../contracts.md  → 종료 0  (결함)
node scripts/check-ownership.mjs --actor claude --files docs/contracts.md            → 종료 1  (정상)
```

같은 파일인데 판정이 갈린다. Git이 열거하는 정상 경로에는 영향이 없고 직접 입력하는 사전 검사에 한정된다 (`reviews/0013` §5-4a). **할 일은 비정상 경로 거부와 회귀 테스트 추가**다.

**5. UI 시험 구조 — `reviews/0035` §7의 미해결 3건**

- **U-1:** `tests/ui/**`가 node에서 돌아 `dom.ts`를 직접 시험할 수 없다. 이번에 그 틈으로 결함이 통과했다(중복 탭 정지). 경량 DOM shim이나 브라우저 자동화를 M0에 넣을지 M1로 미룰지.
- **U-2:** `CLAUDE.md` §4.2 템플릿 §8 `후속 재검토 결과`를 **누가 어느 파일에** 채우는지 명시. 규칙 변경이라 그 자체가 §4 게이트 대상이다.
- **U-3:** 390×844 하네스가 커밋되지 않는 외부 파일이다. 저장소에 넣는다면 `scripts/**`(Codex)인지 `tests/ui/**`(Claude)인지가 소유권 질문이다.

**6. 불연속 명령 ID 충돌 (Claude 소유 UI, 후속 검토) — 미해결**

`nextCommandId`는 `"u" + (명령 수 + 1)`이다. **정상 UI가 만드는 연속 로그에서는 충돌하지 않지만**, 로그가 `u2`에서 시작하는 식으로 비연속이면 다음 값이 다시 `u2`가 되어 거부된다. `reviews/0037` C-6의 재현: `startCommand(campaign, 101, "u2")` 뒤 `nextCommandId` 결과로 N1을 선택하면 `u2 false`.

`0034` C-1은 "기존 ID 집합과 충돌하지 않는 번호를 할당하고 **불연속 ID도 시험**"하라고 요구했는데 앞쪽만 반영했다. **현재 공개 UI가 비연속 로그를 만든다는 증거는 없어** 차단은 아니다. 할 일은 ID를 기존 집합 기준으로 할당하고 비연속 로그 회귀 시험을 넣는 것.

**7. 상표 KIPRIS 수동 조회 (§6.4-4) — 사람만 할 수 있음**

`폐로` / `廃爐` / `PYERO`를 **9류·41류** 기준으로 http://www.kipris.or.kr 에서 직접 조회. JS 기반이라 자동 조회가 안 된다. 1차 웹 검색 결과는 12/27 `메모 / 결정` 참고.

**8. GitHub 보안 — 절반 남음 (실측 재확인 18:07)**

`secret_scanning` **enabled** · `push_protection` **enabled** 유지. 남은 것:

```
gh api repos/dongkeun99/pyero/vulnerability-alerts     → 404 "Vulnerability alerts are disabled."
gh api repos/dongkeun99/pyero/automated-security-fixes → {"enabled": false, "paused": false}
```

`gh api -X PUT repos/dongkeun99/pyero/vulnerability-alerts`로 켠다. 런타임 의존성이 0이라 실익은 작지만 devDependency(`typescript`, `@types/node`)는 대상이다.

**9. 배포 워크플로의 Node 20 deprecation (Codex 소유) — 미해결 (실측 재확인 18:07)**

`deploy-pages.yml`의 참조는 그대로다: 40행 `actions/configure-pages@v5` · 41행 `actions/upload-pages-artifact@v3` · 46행 `actions/deploy-pages@v4`.

**경고 대상과 직접 참조는 집합이 다르다** — 직접 올릴 수 있는 경고 대상은 `configure-pages`와 `deploy-pages` 둘이고, `upload-artifact@v4`는 `upload-pages-artifact`의 **내부 호출**이다. 상위 버전 출시 여부는 별도 확인이 필요하다.


### 메모 / 결정

**통과는 증거가 아니다 — 이번 라운드가 그 규칙을 두 번 증명했다**

`CLAUDE.md` §4.3이 "자동 테스트 통과는 정확성만 보증한다"고 적어 둔 것의 실물 사례가 하루에 둘 나왔다.

1. **시험이 통과해도 시험이 쓸모없을 수 있다.** C-1 회귀 시험 첫 판은 버그를 되살려도 통과했다. 변조해서 실패하는 것을 보기 전까지 그 시험은 존재하지 않는 것과 같았다.
2. **시험이 통과해도 결함이 남을 수 있다.** 대상 선택 중 중복 버튼은 node 시험이 전부 통과하는 상태에서 브라우저 조작으로만 드러났다.

   **"96건이 통과하는 상태에서"라고 적었던 것은 틀렸다.** 96은 **그 결함을 잡는 시험을 넣은 뒤**의 수다. 실제 순서는 이렇다 (`reviews/0037` C-4):

   ```
   전체 94 통과  →  뷰 14 통과  →  브라우저에서 중복 관측
                 →  listedActions 수정 + 시험 추가  →  뷰 15 통과
                 →  변조 복원 시 14 통과 / 1 실패   →  전체 96 통과
   ```

   즉 **96건 중 하나가 바로 그 결함을 잡으려고 추가된 것**이고, 결함을 통과시킨 것은 94건 쪽이다. 회귀 시험은 제 역할을 했다.

그래서 이번부터 **변조 시험 결과를 리뷰 파일 §3에 표로 박는다.** 무엇을 어떻게 변조했고 어떤 시험이 어떤 메시지로 실패했는지, 그리고 SHA-256 원복 확인까지 적는다.

**시험 가능성을 위해 코드를 옮긴다 — `model.ts`가 받은 두 함수**

`nextCommandId`와 `listedActions`는 원래 `main.ts`와 `dom.ts`에 있었다. 둘 다 **DOM이 필요 없는 판단**인데 DOM이 있는 파일에 있어서 node가 시험할 수 없었고, 실제로 둘 다 그 틈에서 결함이 났다.

규칙으로 삼는다: **DOM이 필요 없는 판단은 `model.ts`에 둔다.** `dom.ts`는 칠하기만 하고 분기하지 않는다. 분기가 생기면 그것은 `model.ts`로 가야 할 판단이다.

**배포 수치는 배포본에서 잰다**

로컬 `dist`와 배포본은 **index.html에서 빌드 ID 길이만큼 다르다**(이번 58 bytes). 작은 차이지만 "로컬 수치를 배포 수치로 적는" 실수는 12/30에 이미 한 번 했다. 전송량·파일 크기를 적을 때는 `curl`로 배포본을 직접 재거나, 로컬 값이라고 **명시**한다.

**M0 §7 달성도 — 무엇을 어디서 확인했는지로 나눠 적는다**

초판에 "콘텐츠와 UI는 끝났고 남은 건 사람의 판정"이라고 적었다가 `reviews/0037` C-3에서 지적받아 고쳤다. 같은 표 안에 미완료가 둘 있는데 "전체 완료"라고 쓴 모순이었다.

| 항목 | 상태 | 확인한 곳 |
|---|---|---|
| 재현 하네스 (시드+입력→해시+trace) | 완료 | CI (replay golden 12건) |
| 엔진 9파일 888줄 | 완료 | CI |
| 콘텐츠 18/4/3/6, 전투 4회 | 완료 | CI (`campaign.ts` 직접 로드) |
| 보상 · 덱 추가 · 휴식 강화 · 승패 화면 | 완료 | CI + 로컬 조작 |
| UI 배선이 조작을 받는다 | 완료 | **로컬 390×844 iframe** |
| 키보드 · 포커스 · 터치 영역 · 대비 | 완료 | **로컬** (실기 터치는 미검증) |
| 세이브 재접속 (u19 → u60 연속) | 완료 | **로컬** |
| 오류 화면 (세이브 보존 · 재현 로그) | 완료 | **로컬** (화면 폭은 미측정) |
| 공개 URL이 응답하고 자산이 해결된다 | 완료 | **공개 URL** (19/19 HTTP 200) |
| **공개 URL에서 완주 → 재접속** (§7 완료 조건) | **남음** | — |
| **실기 터치 조작** | **남음** | — |
| **목표 플레이 시간 15~25분 대조** | **남음** | — |
| **오너 직접 3판 플레이 판정** (§6.3) | **남음** | — |
| C-3 배포 버전 표기 정정 | 남음 (Codex) | — |
| 불연속 명령 ID 충돌 (`0034` C-1 잔여) | 남음 (Claude UI 후속) | — |


§7이 "첫 산출물은 기능이 아니라 재현 하네스다"라고 못 박은 순서를 그대로 지켰다. 하네스 → 엔진 → 콘텐츠 → UI 순서로 갔고, 각 단계가 앞 단계의 oracle을 깨지 않는지 replay golden이 계속 확인했다.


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

`src/core/` **9파일**(types·combat·engine·effect-queue·hash·rng·map·save·**replay**), 테스트 63, golden 12. — *2026-12-30 2-B 시점 기록. 초판에 `replay.ts`를 빠뜨려 8파일로 적었던 것을 UI 라운드 교차검토(`reviews/0037` C-2)에서 정정했다. 같은 문단이 바로 아래에서 "core JS 9개"라고 쓰고 있어 문단 안에서 모순이었다.* **계약(`docs/contracts.md`)의 TBD 4개가 전부 확정됐다.** 3단계 콘텐츠 선언의 유일한 근거는 그 문서다.

단 **(2-B 시점에는) UI에 연결돼 있지 않았다.** 그때 배포본은 타이틀 화면뿐이었고 **CI·Pages 기준 초기 전송량은 13,563 bytes**(로컬 `dev` 빌드는 13,505)였다 — *이 문단은 2-B 시점의 상태다. 같은 날 UI 배선이 끝나 지금은 해당하지 않는다(`reviews/0037` C-2).* — `index.html`이 core를 참조하지 않으므로 빌드가 내보낸 core JS 9개는 방문자가 받지 않는다. `smoke`가 **초기 전송량과 dist 총량을 분리 보고**하므로 이 괴리는 로그에서 바로 보인다.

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

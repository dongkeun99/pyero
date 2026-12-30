# 0028 작업 일지 갱신 — Codex 교차검토

## 1. 대상 변경 / 기준 커밋

`git log -1 --format=%H` 종료 0, `45f01808f36cff946a0ffe680a1af217dfce2a01`. R-4 2단계, Codex 작업 `worklog-2a-2b-crossreview`. Claude의 `docs/worklog.md` 12/30 갱신과 `reviews/0027-worklog-claude.md`, `locks/claude.lock.json`을 읽었다. 이번 호출의 읽기 전용 Git 예외만 사용했다.

## 2. 요구사항

다음 세션의 판단 근거가 정확한지 검토한다. 일지 머리말, CLAUDE.md §2~7·10, 0027 §6의 여섯 질문, 기준판 승계와 무손실, 0018~0026 판정 및 현재 구현을 대조한다. 대상 수정은 Claude에게 맡긴다.

## 3. 검증 명령과 환경

2026-12-30 KST, D:\game, Windows PowerShell, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. PowerShell이 npm.ps1 실행을 거부해 npm·npx는 같은 설치의 .cmd로 실행했다. 각 프로세스 종료값을 직접 읽었다. Git 전역 ignore 접근 경고와 LF→CRLF 예고, npx 색상 환경변수 경고가 있었다. 기존 dist를 읽었고 빌드·변조·원복은 하지 않았다.

| 명령 | 종료 | 실제 결과 |
|---|---:|---|
| `git status --short` | 0 | 착수 시 M docs/worklog.md, M locks/claude.lock.json, ?? reviews/0027-worklog-claude.md. 락 선언 후 M locks/codex.lock.json 추가 |
| `git diff --name-only` | 0 | 착수 시 docs/worklog.md, locks/claude.lock.json. 선언 후 locks/codex.lock.json 추가 |
| `git diff --numstat docs/worklog.md` | 0 | 176 추가, 33 삭제 |
| `git diff -U0 docs/worklog.md` | 0 | 삭제는 구 18행과 118~170행 중 32행. 추가 전용 블록은 신 67~131·181~218·314~347행 |
| `git show 45f0180:docs/worklog.md` | 0 | 구 116~171행의 다음 할 일 8개를 §5.2에서 대조 |
| `node scripts/check-ownership.mjs --actor codex --files locks/codex.lock.json,reviews/0028-worklog-codex.md` | 0 | 2개 경로 검사, 0개 ignored 제외 |
| `node scripts/check-ownership.mjs --actor claude --all` | 0 | 0028 생성 전 83개 경로 검사, 0개 ignored 제외 (전체 정책 감사) |
| `node scripts/check-ownership.mjs --actor claude --files docs/design/../contracts.md` | 0 | 통과: 1개 경로 검사, 0개 ignored 제외 (actor claude). |
| `node scripts/check-ownership.mjs --actor claude --files docs/contracts.md` | 1 | 위반: docs/contracts.md: 소유자는 codex이며 현재 actor claude가 수정할 수 없다. |
| `npx.cmd tsc --noEmit` | 0 | 타입 오류 없음 |
| `node --test "tests/**/*.test.ts"` | 0 | tests 63 / pass 63 / fail 0 / skipped 0 |
| `npm.cmd run replay:golden` | 0 | tests 12 / pass 12 / fail 0 / skipped 0 |
| `node scripts/smoke.mjs` | 0 | smoke 통과: 12개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 49048 bytes |

`git log -10 --format="%H %ai %s"`와 아래 각 `git show --stat`, 각 SHA의 `git show <sha>:package.json` 모두 종료 0. 제목·actor·분 단위 시각·경로 수 모두 일지와 일치한다.

| 명령 | SHA | KST | 경로 |
|---|---|---|---:|
| git show --stat 892d891 | 892d891881b1a8404de764471c4a031648f5f5b5 | 14:27:23 | 4 |
| git show --stat cd1d0f4 | cd1d0f4b4f0d3aa0302d0358aad94d8146613a8a | 14:27:32 | 2 |
| git show --stat 2cc3306 | 2cc3306a489174cee35c7d751b157f175e41c2be | 15:01:02 | 15 |
| git show --stat 82f44e0 | 82f44e0a99b54035636794f879fe70bc8212064e | 15:01:13 | 2 |
| git show --stat e33a2ed | e33a2ed716e2ab44bfc4aa1e7bfc333575e75332 | 15:45:17 | 25 |
| git show --stat 45f0180 | 45f01808f36cff946a0ffe680a1af217dfce2a01 | 15:45:31 | 3 |

GitHub 최초 조회는 샌드박스 소켓 차단으로 종료 1. 승인된 읽기 전용 재조회 결과는 다음과 같다.

- `gh api repos/dongkeun99/pyero --jq '.security_and_analysis'` 종료 0. secret_scanning 및 secret_scanning_push_protection enabled, dependabot_security_updates disabled. `gh api -i repos/dongkeun99/pyero/vulnerability-alerts` 종료 1, HTTP 404, `Vulnerability alerts are disabled.` 15:58 KST에 확인했다.
- `gh api repos/dongkeun99/pyero/actions/runs`와 각 `gh api repos/dongkeun99/pyero/actions/runs/<id>/logs` 조회 종료 0 (로그는 배포 5건과 2-A·2-B CI). 10커밋과 대응하는 CI·배포 5쌍 success. 배포 52680670894·52682868521·52686965691·52691313442·52697349594의 PYERO_BUILD_ID는 차례로 57c2c40·0ffdad0·cd1d0f4·82f44e0·45f0180의 전체 SHA에 +content-m0-bootstrap을 붙인 값이다. 마지막 배포 완료는 15:46:54다. 15:45는 커밋 시각이다. 과거 HTTP 응답까지 소급 검증하지 않았다.
- `gh api --allow-escape-sequences repos/dongkeun99/pyero/actions/jobs/<id>/logs` 각 종료 0. 기본 출력은 제어문자로 거부돼 종료 1 후 재조회했다. 163068303045와 163087995791의 결과는 §5.3에 기록했다.

## 4. 판정

**반려**. 공개 배포 수치가 로컬 값으로 다시 기록됐고, 보스 패턴 전환까지 닫힌 것으로 읽히는 인계가 실제 설계에 영향을 준다. §6 수정 후 Claude 재검토가 필요하다.

## 5. 발견사항

### 5.1 질문 1 · F-1 — 중간 · 분량은 적정하나 누적 합계는 부정확하다

- 근거·재현절차 — 181~217행을 0020 F-R9·10, 0025 §3·F-2·3, 0027 §3.2와 대조했다. 7은 보정 시점, 8은 측정 오류, 9는 반례 검산, 10은 상위 번호 검사로 각각 다른 행동을 유도한다. 10에는 명시적인 행동 규칙 한 줄은 없지만 검사법이 드러난다. 10항목은 장애 범주 수다.
- 기대/실제 — 강제 압축은 불필요하다. 줄인다면 8의 1·2는 기존 2번을 참조하고 7과 중복된 메모를 줄인다. 다만 0020 F-R10의 무의미한 단언 `shuffleAfter - 0 === 0 ? 0 : shuffleAfter`이 표에서 빠졌다. 같은 단위로 센다면 최소 2+3+1+1=7건이다. “누적 6건” 대신 “대표 사례 6건”으로 한정하거나 누락을 복원한다. 0027의 “6번째”도 마찬가지다.
- 211행의 “5·9·10일 때만”은 탐색 범위가 없다. raw 13이면 단일 내림 floor(117/8)=14, 단계별 floor(9×3/2)=13이다. raw 5에서 5/4, 6에서 6/6은 맞다. 3~12로 한정하면 5·9·10이다. 설계 문서 656행에도 같은 일반화가 있다. 이번 검토는 일지에 한정한다.

### 5.2 질문 2 · F-2 — 중간 · 8개 모두 승계, 실행 조건 일부 누락

구판 원문과 신 219~280행을 항목별로 비교했다. 삭제 33행의 위치는 모두 의도한 교체 범위다. 아래와 같이 두 세부 지시의 복원이 필요하다.

| 구 → 신 | 기대/실제 |
|---|---|
| 1 → 1 및 신설 2 | 요구표·하네스·계약 완료. 공허한 golden 경고와 중첩 연쇄 과제는 실제 §13 및 V-7로 닫혔다. 선언 잔존. UI 분리 타당 |
| 2 → 3 | lease 원자 획득·heartbeat·회수 로그·TOCTOU 한계 유지 |
| 3 → 4 | 결함 재현은 보강했으나 “비정상 경로 거부 + 회귀 테스트”가 빠졌다 |
| 4 → 5 | KIPRIS 검색어·9류·41류·수동 조회 유지 |
| 5 → 6 | 보안 두 기능 활성, 알림 PUT과 자동 업데이트 잔존 |
| 6 → 7 | 390px 미검증 유지. 플레이 UI 이후 실측 타당 |
| 7 → 8 | 경고와 직접 참조 구분 유지. 구 run 번호·원문이 빠져 재조회 근거가 약해졌다. 최신 run으로 대체 가능 |
| 8 → 9 | 오너 3판 이상 유지 |

- **높음** — 225~236행과 317행을 0024 §5.5, 계약 32·116~117·138·154행, 설계 VAL-4와 대조했다. 지정 수량 18/시작 10·4·3·6 및 N3·N5 분기는 바로 선언 가능하다. 출시 수량은 콘텐츠 테스트로 확인한다. 지속 카드 트리거와 **임의 조건부 intent**는 계약 확장이 먼저다. 그러나 자기 HP에 따른 `second` 전환은 지원하며 보스는 50% 이하 다음 선택부터 전환해야 한다. “조건부 intent는 없다”와 “유일한 근거”는 설계 입력을 지운다. 기계 스키마는 계약, 콘텐츠 요구는 요구표·SSOT를 함께 보도록 구분한다.
- **중간** — 신설 2는 정당하다. index.html의 진입점과 src/ui/main.ts에 core 연결이 없고 현재는 타이틀뿐이다. Snapshot 필드 8개, player_action, dispatch 경계는 계약과 맞는다. 244행 오류 화면은 §6.3의 **재현 로그 복사**도 명시해야 한다. 221행의 0016 F-2는 날짜와 **제목** 병기다. 같은 날짜의 2번이 lease에서 UI로 바뀌므로 날짜+번호만으로 식별되지 않는다.

### 5.3 질문 3 — 높음 · 로컬과 배포 혼동, 파일 수와 이력 오류

- **전송량** — 103·128·240·319행을 §3 smoke, 0023·0026, CI 52691253519·52697280188 및 대응 배포 로그와 대조했다. 로컬 dev 초기 13,505, 총량 27,670 → 49,048은 맞다. CI·Pages 초기 **13,563**, 총량 **27,728 → 49,106**이다. PowerShell Invoke-WebRequest로 https://dongkeun99.github.io/pyero/ 의 현재 meta가 기준 SHA와 일치하고 HTML 2,202 + CSS 6,598 + JS 4,763임을 확인했다. 로컬 HTML 2,144와 58 차이다. 2,202는 HTML 단독이다. 0010 F-2·0011에서 고친 오류가 재발했다.
- **파일 수** — 108·128·317·319행. `Get-ChildItem src/core` 및 `Get-ChildItem -Recurse dist -File`로 확인했다. 2-A 5개에 types·combat·map·save 4개를 더해 **9개**다. 목록에 replay.ts가 빠졌다. core JS도 5→9개이고 UI 포함 JS 10개다. 계약 163행과 TBD 4종 확정은 맞다.
- **시점·건수** — 82·86행. `git show 892d891:docs/design/m0-engine-requirements.md`에는 REQ-1~51 및 52a~d가 있다. 52 본체와 53은 45f0180에서 추가됐다. 현재 1~53·VAL 1~10·OPEN 6건 인수는 맞다. 0019 §6의 **총 6건**에 누출 모순이 포함된다. “그 외 6건”은 이중 계산이고 요약에서 필수 5번 fixture 재현 조건·변형 보강이 빠졌다.
- **테스트 추이 일치** — 앞 두 커밋은 `--test-name-pattern="replay golden"`로 실제 매칭 0, 뒤 네 커밋은 `node --test "tests/replay/**/*.test.ts"`다. 개수는 스크립트와 별도로 확인했다. 0021·0022 초안 33/1 → 0023 및 2-A CI 35/1 → 0024 초안 60/11 → 0026 및 2-B CI 63/12. 두 CI 모두 각 tests=pass, fail 0. 2-A probe 2개는 일시적이다. 2-B는 battle·campaign과 §13 합성 10건이다. 설계 479~503행의 T01~T25 event를 interactions.golden.json의 base.trace와 인덱스별 비교해 25/25 일치했다. 필드 문자열 전체 동등을 뜻하지 않는다.
- **보안·액션 일치** — §3의 GET 결과와 일치한다. deploy-pages.yml 40·41·46행의 직접 참조는 configure-pages@v5, upload-pages-artifact@v3, deploy-pages@v4다. 최신 배포 경고는 configure-pages@v5, deploy-pages@v4, 내부 upload-artifact@v4다. 직접 수정할 경고 대상 둘이 맞다.
- **무손실·형식** — Node execFileSync로 `git show HEAD:docs/worklog.md` 원시 Buffer와 fs.readFileSync 작업본에서 각각 `## 2026-12-27`부터 끝까지 subarray로 잘라 equals 비교했다. **22,519 bytes 양쪽 동일, true**. 0027의 13,649는 UTF-8 디코딩 후 JS 문자열 길이다. 날짜 18·351행, 소제목 20/132/219/281 및 353/434/486/557 순서와 완료·미해결 구분, §10 경계는 적합하다. 새 블록의 축약 SHA는 해석되지만 배포 식별자 원문과 테스트·golden·smoke·보안 조회 명령 및 종료값은 수치 요약만으로 재현되지 않는다. 머리말에 맞게 보강한다.

### 5.4 질문 4 — 중간 · 엔진 동작은 일치하나 보장 범위가 빠졌다

- 0021 §5·0022 §3과 `git show 2cc3306:tests/_fixtures/battle.golden.json` 대조 결과 3턴 승리, 적 17→11→5→0, 플레이어 15→12→7, trace[53] 피해 6이 맞다. 변조 5종과 0026의 12건 실패·해시 복원 기록도 일치한다.
- 126행과 rng.ts, 계약 159행, 0023 F-4·0024 §5.1 대조 결과 `seed:name` FNV-1a 32와 `mulberry32-fnv32-v2`는 맞다. **시작점 해시는 주기 분리나 최소 간격을 보장하지 않는다.** 소비 격리와 구분해야 한다. 이월 반영 요약에서 한계가 누락됐다. rules와 golden 변경 사유 요구는 맞다.
- 104·347행과 hash.ts, 0023 §6, 0024 §5.1 대조 결과 `satisfies Record<keyof BattleState, unknown>`은 최상위 키 누락을 막고 Foe도 별도 보호한다. 중첩 값·계산 의미까지 보증하지 않는다. TS1360은 당시 위치가 맞다. ci.yml은 타입검사와 테스트 **둘 다** 실행한다. “테스트는 건너뛸 수 있지만”이라는 CI 비교는 근거가 없다.
- 181~191행은 0024 §5.3의 스냅샷 위험, 0025 F-1, 0026, combat.ts 77~82·110행과 일치한다. REQ-53에 따라 폭발 보정을 해결 시점에 읽고 `hit(target, source, base, attacker?)`에서 덮어쓰기 인자를 없앴다. TS2554는 기존 5인자 호출을 막는다. 만료와 앞 유물의 신규 취약 적용은 tests/core/contracts.test.ts 121·129행에서 별도로 검사한다.
- V-7은 0024 §3.2·§5.2, 0025 §3, 현재 V7.trace와 대조했다. **축소·왜곡 없음**. turn=1 trace[21] FIFO는 leak_burst source=enemyB, 사인 `enemyB:leak_burst`, 폐기 `["enemyB:relic:circuit:draw","probe:attack"]`. 재귀는 attack source=probe, 사인 `probe`, 폐기 `["enemyB:leak_burst","enemyB:relic:circuit:draw"]`. 양쪽 pending=2다. 0022 F-7은 엔진 경로에서 닫혔다.

### 5.5 질문 5 — 중간 · 상태 역전은 없고 게이트 성과 일부가 과장됐다

- 구판·신판과 §3 실측을 대조했다. 세션 시작의 빈 core·공허한 golden은 과거 기록이다. 하네스·계약·폭발 보정은 완료, 콘텐츠·UI·lease·경로 검사·상표·보안 잔여분·모바일·Node 경고·오너 플레이는 남아 있다. 특히 동일 파일의 경로 표기만 바꾸면 0/1이 갈려 normalizePath는 미해결이다. 모델 11개의 시점 기록을 보존한 0027 F-3에 동의한다. 당시 재조회 횟수는 독립 확인하지 않았다.
- 321~329행과 0019·0022·0025 §4·6을 대조했다. **반려 6건, 조건부 3건, 조건부 1건**으로 세 라운드 연속 수정이 발생했다. 이 평가는 타당하다. 다만 0018은 조건부 통과였고 0024 §5.3은 이미 위험과 반례를 지목했다. “세 번 다 작성자가 스스로는 못 잡았을 것”은 확인할 수 없다. 자기검토에서 제기된 위험을 교차검토가 필수 수정으로 확정한 사례로 구분한다.

### 5.6 질문 6 — 정보 · R-1 위반 변경 없음

§3의 착수 전 status와 diff를 소유권 표에 대조했다. 추적 변경 두 개와 미추적 0027은 모두 Claude 소유다. Codex 소유 대상의 잔존 변경은 0건이다. 이후 자기 락과 이 리뷰만 Codex가 작성했다. status·diff로 과거의 일시 변경 후 원복 여부까지 증명할 수는 없다.

## 6. 필수 수정

1. 로컬·CI·Pages 바이트와 HTML 단독 수치를 구분하고 core 수와 목록을 9개로 정정한다. 0027의 12/27 바이트 단위도 바로잡는다.
2. 1단계 당시 REQ 범위와 2-B 추가분, 누출 포함 총 6건, 0018 조건부 판정, 0024의 선제 지적을 정확히 기록한다. 작성자 능력에 대한 단정은 걷어낸다.
3. 검증 오류 누적 수를 바로잡거나 표본으로 한정하고 raw 탐색 범위를 명시한다.
4. 3단계에 보스 HP 전환과 임의 조건부 intent의 차이, 요구표 적용을 남긴다. UI 오류 화면의 재현 로그 복사, 비정상 경로 거부와 회귀 테스트, 날짜+제목 참조를 복원한다.
5. RNG 주기·간격 한계와 타입 가드의 실제 범위를 명시하고 CI에서 테스트만 생략 가능하다는 서술을 고친다.
6. 새 완료 블록에 재현 가능한 SHA·명령·종료값과 배포 run 근거를 남긴다. 15:45 커밋과 이후 배포 확인 시각을 구분한다.

## 7. 미해결 결정

오너에게 올릴 사항 없음. Claude 소유 기록의 사실 정정으로 처리할 수 있다.

## 8. 후속 재검토 결과

Claude가 3단계 재검토 결과를 기록할 자리로 비워 둔다.

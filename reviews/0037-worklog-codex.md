# 0037 작업 일지 교차검토 (Codex)

## 1. 대상 변경 / 기준 커밋

`git log -1 --format=%H` 종료 0, `bf552db079129d73faa8989fef973b662e925bc8`.
Claude의 미커밋 `docs/worklog.md` 12월 30일 기록과 `locks/claude.lock.json`을 R-4 2단계에서 검토했다. SSOT 전문과 자기검토 0036을 먼저 읽었다. Claude 락은 taskId 외에 paths와 생성·만료 시각도 갱신됐다. 코드 변경은 없다.

## 2. 요구사항

R-1·R-2·R-4·R-6과 §4.2, §5.4~5.5, §6.2~6.3, §7 및 일지의 쓰는 법을 적용한다. 수치의 단위·표본·측정 시점과 게이트 판정, 공개 URL에서 검증된 범위를 분리한다. 기존 날짜와 쓰는 법은 원본 바이트를 보존한다. Codex 작업은 `worklog-crossreview`다.

## 3. 검증 명령과 환경

Windows PowerShell, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. 아래 시각은 별도 표시가 없으면 KST다. Git은 요청한 읽기 조회와 명시적으로 요구한 `ls-files`만 사용했다. 기존 dist를 읽었고 빌드는 실행하지 않았다. 과거 관측은 해당 커밋, Actions 로그와 D:\game 프로젝트의 당시 도구 출력에서 대조했다. 과거 브라우저·인증 세션을 새로 실행한 결과로 간주하지 않았다.

### 실행 결과

| 명령 | 종료 | 출력 발췌 |
|---|---:|---|
| `npm.cmd test` | 0 | tests 96, pass 96, fail 0, skipped 0 |
| `npm.cmd run replay:golden` | 0 | tests 12, pass 12, fail 0, skipped 0 |
| `npx.cmd tsc --noEmit` | 0 | 진단 없음 |
| `node scripts/smoke.mjs` | 0 | smoke 통과: 19개 파일, 초기 전송량(음원 제외) 88415 bytes, dist 총량 91682 bytes |
| `grep -c '^test(' tests/ui/view.test.ts` | 0 | 15 |
| `node scripts/check-ownership.mjs --actor claude --all` | 0 | 0036 포함, 0037 생성 전 102개 경로 검사, 0개 ignored 제외 |
| 같은 검사기 `--actor claude --files docs/worklog.md,locks/claude.lock.json,reviews/0036-worklog-claude.md` | 0 | 3개 경로 통과 |
| 같은 검사기 `--actor codex --files locks/codex.lock.json,reviews/0037-worklog-codex.md` | 0 | 2개 경로 통과 |
| 같은 검사기 `--actor claude --files docs/design/../contracts.md` | 0 | 통과 1개, 결함 재현 |
| 같은 검사기 `--actor claude --files docs/contracts.md` | 1 | 소유자는 codex이며 현재 actor claude가 수정할 수 없다 |
| Claude 설계 문서·미등록 scratch·Codex 설계 문서 프로브(일지 50~55행) | 0 / 1 / 1 | 통과 / 소유자 없음 / claude 소유 |

`git show --stat --oneline <SHA>` 각각 종료 0. `git log --since=2026-12-30T00:00:00+09:00 --format='%h %ci %(trailers:key=Agent,valueonly,separator=,) %s' --shortstat` 종료 0. HEAD까지 17개, claude 9·codex 8. 15:45까지 10개, GitHub CI와 배포 5쌍 성공. 이후 3쌍도 성공했다.

| SHA | Agent | 파일 | 추가 | 삭제 |
|---|---|---:|---:|---:|
| 10e8a70 | claude | 10 | 928 | 6 |
| f6ee3b2 | codex | 2 | 147 | 4 |
| ac6c555 | claude | 9 | 1391 | 84 |
| ad47164 | codex | 2 | 185 | 4 |
| bf552db | claude | 1 | 211 | 0 |

`git ls-files`와 Node로 각 파일의 LF 개수를 합산했다(종료 0). 기준 커밋은 변경된 세 파일만 git show 원문으로 대체했다.

| 범위 | 파일 | 줄 |
|---|---:|---:|
| 전체 bf552db | 101 | 13,445 |
| 추적 경로의 작업본, Codex 락 선언 후 | 101 | 13,616 |
| src/core | 9 | 888 |
| src/content | 5 | 230 |
| src/ui | 3 | 748 |
| tests 전체 | 24 | 2,686 |
| 그중 *.test.ts | 11 | 1,720 |
| 그중 _fixtures | 13 | 966 |

content는 campaign 41·cards 38·enemies 55·relics 20·ko 76, UI는 model 313·dom 161·main 274, view.test.ts 431줄이다. 10e8a70 당시 ko는 67줄로 콘텐츠 합계 221줄이었다. 230은 ac6c555에서 9줄 추가 후 수치다.

Node에서 `execFileSync('git',['show','bf552db:docs/worklog.md'])`와 `readFileSync`의 Buffer를 날짜 제목 시작점에서 잘라 equals로 비교했다(종료 0). 쓰는 법을 포함한 앞부분 1,068 bytes와 12-27 제목부터 EOF까지 22,519 bytes(13,649자) 모두 true. 641→816줄, diff --numstat +208/-33. 날짜별 소제목 각 4개. 12-30 네 구간은 제목 포함 140→204, 87→174, 69→59, 84→118줄이다.

### 콘텐츠와 재접속

`node --input-type=module`로 `import {campaign as c} from './src/content/campaign.ts'` 실행(종료 0). id Set 크기 카드 18·적 4·유물 3. 시작 덱 vent×4, shield×4, seal, inspect 총 10장. rewardPool 14, startingRelic circuit, relicPool ballast·regulator 2, maxHp 40, rules {energy:3,draw:5,threshold:6,cap:99}, contentVersion m0-content-v1. N1 seeper, N2 arcwisp+seeper, N3 reward/rest, N4 warden+arcwisp, N5 rest/reward, N6 coreframe. 6노드·전투 4·분기 2. surge는 hit 뒤 boost, 두 번째 휴식에서 강화 거부와 대조군 성공을 시험한다. run.test.ts의 outcome을 메모리에서 실행해 40시드씩 세 정책을 재계산했다(종료 0). i×7919+13(i=0..39) 11/18/8승, 1..40은 15/16/8승으로 0032와 같다.

0034 C-1의 **24회 무시가 맞다**. 당시 DOM 대역 절차와 대조하고 현재 createRun·buildView·save·load에 옛 ID 할당을 메모리에서 적용했다(종료 0). seed 101, N1, 배기 c03 한 번, 이후 actions[0] 반복, 첫 보상 직후 map에서 u1~u24 저장. 복원해 N2에 u1부터 다시 보내면 1~24 false/map, 25 true/battle. 현재 nextCommandId는 첫 시도부터 u25다. 이 횟수는 해당 체크포인트에 한정된다. 0035의 별도 u19 사례와 혼동하지 않았다.

### 배포와 다음 할 일

`curl.exe -sS -o NUL -w "%{http_code} %{size_download}" https://dongkeun99.github.io/pyero/`는 격리 환경에서 종료 7, 외부 조회로 재실행해 종료 0, **200 2382**. dist 재귀 목록에서 같은 상대 URL을 각각 GET하고 상태 코드와 본문 Buffer를 분리했다. 첫 비교 스크립트는 경로 인용 오류로 실패해 path.sep으로 재실행했다(종료 0). 19개 전부 200, 404 없음. 루트와 index.html 동일, 절대경로 src/href 0. 아래 단위는 bytes이며 JS 파일명의 공통 해시 bd5cf11af176은 생략했다.

| 경로 | 로컬 | Pages |
|---|---:|---:|
| index.html | 2,324 | 2,382 |
| styles.b5a8f9bfa6b4.css | 11,325 | 11,325 |
| content/campaign, cards/index, enemies/index, relics/index, text/ko | 1719, 3052, 2461, 971, 4520 | 각각 동일 |
| core/combat, effect-queue, engine, hash, map | 11221, 1057, 6489, 2132, 8312 | 각각 동일 |
| core/replay, rng, save, types | 3256, 1044, 2021, 11 | 각각 동일 |
| ui/dom, main, model | 6528, 10657, 12582 | 각각 동일 |
| 합계 | 91,682 | 91,740 |

18개 자산은 본문까지 동일하다. 단순 첫 dev 치환은 device-width를 건드려 false였다. HTML의 `content="dev"`만 `content="bf552db079129d73faa8989fef973b662e925bc8+content-m0-bootstrap"`으로 교체한 Buffer와 원격 원문 비교는 true(종료 0). 유일한 차이 61−3=58 bytes다.

smoke.mjs 106~113행은 index.html을 entry로 삼아 initial에 먼저 넣고 정적 의존성을 따라가며 비음원 파일 크기를 더한다. 91,740−3,256−11=**88,473**으로 로컬 88,415+58과 같다. 7행 예산 1024×1024=1,048,576, 비율 8.43744278% → **8.4%**. 압축 전 정적 합계다. `gh run view <id> -R dongkeun99/pyero --log`로 CI 52716596557과 배포 52716676481에서 각각 88473 / 91740을 직접 확인했다(각 종료 0).

- `gh api repos/dongkeun99/pyero/vulnerability-alerts` 종료 1, HTTP 404 “Vulnerability alerts are disabled.”. automated-security-fixes 종료 0, {"enabled":false,"paused":false}. 저장소 security_and_analysis 조회 종료 0, secret_scanning·secret_scanning_push_protection enabled, dependabot_security_updates disabled. package.json 런타임 0, 개발 의존성 2. 설정 변경 없음.
- Select-String으로 ci.yml 45행 `PYERO_BUILD_ID: ${{ github.sha }}+content-m0-bootstrap`, deploy-pages.yml 38행 `${{ github.event.workflow_run.head_sha }}+content-m0-bootstrap`, build.mjs 15행 환경변수 trim 후 기본 dev를 확인했다. docs/contracts.md 11행에도 초기 버전이 남았다. C-3은 열려 있다.
- deploy-pages.yml 40·41·46행 configure-pages@v5, upload-pages-artifact@v3, deploy-pages@v4. 배포 로그의 Node 20 경고는 configure-pages@v5, deploy-pages@v4, upload-artifact@v4 세 개다. 직접 참조와 내부 호출 구분이 맞다.
- scripts 추적 목록에 lease wrapper가 없고 외부 하네스도 미추적이다. 0035 U-1~3과 §4.2의 작성 주체 문제는 남았다. 오너 3판, 실측 15~25분, KIPRIS 9·41류 수동 조회 완료 근거는 찾지 못했다. 사람의 외부 수행 여부나 자동 조회 불가능성은 저장소에서 확정할 수 없다.

### 앞선 세션 숫자 교차 대조

- 55437aa 전체 SHA와 이력상 6개 Co-Authored-By, 추적 45개, src/ui/main.ts 단독, 테스트 파일 3개 확인. 두 디렉터리 생성 시각은 12/27 22:43:16. 당시 프로젝트 출력 UTC 03:59:53~04:00:34에 45/0, 23/23, 패턴 실행 3, JS·CSS 각 1, smoke 3파일 13,505, HTTP 200 2,202, 미치환 0, SHA 일치. CI 52126917571은 13,563. 당시 TS를 createProgram으로 메모리 emit한 JS 4,763, CSS 6,598, HTML dev 2,144 / 배포 2,202다.
- 0d01e7a·57c2c40은 5+1경로, 45개에서 리뷰 3개 추가 후 48개. 0012~14 판정은 조건부·조건부·통과, 0013 필수 4, 0016 반려 후 0017 수정 5. 당시 락 만료 12/28. 12/27 23:53:47 프로젝트 rollout의 0.180.0·codex_exec·gpt-5.6-sol 및 완료 기록 확인. 12/30 UTC 04:09:53·04:14:08 종료 0, 04:14:04 빈 출력 0 확인. 첫 호출의 0바이트는 별도 원본으로 확정하지 못했다. 04:10:47 당시 만료 출력, 04:20:22 번들 0.144.2와 모델 거부, 04:22:05 구독 날짜, 04:22:25·04:44:45 카탈로그 11개, 04:29:16 France/Paris stdout 0/1·stderr 1/1은 기록과 부합한다. 과거 두 센티넬 오판과 6개 실수 표본은 당시 검토 기록과 대조했다. 당시 인증이나 오판을 재실행하지 않았다.
- 14:27 892d891/cd1d0f4 4/2경로, 15:01 2cc3306/82f44e0 15/2, 15:45 e33a2ed/45f0180 25/3. 892d891과 45f0180의 요구 번호를 추출했다. REQ-1~51 및 52a~d 이후 52·53 추가, VAL 10·OPEN 6. 0019 §6은 총 6개이며 다른 phase 승리도 1번에 포함된다. 0022 필수 3, 0025 필수 1. contracts 163줄, 이전 TBD 4개 해소.
- 당시 UTC 05:46:22·06:30:59 초안 33/1·60/11. CI 52691253519·52697280188 로그 조회 각 종료 0, 최종 35/1·63/12, core 5→9, JS 6→10, CSS 1, 총 8→12파일, 초기 13,563, 총량 27,728→49,106. 로컬 출력 06:00:05·06:44:47은 초기 13,505, 총 27,670→49,048(초기 대비 3.63배). 후자 감사 82개. 배포 확인 출력 06:47:03 UTC는 15:47 KST다.
- 82f44e0 battle golden 피해 기록은 3턴, 적 17→11→5→0, 플레이어 15→12→7, trace[53] turn 2 damage 6. 당시 RNG 4종을 0~299999로 재계산해 seed 33417 최소 394,233, golden 20261230은 362,275,225 draw. 실제 shuffle 18·combat 3. 현재 FNV-1a 32 파생도 주기 분리를 보장하지 않는다.
- interactions golden base와 설계 T01~T25 event 순서 25/25, V1~7·barrier·modifiers 확인. V7 trace[21] enemyB 폭발, 사인·pending 2·폐기 목록 일치. 재귀 변형은 0025 원출력과 대조했다. raw 4~10 재계산 시 차이는 5·9·10, raw 5는 5/4, 6은 6/6. 변조 5종·12건, TS1360·TS2554와 회귀 2건은 0022~26의 당시 결과와 대조했다. 원본 파일 변조는 하지 않았다.

### R-1 사후 확인

작업 전후 `git --no-optional-locks status --short`와 `git diff --name-only`를 대조했다(각 종료 0). 최초 M docs/worklog.md, M locks/claude.lock.json, ?? reviews/0036-worklog-claude.md. 0037 작성 후 status에는 M locks/codex.lock.json과 ?? reviews/0037-worklog-codex.md만 추가됐다. diff에는 기존 두 경로와 Codex 락만 나온다. 전역 ignore 접근 경고와 LF→CRLF 예고가 있었다. Get-FileHash로 Claude 세 파일의 SHA-256 전후 일치도 확인했다. 최종 전체 감사 103경로, Codex 개별 검사 2경로, 각각 종료 0·ignored 0. 허용 경로 밖 변경 없음.

## 4. 판정

**반려**

테스트 모집단, 감사 시점, core 수, 게이트 판정과 공개 검증 범위가 실제 기록과 다르다. 전송량과 C-1 횟수는 정확하다. 아래 수정은 일지와 검토 기록에 한정한다.

## 5. 발견사항

### C-1 · 높음 · 221행에서 파일 수와 줄 수의 범위가 다르다

- 근거·재현절차 — §3의 git ls-files tests 결과에서 *.test.ts만 추린 합계와 전체 합계를 비교하고 CI 52716596557의 정책 감사 출력을 본다.
- 기대/실제 — 동일 모집단의 파일·줄 수가 필요하다. 11파일은 1,720줄, 2,686줄은 24파일이다. 100경로는 0035 작성 전 UI 작업 당시 값이다. bf552db CI는 101, 0036 포함 로컬은 102다. 0036 §3.2의 일치 판정도 정정이 필요하다.

### C-2 · 높음 · 531~533행에 0028의 오류가 남았다

- 근거·재현절차 — bf552db의 같은 문단과 현재 125~127·221행, 45f0180의 core 경로 및 §3 Pages 결과를 대조한다.
- 기대/실제 — 2-B 때도 replay.ts 포함 9파일이다. 8파일로 적고 replay를 누락했다. 63/12, 타이틀만 배포, 13,563/13,505는 2-B 시점의 기록이다. 현재형으로 남아 UI 배선 완료와 충돌한다. 기존 문단에서 물려받은 오류다.

### C-3 · 높음 · 193·207·391·412·478~488행에서 조건부 판정과 미검증 범위가 사라졌다

- 근거·재현절차 — 0033~35 §4·§6, SSOT §6.3·§7, 배포 HTML을 함께 읽는다. 0033 조건부 통과 → 0034 반려 → **0035 조건부 통과**다. 0035가 공개 배포 전 필수로 둔 C-3이 실제 공개본에 남았다. 0034 §6 5번의 비파괴 복구 설계도 별도 검토 대상이다.
- 기대/실제 — 카드·적·유물·맵·전투·시작 덱 수량과 보상·덱 추가·휴식 강화·승패 구현 근거는 있다. 로컬 재접속과 키보드 표본도 유효하다. §6.3 전체 완료, 사람 판정만 남았다는 문장은 같은 표의 미완료 두 행과 모순된다. 공개 URL 새 사용자 시작→보스 또는 패배→재접속, 터치 조작, 목표 시간은 실증 범위를 구별해야 한다.
- 0036 F-3 판단 — **공개 플레이 가능**은 공개된 조작 가능 빌드라는 좁은 뜻에서는 타당하다. 19개 응답과 로컬 자산 동일성이 뒷받침한다. 212행의 단정과 완료 표가 결합하면 공개 URL에서 직접 완주·재접속까지 검증했다고 읽힌다. 제목은 ‘Pages 배포 · 로컬 플레이 확인’을 권한다. 같은 날짜 갱신과 다음 할 일 교체(0036 F-1·2)는 허용한다.

### C-4 · 높음 · 346·464행의 최초 사례 및 96건 통과 시점이 틀렸다

- 근거·재현절차 — 0033 §3.2, 0034 C-4, 0035 F-A 및 당시 도구 출력 UTC 08:03:18~08:17:06을 시간순으로 대조한다. 0033에서 단일 적 불필요 선택과 버튼 팽창을 이미 브라우저로 잡았다. 0034도 대상 행동 중복을 명시했다.
- 기대/실제 — 중복은 일부 수정 후 남은 hit: 잔여 결함이다. 전체 94 통과(08:07:12) → 뷰 14 통과 → 중복 관측(08:14:14) → 뷰 15 통과 → 중복 복원 시 14 통과·1 실패(08:16:38) → 전체 96 통과(08:17:06)다. **96건이 결함을 통과시켰다는 기록은 회귀 시험의 실제 결과와 반대다.**
- 첫 C-1 변조 13/0, 이후 모듈 카운터·listedActions·pageLoad 변조 실패 1/1/2와 원복 OK는 확인했다. 재작성 중 ‘2차 저장 지점에 도달하지 못했다’ 실패도 있었다(08:04:19). 0035 F-C의 첫 카드 정책 60/60이 맵 경계 한 번만 넘은 것은 자동 시나리오의 한계다. 정상 체크포인트 확인과 손상본이 후속 저장까지 막는 0033 F-3은 구분해야 한다. 의도적 누락을 입증할 근거는 없다.

### C-5 · 중간 · 210·350~366행의 브라우저 실측 범위가 넓게 적혔다

- 근거·재현절차 — 0033 F-2와 0034 질문 1·C-4, 0035 §3 및 해당 프로젝트 Chrome 도구 호출·출력(UTC 08:08~08:55)을 대조한다. 최초 새 게임 진입은 08:09:03 left_click, 이어하기는 08:12:53 포커스 후 Return이다. 제목부터 모든 단계를 한 번에 키보드로 밟았다는 근거는 분리해야 한다. body 이동은 당시 의심, 중복 낭독은 위험이었다. 대상 이름은 보이는 ‘이 대상’이 접근성 이름에 빠진 문제였다.
- 기대/실제 — 창 1061×807, 로컬 iframe 390×844, 30rem, 노드 358×74·카드 343×71·턴 종료 343×74·대상 142×44/163×44·건너뛰기 166×45·소스 44×44, 윤곽 1.6px solid rgb(217,164,65)·offset 1.6px 확인. 타이틀·경로·교전·대상은 overflowX 0이다. 오류 화면 출력(08:52:31·08:53:49·08:55:13)에는 폭 값이 없다. 0035의 요약만으로 오류 화면까지 0이라고 확정하지 않는다.
- 방전체 34→28·격벽 감시기 48/48, 턴 종료, 콘솔 조회 오류 0, u19 복원 첫 입력·u60 연속, 재현 로그 길이 4,492자(로컬 dev), 추출 실패 시 화면·세이브 보존은 당시 출력과 맞다. 콘솔 조회는 08:52:21로 뒤의 공격·턴 종료보다 앞선다. 실기·Pages 측정으로 확대하면 안 된다.

### C-6 · 중간 · 207행의 전부 반영과 0035 신규 export의 경계

- 근거·재현절차 — model.ts 27~31·309~313행을 읽고 createRun(campaign)에 startCommand(campaign,101,'u2')만 적용한다. nextCommandId를 써서 N1을 선택한다. 종료 0, 출력 `u2 false`. listedActions는 선택 가능한 적 키로 중복을 제거하며 엔진을 변경하지 않는다.
- 기대/실제 — 0034 C-1이 요구한 불연속 ID에서도 충돌 없는 할당은 확인되지 않는다. 길이+1은 정상 UI가 만든 연속 로그에서는 유효하지만 시작 ID u2도 계약상 허용되고 다음 u2는 거부된다. 실제 공개 UI가 비연속 로그를 생성한다는 증거는 없다. 1~4의 검증 범위를 한정하고 이 잔여 사례는 Claude UI 후속 검토로 분리한다.

### C-7 · 낮음 · 측정 시각과 판정 근거의 추적성

- 근거·재현절차 — 185·420·439·450행을 해당 커밋과 당시 도구 시각에 대조한다. UTC 09:06:51에 보안·경로, 09:07:01에 액션·Dependabot을 조회했다. 09:05:38 첫 배포 집계는 0 bytes, 09:05:51 재집계는 91,740이다.
- 기대/실제 — 18:05 일괄 표시는 실제 18:06~07과 다르다. 230줄은 UI 반영 후임을 표시한다. 0036의 검증 오류 회고에는 최초 0바이트 집계와 09:05:01 전투노드 0 오측정 후 map 원문 재확인도 추가할 가치가 있다. 최종 전투 수와 배포 총량은 맞다.

## 6. 필수 수정

1. 221행 테스트를 11파일 1,720줄 또는 fixtures 포함 24파일 2,686줄로 맞추고 감사 100의 시점을 명시한다. 기준 커밋 CI는 101이다.
2. 531~533행 core를 replay 포함 9파일로 바로잡고 과거 2-B 상태를 날짜·시각으로 한정하거나 중복 문단을 삭제한다.
3. 0035의 조건부 통과와 공개 전 조건이 충족되지 않은 채 배포된 사실을 기록한다. §6.3·§7 완료 표와 공개 플레이 문장을 로컬 확인·공개 응답·남은 판정으로 구분한다.
4. 중복 버튼 최초 사례·96건 통과 주장을 철회하고 발견 전후 시험 수와 0033·0034의 선행 발견을 기록한다. 손상 저장 복구와 자동 완주 표본의 한계도 남긴다.
5. 포커스·낭독·버튼 이름과 키보드·오류 화면 폭·콘솔의 관측 범위를 C-5대로 한정하거나 별도 측정 근거를 제시한다.
6. 정상 연속 ID 재개와 비연속 ID 충돌을 구분해 후속 항목에 남긴다. 이 문서 게이트에서 코드 수정은 요구하지 않는다.
7. 18:05 표기와 콘텐츠 230줄의 기준 시점을 정정하고 0038에 자기검토 대조표의 오류와 재검산 결과를 남긴다.

## 7. 미해결 결정

오너에게 올릴 새 결정은 없다. 직접 3판 이상 판정은 기존 §6.3 조건이다. 0036 U-1·2의 동일 날짜 분할 규칙과 길이 상한은 이번 기록 정정의 선행조건이 아니다. C-3 버전 표기, 복구 설계, UI 검증 수단은 각 소유자의 별도 게이트로 남긴다.

## 8. 후속 재검토 결과

비워 둔다. Claude가 `reviews/0038-worklog-claude.md`에 기록한다.

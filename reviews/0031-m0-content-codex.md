# 0031 M0 콘텐츠 선언 교차검토 · Codex

## 1. 대상 변경 / 기준 커밋

기준 커밋 `02db12643a0af2c74674e7a2d90def330ca38419` (git log -1 --format=%H, 종료 0). 제목은 `docs: add Codex cross-review of the M0 stage 2 worklog entry`다. git log로 2-B의 e33a2ed와 45f0180도 확인했다.

R-4 2단계 · taskId `m0-content-crossreview`. CLAUDE.md 전문과 reviews/0030-m0-content-claude.md를 먼저 읽었다. Claude 변경은 src/content/{cards,enemies,relics}/index.ts, src/content/text/ko.ts, src/content/campaign.ts, tests/content/{catalog,run}.test.ts, Claude 락과 0030으로 총 9경로다. 아직 커밋되지 않은 파일을 포함한다.

## 2. 요구사항

§7 수량과 완주, §8 독자 표현, §5 결정론과 효과 순서, docs/contracts.md의 Card·Enemy·Relic·Encounter 및 Campaign, 0030 §6의 여덟 판정을 검토했다. §6.3 플레이 판정은 UI 연결 뒤에 남는다. §7 표에 수량과 시간은 명시돼 있으나 ‘3단계’라는 번호는 작업 순서를 가리키는 표현이다.

## 3. 검증 명령과 환경

Windows PowerShell, D:\game, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. PowerShell 실행 정책 때문에 npm·npx는 .cmd 진입점을 사용했다. 각 명령 직후 $LASTEXITCODE를 읽었다. Git 선택적 락을 끄고 이번 요청의 읽기 조회만 사용했다. Git 전역 ignore 접근 경고와 LF→CRLF 예고가 있었다.

| 명령 | 종료 | 실제 출력 요약 |
|---|---:|---|
| `git status --short` | 0 | 시작 시 M locks/claude.lock.json, ?? reviews/0030-m0-content-claude.md, ?? src/content/, ?? tests/content/ |
| `git diff --name-only` | 0 | 시작 시 locks/claude.lock.json |
| `npx.cmd tsc --noEmit` | 0 | 타입 오류 없음 |
| `node --test "tests/**/*.test.ts"` | 0 | tests 80, pass 80, fail 0, skipped 0 |
| `node --test tests/content/catalog.test.ts` | 0 | pass 11, fail 0 |
| `node --test tests/content/run.test.ts` | 0 | pass 6, fail 0 |
| `npm.cmd run replay:golden` | 0 | pass 12, fail 0 (전체에 포함) |
| `node scripts/build.mjs` | 0 | 빌드 완료: dist/index.html, JS 15개, CSS 1개. 아래 메모리 실행 조건 적용 |
| `node scripts/smoke.mjs` | 0 | smoke 통과: 17개 파일, 초기 전송량(음원 제외) 13505 bytes, dist 총량 61525 bytes |
| `node scripts/check-ownership.mjs --actor claude --all` | 0 | 0031 생성 전 93개 경로 검사, 0개 ignored 제외 |
| `node scripts/check-ownership.mjs --actor codex --files src/content/campaign.ts` | 1 | 소유자는 claude, 상대 락 src/content와 교집합. 의도한 거부 |
| `node scripts/check-ownership.mjs --actor codex --files locks/codex.lock.json,reviews/0031-m0-content-codex.md` | 0 | 2개 경로 통과 |

빌드 원본은 dist 전체를 먼저 지운다. NODE_OPTIONS의 --permission --allow-fs-read=* 및 data URL 사전 로드로 dist 작업을 메모리에 한정하고 tsc 하위 프로세스 대신 동일 tsconfig와 outDir을 TypeScript API에 전달했다. 첫 비교는 beforeExit 반복으로 중단(1)했고 once로 재실행했다. 새 결과 17개 모두 기존 dist의 UTF-8 내용과 동일했다. smoke는 기존 dist에서 재확인했다. 디스크 재생성 자체는 검증 범위에서 빠진다. 전체 테스트 중 기존 tests/core/smoke.test.ts가 OS 임시 폴더에 fixture를 만들고 t.after에서 삭제했다. 이 자동 임시 쓰기는 두 경로 제한을 벗어났다.

### 변조 시험

각각 별도 Node 프로세스에서 campaign을 import하고 structuredClone으로 보관했다. 아래 한 변경만 적용한 뒤 원본 테스트 모듈을 동적 import했다. node:test의 after에서 Object.assign으로 복원하고 JSON.stringify 결과의 SHA-256을 비교했다. 원본 파일은 쓰지 않았다. 출력 발췌는 다음과 같다.

```text
catalog  purge.effects[1].target = "chosen"                    exit 1  pass 10 fail 1
AssertionError [ERR_ASSERTION]: 과열 대상 위반
+   'purge → chosen'
catalog  seeper.strike.effects.push({kind:"draw",amount:1})   exit 1  pass 10 fail 1
AssertionError [ERR_ASSERTION]: 적 대상 위반 (docs/contracts.md Effect와 대상)
+   'seeper:strike draw'
catalog  rewardPool[0] = "missing"                            exit 1  pass 10 fail 1
AssertionError [ERR_ASSERTION]: 보상 후보 미정의: missing
run      vent.cost = 4                                        exit 1  pass 3 fail 3
AssertionError [ERR_ASSERTION]: vent 비용 4 > 에너지 3
AssertionError [ERR_ASSERTION]: 어떤 시드로도 이기지 못한다 — 너무 어렵다
AssertionError [ERR_ASSERTION]: 휴식 화면에 도달하지 못했다
catalog  rewardPool.pop()                                     exit 0  pass 11 fail 0
restored 8f00c2c52c7f1c74a48be2fb0bb0d7c0bf34f75fda12c814c9d6b4b689d1319a true
```

마지막 복원 결과는 다섯 번 모두 동일했다. Get-FileHash SHA256으로 Claude 9경로 전후도 모두 일치했다. 대표값은 cards/index.ts `C4E6C3DE218776C1320F5CC5C9F9A18EE67131E4225BA5B6EFE7161078B2AF6B`, enemies/index.ts `2528D19DF9A3098B95B0CD70E9F06FBADF6608CA4206EC25B859EA94A6904D17`, campaign.ts `6404A694751FC1EBF3B8D435B331E54F990D541986EB2AEB02CB69837EFC6D8E`다.

### 완주 재계산

run.test.ts 첫 test 호출 앞까지를 메모리에서 로드해 drive와 seeds를 꺼냈다. 고정 16개 reward/heal은 **4승 12패**로 일치한다. 승리 seed는 101, 8191, 20261230, 65537이다. 패배는 N4 2회, N6 10회다.

0030에는 40개 시드와 턴 산식이 없다. 독립 표본으로 정수 1~40 각각에 대해 drive(seed, {forks,rest})를 실행했다. 전투별 마지막 battle.turn의 합을 기록하고 원 정책 그대로 run.record().turns.length의 중앙값도 대조했다. 별도로 commands 중 end_turn만 센 값도 제시한다. 중앙값은 정렬 후 20·21번째 평균이다.

| forks/rest | 0030 승수·중앙값 | 재측정 승수 | 패배 N4/N6 | 전투 턴 중앙값(범위) | end_turn 중앙값(범위) | 승리 HP |
|---|---|---|---|---|---|---|
| reward/heal | 11·24 | 15/40 (37.5%) | 2/23 | 28 (17~37) | 25 (15~34) | 1~13 |
| rest/heal | 18·24 | 16/40 (40%) | 1/23 | 27 (21~41) | 24 (18~38) | 1~26 |
| rest/upgrade | 8·22 | 8/40 (20%) | 3/29 | 26 (14~33) | 22.5 (12~30) | 1~8 |

0~39로 바꿔도 15·15·8승이다. 원 표본이 달랐을 수 있어 원측정 오류로 단정하지 않는다. 28%·45%·20%, 중앙값 24·24·22, 승리 HP 1~15의 묶음은 재현되지 않았다. reward 경로에서 휴식 명령은 0개다. seed 1의 rest 경로는 회복 두 번 또는 c01과 c02 강화다.

## 4. 판정

**조건부 통과**

현재 선언으로 완주하고 네 스키마를 충족한다. §6 세 항목은 Claude 재검토에서 확인해야 한다. 밸런스 변경은 요구하지 않는다.

## 5. 발견사항

### ① F-4 · §8 표현 검토 통과, 과부하 설명 수정 필요 (중간)

ko.ts의 이름과 본문 40쌍을 정의별로 읽었다. 다음은 대조한 이름 전부다.

- 카드 18종은 배기·미세 조정·방출·관통침·균열·과부하·일소·연쇄 방출·차폐·보강·흡수판·감쇠·봉인·확산·노출·점검·교정·가동 한계다.
- 적 4종은 누출 군체·격벽 감시기·방전체·노심 골조, 유물 3종은 잔류 회로·평형추·조정기다.
- intent 15개는 후려치기·스미기·휘감기·덧대기·내리찍기·빼앗기·불똥·과충전·경련·압착·장갑 전개·누출 유도·열탕·분쇄·용융이다.

기대는 독자 표현이다. 과부하·균열·봉인·분쇄·후려치기 등은 타 작품과 단어가 겹칠 가능성이 있다. 특히 후려치기·내리찍기는 일반 전투 동사라 전부 폐로 작업 어휘라는 설명은 넓게 잡았다. 각 본문과 기계·열·격벽 맥락을 같이 보면 특정 상용작 고유명사나 특징적 문장을 옮긴 징후는 찾지 못했다. lash와 jolt의 “치면서 덮개를 벗긴다.”는 내부 중복으로 같은 공격+취약 조합이다. 누출·과열·출력·약화·취약은 계약 표의 상태명이며 ko.ts에 별도 상태 사전은 없다. 명칭 변경 요구는 없다. 문면 검토 범위이며 외부 작품 전수 검색이나 §6.4 권리 확인을 대신하지 않는다.

**설명과 효과 순서**가 어긋난다. ko.ts:13 “출력을 올린 채로 때린다”는 이번 타격부터 보정된다고 읽힌다. cards/index.ts의 surge는 양쪽 모두 hit 뒤 boost다. 복제한 캠페인의 시작 덱을 surge로 채워 seed 1 N1 첫 타를 실행하면 HP 40→35, 이후 power 1이다. 강화도 7 피해 뒤 출력 2다. “먼저 때리고 출력을 올린다. 출력은 전투 내내 남는다.”처럼 문구를 맞춰야 한다.

### ② F-1 · 보스 집중은 유지 후 플레이 판정 (중간)

0030 표에서 N6 패배 비중은 28/29, 19/22, 27/32로 **96.6%, 86.4%, 84.4%**다. 83~93%는 표와 맞지 않는다. 독립 표본은 92.0%, 95.8%, 90.6%다. 일반 적 단일 공격 최대는 9, N4 두 적의 기본 공격 합은 최대 14다. N6는 HP 90에 2단계 공격 최대 16이다. 일반전에서 죽지 않아도 누적 손실은 남는다. 1~40에서 N3 첫 휴식 진입 HP 중앙값은 18.5/40이다. 기대하는 긴장 분산은 사망 위치만으로 판단하기 어렵다. 현재 수치를 유지하고 §6.3 세 판 이상에서 N4 소모량·N6 진입 HP·전환 직후 대응 기회를 확인한다.

### ③ F-2 · 회복 우세 신호와 봇 교란이 공존 (중간)

같은 1~40에서 휴식 두 번을 회복하면 16승, 첫 미강화 vent 두 장이면 8승이다. 선택만 바꿔 미강화 shield 우선 2승, seal 우선 6승, inspect 우선 2승이었다. 해당 카드가 없으면 첫 미강화로 돌아간다. vent 선택만으로 격차가 설명되지는 않는다. 봇은 강화 후에도 기본 effects로 공격과 방어를 정렬하고 보상은 첫 후보만 고른다. 회복은 한 번에 최대 12, 두 번이면 최대 24 HP다. 공격 피해와 생존 HP의 교환비는 고정돼 있지 않다. 강화를 고른 사람이 실제로 불리한지 확인하려면 강화 효과를 반영한 선택과 회복·강화 혼합도 비교해야 한다. healPercent와 강화량은 유지한다.

### ④ F-3 · 16시드 극단 감지 채택, 재강화 검증 보완 (중간)

4승 12패면 승리 셋이 패배로 바뀌어도 통과한다. 전승·전패 감지용 여유는 충분하다. 1승과 15승도 통과하므로 일반적인 승률 변화 감지에는 약하다. 독립 시행을 가정한 0.72^16은 약 0.52%다. 고정 시드는 같은 구현에서 매번 같은 결과를 낸다. run.test.ts:92~94의 확률 주석은 표본 설명으로 한정해야 한다.

run.test.ts:151의 기대는 이미 강화한 인스턴스만 거부하는 것이다. 첫 성공 직후 map으로 이동해 어떤 rest_choose도 거부되므로 실제 테스트는 재강화 방지 조건이 사라져도 통과한다. seed 1 rest/upgrade 로그를 두 번째 휴식 직전까지 재생한 뒤 새 명령 ID로 c01, c02 순서로 시도한 실제 출력은 `rest false true`다. 엔진 동작은 정상이다. 이 구분을 테스트에 남긴다.

### ⑤ F-5 · 선언 보조 함수 허용 (낮음)

카드 hit·block·mark·take·heat·boost와 적 swing·guard·afflict를 확인했다. 로드 시 인수만으로 평면 값을 만들고 내보내는 런타임 값은 데이터다. 임의 콜백·시계·난수·DOM·게임 상태 변경이 없다. 리터럴로 펼칠 필요가 없다. catalog 마지막 검사는 campaign JSON 왕복과 네 문구 사전 순회를 한다. screenText와 추가 export는 검사하지 않으며 같은 객체를 두 번 참조하면 순환으로 오인한다. 실제 소스 대조를 병행했다.

### ⑥ 네 스키마와 Campaign 전수 대조 통과 (정보)

- Card 기본·강화 36배열을 대조했다. chosen 8종(vent, tap, purge, lance, breach, surge, seal, expose)은 슬롯 입력, self 6종(shield, brace, absorb, inspect, calibrate, overdrive)과 all 4종(sweep, cascade, damp, spread)은 같은 문자열 입력이다. purge·surge는 chosen과 self, cascade·damp는 all과 self를 섞는다. draw는 무대상이다. 비용 0~3, 강화는 전체 배열 교체, 소모는 overdrive뿐이다. catalog의 chosen 카드 all 금지와 카드 player 금지는 현 구성에 한정된 추가 제약이다.
- Enemy는 seeper 40과 warden 48이 cycle, arcwisp 34가 weighted, coreframe 90이 cycle→weighted다. 5패턴 각 3행동, 패턴 내 ID 유일, 두 가중 목록은 모두 3/2/1이다. 생략 시 1이며 cycle도 combat을 소비한다. combat.ts:181~192에서 HP 45 이하가 된 다음 선택 때 한 번 전환해 cursor를 0으로 만든다. 기존 intent를 유지하며 가중 선택 첫 결과가 scald로 고정되지는 않는다. 적 효과는 self·player뿐이고 draw가 없다. seeper만 leak_burst다.
- Relic은 circuit의 death 무대상 draw 1, ballast의 player_turn_end 자기 방벽 3, regulator의 death 자기 출력 1이다. 과열은 카드 purge·cascade·overdrive의 self와 적 overcharge·scald의 player로 한정된다.
- Encounter는 N1 s1, N2 a1·s1, N4 w1·a1, N6 k1이다. 1~3개, 조우 안에서 유일하고 player·self·all을 피했다. 다른 조우의 슬롯 재사용은 허용된다.
- Campaign은 m0-content-v1, 에너지 3·드로우 5·임계 6·상한 99·최대 HP 40·회복 30%다. 전 수치가 안전 정수이고 범위에 맞는다. 시작 덱 vent 4+shield 4+seal 1+inspect 1=10장, 나머지 14종 중 3장 제시, 시작 유물 1+후보 2다. N3·N5 독립 양자택일로 6노드 4경로 모두 일반 3전과 마지막 단독 보스 1전이다. 타입 전용 import, 영문 ID, 한국어 분리, 참조와 경로 대소문자가 맞는다.

### ⑦ 누락 계약 없음, 검증 및 통합 후속 (낮음)

F-6 시작 정의 제외는 허용된다. 다만 보상 간 재등장은 가능하다. rewardPool.pop()으로 overdrive가 획득 불가능해져도 catalog 11건이 통과했다. 시작과 풀의 합집합이 18종인지 검사하기를 권한다. intent 본문 공백도 현재 이름 검사로 잡히지 않는다.

**별도 Codex 게이트**에서 engine.ts의 validateBattle을 검토한다. 복제본 inspect.effects[0]에 target="chosen"을 추가하면 무대상 draw 계약상 거부를 기대하지만 createRun이 수용한다. draw 분기가 owner만 확인하고 반환한다. 현 선언에는 이 문제가 없고 실행 중 엔진 오작동은 관찰하지 못했다. F-7대로 UI 연결은 남았다. ci.yml:45와 deploy-pages.yml:38의 m0-bootstrap 및 계약 초기 버전 설명은 실제 캠페인 m0-content-v1과 다르므로 연결 시 빌드 식별자 동기화를 별도 검토한다.

**플레이 시간**은 미확정이다. 24턴으로 15~25분을 채우려면 메뉴 포함 턴당 37.5~62.5초, 실측 중앙값 26~28턴이면 약 32~58초가 필요하다. 입력 시간을 측정하지 않았으므로 UI 연결 후 실제 세 판 이상에서 확인한다.

### ⑧ R-1 사후 검증 통과 (정보)

시작 시 status와 diff 및 status --short -uall로 확인한 Claude 9경로는 config/ownership.json의 Claude 규칙 안에 있다. src/content/campaign.ts는 §3 표의 세부 목록에서 빠졌지만 JSON의 src/content/**에 포함된다. §3에 따라 문서 표 누락은 Claude 정책 문서 별도 게이트에서 보완한다. --all은 정책 범위 감사이며 작성자를 증명하지 않는다. 0030의 92경로는 현재 0031 생성 전 93경로와 1개 차이가 있다. 과거 검사 시점은 확인할 수 없다.

0031 작성 후 git status --short와 -uall은 모두 종료 0으로 기존 9경로에 locks/codex.lock.json과 reviews/0031-m0-content-codex.md만 추가됐다. git diff --name-only는 종료 0으로 두 락만 표시했다. 최종 --actor claude --all은 종료 0, 94경로였다. Claude 9경로 SHA-256도 재확인했다. core·계약 변경은 없다.

## 6. 필수 수정

1. ko.ts의 과부하 설명을 공격 후 출력 증가 순서로 고친다. 효과 수치는 유지한다.
2. run.test.ts에서 두 번째 휴식에 도달해 같은 인스턴스 거부와 다른 미강화 인스턴스 성공을 모두 검증한다.
3. 0032에 40시드 목록 또는 생성식, 턴 집계식과 중앙값 산식, 정책별 승패·노드·HP를 재현 가능하게 기록한다. 원 표본이 없으면 재측정으로 대체하고 N6 비율과 run.test.ts의 확률·감지 범위 주석을 정정한다.

## 7. 미해결 결정

이번 게이트에서 오너에게 올릴 결정은 없다. §6.3의 긴장·선택 명확성·반복 피로와 실제 소요 시간은 UI 연결 후 판정한다.

## 8. 후속 재검토 결과

Claude가 reviews/0032-m0-content-claude.md에 채울 자리로 비워 둔다.

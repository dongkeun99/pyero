# 0055 — 오너 5차 판정 반영 교차검토 (Codex)

## 1. 대상 변경 / 기준 커밋

기준 커밋 `2c21ebc` (main 참조 `2c21ebc4fc9bdb014b58dee7ddb4c41013934345`). R-4 2단계. CLAUDE.md 전문과 `reviews/0054-ui-feedback5-claude.md`를 먼저 읽었다. Claude 소유 변경만 판정했다. 0051~0053의 엔진 결과물은 UI 계약과 실측을 대조하는 데만 사용했다.

## 2. 요구사항

오너 5차 판정 중 새 런 저장·재개와 실패 안내를 우선하고, undo·나가기, 방벽과 배율, 설명 영역, 밸런스 시험, 꼬리말 답변, 0054 수치 및 R-1·R-2를 검증한다. 대상 파일에 쓰지 않는다.

## 3. 검증 명령과 환경

Windows PowerShell, Node v24.12.0. 명령별 종료코드를 파이프라인 없이 확인했다. PowerShell 실행 정책으로 npm·npx의 ps1 진입점이 거부되어 같은 설치의 cmd 진입점으로 다시 실행했다.

| 명령 | 종료 | 직접 확인한 결과 |
|---|---:|---|
| `git status --short`, `git diff --name-only` | 각각 0 | 아래 전후 대조. 이번 요청에서 명시한 두 조회만 직접 실행했고 GIT_OPTIONAL_LOCKS=0을 사용했다. R-6 원문은 조회까지 금지하므로 이 요청에 한정한 예외로 해석했다 |
| `npx.cmd tsc --noEmit` | 0 | 진단 없음 |
| `node --test "tests/**/*.test.ts"` | 0 | tests 136, pass 136, fail 0, skipped 0 |
| `npm.cmd run replay:golden` | 0 | 12/12 |
| `node scripts/build.mjs` | 0 | 메모리 빌드로 JS 17 + CSS 1 + HTML 1, 기존 dist와 19개 내용 전부 일치 |
| `node scripts/smoke.mjs` | 0 | 19개, 초기 123,947 bytes, 전체 127,214 bytes. 123947 / 1048576 × 100 ≈ 11.8205%, 소수 첫째 자리 11.8% |
| `node scripts/check-ownership.mjs --actor claude --all` | 0 | 0055 생성 전 122개, 생성 후 123개. ignored 0. 0054 포함 121개라는 기록과 불일치 |

빌드 원본은 dist를 재귀 삭제한다. 두 경로 쓰기 제한을 지키려고 NODE_OPTIONS의 메모리 preload로 삭제·디렉터리 생성을 막고, tsc 호출을 설치된 TypeScript API의 동일 tsconfig·outDir 진단과 메모리 emit으로 대체했다. 빌드 스크립트의 해시·참조 변환을 실행하고 writeFile마다 기존 경로의 UTF-8 내용과 비교했다. 디스크 재생성 자체는 시험하지 않았다. smoke는 기존 dist에서 재실행했다. 브라우저 제어 도구가 반환한 연결 목록은 비어 있었다. Chrome 159의 실제 픽셀·휠 동작은 독립 측정하지 못했다. 아래 DOM 결과는 Node에서 최소 DOM·Map 저장소를 제공하고 실제 main·dom·model과 캠페인을 실행한 결과다.

### 변조와 원복

Node 24 `module.registerHooks`의 load에서 한 모듈의 문자열만 교체하고 해당 test.ts를 import했다. 각 프로세스를 종료해 변조를 폐기했다. 디스크 원본은 손대지 않았다. 출력 중 시간과 스택은 생략했다.

1. ko.ts 약화의 `25% 감소` → `75% 감소`, tests/ui/view.test.ts, 종료 1.

```text
✖ 용어 설명이 계약과 어긋나지 않는다
AssertionError [ERR_ASSERTION]: weak: 계약이 못 박은 "25% 감소"가 설명에 없다 — 주는 공격 피해가 75% 감소한다. 가진 쪽의 턴이 끝날 때 1 감소한다. 누출과 과열 피해에는 적용되지 않는다.
ℹ tests 41
ℹ pass 40
ℹ fail 1
```

2. cards/index.ts 차폐 기본 `block(5)` → `block(4)`, tests/content/run.test.ts, 종료 1. 기존 범위 검사를 지나 새 단언에서 정확히 실패했다.

```text
✖ 런이 완주 가능하고 자동으로는 이기지 못하는 판도 있다
AssertionError [ERR_ASSERTION]: 승률이 기준과 다르다: 11/16 (기준 13/16). 콘텐츠나 규칙을 의도적으로 바꿨다면 이 수치를 갱신하고 리뷰에 사유를 남긴다.
ℹ tests 7
ℹ pass 6
ℹ fail 1
```

3. main.ts의 start 안에서만 `persist();` 삭제. 실제 진입점 모의 실행에서 A 저장 → B 시작 → 메인 → 이어하기 결과가 A였다. 별도 프로세스에서 UI 시험이 readFileSync로 읽는 main.ts에도 동일 변조를 제공했다. UI 시험은 진입점을 실행하지 않아 전부 통과했다.

```text
OUT old true new false
OUT removed true
ℹ tests 41
ℹ pass 41
ℹ fail 0
```

Get-FileHash SHA-256 변조 전과 프로세스 종료 후 일치.

```text
src/content/text/ko.ts      9BE2C51C37F6CDF52CBE8CB55314683E0832190C87AC2D6F93D6403262AB3947
src/content/cards/index.ts  C4E6C3DE218776C1320F5CC5C9F9A18EE67131E4225BA5B6EFE7161078B2AF6B
src/ui/main.ts              3FEBDA1BF5CC0F5B8293DA70BD6B85286A727FC604C77ACFD9BA67A3F8ADF81F
tests/content/run.test.ts   DD2532C39A582AB9B94A9A6246D553441285467ED7774204120B8F1DD0BEBFBC
styles/base.css             AB37DC1EAF3360B563A3322D56ED52610AE003857515ABC2D980C08136D78340
```

### R-1 사후 대조

전후 diff 목록은 다음 19개다. status의 추적 파일은 모두 unstaged M이고 staged 항목은 없었다. 전역 ignore 읽기 권한과 LF→CRLF 경고가 있었다.

```text
docs/contracts.md
docs/design/m0-engine-requirements.md
locks/claude.lock.json
locks/codex.lock.json
src/content/relics/index.ts
src/content/text/ko.ts
src/core/combat.ts
src/core/engine.ts
src/core/save.ts
src/ui/dom.ts
src/ui/main.ts
styles/base.css
tests/_fixtures/battle.golden.json
tests/_fixtures/campaign.golden.json
tests/_fixtures/interactions.golden.json
tests/content/run.test.ts
tests/core/campaign.test.ts
tests/core/contracts.test.ts
tests/ui/view.test.ts
```

status의 물음표 두 개가 붙은 파일은 시작 시 reviews/0051~0054, 종료 시 여기에 0055 한 건만 추가됐다. codex.lock은 시작부터 M이었다. 이번 쓰기는 해당 락과 0055뿐이다. 기존 혼합 트리의 경로 목록만으로 과거 작성자까지 증명할 수 없다. `--all`은 전체 정책 감사이며 개별 작성자의 변경 허용 여부를 증명하지 않는다.

## 4. 판정

**반려**

재개 원인과 정상 저장 시의 수정은 맞다. 기존 진행을 한 번의 오클릭으로 UI에서 잃게 되며, 저장 실패 시 옛 런으로 돌아가는 문제도 남았다. 실패 안내가 화면에서 누락되고 설명 스크롤 복원도 회귀했다.

## 5. 발견사항

### F-1 · 높음 · 즉시 저장이 기존 진행을 확인 없이 교체한다

**근거·재현** main.ts:105–128,258–270,333, map.ts:62–76,88–125,165–170, save.ts의 save/load. A를 저장한 뒤 새로 시작 B → N1 진입 → 턴 종료 → undo → 메인 두 번 → 이어하기. 이전에는 run_start가 map을 만들지만 UI dispatch를 거치지 않았고 첫 map_select는 battle, 일반 승리 직후는 reward다. 첫 성공 저장 기회는 보상 선택·건너뛰기 후 N2 맵이었다. N1 패배라면 그 기회도 없다. 0054의 원인 규명이 맞다. 키 존재만 확인하면 A가 남아도 참이므로 증거로 부족하다.

**기대·실제** 새 런 의사를 확인한 뒤 B의 첫 맵을 재개해야 한다. 모의 실행에서 B 시작 직후 주 키 변경과 backup=A, undo 후 직전 전투 해시·저장 문자열 불변, 재개 후 B 초기 해시·backup=A를 확인했다. resume은 재저장하지 않는다. model.ts:555–582에서 map과 map_select를 넘지 못하고 undoOnce는 확인 상태를 해제해 정상 경로에 충돌이 없다.

반면 타이틀에서 단 한 번 잘못 눌러도 즉시 A를 UI로 열 수 없다. 백업 원문이 남은 동안 유효한 A는 별도 저장소 조작으로 복구 가능하지만 load는 주 키만 읽고 UI 복구 기능도 없다. B의 다음 맵 저장 또는 또 다른 새 시작으로 백업도 B로 교체된다. 기존 덮어쓰기 시점이 한 클릭으로 앞당겨진 **새 사용자 진행 손실 결함**이다. 결과 화면 다시 시작도 같은 경로다. 확인 전에는 두 키 모두 보존해야 한다.

### F-2 · 높음 · 실패한 저장과 다른 런의 저장본을 구별하지 못한다

**근거·재현** A가 읽히는 상태에서 setItem만 예외로 만들고 B 시작 → 메인으로. main.ts:105–118,135–147은 저장 실패를 알리면서 기존 주 키가 ready라는 이유로 마지막 저장 구역에서 다시 시작한다고 말한다.

**기대·실제** B에 성공한 체크포인트가 없고 이어하기가 A를 연다는 사실을 알려야 한다. 실제로는 A를 B의 저장처럼 안내한다. 0054 F-1의 ‘그 뒤 진행’은 마지막 성공한 맵 저장 이후의 전투·보상 등 미저장 입력이라는 해석이 맞다. 방금 저장한 맵에서 잃는 입력은 없고 저장 실패 시에는 더 이전 구역 또는 다른 런일 수 있다. F-4의 단순 경고만으로는 부족하다. 저장 실패가 발생한 단계와 무관하게 창 닫기 외에 메인 이동도 미저장 진행을 버린다. persist catch의 기존 파일 거부 주석도 현재 API와 반대다.

### F-3 · 높음 · 이어하기 오류가 보이지 않고 저장소 예외에 정상 저장을 약속한다

**근거·재현** main.ts:65–79,307–328, dom.ts의 announce, index.html의 #live.sr-only. 깨진 JSON과 `{"gameId":"pyero","schemaVersion":2}`를 각각 주 키에 두고 이어하기. 모의 결과는 각각 broken/stale, 두 경우 모두 화면 #main 내 saveNote 일치 요소 없음. renderTitle은 안내를 그리지 않고 announce만 한다. 이어하기 버튼이 생긴 뒤 getItem을 차단해도 정상 저장과 백업을 약속한다.

**기대·실제** save.ts에서 버전 불일치와 damaged 분류 자체는 맞다. 미래 스키마도 mismatch이므로 ‘이전 판본’ 단정은 틀린다. 두 입력 모두 쓰기 가능한 저장소에서는 새 시작 후 ready, 백업 원문 동일을 확인했다. 0054의 ‘새로 시작해도 저장되지 않는다’ 삭제는 맞다. 다만 한 세대 백업이고 쓰기 성공은 보장할 수 없다. load의 getItem은 restore try 밖이다. UI 첫 읽기 예외는 none, 두 번째 읽기 예외는 broken, 버튼 클릭 예외는 손상과 같은 안내로 섞인다. load를 한 번만 호출해 undefined·SaveError 두 코드·접근 실패를 분리하고 화면과 live 양쪽에 알릴 것. 정상 저장 후 saveNote가 지워져 저장본이 사라진 경우의 자동 시작 안내도 표시되지 않는다.

### F-4 · 중간 · 묶음은 분리됐으나 다시 그리면 읽던 위치를 잃는다

**근거·재현** dom.ts:51–84,254–258은 별도 형제 details마다 .guide-body를 만들고 model.ts:225 이하가 용어와 카드를 나눈다. styles/base.css:461–469,560 이하에서 각 본문에 auto와 overscroll-behavior:contain을 준다. 용어의 넘치는 내용을 스크롤하면 카드가 따라오지 않는다. 그러나 용어를 내린 뒤 메인으로 한 번 또는 카드 조작으로 render하면 main.ts:223–231은 바깥 .guides만 복원한다. 모의 DOM에서 본문 scrollTop 85 → 0을 확인했다.

**기대·실제** 같은 화면에서는 각 묶음 키별 위치를 유지해야 한다. 16px/rem, 한 줄 머리글 기준 둘을 다 열고 내용이 충분하면 2 × (44 + 2 + min(0.4H,288)) + 8px이다. 695px에서 656px, 최대 676px이다. 0054의 본문 278은 계산과 맞고 seed 2 N1에서 항목 9/3도 재현했다. 초기 맵은 9/4다. scrollHeight 1390/366은 글꼴·줄바꿈에 의존해 미확인이다.

80rem 이상에서는 relative인 stage 높이 S에 대해 top 0, max-height 100%, overflow-y auto라 외곽 높이는 min(S,656px) 이하이고 꼬리말은 stage 아래 2rem 간격 뒤다. **선을 넘지 않는다.** S가 짧으면 바깥 스크롤도 생겨 머리글까지 움직일 수 있다. ‘머리글 고정’은 본문 내부 스크롤에 한정된다. 폭 1280에서 끝점 640+336+24+240=1240px, 스크롤바 17px 차감 시 여유 31.5px이다. 80rem 미만은 문서 흐름에서 아래로 밀고 30rem 이하는 폭 100%다. 높이 320px이면 본문당 128px로 자체 스크롤이 필요하며 아주 짧은 화면과 바깥·안쪽 중첩 스크롤은 실기 확인이 필요하다.

### F-5 · 중간 · 재개 회귀 시험 누락과 밸런스 기준의 한계

**근거·재현** §3 변조 참조. tests/ui/view.test.ts:290–325 등은 직접 save를 호출하고 시작 이벤트를 시험하지 않는다. CSS 문자열 검사는 실제 부모·자식 관계나 스크롤 복원을 보장하지 않는다.

**기대·실제** 시작 저장 누락 시 실패해야 하지만 41/41이다. 반면 run.test.ts의 실제 outcome 결과를 메모리에서 출력하니 reward/heal 정책 16개 중 5, 777, 123457만 패배했다. 13/16=81.25%이며 81% 반올림은 맞다. 기존 4/16=25%는 과거 기준으로만 인용한다. 엔진을 되돌려 재시험하지 않았다. 고정 입력의 변화 감지용 13은 유효하고 시드·정책 변경 때 검토를 요구하는 것도 합리적이다. 다만 승패가 서로 바뀌면 합계가 그대로다. 정책과 시드별 기대 승패를 함께 고정하고 차이가 난 시드를 출력하며 분모는 results.length로 계산하는 편이 낫다. 완주·비자명성 단언은 유지한다. 이 표본은 플레이어 승률 추정치가 아니다.

### F-6 · 낮음 · 방벽의 유효 범위와 배율

**근거·재현** combat.ts:72–105,140–144,219,230에서 일반 공격과 사망 폭발은 attacker가 있어 흡수량만큼 차감한다. 누출·과열은 방벽을 우회한다. 사망 자체는 방벽을 지우지 않는다. map.ts:67–76에서 패배·보스 승리는 마지막 battle을 남기며 일반 승리는 reward 전에 battle=null이다. 다음 교전은 engine.ts:49–52에서 양측 0으로 생성한다.

**기대·실제** ‘공격을 막아낼 때뿐’은 한 전투 안에서 참이다. 방벽이 다음 구역에 이월되지는 않는다. ko.ts:22,78, relics/index.ts:10–11, 설계 문서 용어·REQ-40·OPEN-2가 일치하며 REQ-46이 초기화를 규정한다. REQ-14의 옛 규칙은 이력이다. UI에는 ‘이번 전투에서’ 또는 ‘다음 전투에는 남지 않는다’를 권한다. seed 2 N1 첫 두 턴 차폐 1장씩 후 종료로 (HP, 전력, 방벽, 턴) (40,2,5,1) → (38,3,0,2) → (38,2,5,2) → (38,3,5,3)을 직접 재현했다.

출력 합산 뒤 ×3/4와 ×3/2를 적용하고 마지막에 한 번 내린다. **25% 감소와 75%로 감소는 둘 다 맞다.** 75% 감소는 틀리다. 50% 증가와 150%로 증가도 같은 뜻이다. ko.ts:72–73은 오너 지시와 일치한다. 점검은 ‘얻는다’, undoNote는 없고 ready 나가기 문장은 모의 실행에서 0054와 같았다. 기본 어두운 테마 테두리 #302a25는 rgb(48,42,37)이며 일반 적과 같다. 선택 가능 적·밝은 테마는 예외다.

### F-7 · 중간 · 꼬리말 위치와 공개 의무를 혼동했다

**근거·재현** CLAUDE.md §6.1·§6.3·D-8, LICENSE, LICENSE-assets, index.html과 main.ts의 reproLog를 대조했다. §6.3은 라이선스·제3자 출처 표기와 오류 화면에서 복사 가능한 SHA·재현 로그를 요구한다. §6.1의 Artifact는 SHA와 contentVersion을 화면에 표시해야 한다. D-8은 라이선스를 정한다.

**기대·실제** 0054 F-3/U-3의 ‘최하단에서 제거 불가’는 틀렸다. Pages 상시 꼬리말 빌드 ID나 특정 위치 의무는 없다. 필요한 정보를 다른 곳에 유지할 수 있고 소스 링크는 선택이다. [MIT](https://opensource.org/license/mit)의 저작권·허가 고지와 [CC BY 4.0 §3](https://creativecommons.org/licenses/by/4.0/legalcode.en)의 공유 시 출처 표시 조건을 지켜야 한다. LICENSE-assets는 저작자·저작권·라이선스 링크·변경 표시를 설명하며 현재 제3자 에셋은 없다. 현 꼬리말은 약칭과 저장소 링크뿐이므로 링크를 뺄 때도 고지 접근 경로를 확보해야 한다. 단순 약칭만으로 모든 고지를 충족한다고 판단하지 않았다.

### F-8 · 중간 · 락 선언 누락과 감사 수치

**근거·재현** §3 목록과 locks/claude.lock.json paths를 비교하면 Claude 소유인 src/content/relics/index.ts와 docs/design/m0-engine-requirements.md가 빠졌다. 0056도 아직 선언되지 않았다. 0054가 존재하고 0055가 없을 때 --all은 122였다.

**기대·실제** R-1 소유권은 맞지만 현재 락은 R-2의 변경 예정 경로를 모두 설명하지 않는다. 과거 선언 여부는 현 파일만으로 확정할 수 없다. 후속 작업 전에 실제 쓰기 범위를 선언하고 0056에서 누락 경위와 측정 시점을 명시해야 한다. 사후 추가만으로 선행 선언을 증명할 수 없다.

## 6. 필수 수정

1. 유효한 진행 교체 전 명시적으로 확인하고 취소 시 주 키와 백업을 유지한다. 확인한 새 런의 최초 맵 즉시 저장은 유지한다. 다시 시작 경로도 점검한다.
2. 현재 런의 저장 성공 여부와 이전 런 잔존을 구별해 나가기·저장 실패를 안내한다. 미지원 판본·손상·접근 차단을 분리하고 성공을 미리 약속하지 않는다. 타이틀에 보이는 안내를 추가하고 잘못된 주석을 정정한다.
3. 같은 화면 재렌더 시 두 guide-body 위치를 독립 복원한다. 바깥 위치도 필요한 경우 유지한다.
4. 실제 시작·나가기·이어하기 경로를 시험한다. A → 취소, A → B 확정 → N1 중 나가기 → B 초기 해시, 재개 시 백업 불변, 쓰기 차단·미래 버전·손상 안내, 묶음별 위치 보존을 포함한다. 시작 persist 삭제 시 실패 출력을 남긴다.
5. 후속 쓰기 전 Claude 락을 보완하고 0056에서 경로 수·락 누락 및 꼬리말 답변을 정정한다. 브라우저 실측은 화면·시드·펼침 상태와 함께 남긴다.

## 7. 미해결 결정

현 단계에서 오너에게 올릴 차단 결정은 없다. 고정 표본의 변화는 밸런스 재평가 자료다. 저장 시점 표시와 꼬리말 배치는 필수 정보가 유지되는 범위에서 선택 가능하다. 마이그레이션 정책은 이번 UI 교차검토 범위 밖이다.

## 8. 후속 재검토 결과

(Claude가 `reviews/0056-ui-feedback5-claude.md`에 기록한다.)

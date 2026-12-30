# 0034 M0 UI 배선 — Codex 교차검토

## 1. 대상 변경 / 기준 커밋

기준은 `git log -1 --format=%H`로 확인한 `f6ee3b25df2348be2d8444e03f6bcc57a10e809f`다. Claude의 미커밋 M0 UI 배선과 자기검토 0033을 검토했다. 대상 9경로는 §3에 열거했다. Codex 작업은 `m0-ui-crossreview`, R-4 2단계다.

## 2. 요구사항

CLAUDE.md R-1·R-2·R-4·R-6, §5.2·5.4·5.5, §6.2·6.3, §7 및 docs/contracts.md 133·155행을 적용했다. 특히 정상 체크포인트에서 재접속한 사용자가 **첫 입력으로** 다음 노드에 갈 수 있어야 한다. 0033 §6의 질문 1~8은 §5에 같은 번호로 답한다.

## 3. 검증 명령과 환경

Windows PowerShell, Node v24.12.0, npm 11.7.0, TypeScript 5.9.3. PowerShell에서 npm·npx의 .ps1 버전 조회가 실행 정책으로 종료 1이라 같은 설치의 .cmd를 사용했다. 아래 종료코드는 각 프로세스에서 직접 읽었다. 출력은 요약하거나 발췌했다.

| 명령 | 종료 | 결과 |
|---|---:|---|
| `git log -1 --format=%H` | 0 | §1 전체 SHA |
| `git status --short` / `git diff --name-only` | 각 0 | 검토 전후 아래 대조 |
| `npx.cmd tsc --noEmit` | 0 | 타입 오류 없음 |
| `node --test "tests/**/*.test.ts"` | 0 | tests 92, pass 92, fail 0 |
| `node --test tests/ui/view.test.ts` | 0 | pass 11, fail 0. 변조 종료 후 다시 11/11 |
| `node --test tests/ui/color-tokens.test.ts` | 0 | pass 9, fail 0 |
| `npm.cmd run replay:golden` | 0 | pass 12, fail 0 |
| `node scripts/build.mjs` | 0 | 빌드 완료: dist/index.html, JS 17개, CSS 1개 |
| `node scripts/smoke.mjs` | 0 | smoke 통과: 19개 파일, 초기 전송량(음원 제외) 83404 bytes, dist 총량 86671 bytes |
| `node scripts/check-ownership.mjs --actor claude --all` | 0, 0 | 0033 포함 99개 → 0034 생성 후 100개, ignored 0. 0033을 빼면 98개로 기록과 부합 |
| 같은 검사기 `--actor claude --files` 및 `--actor codex --files` | 각 0 | 아래 각 9개·2개, ignored 0. --all은 전체 정책 감사여서 개별 소유권도 따로 검사 |

검토 전 status 원문에서 경고를 제외했다. diff는 아래 M 5경로와 일치했다.

```text
 M index.html
 M locks/claude.lock.json
 M src/content/text/ko.ts
 M src/ui/main.ts
 M styles/base.css
?? reviews/0033-m0-ui-claude.md
?? src/ui/dom.ts
?? src/ui/model.ts
?? tests/ui/view.test.ts
```

검토 후 status에는 ` M locks/codex.lock.json`과 `?? reviews/0034-m0-ui-codex.md`만 추가됐다. diff는 기존 5개와 Codex 락이다. 전역 ignore 접근 거부와 LF→CRLF 예고 경고가 있었고 명령은 성공했다. 요청한 읽기 조회만 직접 사용했다.

### 변조 시험과 복구

별도 Node 프로세스 두 개에서 각각 `node --input-type=module -e`로 실행했다. R-1을 지키기 위해 파일을 읽은 문자열만 바꿨다. 아래에서 두 번째 실행은 from과 to를 각각 `.sr-only`, `.removed`로 바꾼다.

```js
import fs from 'node:fs'
import {syncBuiltinESMExports} from 'node:module'
const read = fs.readFileSync
const from = 'Content-Security-Policy', to = 'removed'
fs.readFileSync = (p, ...args) => {
  const x = read(p, ...args)
  return /index.html|base.css/.test(String(p)) ? x.replaceAll(from, to) : x
}
syncBuiltinESMExports()
await import('./tests/ui/view.test.ts')
```

```text
[1] 종료 1
✖ index.html 이 §6.3 요건의 구조를 갖춘다
ℹ tests 11
ℹ pass 10
ℹ fail 1
AssertionError [ERR_ASSERTION]: 기본 CSP
at TestContext.<anonymous> (file:///D:/game/tests/ui/view.test.ts:218:10)

[2] 종료 1
✖ 플레이 화면 스타일이 접근성 규칙을 갖춘다
ℹ tests 11
ℹ pass 10
ℹ fail 1
AssertionError [ERR_ASSERTION]: 보조기기 전용 텍스트
at TestContext.<anonymous> (file:///D:/game/tests/ui/view.test.ts:237:10)
```

각 프로세스 종료로 원복했다. `Get-FileHash -Algorithm SHA256`으로 검토 전과 시험 후 Claude 9개 파일의 경로·해시 전체가 동일함을 확인했다. 두 입력의 전후 공통값은 다음과 같다.

```text
index.html       01ADD57FBEA9ECC639549D0D5858ED4DA7D0E093FF34185ED0D095F4DE84E266
styles/base.css  C6BFB1ADA8DF07FA2BC6502646C5D36EF1418E19E934BBA3D043D5A802191859
```

### 독립 실행 검증

- 로컬 Node HTTP 서버에서 dist 파일명을 대소문자 구분 Map으로 매핑하고 상대 URL을 재귀 조회했다. 종료 0. `/pyero/`, `/pyero/assets/styles.41bcf4508033.css`, `/pyero/assets/js/ui/main.4b6f926442e4.js` 모두 200. 초기 의존 파일 17개가 모두 200이고 본문 합계 83,404바이트다. F-6의 현재 수치는 확인했다. 약 1 MiB의 7.95%이며 압축 전이다. 과거 빌드 13,505는 재측정하지 않았다.
- 브라우저 연결 결과 `No browser is available`, 목록 `[]`. 실브라우저 콘솔 오류 0건과 렌더링은 독립 확인하지 못했다. 대신 Node에서 최소 DOM 대역과 Map 저장소로 실제 main.ts·dom.ts 클릭 처리기를 실행했다. 종료 0. 시드 101, 새로 시작 → 1구역 → 손패 배기 한 번으로 적 40/40 → 34/40, 전력 3/3 → 2/3. 이어하기 재현은 §5 C-1에 적었다.
- 별도 Node 검사에서 시드 1~50, 홀수 휴식·회복, 짝수 회수, 보상·회수 첫 항목, 전투는 tests/content/run.test.ts의 battleStep을 사용했다. 전투마다 손패 × (self, all, 모든 적 ID)를 engine.validate로 걸러 턴 종료와 합쳤다. 그 결과를 기본 actions와 직접 실행할 수 없는 활성 손패별 picked actions의 합집합과 비교했다. 나머지는 map.apply의 분기·options·skip·미강화 인스턴스·회복 규칙으로 독립 열거했다. 종료 0, 집합 차이 0. map 294, battle 5,751, reward 147, rest 48, relic 49, victory 16, defeat 34, 총 25,539수. 전 상태의 수학적 전수 증명은 아니다.

## 4. 판정

**반려.** 정상 저장을 불러온 뒤 이전 명령 수만큼 경로 선택이 무시된다. §7의 재접속 진행을 막는 결함이다. 테스트 92건은 이 수명주기를 실행하지 않는다. §6의 UI 수정 후 Claude 재검토가 필요하다.

## 5. 발견사항

### C-1 · 차단 · 정상 이어하기 직후 명령 ID 재사용

- 근거 — main.ts 75~82, 123~133, 166~176행은 복원 시에도 serial을 0으로 초기화한다. save.ts 22~25행은 명령을 모두 재생하고 map.ts 164행은 중복 ID를 거부한다. UI는 false를 조용히 반환한다.
- 재현 — §3 DOM 대역에서 난수 버퍼 첫 값을 101로 고정한다. 배기 한 번 후 첫 .btn을 저장 시점까지 반복 선택한다. 첫 보상 후 저장 로그는 u1~u24다. 동일 저장소로 main.ts를 새 모듈로 다시 불러와 이어서 작업 → 2구역을 누른다.
- 기대 — 첫 클릭에 N2 교전. 실제 출력은 `1 경로 … 24 경로, 25 교전`이다. 체크포인트가 늦을수록 무응답이 길어진다. 기존 ID 집합과 충돌하지 않는 번호를 할당하고 불연속 ID도 시험해야 한다.

### 1. F-2 · 높음 · 포커스 관리 필수

- 근거·재현 — 키보드로 새로 시작 → 경로 → 카드 → 대상 선택을 진행한다. dom.ts 102~145행이 매번 활성 버튼을 제거하고 제목·조작 요소 어디에도 포커스를 복원하지 않는다. live는 같은 교전 제목과 설명만 갱신한다.
- 기대·실제 — 현재 조작 위치와 다음 선택지가 분명해야 한다. 현재는 포커스 표시가 사라지고 대상 버튼이 손패 앞에 생긴다. 실질적 장벽이다. 브라우저별 다음 Tab 시작점이나 매번 body부터 순회한다는 주장은 미실측이다.
- 화면 변경 시 tabindex=-1 제목으로, 교전 내에서는 남은 카드나 인접 활성 카드·턴 종료로, 대상 선택 시 첫 대상과 취소 시 원래 카드로 옮긴다. 제목에 포커스를 주면서 같은 제목을 live로 보내면 중복될 수 있다. live는 피해·전력·저장 실패 등 변경분에 사용하고 선택 중인 카드와 취소 방법도 표시한다.

### 2. F-1 · 높음 · 모바일 실측 미완료, 대상 버튼 수정 불완전

- 근거·재현 — base.css 194, 309~310, 359~373행. 두 적 중 대상을 고르거나 390px에서 휴식 보강 목록을 연다. .unit과 모바일 .actions는 세로 flex다.
- 기대·실제 — 버튼은 내용과 최소 44px에 맞아야 한다. .btn의 `flex: 1 1 12rem`이 세로에서 높이 기준으로 작동한다. align-self는 가로 늘어남만 막는다. 기본 16px이면 기준 높이가 192px로, 실제 높이는 여유 공간에 따라 달라진다. .btn--target과 모바일 .actions > .btn에 `flex: 0 0 auto` 등으로 세로 확장을 끈다.
- 대안은 창 크기를 바꾸지 않고 같은 출처의 검증용 부모 페이지에 390×844 iframe으로 /pyero/를 띄우거나 개발자 도구 기기 모드를 쓰는 것이다. 이번 세션은 연결된 브라우저가 없어 실행하지 못했다. **세로 모바일 플레이는 M0 미해결 조건**이다. 가로 넘침·스크롤·터치·대상 지정·휴식·재접속을 확인한다.

### 3. F-3 · 중간 · 기존 저장 보호는 계약 준수, 복구는 별도 게이트

- 근거·재현 — docs/contracts.md 155행은 손상·미지원 값의 덮어쓰기도 금지한다. save.ts 44~50행에 대해 메모리 저장소에 `{}`, `{"schemaVersion":2}`, 잘린 `{`를 각각 두고 load와 정상 map 런의 save를 호출했다. 종료 0으로 예외를 포착했다. 앞 두 값은 모두 `Unsupported or damaged save`, 마지막은 JSON 파싱 오류, 각 쓰기 0회였다.
- 기대·실제 — 원본과 정상 백업 보존은 맞다. 백업 검증 실패를 무시한 덮어쓰기는 거부한다. 현 계약상 core 결함으로 판정하지 않는다. UI 안내는 비파괴 거부에 충분하지만 저장 복구까지 해결하지 못한다. main.ts 69~71행은 파싱 오류에서 일반 문구로 빠지고 168~176행은 start 중 예외도 읽기 실패로 처리한다. 저장 불가와 재접속 시 진행 유실을 명확히 알리고 load 예외 범위를 좁힌다. 별도 Codex 게이트에서 원본·정상 백업을 보존하는 복구 경로와 버전 전환을 다룬다.

### 4. F-4 · 정보 · 시드 허용

main.ts 116~131행에서 새 런을 시작하면 Uint32 한 값이 startCommand에 들어간다. 기대대로 map.ts 165~173행이 검증된 run_start를 기록하고 복원은 그 입력을 재생한다. §5.2 위반이 없다. 연출 난수를 사용하지 않으며 고정 시드는 불필요하다.

### 5. §5.4 · 정보 · 상태 경계 준수, 명령 번호는 C-1

세 UI 파일 전수를 읽었다. map.ts 200행의 분리된 snapshot과 고정 campaign을 model.ts가 읽고 새 배열과 객체를 만든다(F-5 허용). dom.ts 39행은 비율을 0~1로 제한해 fill.style.width에 쓰고 다시 읽지 않는다. 클릭 시 행동·카드·대상 키만 전달한다. main.ts에서 시작과 일반 입력은 모두 dispatch로 들어간다. picked·serial·saveNote는 지역 UI 상태이고 시각은 savedAt에만 들어간다. 한 클릭에 두 명령을 보내는 경로는 발견하지 못했다. onPickCard 87~97행의 직접 실행은 §3에서 확인했다.

합법 수는 §3 표본과 코드 대조에서 누락이 없었다. 대상 지정 중 턴 종료는 같은 카드를 다시 눌러 취소하면 복귀한다. 다만 model.ts 207·227행은 외부에서 손패 속 self나 전력 부족 카드의 picked를 강제로 주면 부적법 대상 행동도 만든다. 현재 정상 클릭에서는 도달하지 않는다. 방어 조건과 양방향 집합 비교 테스트를 권한다. 기존 대상 시험은 전투·카드 미도달 시 return해 통과할 수 있다.

### 6. 변조 검출 · 정보 · 통과

§3 두 독립 변조 모두 기대한 단언에서만 실패했다. 원복 후 11건 통과와 SHA-256 일치를 확인했다. 정규식은 선언 존재를 검증하며 실제 배치·포커스·재개까지 보장하지 않는다.

### 7. §6.3 대조와 추가 결함

| 요건 | 근거와 판정 |
|---|---|
| 키보드 | 네이티브 버튼과 skip link가 있다. 연속 조작은 질문 1 수정·실측 필요 |
| 보이는 focus | :focus-visible 2px 외곽선이 있다. 재렌더 후 위치 보존 실패 |
| 대비 | 두 테마 토큰 9건 통과. .btn--quiet 상세의 0.85 합성 대비도 어두운 테마 약 4.78, 밝은 테마 약 4.57 대 1. 전체 화면 실측은 미수행 |
| prefers-reduced-motion | 전역 전환 단축, 막대 전환 해제 확인 |
| semantic button | 동작은 button type=button, 비활성은 disabled |
| 터치 입력 | 기본 버튼 click 사용, hover 전용 동작 없음. 실기 미확인 |
| 최소 터치 영역 | --tap 44px, 카드·버튼·링크 최소 높이와 푸터 링크 최소 폭 확인. 실제 경계 미측정 |
| 세로 모바일 | viewport와 30rem 규칙 존재. 질문 2 미해결 |
| 오류 시 세이브 보존 | renderFault는 저장소를 쓰지 않는다. 이어하기 예외 범위는 질문 3 참조 |
| 커밋 SHA·재현 로그 복사 | pre에 선택 가능한 빌드·스택이 있다. 로컬 dev, CI 전체 SHA. 입력 로그 누락과 버전 불일치는 아래 C-2·C-3 |
| 초기 전송량 | 83,404바이트, 약 1MB 이내 |
| 라이선스 | 푸터 MIT·CC BY 4.0·소스 링크, LICENSE·LICENSE-assets 존재 |
| 제3자 attribution | 별도 표기는 없다. 현재 배포물에서 추가 고지가 필요한 외부 런타임·폰트·에셋을 발견하지 못했다. §6.4 공개 전 감사 유지 |
| CSP | 기본 거부, 자체 스크립트·스타일, base·form 제한 확인 |
| innerHTML 금지 | el의 textContent와 createTextNode 사용. 콘텐츠 HTML 삽입 없음 |
| 오너 3판 이상 | F-7 미완료. 선택 명확성·긴장·반복 피로 판정은 자동 시험과 분리 |

**C-2 · 높음 · 오류 보고로 런을 재현할 수 없다.** main.ts 187~210행. 전투 중 오류를 발생시켜 pre를 복사하면 빌드·콘텐츠·URL·UA·스택만 있다. 같은 입력을 재생하려면 시작 시드가 담긴 승인 명령열과 버전이 필요하다. 실행 중인 런이 있으면 record()의 commands와 버전·최종 해시를 안전하게 직렬화한다. 시작 전 또는 기록 추출 실패 시에도 기존 오류 화면은 남겨야 한다. 전체 URL의 불필요한 쿼리·해시 노출도 줄이길 권한다.

**C-3 · 중간 · 배포 빌드 식별자 불일치.** ci.yml 45행, deploy-pages.yml 38행, docs/contracts.md 11행과 campaign.ts를 비교한다. 동일 콘텐츠 버전이어야 하나 CI·배포는 SHA 뒤에 +content-m0-bootstrap을 붙이고 실제 선언은 m0-content-v1이다. 오류 로그의 두 버전이 다르게 보인다. Codex 소유 별도 게이트로 정정한다.

**C-4 · 중간 · 접근성 이름과 중복 조작.** dom.ts 31~78·112~125행. 다중 적에서 카드를 선택하고 버튼 이름을 대조한다. 보이는 ‘이 대상’이 접근성 이름에 없고 같은 대상의 행동 버튼도 별도로 나온다. 손패와 직접 실행 목록도 중복된다. 시각 라벨을 포함해 ‘이 대상 — 방전체’처럼 구별하고 중복 탭 정지를 줄인다. 일반 div의 aria-label은 그룹 의미를 보장하지 않으므로 field에 role=group 등 이름을 지원하는 역할을 준다. 막대의 img와 체력 이름은 유효하나 바로 앞 수치와 중복된다. 한 곳에서만 체력이라고 읽게 한다. disabled 카드의 aria-description은 보조 설명으로 타당하지만 Tab에서 빠지므로 전력 부족 이유를 화면에서도 확인할 수 있게 한다. status와 polite 조합은 적절하며 안내 내용은 질문 1을 따른다. 실제 보조기기 낭독은 미검증이다.

### 8. R-1 · 정보 · 통과

§3의 전후 조회와 경로별 검사에서 Claude 변경은 전부 Claude 소유다. Codex가 작성한 두 경로 외에 원본 변경은 없었다. core·계약·워크플로는 읽기만 했다.

## 6. 필수 수정

1. Claude는 C-1의 ID 충돌을 제거하고 저장 → 재접속 → 첫 클릭 성공 → 다시 저장·재개를 실제 입력 처리기까지 포함해 회귀 시험한다.
2. 화면 전환과 전투 내 포커스, 대상 선택·취소 안내, live 중복, 대상 이름과 그룹 역할을 수정한다. 키보드만으로 대상 선택부터 턴 종료까지 검증한다.
3. 대상·모바일 버튼의 세로 flex를 수정한다. 390×844 실측은 M0 완료 전에 기록한다.
4. 오류 화면에 복사 가능한 재현 입력과 버전을 포함하고 기록 추출 실패도 시험한다. 이어하기의 load와 시작 오류를 분리하고 저장 불가 안내를 일관되게 한다.
5. 별도 Codex 게이트에서 C-3의 배포 버전 표기를 공개 전에 정정한다. F-3의 비파괴 복구 설계는 별도로 검토하며 이번 UI에서 기존 값을 덮어쓰지 않는다.

## 7. 미해결 결정

현재 오너에게 올릴 기술 결정은 없다. M0 완료 전 세로 모바일·키보드 실측, 공개 URL 재접속 검증과 오너 직접 3판 이상 판정이 남는다. §6.4 공개 게이트도 유지한다.

## 8. 후속 재검토 결과

Claude가 0035 재검토에서 채울 자리다.

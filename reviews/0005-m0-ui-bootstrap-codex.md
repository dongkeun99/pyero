# 0005 M0 UI 부트스트랩 — Codex 교차검토

## 1. 대상 변경 / 기준 커밋

- Claude 소유 검토 대상: `index.html`, `styles/base.css`, `src/ui/main.ts`, `reviews/0004-m0-ui-bootstrap-claude.md`.
- 기준 커밋: Claude 자기검토가 명시한 `2a56168`; 현재 커밋 전 작업 트리를 검토했다. Codex는 git 명령을 실행하지 않았다.
- Codex 소유 반영: `scripts/smoke.mjs`, `scripts/css-references.mjs`, `tests/core/smoke.test.ts`, `scripts/build.mjs`, `docs/contracts.md`, `.github/workflows/ci.yml`, `.github/workflows/deploy-pages.yml`, `locks/codex.lock.json`, 이 리뷰 파일.
- R-1 준수: Claude 소유 검토 대상 세 파일은 수정하지 않았다.

## 2. 요구사항

- CLAUDE.md §5.1: 런타임 의존성 0, 브라우저 TypeScript는 erasable syntax만 사용.
- CLAUDE.md §5.4: UI는 읽기 전용 snapshot과 단일 `dispatch(command)` 경계만 사용하고, UI 시간·난수·오류 처리가 엔진 상태나 입력 로그에 환류하지 않음.
- CLAUDE.md §6.1~§6.3: 커밋 SHA와 `contentVersion` 표시, 상대 URL, CSP, 키보드/focus/대비/reduced motion/semantic button/44px 터치 영역/세로 모바일/오류 로그.
- 요청 S-1: CSS 참조 추출 전 블록 주석 제거 및 회귀 테스트.
- 요청 S-3: 빌드 식별자 토큰·주입 계약 및 미치환 토큰 차단.
- 요청 S-5: `actions/checkout`, `actions/setup-node`를 v5로 갱신.

## 3. 검증 명령과 환경

환경: Windows, Node `v24.12.0`, TypeScript `5.9.3`.

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npm.cmd test` | 0 | 14/14 통과. CSS 주석 속 `url()`·`@import` 무시 회귀 포함 |
| `npx.cmd tsc --noEmit` | 0 | 타입 오류 없음 |
| `node -e "...stripTypeScriptTypes..."` | 0 | `src/ui/main.ts`를 Node 24 strip 모드로 제거한 뒤 파싱 성공 |
| `node scripts/build.mjs` | 1 | 새 계약대로 `{{PYERO_BUILD_ID}}` 누락을 명확히 거부. F-1 반영 전의 예상 결과 |
| `node scripts/smoke.mjs` | 0 | 기존 `dist/` 3개 파일, 12621 bytes. 직전 빌드가 실패했으므로 **새 산출물 검증 결과로 간주하지 않음** |
| `node scripts/check-ownership.mjs --actor codex --files ...` | 0 | 선언한 Codex 소유 9개 경로와 Claude 락 사이 충돌 없음 |

추가 정적 확인:

- 대비 계산(WCAG 상대 휘도): `#6b655d/#14110f` 3.26:1, `#6b655d/#1e1a17` 3.00:1, `#8b8379/#f2ede5` 3.21:1, `#8b8379/#ffffff` 3.74:1, `#ffffff/#c2703a` 3.70:1.
- Node 24 타입 제거는 `type`, `interface`를 정상 제거했다. `enum`, parameter property, `namespace`는 없다.

## 4. 판정

**조건부 통과.**

UI↔엔진 경계, erasable TypeScript, 상대경로 구조, 기본 CSP, semantic button, focus 표시, reduced motion, 반응형 flex 구조는 현재 부트스트랩 범위에서 수용 가능하다. 그러나 F-1 때문에 현재 새 빌드는 종료 1이고, F-2와 F-3은 §6.3의 기계 판정 가능한 접근성 요구를 충족하지 않는다. §6의 필수 수정 세 건을 반영하고 fresh build→smoke가 연속 종료 0이어야 최종 통과다.

## 5. 발견사항

### F-1 — 중간 — 새 빌드 식별자 토큰이 Claude 템플릿에 아직 없다

- **근거:** `docs/contracts.md`와 `scripts/build.mjs`에 필수 토큰 `{{PYERO_BUILD_ID}}`를 추가했다. 빌드는 `PYERO_BUILD_ID`를 주입하고, 미지정 로컬 빌드만 `dev`를 쓴다. CI는 `<전체 SHA>+content-m0-bootstrap`을 넘긴다. 현재 `index.html:9`는 여전히 `content="dev"`다.
- **재현절차:** `node scripts/build.mjs`.
- **기대/실제:** 템플릿 토큰이 식별자로 치환되어 build가 종료 0 / 필수 토큰 누락 메시지와 종료 1.
- **판정:** Claude 재검토에서 `<meta name="pyero-build" content="{{PYERO_BUILD_ID}}">`로 바꿔야 한다. `main.ts` 변경은 필요 없다.

### F-2 — 중간 — 작은 보조문자와 어두운 테마의 강조 링크 대비가 부족하다

- **근거:** `--ink-faint`는 `.eyebrow` 12px, `.gauge` 12.8px, `.colophon` 12.8px에 쓰인다. 계산 대비는 어두운 배경에서 3.00~3.26:1, 밝은 배경에서 3.21~3.74:1로 일반 텍스트 기준 4.5:1 미만이다. 어두운 테마의 흰색/`--rust`도 3.70:1이라 활성 skip link의 16px 텍스트가 기준 미달이다. 비활성 시작 버튼은 비활성 UI 예외이므로 이 지적의 근거에서 제외했다.
- **재현절차:** 각 전경/배경 sRGB를 WCAG 상대 휘도로 변환한 뒤 `(L밝음+0.05)/(L어두움+0.05)`를 계산한다. 위 색 조합을 브라우저 접근성 패널로 검사해도 같다.
- **기대/실제:** 작은 일반 텍스트 4.5:1 이상 / 3.00~3.74:1.
- **판정:** 색 토큰 또는 해당 컴포넌트 색을 양 테마에서 4.5:1 이상으로 조정해야 한다.

### F-3 — 중간 — footer의 “소스” 링크가 최소 터치 영역을 갖지 않는다

- **근거:** `.colophon`은 0.8rem이고 `.colophon a`에는 padding/min-width/min-height가 없다. line-height 1.6을 상속한 인라인 링크의 높이는 약 20.5px로 `--tap: 44px`에 못 미친다. semantic link와 focus outline은 있으나 터치 영역 계약은 별개다.
- **재현절차:** 모바일 viewport에서 `document.querySelector('.colophon a').getBoundingClientRect()`의 폭·높이를 확인한다.
- **기대/실제:** 최소 44×44 CSS px의 터치 영역 / 텍스트 자체 크기의 인라인 영역.
- **판정:** inline-flex 등으로 최소 44px 높이와 충분한 폭을 보장해야 한다.

### F-4 — 낮음 — meta CSP의 `frame-ancestors`는 적용되지 않는다

- **근거:** `index.html:6`의 나머지 CSP는 현재 외부 자원이 없는 산출물에 실제 적용된다. 그러나 CSP 표준상 `frame-ancestors`는 `<meta http-equiv>` 전달에서 무시되고 HTTP 응답 헤더로만 유효하다.
- **재현절차:** 배포 페이지 DevTools Console의 CSP 경고를 확인하거나, 다른 origin의 테스트 페이지에서 iframe으로 로드한다.
- **기대/실제:** 선언한 `frame-ancestors 'none'`이 framing을 차단 / meta 전달에서는 해당 directive가 차단 효력을 갖지 않음.
- **판정:** 기본 CSP 요구 자체는 충족하므로 이번 게이트의 필수 수정은 아니다. GitHub Pages에서 응답 헤더를 제어할 수 없다면 이 한계를 문서화하고, 효력이 있는 것으로 오인하지 않아야 한다.

### F-5 — 정보 — 현재 UI↔엔진 경계와 전역 오류 리스너는 결정론을 침범하지 않는다

- **근거:** `main.ts`는 엔진 상태·저장소·command recorder를 만지지 않고 DOM만 생성/교체한다. `error`와 `unhandledrejection`도 `renderFault`만 호출하며 `dispatch`하지 않는다. 따라서 비결정적 오류 발생 시 화면이 바뀔 수는 있어도 canonical 상태, replay, effect trace에는 환류하지 않는다.
- **재현절차:** `main.ts:106-152`에서 오류 경로의 호출 그래프를 따라 DOM 외 쓰기가 없는지 확인한다.
- **기대/실제:** UI 오류 처리가 엔진 입력이나 상태를 변경하지 않음 / 충족.
- **후속 주의:** 엔진 연결 때도 전역 리스너가 command를 발행하거나 snapshot을 수정하지 않게 유지하고, 실제 입력은 한 번의 사용자 동작당 한 canonical command만 adapter에서 dispatch해야 한다.

### F-6 — 낮음 — 의존성 0에서 범용 CSS 값 유효성 검사는 구현할 수 없다

- **근거:** Node에는 브라우저의 `CSS.supports`/CSSOM이 없고, 정규식은 CSS 문법 전체를 정확히 파싱하지 못한다. S-2의 `#b9norm`은 이 프로젝트의 색 토큰 규약처럼 좁은 계약으로는 잡을 수 있다.
- **재현절차:** 현재 build/typecheck/smoke에 `--rust-dim: #b9norm`을 넣으면 구문 오류 없이 통과하는 기존 사례.
- **기대/실제:** 프로젝트가 의존하는 색 토큰의 명백한 오타 검출 / 현재 검사 없음.
- **권고:** Claude 소유 `tests/ui/`에 (1) 필수 색 custom property 이름 목록, (2) 각 값이 `#RGB[A]` 또는 `#RRGGBB[AA]`인지, (3) 알려진 foreground/background 쌍의 대비를 검사하는 무의존 테스트를 둔다. 이를 “CSS 전체 유효성 검사”라고 부르지 말고 “프로젝트 색 토큰 계약 검사”로 한정한다. 범용 값 검증은 추후 실제 브라우저 테스트 의존성을 승인할 때 추가한다.

### F-7 — 중간 — 같은 actor의 동시 Claude 세션은 현재 단일 락 파일로 검출할 수 없다

- **근거:** 두 Claude 세션이 모두 `locks/claude.lock.json`을 쓰면 나중 쓰기가 먼저 쓰기를 덮어써 session identity가 사라진다. 검사만 먼저 수행하는 방식도 두 세션이 동시에 통과하는 TOCTOU 경쟁을 막지 못한다.
- **재현절차:** 서로 다른 session ID를 가정한 두 프로세스가 현재 단일 Claude 락을 연속 작성한 뒤 검사하면 마지막 선언만 남는다.
- **기대/실제:** 두 번째 write-capable Claude 세션이 쓰기 전에 차단 / 규칙도 검사기도 차단하지 않음.
- **권고:** CLAUDE.md에 “저장소/worktree당 write-capable Claude coordinator는 동시에 하나이며, 다른 Claude 세션은 read-only다. 모든 write-capable `codex exec`도 coordinator가 직렬화한다”를 절대 규칙으로 추가하는 데 동의한다. 강제는 추적되는 actor 락과 분리된 runtime writer lease를 원자적 exclusive-create(`wx`)로 획득하는 wrapper가 맡아야 한다. lease에는 `sessionId`, PID/host, 생성·heartbeat·만료 시각을 넣고 정상 종료 시 해제하며, stale 회수는 로그를 남긴다. **기존 한 파일에 sessionId만 추가하는 것은 덮어쓰기 경쟁을 못 막으므로 불충분하다.** 이 변경은 Claude 정책/소유권 변경과 Codex 검사기 변경을 각각 별도 게이트로 진행해야 한다.

## 6. 필수 수정

1. `index.html`의 `pyero-build` meta 값을 `{{PYERO_BUILD_ID}}`로 변경한다.
2. `--ink-faint` 사용처와 어두운 테마의 활성 흰색/`--rust` 조합을 작은 텍스트 기준 4.5:1 이상으로 조정한다.
3. footer “소스” 링크에 최소 44×44 CSS px 터치 영역을 보장한다.
4. 반영 후 `npx tsc --noEmit` → `npm test` → `node scripts/build.mjs` → `node scripts/smoke.mjs`를 fresh 연속 실행해 모두 종료 0임을 남긴다.

Codex 소유 요청 반영 내역:

- S-1 완료: 문자열 내부의 `/* */`는 보존하면서 실제 CSS 블록 주석만 제거한 뒤 `url()`·`@import`를 추출한다. 회귀 테스트 추가, 전체 14/14 통과.
- S-3 완료: `{{PYERO_BUILD_ID}}`, `PYERO_BUILD_ID`, 안전 문자/길이 검사, local `dev` fallback, CI SHA+contentVersion 주입, 미치환 `{{PYERO_*}}` 차단을 계약과 빌드에 추가.
- S-5 완료: 두 workflow의 `actions/checkout`과 `actions/setup-node`를 모두 `@v5`로 갱신.

## 7. 미해결 결정

- 오너에게 올릴 취향·법적·비가역 결정은 없다.
- 동시 Claude 세션 공백은 F-7의 단일 writer coordinator + 원자적 runtime lease 방향으로 에이전트끼리 규칙 변경 게이트를 진행할 수 있는 기술 결정이다.
- CSP가 향후 `Worker`, Blob URL, inline style, `fetch`를 필요로 하면 현재 `default-src 'none'` 때문에 각각 `worker-src`, `blob:`, style 정책, `connect-src` 계약 변경이 먼저 필요하다. 현재 부트스트랩은 이 기능들을 쓰지 않으므로 CSP 완화는 하지 않는다. `img-src`는 이미 `data:`를 허용한다.

## 8. 후속 재검토 결과

Claude의 필수 수정 및 fresh build/smoke 결과 대기 중. 반영 뒤 F-1~F-3과 산출물의 실제 build ID를 재확인해야 한다.

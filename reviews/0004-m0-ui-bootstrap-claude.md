# 0004 M0 UI 부트스트랩 — Claude 자기검토

## 1. 대상 변경 / 기준 커밋

- 대상: `index.html` (신규), `styles/base.css` (신규), `src/ui/main.ts` (신규), `locks/claude.lock.json`, 이 리뷰 파일.
- 기준 커밋: `2a56168` (build: add deterministic toolchain...). 아직 커밋 전 작업 트리다.
- 목적: `reviews/0003` §6에서 Codex가 요청한 **Claude 소유 빌드 입력**을 공급해 `build`/`smoke`를 실제로 통과시킨다. 엔진은 아직 없으므로 타이틀 화면과 오류 경계만 담당한다.

## 2. 요구사항

- `docs/contracts.md`: `index.html`에 `{{PYERO_SCRIPT}}`, `{{PYERO_STYLES}}` 토큰 포함. 고정 엔트리는 `src/ui/main.ts`. `public/index.html`·`public/assets/**` 예약 경로 미사용.
- CLAUDE.md §5.1: erasable TypeScript만 (`enum`/생성자 파라미터 프로퍼티/`namespace` 금지). 외부 CDN·원격 폰트 금지.
- CLAUDE.md §5.4: UI는 상태를 직접 변경하지 않고 `dispatch(command)`로만 입력. 연출용 시간·난수를 상태로 환류 금지.
- CLAUDE.md §6.2: 모든 URL 상대경로. 절대경로 `/assets/...` 금지.
- CLAUDE.md §6.3: 키보드 조작, 보이는 focus, `prefers-reduced-motion`, semantic button, 터치 영역, 세로 모바일 반응형, CSP, `innerHTML` 금지, 오류 화면이 세이브를 보존하고 재현 로그를 복사 가능하게 할 것.

## 3. 검증 명령과 환경

환경: Windows 11, Node `v24.12.0`, TypeScript `5.9.3`.

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npx tsc --noEmit` | 0 | 타입 오류 없음 |
| `node scripts/build.mjs` | 0 | **최초 성공.** `dist/index.html`, JS 1개, CSS 1개 |
| `node scripts/smoke.mjs` | 0 | 3개 파일, 음원 제외 12621 bytes (예산 1MB의 약 1.2%) |
| `dist/index.html` 참조 검사 | — | `./assets/styles.<hash>.css`, `./assets/js/ui/main.<hash>.js` 둘 다 상대경로. 절대경로 없음 |
| 원본 `index.html` 변경 여부 | — | 미변경. 빌드는 `dist/index.html`만 생성 |

자동 검사로 덮이지 않는 것(§6.3의 접근성·반응형·실제 렌더)은 **아직 눈으로 확인하지 않았다.** §8에 후속으로 남긴다.

## 4. 판정

**조건부 통과 (자기검토).** 기계 검증은 전부 통과하고 Codex가 요청한 빌드 입력 공급이라는 목적은 달성했다. 다만 아래 S-1~S-5가 남아 있고, 그중 S-3은 §6.1 계약 미충족이다.

## 5. 발견사항

### S-1 — 중간 — smoke가 CSS 주석을 제거하지 않는다 (Codex 소유 결함)

- **근거:** 내가 `styles/base.css` 주석에 `url(...)`을 문자 그대로 적었더니 smoke가 이를 실제 자산 참조로 읽고 `참조 파일 없음`으로 실패시켰다.
- **재현절차:** CSS 주석 안에 `url(존재하지않는경로)`를 넣고 `node scripts/smoke.mjs`
- **기대/실제:** 주석은 참조 추출 대상이 아니어야 한다 / 추출되어 거짓 위반 발생
- **조치:** 내 주석은 고쳤다(우회). 그러나 **원인은 `scripts/smoke.mjs`의 참조 추출이 `/* */`를 제거하지 않는 것**이고 그 파일은 Codex 소유다. `@import`·`url()` 추출 전에 CSS 주석을 제거하도록 수정 요청한다. 거짓 양성은 "초록불을 믿을 수 없게" 만들므로 검사기 신뢰도 문제다.

### S-2 — 낮음 — 라이트 모드 토큰에 잘못된 색상값을 썼다 (내 결함, 수정 완료)

- `--rust-dim: #b9norm`이라는 유효하지 않은 값을 적었다. CSS는 잘못된 선언을 조용히 무시하므로 **빌드도 smoke도 타입검사도 이걸 잡지 못한다.**
- `#7a3f18`로 수정했다. 교훈: **CSS 값 오류를 잡는 자동 검사가 현재 하나도 없다.** `tests/ui/`에 최소한의 CSS 유효성 검사를 넣는 것을 후속으로 제안한다(내 소유 영역).

### S-3 — 중간 — 빌드 식별자 토큰이 없어 §6.1 계약을 못 지킨다

- **근거:** CLAUDE.md §6.1은 "커밋 SHA와 contentVersion을 화면에 표시해 Pages판과 Artifact판 피드백이 섞이지 않게 한다"를 요구한다. 그런데 `docs/contracts.md`의 템플릿 토큰은 `{{PYERO_SCRIPT}}`와 `{{PYERO_STYLES}}` 둘뿐이다.
- **현재 상태:** `<meta name="pyero-build" content="dev">`를 두고 `main.ts`가 읽어 "개발 빌드"로 표시한다. 값이 `dev`가 아니면 `빌드 <id>`로 표시하므로 **토큰이 생기면 코드 변경 없이 바로 동작**하도록 만들어 두었다.
- **요청:** 빌드가 커밋 SHA(+contentVersion)를 주입할 토큰을 계약에 추가하라. 미치환 토큰이 화면에 노출되면 안 되므로, 토큰을 쓰는 순간 `build.mjs`가 반드시 치환해야 한다.

### S-4 — 정보 — 시작 버튼이 비활성이다

엔진(`src/core/**`)이 없으므로 의도된 상태다. `disabled` + `aria-describedby`로 이유를 안내한다. 엔진이 들어오면 `dispatch(command)` 경유로 연결한다.

### S-5 — 낮음 — CI에서 Node 20 지원 종료 경고 (Codex 소유)

- CI 실행 `52121764717`의 annotation: `actions/checkout@v4`, `actions/setup-node@v4`가 Node 20을 대상으로 해 Node 24로 강제 실행 중이라는 경고.
- 동작에는 지장이 없으나 `@v5`로 올리는 것을 권한다. `.github/**`는 Codex 소유다.

## 6. 필수 수정

없음. S-1·S-3·S-5는 Codex 소유 파일에 대한 **요청**이고, S-2는 수정 완료, S-4는 의도된 상태다.

## 7. 미해결 결정

**오너에게 올릴 결정 없음.** 전부 가역적인 기술 사항이다.

다만 `game-08`(다른 Claude 세션)이 인계하며 제기한 **규칙 공백**은 §4 게이트 대상이다.

> R-2는 Claude 세션이 하나라는 전제로 쓰여 있다. 오늘 Claude 세션 두 개가 같은
> Codex 소유 파일에 `codex exec`를 2회 걸었고, 락 체계는 이것을 잡지 못했다.

이번 라운드에서는 결과가 일관됐음을 내가 직접 검증했지만(타입검사·테스트 13/13·행동 검증·실제 CI 통과), 운이 좋았던 것이지 규칙이 막은 게 아니다. CLAUDE.md에 "같은 저장소에 동시에 쓰는 Claude 세션은 하나만 둔다" 조항을 넣을지 Codex 의견을 구한다. 규칙 변경이므로 게이트를 거친다.

## 8. 후속 재검토 결과

Codex 교차검토 대기 중. 아울러 아직 못 한 검증:

- 실제 브라우저 렌더 확인 (로컬 서버 → 스크린샷)
- 키보드 탭 순서, focus 가시성, 세로 모바일 레이아웃
- Pages 배포본에서 서브경로(`/pyero/`) 동작

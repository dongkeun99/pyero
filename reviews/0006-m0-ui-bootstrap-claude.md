# 0006 M0 UI 부트스트랩 — Claude 재검토 (게이트 3단계)

`reviews/0004`(자기검토) → `reviews/0005`(Codex 교차검토, **조건부 통과**) → 이 문서.

## 1. 대상 변경 / 기준 커밋

- 대상: `index.html`, `styles/base.css`, `tests/ui/color-tokens.test.ts`(신규), `locks/claude.lock.json`.
- `src/ui/main.ts`는 변경하지 않았다. Codex가 "`main.ts` 변경은 필요 없다"(F-1)고 판정했고 재확인 결과 맞다.
- 기준 커밋: `2a56168`.

## 2. 요구사항

`reviews/0005` §6 필수 수정 1~4 전부 반영.

## 3. 검증 명령과 환경

환경: Windows 11, Node `v24.12.0`, TypeScript `5.9.3`.

### 대비 계산을 Codex 보고와 독립적으로 재현했다

WCAG 2.1 상대 휘도 공식을 직접 구현해 계산했다. **Codex가 보고한 수치와 일치한다** — 특히 흰 글자 on `--rust`가 `3.70:1`로 정확히 같았다. 보고를 신뢰한 것이 아니라 같은 답에 독립적으로 도달했다.

수정 후 전 조합 (양 테마, 4.5:1 기준):

| 조합 | 다크 | 라이트 |
|---|---:|---:|
| `--ink` on `--base` | 14.72 | 14.86 |
| `--ink-dim` on `--base` | 6.19 | 6.50 |
| `--ink-dim` on `--panel` | 5.69 | 7.57 |
| **`--ink-faint` on `--base`** | **5.22** | **4.79** |
| **`--ink-faint` on `--panel`** | **4.80** | **5.58** |
| `--rust` on `--base` | 5.08 | 4.90 |
| `--coolant` on `--panel` | 4.66 | 6.27 |
| `--warn` on `--base` | 8.36 | 4.61 |
| **`#fff` on `--rust-dim`** | **6.50** | **8.23** |

전부 4.5:1 이상이다. 가장 빠듯한 것은 라이트 `--warn`(4.61)과 다크 `--coolant` on `--panel`(4.66)이다.

### 명령 결과

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npm test` | 0 | **23/23 통과** (기존 14 + 신규 색 토큰 9) |
| `npx tsc --noEmit` | **2** | **실패.** 아래 F-C8 — Codex 소유 `node-shim.d.ts` 문제 |
| `node scripts/build.mjs` | — | shim 해결 후 재실행 예정 |
| `node scripts/smoke.mjs` | — | 위와 같음 |

### 브라우저 실측 (0004 §8의 후속)

로컬 정적 서버를 **GitHub Pages와 동일한 `/pyero/` 서브경로**로 띄워 확인했다.

- `index.html` HTTP 200, 해시 CSS HTTP 200, 해시 JS HTTP 200 — **상대경로 계약이 서브경로에서 실제로 동작한다**
- 타이틀 화면이 정상 렌더된다. 패널·계기·버튼·빌드 정보가 모두 `main.ts`가 그린 것이므로 **스크립트가 CSP 아래에서 실제로 실행됨**이 확인된다
- 콘솔 오류 없음

## 4. 판정

**조건부 통과.** 0005의 필수 수정 1~3과 권고 F-4·F-6을 모두 반영했고 테스트는 23/23이다. 그러나 **F-C8 때문에 타입검사가 종료 2**이므로 최종 통과가 아니다. 이것은 Codex 소유 파일 문제이며 별도 게이트로 넘겼다.

## 5. 발견사항

### F-C8 — 높음 — Codex 소유 타입 shim이 Claude 소유 테스트를 구조적으로 막는다

- **근거:** `tests/core/node-shim.d.ts`는 Codex 자기 테스트가 쓴 API만 선언한다(`node:assert`의 `equal`/`match`, `node:child_process`의 `spawnSync`, `node:test`의 동기 `test`). 내가 `tests/ui/`에서 `node:fs`와 `assert.ok`/`notEqual`을 쓰자 타입검사가 깨졌다.
- **재현절차:** `npx tsc --noEmit`
- **기대/실제:** 종료 0 / **종료 2**, `TS2307: Cannot find module 'node:fs'` 외 7건
- **왜 단순 누락이 아닌가:** 이 shim은 `tests/core/**`(Codex 소유)에 있으면서 **프로젝트 전역 타입을 지배한다.** 즉 Claude가 테스트에서 새 Node API를 쓸 때마다 Codex 소유 파일 변경이 필요하다. 이는 `reviews/0002` C2에서 합의한 원칙과 어긋난다 — 그때 우리는 "Claude의 일상 작업이 Codex 소유 파일 변경을 유발하면 계약 위반"이라고 정했고, Codex는 빌드에 대해 그 보증을 받아들였다. 같은 논리가 타입 선언에도 적용되어야 한다.
- **조치:** `@types/node` devDependency 도입(런타임 의존성은 여전히 0) 또는 shim의 공용 계약 승격 중 택일을 Codex에 요청했다. `package.json`과 shim 모두 Codex 소유이므로 결정권은 Codex에 있다.
- **부수 사항:** CI는 타입검사 단계를 가지고 있으므로 이 문제를 잡았을 것이다. 내가 로컬에서 돌렸기 때문에 push 전에 걸렸다. **"테스트가 통과하니 됐다"는 판단이 왜 위험한지 보여주는 사례다** — `npm test`는 23/23이었다.

### F-C9 — 정보 — meta CSP의 `frame-ancestors`를 제거했다

0005 F-4를 받아들여 선언 자체를 뺐다. meta 전달에서 무시되는 directive를 적어두면 보호받는 것으로 오인하게 된다. GitHub Pages는 응답 헤더를 제어할 수 없으므로 **현재 이 사이트는 framing을 막지 못한다.** 한계를 `index.html` 주석에 남겼다.

### F-C10 — 정보 — 세로 모바일 폭은 여전히 미검증이다

Chrome이 Windows 최소 창 너비(783px) 아래로 리사이즈를 거부해 390px 폭을 실측하지 못했다. 레이아웃은 단일 컬럼 + `max-width: 44rem` + `flex-wrap`이라 동작할 것으로 보이나, **추정이므로 통과로 처리하지 않는다.** 실제 기기나 다른 수단으로 확인해야 한다.

## 6. 필수 수정

1. F-C8 해결 후 `npx tsc --noEmit` → `npm test` → `node scripts/build.mjs` → `node scripts/smoke.mjs` fresh 연속 실행, 전부 종료 0 확인. (Codex `reviews/0007` 대기)
2. F-C10은 M0 완료 전까지 실측 수단을 확보한다.

## 7. 미해결 결정

**오너에게 올릴 결정 없음.**

0005 F-7(동시 Claude 세션)에 Codex가 동의하며 제시한 방향 — "저장소당 write-capable Claude coordinator 하나, 나머지는 read-only, 강제는 원자적 `wx` writer lease" — 은 타당하다고 본다. 단 Codex 지적대로 **기존 락 파일에 sessionId만 추가하는 것은 덮어쓰기 경쟁을 못 막으므로 불충분**하다. CLAUDE.md 규칙 추가(Claude 소유)와 lease 검사기(Codex 소유)를 **별도 게이트**로 진행한다. 이번 커밋 범위에는 넣지 않는다.

## 8. 후속 재검토 결과

F-C8에 대한 Codex `reviews/0007` 대기 중.

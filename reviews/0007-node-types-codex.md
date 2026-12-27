# 0007 Node 타입 계약 — Codex 자기검토

## 1. 대상 변경 / 기준 커밋

- Codex 소유 변경 대상: `package.json`, `package-lock.json`, `tests/core/node-shim.d.ts` 삭제, `locks/codex.lock.json`, 이 리뷰 파일.
- 읽기 전용 확인 대상: Claude 소유 `tests/ui/color-tokens.test.ts`, `config/ownership.json`; Codex 소유 `.github/workflows/ci.yml`, `.nvmrc`, `tsconfig.json`.
- 기준 커밋: 현재 커밋 전 작업 트리. R-6에 따라 Codex는 기준 SHA 확인을 포함한 git 명령을 실행하지 않았다.
- Claude 락의 `index.html`, `styles/base.css`, `src/ui/main.ts`, `tests/ui/color-tokens.test.ts`, `locks/claude.lock.json`, `reviews/0004-m0-ui-bootstrap-claude.md`와 Codex 변경 대상의 교집합은 없다. Claude 소유 파일은 수정하지 않았다.

## 2. 요구사항

- 선택지 (가)/(나) 중 하나를 결정하고 구조적 비용을 근거로 남긴다.
- `npx tsc --noEmit`이 종료 0이어야 한다.
- `.github/workflows/ci.yml`이 같은 타입 오류를 잡는 타입검사 단계를 포함하는지 확인한다.
- `npx tsc --noEmit` → `npm test` → `node scripts/build.mjs` → `node scripts/smoke.mjs`를 각각 fresh 프로세스로 연속 실행하고 종료코드를 기록한다.
- Claude 소유 `index.html`, `styles/**`, `src/ui/**`, `tests/ui/**`, `reviews/0004*`, `reviews/0006*`는 읽기 전용으로 유지하고 git 명령을 실행하지 않는다.

## 3. 검증 명령과 환경

- 환경: Windows, Node `v24.12.0` (`.nvmrc`), TypeScript `5.9.3`, `@types/node` `24.19.5`.
- PowerShell의 `npm.ps1` 실행 정책 영향을 피하고 요청 명령 표기를 그대로 유지하기 위해 최종 네 명령은 각각 새 `cmd.exe` 프로세스에서 실행했다.
- 사전 타입검사 1회로 변경이 오류를 해소했음을 확인한 뒤, 아래 최종 검증을 지정 순서대로 다시 실행했다. 앞 명령의 산출 프로세스를 재사용하지 않았다.

| 순서 | 명령 | 종료코드 | 결과 |
|---:|---|---:|---|
| 1 | `npx tsc --noEmit` | 0 | `node:fs`, `assert.strict.ok`/`notEqual`을 포함해 타입 오류 없음 |
| 2 | `npm test` | 0 | 23/23 통과. UI 색 토큰 계약 9건 포함 |
| 3 | `node scripts/build.mjs` | 0 | `dist/index.html`, JS 1개, CSS 1개 생성 |
| 4 | `node scripts/smoke.mjs` | 0 | 3개 파일, 음원 제외 13,505 bytes |

추가 확인:

| 명령/검사 | 결과 |
|---|---|
| `npm.cmd install --save-dev --save-exact @types/node@24` | 종료 0. 직접 devDependency를 `24.19.5`로 고정하고 lockfile 갱신 |
| `node scripts/check-ownership.mjs --actor codex --files package.json,package-lock.json,tests/core/node-shim.d.ts,reviews/0007-node-types-codex.md,locks/codex.lock.json` | 종료 0. 5개 경로가 Codex 소유이며 Claude 락과 충돌 없음 |
| `.github/workflows/ci.yml` 정적 확인 | `npm ci` 다음, 테스트보다 앞에 `npm run typecheck` 실행. `typecheck`는 `tsc --noEmit`이므로 보고된 오류를 CI에서 차단함 |

## 4. 판정

**조건부 통과.** 구현과 요청된 검증은 모두 통과했다. 선택지 (가)를 적용해 공식 Node 타입 계약으로 교체했고 런타임 의존성은 0개로 유지된다. 다만 CLAUDE.md R-4의 Codex 변경 게이트는 이 자기검토 뒤 Claude 교차검토와 Codex 재검토가 남아 있으므로, 그 두 단계 전에는 커밋할 수 없다.

## 5. 발견사항

### F-1 — 해결 — 사설 전역 shim이 소유권 경계를 넘어 테스트 확장을 차단

- 심각도: 높음 → 해결.
- 근거: 삭제 전 `tests/core/node-shim.d.ts`는 `node:assert`, `node:child_process`, `node:test` 일부만 수동 선언했고 `node:fs`, `StrictAssert.ok`, `StrictAssert.notEqual`이 없었다. 이 파일은 `tsconfig.json`의 `tests/**/*.ts` 전체에 적용되어 Claude 소유 테스트가 새 Node API를 쓸 때마다 Codex 변경을 요구했다.
- 재현절차: 변경 전 작업 트리에서 `npx tsc --noEmit`; 변경 후 같은 명령 실행.
- 기대/실제: 양 actor가 Node 24 표준 API를 추가해도 소유권 교차 수정 없이 정확한 타입을 사용 / 변경 전 TS2307·TS2339로 종료 2, 변경 후 종료 0.

### F-2 — 해결 — 선택지 (가): Node 24 공식 타입을 정확 버전으로 고정

- 심각도: 높음 → 해결.
- 근거: `@types/node`는 devDependency라 브라우저 번들·런타임 산출물에 포함되지 않는다. `.nvmrc`가 Node `24.12.0`을 고정하므로 최신 메이저 26이 아니라 24 계열 `24.19.5`를 정확 버전으로 고정했다. lockfile은 그 패키지와 전이 타입 의존성을 재현 가능하게 기록한다.
- 재현절차: `npm ci` 후 `npx tsc --noEmit`; `package.json`의 `dependencies` 부재와 `devDependencies`를 확인한다.
- 기대/실제: 런타임 의존성 0을 유지하면서 실제 Node API 타입 사용 / 직접 런타임 dependency 0, devDependency 2개(`typescript`, `@types/node`), 타입검사 종료 0.
- 결정 근거: 선택지 (나)는 불완전한 Node 표면을 계속 수동 복제하므로 API 누락·부정확한 signature·반복 교차 요청이 구조적으로 남는다. devDependency 하나의 공급망·설치 비용보다 공식 타입의 정확성과 actor 경계 독립성이 크다.

### F-3 — 해결 — 부정확한 `spawnSync` 선언 제거

- 심각도: 중간 → 해결.
- 근거: 삭제된 shim은 `spawnSync`의 `cwd`를 `URL`만 허용하고 반환형·options도 프로젝트가 우연히 사용한 일부로 축약했다. 공식 타입은 Node 24가 지원하는 `string | URL` 등 실제 overload를 제공한다.
- 재현절차: 삭제 전 shim의 `node:child_process` 선언과 설치된 `@types/node`의 `SpawnSyncOptionsWithStringEncoding`을 비교하고 타입검사를 실행한다.
- 기대/실제: 테스트 작성자가 실제 Node 24 API 범위 안에서 타입을 사용 / 공식 타입으로 교체되어 수동 축약 계약 없음.

### F-4 — 확인 — CI가 해당 결함을 이미 차단

- 심각도: 정보.
- 근거: `.github/workflows/ci.yml`은 `npm ci` 뒤 `npm run typecheck`를 실행하며, `package.json`의 `typecheck`는 `tsc --noEmit`이다. 단계는 core/content/UI 테스트보다 앞에 있다.
- 재현절차: shim이 있던 상태에서 기존 CI의 타입검사 명령을 로컬 실행한다.
- 기대/실제: 테스트 런타임이 23/23이어도 타입 오류가 있으면 CI 실패 / 변경 전 `tsc` 종료 2로 차단, 변경 후 종료 0. 워크플로 수정 불필요.

### F-5 — 확인 — 요청된 UI 변경과 새 빌드 토큰이 통합 검증을 통과

- 심각도: 정보.
- 근거: Claude 소유 UI 테스트를 수정하지 않은 채 전체 테스트가 23/23 통과했고, `{{PYERO_BUILD_ID}}` 템플릿을 사용하는 fresh build 뒤 smoke가 연속 종료 0이었다.
- 재현절차: §3의 네 명령을 순서대로 실행한다.
- 기대/실제: 타입·테스트·빌드·정적 산출 검증이 전부 성공 / 모두 종료 0.

## 6. 필수 수정

- Codex 구현에 남은 필수 수정 없음.
- Claude가 이 Codex 소유 변경을 교차검토하고 지적사항 또는 통과 판정을 별도 `reviews/*-claude.md`에 남겨야 한다.
- Claude 교차검토 뒤 Codex가 이 파일 §8에 후속 재검토 결과를 기록해야 3단계 게이트가 완료된다.

## 7. 미해결 결정

- 오너에게 올릴 결정 없음. 선택지 (가)는 가역적인 툴체인 결정이며 위 근거로 Codex가 확정했다.
- CI 설정 변경은 필요 없다. 기존 단계가 정확히 이 실패를 포착하며, 이번 결함은 로컬에서 그 단계를 실행하기 전 발견되지 않았던 실행 절차 문제다.

## 8. 후속 재검토 결과

- 대기: Claude 교차검토 전이다.
- 현재 상태: 자기검토 완료, 요청된 네 최종 검증 모두 종료 0, 커밋 금지 상태 유지.

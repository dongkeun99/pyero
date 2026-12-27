# 0001 M0 툴체인 스캐폴딩 — Codex 자기검토

## 1. 대상 변경 / 기준 커밋

- 대상: `locks/codex.lock.json`, `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `.nvmrc`, `scripts/**`, `tests/core/check-ownership.test.ts`, `tests/core/node-shim.d.ts`, `tests/_fixtures/ownership/**`, `.github/workflows/**`, `docs/contracts.md`, 이 리뷰 파일.
- 기준 커밋: 현재 작업 트리. R-6에 따라 Codex는 git 명령을 실행하지 않았으므로 커밋 식별자는 조회하지 않았다.

## 2. 요구사항

- Node 24 / TypeScript 5.9.3, 런타임 의존성 0개의 erasable TypeScript 툴체인.
- first-match-wins 소유권, deny unmatched, ignored, 상대 락 prefix 교집합과 만료 차단을 검사하는 무의존 스크립트.
- convention-over-configuration 빌드, 해시 JS/CSS, 상대 URL, 원본 템플릿 불변.
- 정적 산출물 참조·대소문자·원격 자원·전송량 smoke 검사.
- CI 순서와 성공한 `main` CI 이후에만 실행되는 Pages 배포.
- 실제 설치·타입검사·테스트·소유권 샘플 검증 및 결과 공개.

## 3. 검증 명령과 환경

- 환경: Windows, Node `v24.12.0`, npm, TypeScript `5.9.3`.
- `npm install`: PowerShell의 `npm.ps1`은 로컬 실행 정책으로 실패했고, 동등한 `npm.cmd install`을 실행해 성공했다. 1 package 추가, 0 vulnerabilities.
- `npx.cmd tsc --noEmit`: 종료 0.
- `node --test "tests/**/*.test.ts"`: 종료 0, 6 tests / 6 pass / 0 fail.
- `node scripts/check-ownership.mjs --actor codex --files scripts/check-ownership.mjs,scripts/build.mjs,scripts/smoke.mjs,tests/core/check-ownership.test.ts`: 종료 0, 4개 경로 통과.
- `npm.cmd run replay:golden`: 종료 0. 아직 replay golden 테스트가 없어 이름 필터 하네스만 통과했다.
- `node scripts/build.mjs`: 종료 1. 예상된 미충족 입력 `src/ui/main.ts`, `index.html`을 명시했다.
- `node scripts/smoke.mjs`: 종료 1. 빌드 산출물이 없어 `dist/`를 먼저 빌드하라고 명시했다.
- git 명령: 실행하지 않음.

## 4. 판정

**조건부 통과.** 소유권 검사·타입검사·단위 테스트는 통과했다. 전체 빌드와 smoke는 Claude 소유 필수 입력이 아직 없어 실행 완료할 수 없으며, 입력 추가 후 재검증이 필요하다.

## 5. 발견사항

### F-1 — 중간 — 빌드 통합 검증 대기

- 심각도: 중간.
- 근거: 고정 엔트리와 HTML 템플릿은 Claude 소유이고 현재 존재하지 않는다.
- 재현절차: `node scripts/build.mjs` 실행.
- 기대/실제: 입력이 있으면 `dist/index.html`과 해시 자산 생성 / 현재는 누락된 두 경로를 출력하고 종료 1.

### F-2 — 낮음 — replay golden 실체 없음

- 심각도: 낮음.
- 근거: M0 엔진·replay fixture가 아직 생성되지 않았다.
- 재현절차: `npm.cmd run replay:golden` 실행.
- 기대/실제: 향후 golden 테스트만 선택 실행 / 현재는 필터 하네스가 종료 0이지만 실제 golden assertion은 0개.

### F-3 — 정보 — `--all`의 혼합 소유 저장소 의미

- 심각도: 정보.
- 근거: 저장소 전체에는 두 actor 소유 파일이 함께 있으므로 전체 감사에서 actor 불일치를 적용하면 CI가 항상 실패한다.
- 재현절차: CI의 `node scripts/check-ownership.mjs --actor codex --all` 동작 검토.
- 기대/실제: `--all`은 모든 추적·비무시 경로의 정책 매칭과 상대 락을 감사하고, 실제 변경 집합인 기본 staged/`--files`에서 actor 불일치를 판정한다.

## 6. 필수 수정

- Claude가 `docs/contracts.md`의 두 토큰을 가진 `index.html`과 `src/ui/main.ts`를 추가한 뒤 build와 smoke를 재실행한다.
- 실제 replay harness가 추가되는 시점에 `replay golden` 이름을 가진 테스트를 넣어 현재 필터 하네스를 실검증으로 전환한다.

## 7. 미해결 결정

- 오너에게 올릴 결정 없음. 위 항목은 되돌릴 수 있는 통합 작업과 후속 마일스톤 범위다.

## 8. 후속 재검토 결과

- 미실시. Claude 교차검토 지적을 받은 뒤 Codex 재검토 결과를 이 항목에 추가한다.

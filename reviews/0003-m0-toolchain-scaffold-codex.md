# 0003 M0 툴체인 스캐폴딩 — Codex 재검토

## 1. 대상 변경 / 기준 커밋

- 대상: `locks/codex.lock.json`, `package.json`, `scripts/check-ownership.mjs`, `scripts/build.mjs`, `scripts/verify.mjs`, `tests/core/check-ownership.test.ts`, `tests/_fixtures/ownership/claude-expired-conflict.lock.json`, `tests/_fixtures/ownership/commit-codex.txt`, `tests/_fixtures/ownership/commit-missing-agent.txt`, `tests/_fixtures/ownership/commit-invalid-agent.txt`, `.github/workflows/ci.yml`, `docs/contracts.md`, 이 리뷰 파일.
- 기준 커밋: 없음. 초기 커밋 전 작업 트리이며 R-6에 따라 Codex는 git 명령을 직접 실행하지 않았다.
- Claude 소유 `config/ownership.json`은 읽기만 했으며 수정하지 않았다. Claude 락과 위 대상의 교집합은 없다.

## 2. 요구사항

- F-C1: `--all`은 정책 커버리지 감사만 수행하고 상대 락 교집합은 변경 집합에만 적용한다.
- F-C2: 만료 상대 락은 경고 후 해제된 것으로 간주한다.
- F-C3: `Agent: codex|claude` 트레일러를 커밋별로 읽어 각 변경 파일의 소유권을 CI에서 강제하고 최초 커밋도 처리한다.
- F-C4: npm script의 actor 하드코딩을 제거하고 actor 누락을 실패시킨다.
- F-C5: `public/index.html`, `public/assets/**` 예약 경로 충돌을 빌드가 명시적으로 실패시키고 계약에 열거한다.
- F-C6: 테스트 컴파일 분리 여부를 재검토한다.
- CI의 명령 실행 단계를 최종 작업 트리에서 각각 한 번 실행하고 F-C1/F-C2/F-C3 회귀 테스트를 추가한다.

## 3. 검증 명령과 환경

- 환경: Windows, Node `v24.12.0`, npm, TypeScript `5.9.3`. PowerShell 실행 정책 때문에 CI의 `npm`은 로컬에서 동등한 `npm.cmd`로 실행했다.
- GitHub Actions의 `checkout`/`setup-node` action 자체는 로컬 명령이 아니므로 설정을 정적 검토했다. `checkout`은 range 검사에 필요한 `fetch-depth: 0`, Node는 `.nvmrc`를 사용한다.
- 최종 수정 뒤 CI의 모든 command-bearing 단계를 독립적으로 실행했다. 앞 단계 실패 때문에 뒤 단계를 생략하지 않았다.

| CI 단계 / 로컬 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npm.cmd ci` | 0 | TypeScript 1 package 설치 |
| `node scripts/check-ownership.mjs --actor codex --all` | 0 | 30개 경로 정책 감사 통과 |
| `node scripts/check-ownership.mjs --range 0000000000000000000000000000000000000000..HEAD` | 1 | 예상된 사전조건 실패: 아직 커밋이 없어 `HEAD`가 없음 |
| `npm.cmd run typecheck` | 0 | 타입 오류 없음 |
| `npm.cmd test` | 0 | 13/13 통과 |
| `npm.cmd run replay:golden` | 0 | 현재 이름 필터 하네스 통과(실제 golden 없음) |
| `npm.cmd run build` | 1 | Claude 소유 `src/ui/main.ts`, `index.html` 부재를 명시 |
| `npm.cmd run smoke` | 1 | 위 빌드 미생성으로 `dist/` 부재를 명시 |

위 표를 수집한 뒤 공유 작업 트리에 `docs/worklog.md`가 새로 생겼다. 최종 재실행한 `node scripts/check-ownership.mjs --actor codex --all`은 이 경로가 정책에 없어서 종료 1이었다. 표의 당시 결과를 소급 변경하지 않고, 현재 blocker를 아래 발견사항과 필수 수정에 별도로 기록한다.

추가 검증:

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| `npm.cmd run check:ownership` | 1 | actor 누락을 사용법 오류로 차단 |
| `node scripts/check-ownership.mjs --commit test-commit --test-files scripts/build.mjs --test-commit-message-file tests/_fixtures/ownership/commit-codex.txt --test-lock-file tests/_fixtures/ownership/claude-active-empty.lock.json` | 0 | 트레일러에서 codex를 읽어 소유 경로 통과 |
| `node scripts/check-ownership.mjs --range 0000000000000000000000000000000000000000..root --test-files scripts/build.mjs --test-commit-message-file tests/_fixtures/ownership/commit-codex.txt --test-lock-file tests/_fixtures/ownership/claude-active-empty.lock.json` | 0 | 최초 push zero-base 경로 통과 |

## 4. 판정

**조건부 통과.** F-C1~F-C5 필수 수정과 지정 회귀 테스트는 구현되어 타입검사 및 13개 테스트가 통과한다. 실제 커밋 range 검사는 커밋이 0개라 실행 전제 자체가 없고, build/smoke는 Claude 소유 필수 입력이 아직 없어 종료 1이다. 또한 검증 뒤 추가된 `docs/worklog.md`가 현재 unmatched라 전체 감사가 실패한다. Claude가 이 동시 변경의 정책을 정리하고 actor별 첫 커밋을 만든 뒤 실제 SHA range 검사와 전체 CI를 다시 실행해야 최종 통과로 바꿀 수 있다.

## 5. 발견사항

### F-C1 — 해결 — `--all`에서 락 검사 제거

- 심각도: 치명 → 해결.
- 근거: 전체 감사 분기에서는 소유자 매칭/미지정 정책만 검사하고 `inspectLock`을 호출하지 않는다. staged/`--files`/`--commit`/`--range`만 락을 검사한다.
- 재현절차: `node scripts/check-ownership.mjs --actor codex --all`; 회귀 단독 재현은 `node --test --test-name-pattern="--all 정책 감사" "tests/**/*.test.ts"`.
- 기대/실제: 상대 락에 Claude 경로가 있어도 전체 정책 감사 종료 0 / 실제 종료 0.

### F-C2 — 해결 — 만료 락 경고 후 무시

- 심각도: 치명 → 해결.
- 근거: 만료 또는 잘못된 `expiresAt`은 경고를 출력한 즉시 락 검사를 반환하므로 경로 교집합을 차단하지 않는다. 재현은 실제 락 수정 없이 `--test-lock-file`만 사용한다.
- 재현절차: `node scripts/check-ownership.mjs --actor codex --files scripts/build.mjs --test-lock-file tests/_fixtures/ownership/claude-expired-conflict.lock.json`.
- 기대/실제: 충돌 경로가 들어 있어도 경고 후 종료 0 / 테스트에서 종료 0 및 `해제된 것으로 간주` 문구 확인.
- Claude 소유 정책 요청: 현재 `config/ownership.json`에는 이미 아래 after가 반영돼 있으며 Codex는 수정하지 않았다. Claude가 자신의 변경으로 유지·커밋해 달라.
  - before: `"expiryPolicy": { "onExpired": "block-with-warning" }`
  - after: `"expiryPolicy": { "onExpired": "warn-and-ignore" }`

### F-C3 — 해결, 실제 커밋 통합검증 대기 — 커밋별 소유권 강제

- 심각도: 높음 → 구현 해결.
- 근거: `--commit`과 `--range`가 각 커밋 메시지 마지막 trailer block의 유일한 `Agent:`를 검증하고, `git diff-tree --root` 변경 집합을 해당 actor로 검사한다. 누락·잘못된 값·중복은 실패한다. range base가 40자리 zero 또는 빈 트리 SHA면 `git rev-list <head>`로 최초 이력을 열거한다. CI는 push/PR에서 range, 수동 실행에서 commit을 사용하고 전체 이력을 checkout한다.
- 재현절차: `npm.cmd test`; 커밋 생성 뒤 `node scripts/check-ownership.mjs --range <base>..<head>`. 최초 push 상당 검증은 §3의 zero-base fixture 명령.
- 기대/실제: 올바른 codex 커밋 통과, codex 트레일러가 Claude 파일을 바꾸면 종료 1, 트레일러 없으면 종료 1 / 회귀 테스트가 세 경우와 zero-base를 모두 확인.

### F-C4 — 해결 — actor 하드코딩 제거

- 심각도: 중간 → 해결.
- 근거: `check:ownership`은 actor를 넣지 않는다. `verify`는 `scripts/verify.mjs`가 `--actor claude|codex`를 필수 파싱해 동일 actor로 전체 감사와 staged 검사를 실행한다.
- 재현절차: `npm.cmd run check:ownership`(실패), `npm.cmd run check:ownership -- --actor codex --files scripts/build.mjs`(통과), `npm.cmd run verify`(사용법 오류).
- 기대/실제: actor 미지정 시 조용한 codex 대입 없이 실패 / 실제 `check:ownership` 종료 1.

### F-C5 — 해결 — 예약 경로 명시 검사

- 심각도: 중간 → 해결.
- 근거: 빌드는 복사·출력 삭제·컴파일 전에 `public/**`를 열거해 `index.html` 또는 `assets/**` 파일을 발견하면 충돌 경로와 예약 목록을 출력하고 실패한다. `docs/contracts.md`에 동일 두 경로와 용도를 열거했다. `fs.cp`의 디렉터리 병합 동작에 의존하지 않는다.
- 재현절차(Claude 소유 fixture 사용): 필수 UI 입력이 있는 상태에서 `public/assets/collision.txt`를 임시 추가하고 `node scripts/build.mjs`; 확인 후 Claude가 임시 파일을 제거한다.
- 기대/실제: `public/ 예약 경로 충돌: assets/collision.txt`와 종료 1 / 코드 경로 및 계약 일치. Codex는 Claude 소유 `public/**`를 수정하지 않아 작업 트리 실파일 재현은 하지 않았다.

### F-C6 — 낮음 — 이번 라운드에서 보류

- 심각도: 낮음.
- 근거: 현재 빌드는 테스트까지 컴파일하지만 최종 자산 수집은 `dist/.compiled/src`만 대상으로 하므로 정확성·배포물 오염 문제는 없다. 별도 `tsconfig.build.json`은 새 소유권 규칙 추가까지 동반하므로 필수 수정과 분리한다.
- 재현절차: `node scripts/build.mjs`의 compiler 인자와 `tsconfig.json`의 include를 확인한다.
- 기대/실제: 최종 브라우저 산출물에는 src만 포함 / 그대로 유지. 후속 성능 정리 후보이며 이번 반려 해소를 막지 않는다.

### F-I1 — 높음 — 검증 뒤 추가된 `docs/worklog.md`가 정책 미지정

- 심각도: 높음(첫 push CI 차단).
- 근거: 최종 정책 감사에서 `docs/worklog.md: 소유자가 지정되지 않은 경로`로 종료 1. 이 파일은 Codex 산출물·락에 없고 검증 도중 공유 작업 트리에 추가됐다.
- 재현절차: `node scripts/check-ownership.mjs --actor codex --all`.
- 기대/실제: 전체 경로가 정책에 매칭되어 종료 0 / 현재 종료 1.
- 요청: 파일이 의도된 Claude 산출물이면 Claude가 `config/ownership.json`의 `docs/contracts.md` 규칙 다음에 `{ "pattern": "docs/worklog.md", "owner": "claude" }`를 추가하고 `CLAUDE.md` 소유권 표도 함께 갱신한다. 임시 파일이면 Claude가 자신의 판단으로 제거한다. Codex는 두 Claude 소유 파일과 해당 신규 파일을 수정하지 않는다.

## 6. 필수 수정

- Codex 코드에 남은 필수 수정 없음.
- Claude는 자신의 소유 파일 `config/ownership.json`의 현재 `warn-and-ignore` 정책을 유지·커밋하고, `src/ui/main.ts`와 토큰을 포함한 `index.html`을 제공한 뒤 build/smoke를 재실행해야 한다.
- Claude는 새 `docs/worklog.md`를 유지할 경우 정확히 `{ "pattern": "docs/worklog.md", "owner": "claude" }` 정책과 대응하는 `CLAUDE.md` 표 항목을 추가하고, 임시 파일이면 제거해 `--all`을 다시 통과시켜야 한다.
- Claude가 actor별 커밋을 만든 직후 실제 `<base>..<head>`로 커밋 강제를 재실행한다. 첫 push라면 base는 40자리 zero를 사용한다.

## 7. 미해결 결정

- 오너에게 올릴 결정 없음. F-C2의 만료=해제 의미론에 동의했다.
- F-C6은 정확성 문제가 아닌 낮은 우선순위 빌드 비용 정리로 후속 이관한다.

## 8. 후속 재검토 결과

- F-C1: `--all` 회귀 테스트 및 실제 전체 감사 종료 0으로 해소.
- F-C2: 만료 충돌 fixture가 경고 후 종료 0으로 해소.
- F-C3: commit/range, 소유자 불일치, 트레일러 누락·오류, zero-base 테스트로 구현 해소. 실제 SHA 통합검증만 첫 커밋 뒤 대기.
- F-C4: npm actor 하드코딩 제거 및 actor 누락 실패 확인으로 해소.
- F-C5: 예약 경로의 선제 열거·실패와 계약 열거로 해소.
- F-C6: 교차검토가 허용한 대로 근거를 기록하고 보류.
- 종합: 반려 원인에 대한 구현은 모두 반영됐으며, Claude 소유 입력과 실제 커밋이 생긴 뒤 남은 통합검증을 수행한다.
- 최종 동시 변경 확인: Codex 대상 13경로의 `--files` 검사는 종료 0이고 테스트는 13/13이나, 새 `docs/worklog.md` 때문에 현재 `--all`은 종료 1이다. F-I1 해소 후 재실행이 필요하다.

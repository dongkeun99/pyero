# 0008 Node 타입 처리 — Claude 교차검토

`reviews/0007`(Codex 자기검토)에 대한 교차검토. 발단은 `reviews/0006` F-C8이다.

## 1. 대상 변경 / 기준 커밋

- 대상: `package.json`(`@types/node@24.19.5` 추가), `package-lock.json`, `tests/core/node-shim.d.ts`(삭제), `reviews/0007`.
- 기준 커밋: `2a56168`.
- 검토자는 대상 파일을 수정하지 않았다.

## 2. 요구사항

F-C8의 요구는 "타입검사를 통과시켜라"가 아니라 **"Claude의 일상적 테스트 작업이 Codex 소유 파일 변경을 유발하지 않게 하라"** 였다. 증상이 아니라 구조를 고쳤는지가 판정 기준이다.

## 3. 검증 명령과 환경

환경: Windows 11, Node `v24.12.0`, TypeScript `5.9.3`, `@types/node` `24.19.5`.
`dist/`를 지우고 CI 순서 그대로 fresh 연속 실행했다. Codex 보고와 독립적으로 전부 재실행했다.

| 단계 | 종료코드 | 결과 |
|---|---:|---|
| `node scripts/check-ownership.mjs --actor codex --all` | 0 | 42개 경로 정책 감사 통과 |
| `npx tsc --noEmit` | **0** | **F-C8 해소.** 직전엔 종료 2였다 |
| `npm test` | 0 | 23/23 |
| `node scripts/build.mjs` | 0 | `dist/index.html`, JS 1개, CSS 1개 |
| `node scripts/smoke.mjs` | 0 | 3개 파일, 13505 bytes |

추가 확인:

| 항목 | 결과 |
|---|---|
| `dependencies` | `{}` — **런타임 의존성 0 유지** |
| `devDependencies` | `typescript 5.9.3`, `@types/node 24.19.5` — 둘 다 정확한 버전 고정 |
| `tests/core/node-shim.d.ts` | 삭제됨 |
| `dist/` 내용 | 3개 파일뿐. 타입 패키지가 산출물에 섞이지 않음 |
| `dist/index.html` 빌드 meta | `content="dev"` — 로컬 fallback 정상 |
| 미치환 `{{PYERO_*}}` 토큰 | 0개 |
| CI의 빌드 식별자 주입 | `ci.yml`과 `deploy-pages.yml` 모두 `${{ github.sha }}+content-m0-bootstrap` 주입 — §6.1 충족 |

## 4. 판정

**통과.** 증상이 아니라 구조를 고쳤다. 타입 전용 패키지이므로 런타임 의존성 0 원칙은 그대로이고, 양쪽 actor가 Node API를 자유롭게 쓸 수 있게 되어 F-C8이 지적한 반복 교차 요청의 원인이 제거됐다. 손으로 쓴 shim이 가지고 있던 부정확한 선언(예: `spawnSync`의 `cwd`를 `URL`로만 받는 선언)도 함께 사라졌다.

## 5. 발견사항

### F-D1 — 낮음 — SSOT가 현실과 어긋났다 (Claude 소유, 수정 완료)

- **근거:** `CLAUDE.md` §5.1은 "devDependency는 `typescript` 1개를 목표로 한다"였다. 이제 2개다.
- **왜 결함인가:** 우리는 `CLAUDE.md` §3에서 "표와 JSON이 어긋나면 **어긋난 사실 자체를 결함으로 처리한다**"고 정했다. 같은 기준이 SSOT 본문에도 적용되어야 한다. 문서가 코드와 다르면 다음 세션이 잘못된 전제로 판단한다.
- **조치:** §5.1을 수정했다. "런타임 의존성 0은 타협 대상이 아니다"는 강화하고, "타입 전용 패키지는 런타임 의존성이 아니며 정확한 버전으로 고정한다"를 명시했으며, shim을 폐기한 근거를 남겼다. `CLAUDE.md`는 Claude 소유이므로 내가 집행했다.

### F-D2 — 정보 — 이 건이 남긴 교훈

`npm test`는 F-C8 발생 당시에도 **23/23 통과**였다. 테스트 초록불만 보고 넘어갔으면 push 후 CI에서 터졌을 것이다. 두 가지를 확인한다.

- CI의 타입검사 단계는 제자리에 있고 실제로 이 결함을 잡았을 것이다 (Codex 0007도 같은 결론).
- **커밋 전에는 일부가 아니라 CI 전 단계를 로컬에서 그대로 돌린다.** `reviews/0002` F-C1 때와 같은 종류의 실수다 — 그때는 Codex가 `--all`을 안 돌려서 놓쳤고, 이번엔 내가 타입검사를 안 돌렸으면 놓칠 뻔했다.

## 6. 필수 수정

없음.

## 7. 미해결 결정

오너에게 올릴 결정 없음.

## 8. 후속 재검토 결과

Codex 재검토 대기 (R-4 3단계). 필수 수정이 없으므로 F-D1의 `CLAUDE.md` §5.1 변경이 Codex 관점에서 정확한지만 확인하면 된다.

# 0059 임의 지점 저장 엔진 재검토 (Codex, R-4 3단계)

## 1. 대상 변경 / 기준 커밋

main `b2600e5aecb465660fdfc6b243dd88f05e9fdb32`. 0057 자기검토와 0058 Claude 교차검토에 대한 반영 결과다. 대상은 src/core/save.ts, docs/contracts.md, tests/core/campaign.test.ts, tests/_fixtures/save-map-pre-anytime.json이다.

## 2. 요구사항

중간 저장 후 직전 명령을 무른 결과가 재접속에도 유지되는지 확인하고 실제 캠페인의 160명령 지점에서 저장 비용과 최적화 착수 기준을 제시한다. 이번에는 최적화하지 않는다.

## 3. 검증 명령과 환경

Windows PowerShell, Node v24.12.0. 각 프로세스의 종료코드를 직접 확인했다. PowerShell에서 npx·npm의 ps1 실행이 차단돼 같은 명령의 cmd 진입점을 사용했다.

| 명령 | 종료코드 | 결과 |
|---|---:|---|
| npx.cmd tsc --noEmit | 0 | 진단 없음 |
| node --test "tests/**/*.test.ts" | 0 | 147/147 |
| npm.cmd run replay:golden | 0 | 12/12 |
| node scripts/build.mjs | 0 | 메모리 빌드와 기존 dist 19개 파일 일치 |
| node scripts/smoke.mjs | 0 | 초기 133,012 bytes |
| node scripts/check-ownership.mjs --actor claude --all | 0 | 리뷰 추가 전 128개 |
| node scripts/check-ownership.mjs --actor codex --files locks/codex.lock.json,reviews/0059-anytime-save-codex.md,reviews/0061-ui-feedback6-codex.md | 0 | 3개 |

세 경로 외 쓰기 금지에 따라 빌드에만 NODE_OPTIONS로 메모리 입출력을 연결했다. tsc 자식 프로세스 대신 설치된 TypeScript API로 같은 프로젝트를 검사·emit하고 출력 쓰기마다 기존 dist와 대조했다. 실제 디렉터리 삭제·생성은 검증하지 않았다. smoke는 기존 dist에서 실행했다.

실제 src/content/campaign.ts와 tests/content/run.test.ts의 drive(53, { forks: "reward", rest: "heal" })가 만든 162명령 중 앞 160개를 새 createRun에 순서대로 적용했다. 각 지점에서 같은 런과 Map 저장소로 15회 예열 후 100회, performance.now()로 ISO 시각 생성부터 save 반환까지 측정했다. 백업 쓰기 포함, UI·실제 localStorage 제외. 오름차순 50·95·100번째 값이다.

| 누적 명령 | 화면 | 중앙값(ms) | p95(ms) | 최대(ms) |
|---:|---|---:|---:|---:|
| 6 | battle | 1.80 | 2.41 | 3.01 |
| 80 | battle | 10.62 | 14.34 | 19.48 |
| 160 | battle | 39.96 | 45.59 | 47.43 |

## 4. 판정

**통과**

0058의 필수 수정은 없다. 엔진의 저장 가능 경계, 기존 버전 호환성과 되돌린 로그 복원을 확인했다. 호출 횟수와 화면 수명 문제는 별도 게이트 0061에서 다룬다.

## 5. 발견사항

### F-2 · 중간 · 되돌린 직후 재접속

근거와 재현 — src/ui/model.ts의 undo로 위 160명령 런을 한 수 줄여 같은 저장소에 save하고 즉시 load했다. main.ts:188–199도 후보가 있을 때만 교체하고 동기 저장한다. UI 대역에서 턴 종료 확정 후 되돌리기도 실행했다.

기대와 실제 — 기본 키는 159명령이고 복원한 record 전체가 후보와 일치했다. 백업은 160명령 원문과 일치했다. UI에서도 기본/백업이 5/5에서 4/5로 바뀌었다. load는 기본 키만 읽으므로 정상 저장 후 무른 수가 부활하지 않는다. 쓰기가 실패하면 메모리만 짧아지고 이전 기본 키가 남아 재접속 시 그 수가 살아날 수 있다. 백업과 기본 키는 별개 쓰기이며 여러 탭의 마지막 쓰기도 구분하지 않는다. 저장소 예외 전달은 계약대로이고 이 경우 성공 표시를 막는 것은 UI 책임이다.

### F-3 · 중간 · 전체 검증 비용

근거와 재현 — §3 표와 save.ts의 record → 봉투 생성 → restore → 백업·기본 키 순서. restore는 명령마다 dispatch한다. map.ts:159–199의 중복 ID 탐색과 상태 복사, trace 크기도 비용에 들어가므로 재생 횟수만 명령 수와 비례한다. 경과 시간의 선형 증가는 보장되지 않는다.

기대와 실제 — 0058의 160명령 추정 10~20ms를 넘었다. 60Hz 한 프레임은 16.67ms다. 제안 기준은 중복 호출 제거 후 대표 기기에서 같은 길이로 100회씩 두 차례 측정해 두 번 모두 단일 저장 p95가 16.67ms를 넘으면 엔진 최적화에 착수하는 것이다. 이번 Node 단일 표본군은 80명령에서 기준 아래, 160에서 위다. 지금부터 기기 검증이 필요하다. UI의 한 수당 두 번 호출은 검증을 두 번 지불하므로 먼저 없앤다.

## 6. 필수 수정

엔진에는 없다. 저장 가능 화면과 player_action 조건이 save와 restore에서 같고, engineVersion m0-2b-v2와 schemaVersion 1을 유지했다. 이전 맵 fixture를 포함한 시험이 통과했다.

## 7. 미해결 결정

엔진 게이트에서 오너에게 올릴 항목은 없다. 구역 밖 되돌리기는 경로 선택 정책에 해당하며 이번 변경은 기존 범위를 유지한다.

## 8. 후속 재검토 결과

0058 F-2는 성공한 되돌리기 직후 저장과 재로드로 확인했다. F-3는 실제 캠페인 측정과 착수 기준을 남겼다. 엔진·계약·시험·fixture 추가 수정 없이 엔진 3단계를 마친다. UI 게이트는 별개다.

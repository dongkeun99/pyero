# 0075 — 엔진 효과와 새로고침 재검토

## 1. 대상 변경 / 기준 커밋

기준 커밋 `c68750a`(제공값). §4.1 3단계로 0072 자기검토의 core·시험·fixture·계약 변경과 0073 Claude 교차검토를 대조했다. 이번 반영은 docs/contracts.md 한 줄과 Codex 리뷰·락에 한정했다.

## 2. 요구사항

0072 F-1 통합 오류 해소, 회복·해제의 생존 조건, 손패 교체와 보상 재추첨의 보존·횟수·재생, 구판 저장 거부와 보존을 확인한다. 0073 F-5 권고 및 측정 차이를 판정한다.

## 3. 검증 명령과 환경

Windows PowerShell, D:/game, Node v24.12.0. ListAgents에서 현재 actor만 확인했다. `node scripts/check-ownership.mjs --actor codex --files`에 락의 네 경로를 쉼표로 연결해 통과했다. git·빌드 없이 진행했다.

- `npx tsc --noEmit`은 PowerShell이 npx.ps1 실행을 차단해 `npx.cmd tsc --noEmit`으로 실행했다. 종료 0. `node --test` 186/186, 건너뜀 0. `node --test "tests/replay/**/*.test.ts"` 12/12.
- Node 표준입력으로 실제 campaign과 createRun을 사용했다. 별도 프로세스의 `--import` 데이터 URL에서 node:module.registerHooks로 combat.ts만 메모리 치환하고 전체 시험을 실행했다.

## 4. 판정

통과

## 5. 발견사항

### F-1. 회복 상한 변조 실패 수 불일치 (낮음, 검증 기록)

- 근거와 재현절차 — src/core/combat.ts:150의 `Math.min(e.amount, battle.maxHp - before)`를 `e.amount`로 바꿔 `node --test`를 실행한다.
- 기대/실제 — 0073은 5개 실패를 보고했으나 184개 통과, **2개 실패**를 재현했다. 실패명은 `heal resolves requested and effective HP separately`와 `campaign carries maxHp through damage and healing`이다. 첫 시험의 배열 순회는 첫 단언 실패에서 멈춘다. 0072의 2건은 시작 HP로 상한을 바꾼 별도 변조다. 0072에서 5건인 항목은 한 장 덜 뽑기다. 0073의 수치 차이 원인은 확정할 수 없다. 상한 회귀를 잡는다는 결론은 같다.
- 원본 primitives 시험에서 40+3, 20+6, 37+6, 39+MAX_SAFE_INTEGER의 실회복은 0·6·3·1이다. 치명상 뒤 c07:heal·c07:cleanse 폐기, 누출·과열·약화·취약만 제거하고 출력·방벽 보존도 0073과 일치한다.

### F-2. 교체와 재생 (이상 없음)

- 근거와 재현절차 — seed 7로 startCommand, map_select N1, 서로 다른 id의 hand_refresh 두 번을 보낸다. 첫 교체 양쪽에서 Object.values(battle.zones).flat()의 길이와 Set 크기를 잰다.
- 기대/실제 — 총수와 고유 ID 수 모두 10→10, 중복 0. 손패 5→5, 전력 3→3, 턴 1→1, 사용 표시 false→true, 요청은 승인 후 거절로 일치한다. 빈 손패의 사용권 소모는 그대로이며 model.ts가 빈 손패에서 조작을 숨긴다. 0072의 재추첨·되돌리기·재로드 시험 및 golden 전부 통과했다. 전투당 교체 1회와 런당 재추첨 1회를 유지한다.

### F-3. 0073 F-5 수용 (낮음, 문서)

- 근거와 재현절차 — docs/contracts.md 저장 단락과 save.ts:39–44, tests/core/campaign.test.ts의 v2 지도 저장 거부 및 교체 시험을 대조한다.
- 기대/실제 — 기존 178~179행에 동결본 거부, 버전 불일치 코드와 읽기 무변경은 이미 있었다. 다만 이용자가 이어할 수 없다는 결과가 흩어져 있었다. 저장 키 설명 다음에 **이어하기 불가, version_mismatch, 원본·백업 무변경**을 한 줄로 명시했다. 이후 새 저장 시 원본을 한 세대 백업하는 동작은 별개다.

## 6. 필수 수정

없음. 0072 F-1의 수량 없는 효과 관련 TS2339는 통합본에서 해소됐다. 0073의 변조 실패 수는 이 기록으로 정정한다.

## 7. 미해결 결정

없음. schemaVersion 1과 rngVersion을 유지하며 구판 로그를 새 규칙으로 재해석하지 않는다.

## 8. 후속 재검토 결과

0072 조건부 통과 → 0073 통과 → 이번 재검토 통과. 엔진 게이트를 마쳤다. Claude 소유 변경의 판정은 별도 0075-feedback9-codex.md에 기록했다.

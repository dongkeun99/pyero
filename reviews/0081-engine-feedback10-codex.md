# 0081 엔진 10차 피드백 재검토

## 1. 대상 변경 / 기준 커밋

기준 `cf87ef0`. 0078-engine-feedback10-codex 자기검토와 0079-engine-feedback10-claude 교차검토에 대한 §4.1 3단계다. 0078의 엔진·계약·시험·golden과 Claude 연동 결과를 읽기 전용으로 대조했다. UI 자체의 별도 판정은 0081-feedback10-codex에 있다.

## 2. 요구사항

턴당 손패 교환 3회, 슬롯별 행동 비복원 추출과 예고 유지, §5.2~5.5의 재생·상태·저장 계약 및 0078 F-1·F-2 해소를 확인한다.

## 3. 검증 명령과 환경

D:/game, Windows PowerShell, Node v24.12.0. PowerShell이 npx.ps1을 차단해 같은 npx의 Windows 진입점 `npx.cmd tsc --noEmit`으로 실행했다. 종료 코드 0. `node --test` 192/192, `node --test "tests/replay/**/*.test.ts"` 12/12 통과. `node scripts/check-ownership.mjs --actor codex --files $paths`는 이번 락과 두 리뷰를 쉼표로 연결해 3경로 통과. git·빌드 미실행. 별도 Node ESM 표준입력으로 아래 snapshot·buildView 및 순열을 관측했다.

## 4. 판정

통과

## 5. 발견사항

### F-1 · 확인, 기존 높음 해소 · 0078 F-1 및 0079 F-1·F-4·F-5

근거는 types.ts의 handRefreshLimit, combat.ts:187,232~237, engine.ts:79, ui/model.ts:619~665와 primitives.test.ts:84~131이다. campaign으로 createRun 후 시드 101, N1 진입, 서로 다른 ID로 hand_refresh 네 번과 end_turn 한 번을 보낸다. 매번 snapshot과 buildView의 refresh를 비교했다.

기대와 실제 모두 잔여 3→2→1→0, 네 번째 false로 0 유지, 다음 턴 3이다. 버튼 문구는 새로고침 3→2→1→없음→없음→3이다. handRefreshUsed 참조와 TS2339가 사라졌고 이전 view 실패도 해소됐다. 빈 손패도 엔진은 차감하고 UI는 숨긴다. 대상 지정 중에도 숨긴다. UI에 phase 명시 비교는 없으나 현행 동기 전이에서 입력 가능한 battle snapshot은 player_action이다. 전력·턴·예고와 zone 보존, 거절 시 무소비는 위 primitives 시험과 일치한다. model.ts:648의 옛 주석과 용어 설명 문제는 UI 검토에 넘겼다.

### F-2 · 확인, 기존 높음 해소 · 0078 F-2 및 0079 F-2

근거는 combat.ts:197~216, tests/core/intent.test.ts와 enemies/index.ts:19,36,46,61,66이다. 실제 campaign 복사본의 N1 단독 슬롯 적만 seeper, warden, coreframe으로 바꾸고 각 시드 0~31에서 진입 직후와 end_turn 두 번 뒤 intent.id를 모았다. 기대대로 96개 묶음 모두 서로 다른 세 행동이며 적별 6순열을 모두 관측했다. arcwisp와 보스 2단계는 weighted다.

시험의 시드 1·2에서 9회 예고와 실제 체력 감소, bag 길이 2→1→0 반복, 슬롯 독립, intent 스트림과 해시, 전환 전 예고 실행 후 bag 초기화까지 통과했다. 0079와 동작 차이 없음. 단 마지막 한 항목은 앞 두 행동으로 예측 가능하고 바퀴 경계에서는 연속 중복이 가능하다. 승수는 현행 고정 16시드에서 9로 재현했다.

### F-3 · 확인 · 0079 F-3

기대는 golden 3종 12건 일치와 동결 세이브 보존이다. replay 전용 시험과 tests/core/campaign.test.ts:95,168의 동결본 관련 시험이 통과했다. Get-FileHash -Algorithm MD5로 확인한 save-map-pre-anytime.json은 5F06C2D11F3F274A520ACF999027966B, save-v1.json은 307D2C4596EE968A5932244C14FD272A다. 이번 검토 전후 동일하며 0078의 전후 대조 및 0079 보고와 모순이 없다. 기준 커밋의 바이트를 독립 추출해 비교한 범위까지는 아니다. 이전 엔진 저장은 §5.5와 contracts.md:187~189에 따라 비파괴 거부한다.

## 6. 필수 수정

엔진 수정 없음. 0079의 필수 수정 없음에 동의한다.

## 7. 미해결 결정

엔진 게이트에서 오너에게 올릴 항목 없음. 턴당 3회의 체감은 §6.3 직접 플레이에서 판단한다.

## 8. 후속 재검토 결과

0078 조건 두 건이 연동 후 해소됐다. 0079의 측정과 불일치가 없어 엔진 3단계를 통과로 닫는다. Claude 변경은 별도 게이트다.

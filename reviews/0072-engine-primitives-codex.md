# 0072 — 엔진 효과와 새로고침 자기검토

## 1. 대상 변경 / 기준 커밋

기준 커밋 `c68750a`(제공값). §4.1 1단계다. CLAUDE.md 전문과 0070 F-3·F-4를 먼저 확인했다. 작업 범위는 다음과 같다.

- src/core/{types,engine,combat,map,hash}.ts, docs/contracts.md
- tests/core/{primitives,battle,campaign}.test.ts, tests/_fixtures/{battle,interactions}.ts
- tests/_fixtures/{battle,campaign,interactions}.golden.json
- locks/codex.lock.json과 이 리뷰

## 2. 요구사항

카드 전용 회복·해제, 현재 확정 로그에서 런당 한 번의 보상 재추첨, 전투당 한 번의 손패 교체를 구현한다. 거절 시 무소비, FIFO 생존·사망 규칙, zone 보존, 결정적 재생, D-10, 스키마 1과 동결 저장본을 유지한다. 콘텐츠 21종 반영과 UI는 Claude 후속 범위다.

## 3. 검증 명령과 환경

Windows PowerShell, D:/game, Node v24.12.0, TypeScript 5.9.3. Git과 빌드는 실행하지 않았다.

- ListAgents에서 현재 actor만 확인했다. `node scripts/check-ownership.mjs --actor codex --files`에 락의 paths를 쉼표로 연결해 전달했다. 최초 15개, battle.test.ts 편집 전 확장한 16개 모두 통과했다.
- `node --test tests/core/primitives.test.ts` 14/14. 최초 전체 시험에서 기존 battle.test.ts의 상태 키 목록 누락을 검출했다. handRefreshUsed를 기대 목록에 추가한 뒤 `node --test` 186/186, 건너뜀 0. `npm.cmd run replay:golden` 12/12.
- `node node_modules/typescript/bin/tsc --noEmit` 종료 2. F-1의 TS2339 11건이다. Node 표준입력에서 TypeScript API로 tsconfig.json을 읽고 include만 src/core, tests/core, tests/replay, tests/_fixtures의 **/*.ts로 한정했다. noEmit으로 20개 파일의 getPreEmitDiagnostics 결과 0건이다.
- 독립 입력으로 golden을 메모리에서 재생성했다. battle은 victory, campaign은 seed 11로 N1·N2·N4 보상 건너뛰기, N2 한 턴 종료, N3 second 획득, N5 c03 강화, 각 전투 첫 손패 첫 장으로 승리, 나머지는 interaction(key)이다. 버전·각 턴 hash·finalHash만 교체해 기존 레코드와 deepEqual을 확인한 뒤 반영했다.
- 각 golden의 trace[1].event를 개별 변조하고 해당 replay 시험을 실행했다. battle, campaign, interactions의 V7 순으로 모두 종료 1, 각각 turn=1, 0, 1의 trace[1]을 지목했다. 매번 finally에서 원본 바이트 복원과 SHA-256 일치를 확인하고 전체 시험과 golden을 재실행했다.
- 신규 시험은 별도 Node 프로세스마다 node:module의 registerHooks로 다음 치환을 하나씩 메모리에 적용했다. 원문·훅 실행을 확인했고 모두 종료 1이었다.

| 변조 | 실패 시험 수 |
|---|---:|
| 회복 상한을 시작 HP로 교체 | 2 |
| 해제 순서 역전 | 1 |
| 재추첨 풀에서 기존 후보를 제외하지 않음 | 2 |
| 보상 사용 표시를 false로 유지 | 1 |
| 손패 교체 시 전력 1 차감 | 6 |
| 버린 수보다 한 장 적게 뽑음 | 5 |
| 손패 사용 표시를 false로 유지 | 7 |

## 4. 판정

조건부 통과

## 5. 발견사항

### F-1. 수량 없는 효과와 표시·카탈로그의 호환성

- **심각도** 높음. 통합 타입검사 차단.
- **근거** src/ui/model.ts 139·195·201, tests/content/catalog.test.ts 43·44·223(두 곳)·225·233, tests/ui/view.test.ts 933·934. tests/content/run.test.ts의 수량 합산은 attack·barrier로 좁혀진다.
- **재현절차** 전체 tsc를 실행한다. brief와 describe에 아래 세 효과를 각각 넣고 카탈로그의 수치·본문 대조와 조사 시험을 실행한다.
- **기대/실제** 회복은 회복량을, 해제는 수량 없이 제거 대상을 표시해야 한다. 기존 방벽 기본 분기로 두 종류가 들어가며 cleanse.amount 접근에서 TS2339가 발생한다. Claude 소유 파일은 수정하지 않았다.

Claude용 기본 카드 선언 조각이다. id와 강화 후 전체 upgraded 배열은 콘텐츠에서 정한다.

```ts
{ cost: 1, target: "self", effects: [{ kind: "heal", target: "self", amount: 3 }] }
{ cost: 2, target: "self", effects: [{ kind: "heal", target: "self", amount: 6 }] }
{ cost: 3, target: "self", effects: [{ kind: "cleanse", target: "self" }] }
```

### F-2. 해시와 구버전 저장 호환성

- **심각도** 중간. 의도된 버전 경계다.
- **근거** engineVersion을 m0-2b-v2에서 m0-2b-v3으로 올렸다. handRefreshUsed는 전투 해시, rewardRerollUsed는 런 해시에 false부터 들어간다. RNG 알고리즘·파생은 그대로여서 rngVersion=mulberry32-fnv32-v2를 유지했다. schemaVersion=1이며 commands로 복원한다. save.ts와 저장 payload 필드, 콘텐츠 버전은 변경하지 않았다.
- **재현절차** §3의 재생과 tests/core/campaign.test.ts의 구판 거부·백업·신판 왕복을 실행한다. primitives 시험에서 손패 교체 직후와 재추첨 전후의 snapshot과 record를 재로드해 비교한다.
- **기대/실제** golden 3개, 총 12개 레코드에서 첫 차이는 모두 1턴 해시다. 턴 해시 18개와 최종 해시 12개 및 엔진 버전만 변경했다. 기존 명령·trace 전체·stream은 동일하다. battle 최종 0fb828417a81ff9a → bf6537d2b605e26c, campaign 최종 ca8ef8de8e2c5aa9 → c41f44eda2211237이다. 동결 save-v1.json과 save-map-pre-anytime.json은 작업 전후 SHA-256이 같다. 구 엔진 저장은 version_mismatch로 비파괴 거부하며 새 저장 시 원문을 백업한다. 이전 엔진의 이어하기는 지원하지 않는다.

| golden | 갱신 전 SHA-256 | 갱신 및 변조 복원 후 SHA-256 |
|---|---|---|
| battle | 4d0894ade1b645f7a50f5d692dba3e16bd7f8b18985f405649164ffb222ccb12 | 712596a9adb22049795f17cd7573c0eeca49bf2315459f309ebcd7c8a21f982c |
| campaign | 3c724819bcbb56ca853ff1d139125a5369f2fa763736eee51fc311230aba3857 | 78a96ff9858d552423635f0ce18bfad87f9e3bbfa0cce810ce5fd227bdf12020 |
| interactions | 01e0c282ab709fa7d9f80d9bece749f4a51ed869867cd1627a546bbbf983eaf7 | d42a83f10520a74ac1a18c95292d5c15c8d8a3101c920e5d76a1de7dfddba428 |

### F-3. 명령 노출과 사용권

- **심각도** 낮음. UI 연동 시 주의점이다.
- **근거** map.ts의 Snapshot과 combat.ts의 draw·hand:refresh, engine.ts의 validate. 두 명령 모두 고유 id를 넣어 dispatch한다.
- **재현절차** 전투에서 전력 2를 쓴 뒤 3장을 교체한다. 보상에서는 7종 중 3개를 뽑고 다시 뽑는다. 로그에서 재추첨 한 건을 빼고 재생한 뒤 같은 명령을 넣는다.
- **기대/실제** 전력 1과 소멸 카드를 유지한다. draw 1장 뒤 기존 버림 1장과 새 버림 3장을 한 번 섞어 2장 더 뽑는다. 보상은 4종에서 3종을 추출해 누적 draws=6이다. undo 후 재실행 record가 동일하고 다음 전투에서 손패 사용권만 초기화된다.
- `{type:"hand_refresh", id}`는 snapshot.screen이 battle이고 snapshot.battle.phase가 player_action이며 snapshot.battle.handRefreshUsed가 false일 때 쓴다. 전투당 1회에 동의한다. 무료 반복 교체가 덱 순환과 드로우 카드 가치를 바꾸기 때문이다. 빈 손패도 0장을 교환하고 사용권을 쓰므로 UI는 snapshot.battle.zones.hand.length가 0이면 버튼 비활성화를 권한다.
- `{type:"reward_reroll", id}`는 snapshot.screen이 reward이고 snapshot.rewardRerollUsed가 false일 때 쓴다. snapshot.options 제외 후 rewardCount 미만이면 거절한다. 성공 시 같은 화면에서 options를 다시 읽는다. D-10에 따라 구역 안에서 명령을 취소하면 RNG와 사용권이 함께 돌아온다.

## 6. 필수 수정

Claude는 교차검토 후 F-1의 표시·조사·수량 검사에 cleanse 분기를 추가하고 heal을 표시해야 한다. 카탈로그의 KIND 및 설명 대조는 두 종류 모두 검사하고 수량 검사만 해제에서 제외한다. 승인된 21종 반영 시 §7과 수량 시험, contentVersion을 함께 갱신하고 전체 타입검사와 시험을 다시 실행한다. Codex 소유 변경은 교차검토 후 §4.1 3단계에서 재검토한다.

## 7. 미해결 결정

없음. 전투당 1회에 이견이 없다. 실제 밸런스는 플레이테스트에서 확인한다.

## 8. 후속 재검토 결과

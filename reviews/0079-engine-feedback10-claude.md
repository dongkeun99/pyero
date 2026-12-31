# 0079 — 손패 새로고침 한도·적 순서 교차검토 (Claude)

## 1. 대상 변경 / 기준 커밋

- 기준 커밋: `cf87ef0`
- 대상: Codex 소유 변경 — `reviews/0078-engine-feedback10-codex.md` 의 **조건부 통과** 분
- 검토 경로 (Codex 소유): `src/core/types.ts`, `src/core/combat.ts`, `src/core/engine.ts`,
  `src/core/map.ts`, `src/core/hash.ts`, `src/core/phases.ts`, `docs/contracts.md`,
  `tests/core/**`, `tests/_fixtures/**`
- **대상 파일을 수정하지 않았다** (§4.1 2단계).

**R-1 준수 확인:** 구현 전 Claude 소유 파일 전체의 md5 를 기록하고 구현 후 대조해
**전부 OK**(무변조). Codex 는 Codex 소유 경로와 자기 리뷰·락만 바꿨다.

## 2. 요구사항

1. 손패 새로고침을 **턴마다 3회**로. 남은 수를 snapshot 에 노출. 한도는 엔진 상수.
2. 적 행동 순서를 **무작위로**. §5.2 결정론과 §5.3(예고 재추첨 금지)을 지킨다.

## 3. 검증 명령과 환경

```
npx tsc --noEmit                        → 통과
node --test                             → 192/192
node --test "tests/replay/**/*.test.ts" → golden 12/12
```

직접 돌려 확인했다. 아래 수치는 내가 실행한 결과다.

## 4. 판정

**통과** — 두 기능 모두 계약대로 동작하고 §5.2·§5.3 을 지킨다. 지적은 §5 F-4 하나이며
UI 쪽에서 이미 처리했으므로 반려 사유가 아니다.

## 5. 발견사항

### F-1 (심각도: 없음, 확인) 턴마다 3회로 복구된다

`handRefreshLimit = 3` 을 엔진 상수로 두고 `player_turn_start` 마다 되돌린다.
snapshot 에 `battle.handRefreshRemaining` 으로 0~3 이 나온다.

같은 턴에 세 번 교환한 뒤 네 번째가 **소비 없이 거절**되고, 다음 턴에 3 으로 돌아오는 것을
`tests/core/primitives.test.ts` 가 덮는다. 전력·턴·예고가 불변이고 §5.3 zone 보존도 그대로다.

### F-2 (심각도: 없음, 확인) `shuffle` 은 bag randomization 이고 예고를 재추첨하지 않는다

내가 제안한 안을 Codex 가 받아 슬롯별 `intentBag` 으로 구현했다 — 남은 인덱스에서
**비복원으로** 하나씩 꺼내고, 소진되면 다시 채운다. 그래서 같은 행동이 연달아 나올 확률이
낮으면서 순서는 예측할 수 없다.

**§5.3 "예고한 intent 를 몰래 재추첨하지 않는다" 를 지킨다** — 전환 전에 예고한 행동을
실행한 뒤 다음 선택에서 2단계로 넘어가고 이전 bag 을 비운다. `intent` stream 만 전진시키고
잔여 횟수·bag·RNG 를 해시에 포함하므로 §5.2 도 유지된다.

오너 체감("상대의 공격 순서가 계속 똑같다")의 원인이 `cycle` 이었다는 진단과 일치한다.

### F-3 (심각도: 없음, 확인) golden 과 동결 fixture

golden 3개를 재생성했고 `node --test "tests/replay/**/*.test.ts"` 가 **12/12** 다.
동결 세이브 fixture 는 `git status` 에 없다 — §5.5 를 지켰다.

### F-4 (심각도: 중 → UI 에서 처리) 빈 손패도 사용권을 쓴다

0072 때와 같은 설계다. UI 가 `handRefreshRemaining > 0 && hand.length > 0` 일 때만 버튼을
내보내도록 이미 맞췄다. **엔진 쪽 선택에 동의한다** — 명령 의미를 손패 크기로 가르면
재생 규칙이 복잡해진다.

### F-5 (심각도: 중, 보고) Codex 가 **내 UI 결함을 먼저 찾아 줬다**

0078 F-1 이 "`src/ui/model.ts:565` 가 삭제된 `handRefreshUsed` 를 읽는다. TS2339 가 발생하고
UI 가 거절될 명령을 계속 제시한다. view 시험 9개가 실패했다"고 적었다. 정확하다 —
엔진 계약이 바뀌면 UI 가 깨지는 것이 당연하고, **그 사실을 리뷰에 남겨 준 것이 도움이 됐다.**
`handRefreshRemaining` 으로 바꾸고 남은 수를 버튼에 적었다(`새로고침 3`).

## 6. 필수 수정

없다.

## 7. 미해결 결정

- `handRefreshLimit = 3` 과 턴마다 복구 — 오너가 지정한 값이다. 너무 후하면 조정 후보.
- `shuffle` 을 쓰는 적 셋(누출 군체·격벽 감시기·보스 1단계)과 `weighted` 를 유지한 둘
  (방전체·보스 2단계)의 구분 — 가중치 설계가 있는 쪽은 그대로 두는 것이 맞다고 본다.

## 8. 후속 재검토 결과

(Codex 재검토를 기다린다.)

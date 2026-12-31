import type { Effect, Enemy, Status } from "../../core/types.ts";

// 적 행동은 self 와 player 만 대상으로 하며 draw 를 쓰지 않는다 (docs/contracts.md Effect와 대상).
//
// **순서는 `shuffle` 이다** (오너 10차 판정: "상대의 공격 순서가 계속 똑같은 느낌").
// `cycle` 은 선언한 차례를 그대로 반복해 몇 판만 해도 외워진다. `shuffle` 은 행동을
// 한 바퀴마다 섞어 비복원으로 꺼내므로(bag) 순서를 예측할 수 없으면서도 같은 행동이
// 연달아 나오는 일이 드물다 — 예고를 보고 대비하는 재미는 그대로다.
const swing = (amount: number): Effect => ({ kind: "attack", target: "player", amount });
const guard = (amount: number): Effect => ({ kind: "barrier", target: "self", amount });
const afflict = (status: Status, amount: number): Effect =>
  ({ kind: "status", target: "player", status, amount });

export const enemies: Enemy[] = [
  // 누출 군체 — 죽을 때 자신에게 남은 누출만큼 폭발한다.
  // 플레이어가 누출을 쌓아 죽이면 그만큼 되돌아오는 거래가 생긴다 (REQ-41).
  {
    id: "seeper", hp: 40, death: "leak_burst",
    pattern: { mode: "shuffle", actions: [
      { id: "strike", effects: [swing(7)] },
      { id: "seep", effects: [afflict("leak", 2)] },
      { id: "lash", effects: [swing(5), afflict("vulnerable", 1)] },
    ] },
  },

  // 격벽 감시기 — 방벽을 두르고 약화로 플레이어 공격을 깎는다.
  //
  // **덧대기는 자기 방벽과 함께 누출을 민다.** 누출은 방벽을 무시하므로
  // (docs/contracts.md — "누출·과열은 세 보정과 방벽을 모두 무시한다")
  // 이 적을 상대로 방벽만 쌓아 버티는 것이 공짜가 아니게 된다.
  // 고치기 전에는 방전체가 죽고 나면 감시기 혼자 남아 턴당 피해 9 가
  // 플레이어의 턴당 방벽 생산 15 를 넘지 못해 **체력이 한 점도 깎이지 않았다** —
  // 승패가 이미 정해진 채 시계만 도는 구간이었다 (오너 7차 판정 "보스 전까지 긴장이 없다").
  {
    id: "warden", hp: 44,
    pattern: { mode: "shuffle", actions: [
      { id: "plate", effects: [guard(4), afflict("leak", 2)] },
      { id: "slam", effects: [swing(9)] },
      { id: "drain", effects: [swing(4), afflict("weak", 1)] },
    ] },
  },

  // 방전체 — 가중 선택. 과열을 밀어 넣어 임계를 앞당긴다.
  {
    id: "arcwisp", hp: 34,
    pattern: { mode: "weighted", actions: [
      { id: "spark", weight: 3, effects: [swing(5)] },
      { id: "overcharge", weight: 2, effects: [afflict("overheat", 2)] },
      { id: "jolt", weight: 1, effects: [swing(3), afflict("vulnerable", 1)] },
    ] },
  },

  // 노심 골조 (보스) — HP 50% 이하가 된 뒤 다음 intent 선택부터 2단계로 전환한다 (REQ-25e).
  //
  // 체력을 90 → 72 로 내렸다. 중간 구간 압박을 올리면 보스 진입 체력이 같이 내려가
  // **긴장이 분산되는 게 아니라 보스에 더 쌓인다.** 실측에서 패배의 88% 가 이미 보스였다.
  // 오너 7차 판정도 "보스 체력에 비해 내 체력이 적다"였다. 둘을 함께 움직여야
  // 앞 구간이 의미를 갖고 보스는 여전히 이길 수 있다.
  {
    id: "coreframe", hp: 72,
    pattern: { mode: "shuffle", actions: [
      { id: "press", effects: [swing(10)] },
      { id: "plating", effects: [guard(10)] },
      { id: "bleed", effects: [afflict("leak", 3)] },
    ] },
    second: { percent: 50, pattern: { mode: "weighted", actions: [
      { id: "scald", weight: 3, effects: [afflict("overheat", 3)] },
      { id: "crush", weight: 2, effects: [swing(12), afflict("vulnerable", 2)] },
      { id: "meltdown", weight: 1, effects: [swing(16)] },
    ] } },
  },
];

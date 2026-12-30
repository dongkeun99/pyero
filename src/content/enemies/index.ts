import type { Effect, Enemy, Status } from "../../core/types.ts";

// 적 행동은 self 와 player 만 대상으로 하며 draw 를 쓰지 않는다 (docs/contracts.md Effect와 대상).
const swing = (amount: number): Effect => ({ kind: "attack", target: "player", amount });
const guard = (amount: number): Effect => ({ kind: "barrier", target: "self", amount });
const afflict = (status: Status, amount: number): Effect =>
  ({ kind: "status", target: "player", status, amount });

export const enemies: Enemy[] = [
  // 누출 군체 — 죽을 때 자신에게 남은 누출만큼 폭발한다.
  // 플레이어가 누출을 쌓아 죽이면 그만큼 되돌아오는 거래가 생긴다 (REQ-41).
  {
    id: "seeper", hp: 40, death: "leak_burst",
    pattern: { mode: "cycle", actions: [
      { id: "strike", effects: [swing(7)] },
      { id: "seep", effects: [afflict("leak", 2)] },
      { id: "lash", effects: [swing(5), afflict("vulnerable", 1)] },
    ] },
  },

  // 격벽 감시기 — 방벽을 두르고 약화로 플레이어 공격을 깎는다.
  {
    id: "warden", hp: 48,
    pattern: { mode: "cycle", actions: [
      { id: "plate", effects: [guard(8)] },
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
  {
    id: "coreframe", hp: 90,
    pattern: { mode: "cycle", actions: [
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

import type { Battle, Command, Effect } from "../../src/core/types.ts";

export const attack = (amount: number, target: "chosen" | "player" | "all" | "self" = "chosen"): Effect =>
  ({ kind: "attack", amount, target });
export const battle: Battle = {
  contentVersion: "fixture-attack-v2",
  rules: { draw: 5, energy: 3, threshold: 6, cap: 99 },
  cards: [{ id: "pulse", cost: 2, target: "chosen", effects: [attack(6)], upgraded: [attack(9)] }],
  playerHp: 15, maxHp: 15,
  enemies: [{ id: "unit", hp: 17, pattern: { mode: "weighted", actions: [
    { id: "light", effects: [attack(3, "player")] },
    { id: "heavy", effects: [attack(5, "player")] },
  ] } }],
  placement: [{ id: "unitA", enemy: "unit" }],
  relics: [],
};
export const instance = (id: string) => ({ id, card: "pulse", upgraded: false });
export const start = {
  type: "run_start", id: "start", seed: 20261230, relics: [],
  deck: Array.from({ length: 10 }, (_, i) => instance("c" + String(i + 1).padStart(2, "0"))),
} satisfies Command;

export const victory: Command[] = [
  start,
  { type: "play_card", id: "p1", card: "c07", target: "unitA" },
  { type: "end_turn", id: "e1" },
  { type: "play_card", id: "p2", card: "c01", target: "unitA" },
  { type: "end_turn", id: "e2" },
  { type: "play_card", id: "p3", card: "c10", target: "unitA" },
];

import type { Battle, Command } from "../../src/core/engine.ts";

export const battle: Battle = {
  contentVersion: "fixture-attack-v1",
  card: { id: "pulse", cost: 2, damage: 6 },
  playerHp: 15,
  enemy: { hp: 17, attacks: [3, 5] },
  placement: ["unitA"],
};

export const start = {
  type: "run_start", id: "start", seed: 20261230, cardId: "pulse",
  deck: Array.from({ length: 10 }, (_, i) => "c" + String(i + 1).padStart(2, "0")),
} satisfies Command;

export const victory: Command[] = [
  start,
  { type: "play_card", id: "p1", card: "c07", target: "unitA" },
  { type: "end_turn", id: "e1" },
  { type: "play_card", id: "p2", card: "c01", target: "unitA" },
  { type: "end_turn", id: "e2" },
  { type: "play_card", id: "p3", card: "c08", target: "unitA" },
];

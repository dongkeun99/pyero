import type { Campaign } from "../../src/core/map.ts";
import { attack, battle } from "./battle.ts";

const placement = battle.placement;
export const campaign: Campaign = {
  ...battle, contentVersion: "run-test-v1",
  cards: ["pulse", "one", "two", "three"].map(id => ({
    ...battle.cards[0]!, id, exhaust: true, effects: [attack(20)], upgraded: [attack(30)],
  })),
  startingDeck: Array(10).fill("pulse"), maxHp: 31, healPercent: 30,
  startingRelic: "start", relicPool: ["first", "second"],
  relics: ["start", "first", "second"].map(id => ({ id, triggers: [] })),
  rewardCount: 3, rewardPool: ["one", "two", "three"],
  map: [{ node: "N1", placement }, { node: "N2", placement }, { node: "N3", choices: ["reward", "rest"] },
    { node: "N4", placement }, { node: "N5", choices: ["rest", "reward"] }, { node: "N6", placement }],
};

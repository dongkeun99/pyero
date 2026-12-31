import { engineVersion, initial, validate, validateBattle } from "../../src/core/engine.ts";
import { resolve } from "../../src/core/combat.ts";
import { rngVersion } from "../../src/core/rng.ts";
import type { Replay } from "../../src/core/replay.ts";
import type { Battle, Row } from "../../src/core/types.ts";
import { attack, battle, instance, start } from "./battle.ts";

export const cases = ["base", "V1", "V2", "V3", "V4", "V5", "V6", "V7", "barrier", "modifiers"] as const;
export type Case = typeof cases[number];

export function setup(key: Case) {
  const pair = key === "V6" || key === "V7";
  const config: Battle = {
    ...structuredClone(battle), contentVersion: "interaction-v1", playerHp: 30, maxHp: 30,
    enemies: [
      { ...battle.enemies[0]!, id: "colony", hp: key === "V4" ? 5 : 3, death: "leak_burst" },
      { ...battle.enemies[0]!, hp: 10 },
    ],
    placement: [{ id: "enemyA", enemy: "colony" }],
    relics: [
      { id: "circuit", triggers: [{ on: "death", effects: [{ kind: "draw", amount: 1 }] }] },
      { id: "core", triggers: [{ on: "player_turn_end",
        effects: [{ kind: "status", status: "overheat", amount: 1, target: "self" }] }] },
    ],
  };
  if (key !== "V2") config.placement.push({ id: "enemyB", enemy: pair ? "colony" : "unit" });
  validateBattle(config);
  const deck = (key === "V5" ? [] : ["c04", "c11", "c17"]).map(instance);
  const state = initial({ ...start, seed: 1, deck, relics: ["circuit", "core"] }, config);
  state.phase = "player_action";
  state.hp = key === "V1" ? 2 : key === "V7" ? 4 : 30;
  state.statuses.overheat = key === "V3" ? 8 : 5;
  if (key === "barrier") state.barrier = 5;
  if (key === "modifiers") {
    state.statuses.vulnerable = 2;
    state.enemies[0]!.statuses.power = 2;
    state.enemies[0]!.statuses.weak = 1;
  }
  for (const e of state.enemies) if (e.enemy === "colony") e.statuses.leak = 3;
  state.zones.hand = state.zones.draw.splice(0, 1);
  state.zones.discard = state.zones.draw.splice(0);
  return { state, config };
}

export function interaction(key: Case) {
  const { state, config } = setup(key);
  const command = validate({ type: "end_turn", id: "end" }, config, state)!;
  const trace: Row[] = [];
  const shuffled: (typeof state.zones)[] = [];
  const boundary = resolve(state, config, command, trace, {
    stopAtEnemyStart: true, shuffled, ...(key === "V7" ? { afterDraw: attack(1, "player") } : {}),
  })!;
  // §13 ends at the victory phase exit, before the full battle's victory notification.
  if (state.result === "victory" && trace.at(-1)?.event === "combat:end") trace.pop();
  const record: Replay = {
    engineVersion, rngVersion, contentVersion: config.contentVersion, commands: [command],
    streams: state.streams, trace, turns: [boundary], finalHash: boundary.hash,
  };
  return { state, record, shuffled };
}

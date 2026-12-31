import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { firstDifference, type Replay } from "../../src/core/replay.ts";
import { seedStreams } from "../../src/core/rng.ts";
import { cases, interaction, type Case } from "../_fixtures/interactions.ts";

const expected: Record<Case, Replay> = JSON.parse(readFileSync(
  new URL("../_fixtures/interactions.golden.json", import.meta.url), "utf8"));

const hp = { base: 21, V1: 0, V2: 21, V3: 18, V4: 24, V5: 21, V6: 18, V7: 0, barrier: 24, modifiers: 19 };
for (const key of cases) test("replay golden §13 " + key, () => {
  const { state, record, shuffled: snapshots } = interaction(key);
  const { trace } = record;
  const diff = firstDifference(expected[key], record);
  if (diff) throw new Error(diff + (key === "V7" ? " tail=" + JSON.stringify(trace.slice(-3)) : ""));
  assert.deepEqual(interaction(key).record, record);
  assert.equal(state.hp, hp[key]);
  assert.equal(state.result, !state.hp ? "defeat" : ["V2", "V6"].includes(key) ? "victory" : "continue");
  const shuffled = key !== "V1" && key !== "V4" && key !== "V5";
  const before = seedStreams(1);
  for (const name of ["combat", "intent", "map", "reward"] as const) assert.deepEqual(state.streams[name], before[name]);
  assert.equal(state.streams.shuffle.draws, shuffled ? 2 : 0);
  assert.equal(trace.filter(r => r.event === "zone:shuffle").length, Number(shuffled));
  assert.deepEqual(Object.values(state.zones).flat().sort(), key === "V5" ? [] : ["c04", "c11", "c17"]);
  assert.deepEqual(state.zones.hand, key === "V6" ? ["c11", "c17"] : shuffled ? ["c11"] : []);
  assert.deepEqual(snapshots, shuffled ? [
    { draw: ["c11", "c17", "c04"], hand: [], discard: [], resolving: [], exhaust: [] },
  ] : []);
  if (shuffled) assert.equal(state.zones.discard.length, 0);
  assert.equal("overheat" in state.statuses, !state.hp);
  assert.equal(trace.filter(r => r.event === "status:threshold").length, Number(!!state.hp));
  assert.equal(state.enemies[0]!.statuses.leak, key === "V4" ? 2 : 3);
  assert.equal(state.enemies[0]!.hp, key === "V4" ? 2 : 0);
  if (key === "barrier" || key === "modifiers") {
    assert.equal(state.barrier, key === "barrier" ? 2 : 0);
    assert.equal(state.statuses.vulnerable, key === "barrier" ? undefined : 1);
    assert.deepEqual(trace.filter(r => r["target"] === "player" && r.event === "damage:dealt")
      .map(r => [r["damage"], r["absorbed"], r["after"]]), key === "barrier"
        ? [[3, 3, 30], [6, 0, 24]] : [[5, 0, 25], [6, 0, 19]]);
  }
  if (key === "V7") {
    assert.equal(trace.at(-3)?.["cause"], "enemyB:leak_burst");
    assert.deepEqual(trace.filter(r => r.event === "effect:resolve").map(r => r["source"]),
      ["enemyA", "relic:circuit", "enemyB"]);
    assert.equal(trace.at(-2)?.["effects"], '["enemyB:relic:circuit:draw","probe:attack"]');
    assert.ok(!trace.some(r => r["owner"] === "relic:core"));
  }
});

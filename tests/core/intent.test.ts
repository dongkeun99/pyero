import assert from "node:assert/strict";
import { test } from "node:test";
import { createEngine } from "../../src/core/engine.ts";
import { stateHash } from "../../src/core/hash.ts";
import { replay } from "../../src/core/replay.ts";
import { next, seedStreams } from "../../src/core/rng.ts";
import { attack, battle, start } from "../_fixtures/battle.ts";

function shuffledBattle() {
  const b = structuredClone(battle);
  b.maxHp = b.playerHp = 100;
  b.enemies[0]!.pattern = { mode: "shuffle", actions: [1, 2, 3].map(n =>
    ({ id: String(n), effects: [attack(n, "player")] })) };
  return b;
}

test("shuffle validates unique unweighted actions in both stages", () => {
  for (const second of [false, true]) {
    const b = shuffledBattle();
    const foe = b.enemies[0]!;
    const pattern = structuredClone(foe.pattern);
    if (second) foe.second = { percent: 75, pattern };
    else foe.pattern = pattern;
    const first = pattern.actions[0]!;
    for (const invalid of [[], [first, first], [{ ...first, weight: 2 }], [{ ...first, effects: [] }]]) {
      pattern.actions = invalid;
      assert.throws(() => createEngine(b), RangeError);
    }
  }
});

test("shuffle draws once per preview, executes it and refills only after every action", () => {
  const b = shuffledBattle();
  for (const [seed, sequence] of [[1, "123132123"], [2, "312123231"]] as const) {
    const engine = createEngine(b);
    assert.ok(engine.dispatch({ ...start, seed, deck: [] }));
    const expected = seedStreams(seed);
    for (const [i, id] of [...sequence].entries()) {
      const s = engine.snapshot()!;
      const foe = s.enemies[0]!;
      next(expected.intent);
      assert.deepEqual(s.streams, expected);
      assert.equal(foe.intent.id, id);
      assert.equal(foe.intentBag.length, 2 - i % 3);
      const hash = stateHash(s);
      foe.intentBag.push(0);
      assert.notEqual(stateHash(s), hash);
      foe.intentBag.pop();
      next(s.streams.intent);
      assert.notEqual(stateHash(s), hash);
      assert.ok(engine.dispatch({ type: "end_turn", id: "end" + i }));
      assert.equal(engine.snapshot()!.hp, s.hp - Number(id));
    }
    const record = engine.record();
    assert.deepEqual(replay(b, record.commands), record);
  }
});

test("same definition has separate bags and extra hand shuffles leave previews unchanged", () => {
  const b = shuffledBattle();
  b.placement.push({ id: "unitB", enemy: "unit" });
  const a = createEngine(b), other = createEngine(b);
  for (const engine of [a, other]) assert.ok(engine.dispatch(start));
  const ids: string[][] = [[], []];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) assert.ok(a.dispatch({ type: "hand_refresh", id: i + "-" + j }));
    const s = a.snapshot()!, control = other.snapshot()!;
    assert.ok(s.streams.shuffle.draws > control.streams.shuffle.draws);
    assert.deepEqual(s.enemies, control.enemies);
    assert.deepEqual(s.streams.intent, control.streams.intent);
    assert.equal(s.streams.intent.draws, 2 * (i + 1));
    s.enemies.forEach((e, slot) => ids[slot]!.push(e.intent.id));
    for (const engine of [a, other]) assert.ok(engine.dispatch({ type: "end_turn", id: "end" + i }));
  }
  for (const actions of ids) assert.deepEqual(actions.sort(), ["1", "2", "3"]);
});

test("second stage discards the unfinished bag only after the advertised hit", () => {
  const b = shuffledBattle();
  b.enemies[0]!.second = { percent: 75, pattern: { mode: "shuffle", actions: [
    { id: "new", effects: [attack(9, "player")] },
  ] } };
  const engine = createEngine(b);
  assert.ok(engine.dispatch({ ...start, seed: 1 }));
  const card = engine.snapshot()!.zones.hand[0]!;
  assert.ok(engine.dispatch({ type: "play_card", card, id: "hit", target: "unitA" }));
  const before = engine.snapshot()!;
  assert.equal(before.enemies[0]!.intent.id, "1");
  assert.equal(before.enemies[0]!.intentBag.length, 2);
  assert.ok(engine.dispatch({ type: "end_turn", id: "end" }));
  const after = engine.snapshot()!;
  assert.equal(after.hp, 99);
  assert.equal(after.enemies[0]!.intent.id, "new");
  assert.deepEqual(after.enemies[0]!.intentBag, []);
  assert.ok(engine.dispatch({ type: "end_turn", id: "end2" }));
  assert.equal(engine.snapshot()!.hp, 90);
});

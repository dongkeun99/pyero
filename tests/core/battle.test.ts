import assert from "node:assert/strict";
import { test } from "node:test";
import { createEngine } from "../../src/core/engine.ts";
import { EffectQueue, maxEffects, maxPending } from "../../src/core/effect-queue.ts";
import { canonical, stateHash } from "../../src/core/hash.ts";
import { firstDifference, replay } from "../../src/core/replay.ts";
import { next, seedStreams, shuffle } from "../../src/core/rng.ts";
import { attack as strike, instance, battle, start, victory } from "../_fixtures/battle.ts";

test("REQ-26b: extra shuffles preserve the combat sequence", () => {
  const a = seedStreams(0);
  const b = seedStreams(0);
  for (let i = 0; i < 100; i++) {
    shuffle(start.deck.map(c => c.id), a);
    assert.equal(next(a.intent), next(b.intent));
    assert.equal(next(a.combat), next(b.combat));
  }
  assert.equal(a.shuffle.draws, 900);
  assert.equal(b.shuffle.draws, 0);
  assert.deepEqual(a.map, b.map);
  assert.deepEqual(a.reward, b.reward);
  const short = replay(battle, [{ ...start, deck: ["a", "b"].map(instance) }, victory[2]!, victory[4]!]);
  const full = replay(battle, victory);
  assert.notEqual(short.streams.shuffle.draws, full.streams.shuffle.draws);
  assert.deepEqual(short.streams.intent, full.streams.intent);
});

test("BattleState keys must match the stateHash projection in hash.ts", () => {
  const engine = createEngine(battle);
  assert.ok(engine.dispatch(start));
  assert.deepEqual(Object.keys(engine.snapshot()!).sort(), [
    "barrier", "deck", "enemies", "energy", "handRefreshRemaining", "hp", "phase", "relics", "result", "statuses", "streams", "turn", "zones",
  ]);
});

test("canonical keys, ordered arrays, gameplay fields only", () => {
  assert.equal(canonical({ b: { y: 1, x: 2 }, a: 3 }), '{"a":3,"b":{"x":2,"y":1}}');
  assert.throws(() => canonical(NaN));
  const engine = createEngine(battle);
  engine.dispatch(start);
  const state = engine.snapshot()!;
  const decorated = { ...state, timestamp: 42, ui: { focus: true },
    enemies: state.enemies.map(e => ({ ...e, animation: 99 })) };
  assert.equal(stateHash(state), stateHash(decorated));
  const hash = stateHash(state);
  state.zones.hand.reverse();
  assert.notEqual(hash, stateHash(state));
  state.zones.hand.reverse();
  next(state.streams.reward);
  assert.notEqual(hash, stateHash(state));
  assert.equal(engine.record().finalHash, hash);
});

test("accepted commands only: busy, duplicate, invalid target, hand, energy and terminal guards", () => {
  const engine = createEngine(battle);
  assert.equal(engine.dispatch({ ...start, deck: ["a", "a"].map(instance) }), false);
  assert.equal(engine.dispatch({ ...start, seed: -1 }), false);
  assert.equal(engine.dispatch(start), true);
  const first = { type: "play_card", id: "p1", card: "c07", target: "unitA" } as const;
  const before = engine.record();
  assert.equal(engine.dispatch({ ...first, target: "bad" }), false);
  assert.equal(engine.dispatch({ ...first, card: "c01" }), false);
  assert.equal(engine.dispatch({ ...first, id: "start" }), false);
  assert.deepEqual(engine.record(), before);
  const click = { ...first, timestamp: 42, get target() {
    assert.equal(engine.dispatch(victory[2]!), false);
    return "unitA";
  } };
  assert.ok(engine.dispatch(click));
  const after = engine.record();
  assert.deepEqual(after.commands, victory.slice(0, 2));
  const state = engine.snapshot()!;
  assert.equal(state.energy, 1);
  assert.equal(engine.dispatch({ ...first, card: "c04", id: "other" }), false);
  assert.deepEqual(engine.snapshot(), state);
  assert.deepEqual(engine.record(), after);
  for (const command of victory.slice(2)) assert.ok(engine.dispatch(command));
  const won = engine.record();
  assert.equal(engine.dispatch({ type: "end_turn", id: "late" }), false);
  assert.deepEqual(engine.record(), won);
  assert.deepEqual(replay(battle, won.commands), won);
});

test("three attacks win immediately, displayed intents execute, zones conserve IDs", () => {
  const engine = createEngine(battle);
  for (const command of victory) {
    assert.ok(engine.dispatch(command));
    const s = engine.snapshot()!;
    assert.deepEqual(Object.values(s.zones).flat().sort(), start.deck.map(c => c.id));
    assert.equal(s.zones.resolving.length, 0);
    if (command.type !== "play_card") {
      assert.equal(s.energy, 3);
      assert.equal(s.zones.hand.length, 5);
    }
  }
  const state = engine.snapshot()!;
  assert.equal(state.hp, 7);
  assert.equal(state.enemies[0]!.hp, 0);
  assert.equal(state.result, "victory");
  const { trace } = engine.record();
  assert.deepEqual(trace.filter(r => r.event === "intent:set").map(r => r["intent"]), ["light", "heavy", "light"]);
  assert.deepEqual(trace.filter(r => r["target"] === "player").map(r => r["damage"]), [3, 5]);
  assert.equal(trace.at(-1)?.event, "combat:end");
});

test("placement order, defeat interrupts enemy actions and next selection", () => {
  const config = { ...battle, playerHp: 1, placement: ["z", "a"].map(id => ({ id, enemy: "unit" })) };
  const { trace, streams } = replay(config, [start, victory[2]!]);
  assert.deepEqual(trace.filter(r => r.event === "intent:set").map(r => r["actor"]), ["z", "a"]);
  assert.deepEqual(trace.filter(r => r.event === "damage:dealt").map(r => r["source"]), ["z"]);
  assert.equal(streams.intent.draws, 2);
  assert.deepEqual(trace.slice(-3).map(r => r.event), ["death:confirmed", "queue:discarded", "combat:end"]);
  assert.equal(trace.at(-1)?.["result"], "defeat");
});

test("zero cost, dead enemy cannot act or be selected again", () => {
  const engine = createEngine({ ...battle, placement: ["z", "a"].map(id => ({ id, enemy: "unit" })), cards: [{ ...battle.cards[0]!, cost: 0, effects: [strike(20)] }] });
  engine.dispatch(start);
  const attack = { type: "play_card", id: "kill", card: "c07", target: "z" } as const;
  assert.ok(engine.dispatch(attack));
  assert.equal(engine.snapshot()?.energy, 3);
  assert.equal(engine.dispatch({ ...attack, id: "again", card: "c04" }), false);
  engine.dispatch(victory[2]!);
  assert.deepEqual(engine.record().trace.filter(r => r["target"] === "player").map(r => r["source"]), ["a"]);
  assert.throws(() => createEngine({ ...battle, cards: [{ ...battle.cards[0]!, cost: -1 }] }));
});

test("draw remaining cards before one refill, empty piles consume nothing", () => {
  const partial = replay(battle, [{ ...start, deck: start.deck.slice(0, 6) }, victory[2]!]);
  const draw = partial.trace.filter(r => r.turn === 2 && r.event.startsWith("zone:"));
  assert.deepEqual(draw.map(r => r.event), ["zone:move", "zone:shuffle", ...Array(4).fill("zone:move")]);
  assert.equal(draw[1]?.["count"], 5);
  const empty = replay(battle, [{ ...start, deck: [] }, victory[2]!]);
  assert.equal(empty.streams.shuffle.draws, 0);
  assert.equal(empty.trace.filter(r => r.turn === 2 && r.event.startsWith("zone:")).length, 0);
});

test("FIFO children, explicit step and pending limits across drains", () => {
  const queue = new EffectQueue();
  const order: number[] = [];
  queue.enqueue(() => {
    queue.enqueue(() => order.push(3));
    order.push(1);
  });
  queue.enqueue(() => order.push(2));
  queue.drain();
  assert.deepEqual(order, [1, 2, 3]);
  let count = 0;
  function loop() {
    count++;
    queue.enqueue(loop);
  }
  queue.enqueue(loop);
  assert.throws(() => queue.drain(), /effect loop: step budget/);
  assert.equal(count, maxEffects - 3);
  const wide = new EffectQueue();
  for (let i = 0; i < maxPending; i++) wide.enqueue(() => {});
  assert.throws(() => wide.enqueue(loop), /effect loop: pending limit/);
  wide.discard();
  assert.equal(wide.pending, 0);
});

test("first trace difference, either record end, state checkpoints and versions", () => {
  const actual = replay(battle, victory);
  assert.throws(() => replay(battle, [{ ...start, deck: ["x"].map(instance) }, victory[1]!], actual),
    /명령 거부 commands\[1\] turn=1 trace\[2\]/);
  const expected = structuredClone(actual);
  expected.trace[54]!["damage"] = 7;
  expected.trace.pop();
  assert.match(firstDifference(expected, actual)!, /turn=2 trace\[54\]/);
  expected.trace[54]!["damage"] = 6;
  assert.match(firstDifference(expected, actual)!, /turn=3 trace\[98\] 기대 레코드 끝/);
  assert.match(firstDifference(actual, expected)!, /실제 레코드 끝/);
  expected.trace = actual.trace;
  expected.finalHash = "changed";
  assert.match(firstDifference(expected, actual)!, /상태 단독 불일치.*최종 해시만.*3턴 일치/);
  expected.turns[1]!.hash = "changed";
  assert.match(firstDifference(expected, actual)!, /turn=2.*2턴 불일치/);
  for (const key of ["engineVersion", "rngVersion", "contentVersion"] as const) {
    assert.equal(firstDifference({ ...actual, [key]: "other" }, actual), key + " 불일치");
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "../../src/core/combat.ts";
import { createEngine } from "../../src/core/engine.ts";
import { stateHash } from "../../src/core/hash.ts";
import type { Effect, Row } from "../../src/core/types.ts";
import { attack, battle, start } from "../_fixtures/battle.ts";
import { setup } from "../_fixtures/interactions.ts";

const end = { type: "end_turn", id: "e" } as const;
const play = { type: "play_card", card: "c04", target: "enemyA", id: "p" } as const;
test("immediate cap, single floor, power stacking and zero normalization", () => {
  const { state: s, config: b } = setup("base");
  const hash = stateHash(s);
  s.statuses.weak = 0;
  assert.equal(stateHash(s), hash);
  s.deck[0]!.upgraded = true;
  assert.notEqual(stateHash(s), hash);
  s.enemies[0]!.barrier = 1;
  b.cards[0]!.upgraded = [
    { kind: "status", target: "self", status: "weak", amount: 2 },
    { kind: "status", target: "self", status: "power", amount: 1 },
    { kind: "status", target: "chosen", status: "vulnerable", amount: 200 }, attack(1),
    { kind: "status", target: "self", status: "power", amount: 2 },
  ];
  s.energy = 2;
  resolve(s, b, play, []);
  assert.equal(s.enemies[0]!.hp, 2);
  assert.equal(s.enemies[0]!.statuses.vulnerable, 99);
  assert.equal(s.statuses.power, 3);
});

test("tick both sides only once, owner decay, barriers and fixed boss transition", () => {
  const { state: s, config: b } = setup("V4");
  s.statuses = { leak: 2, weak: 1, vulnerable: 2 };
  s.barrier = 100;
  const a = s.enemies[0]!;
  a.barrier = 12;
  a.statuses.weak = 2;
  a.intent = { id: "old", effects: [attack(4, "player"), { kind: "status", target: "self", status: "weak", amount: 1 }] };
  b.enemies[0]!.second = { percent: 50, pattern: { mode: "cycle", actions: [
    { id: "first", effects: [attack(7, "player")] }, { id: "next", effects: [attack(8, "player")] },
  ] } };
  b.rules.energy = 7;
  b.rules.draw = 1;
  const rows: Row[] = [];
  resolve(s, b, end, rows);
  assert.equal(s.hp, 28);
  assert.deepEqual(s.statuses, { leak: 1, vulnerable: 1, overheat: 1 });
  assert.deepEqual(a.statuses, { leak: 2, weak: 2 });
  assert.equal(a.intent.id, "first");
  assert.equal(s.streams.combat.draws, 2);
  assert.equal(s.energy, 7);
  assert.equal(s.zones.hand.length, 1);
  assert.equal(s.barrier, 92);
  assert.equal(a.barrier, 12);
  assert.deepEqual(rows.filter(x => x.event === "damage:dealt").map(x => [x["damage"], x["absorbed"]]),
    [[2, 0], [3, 0], [4, 4], [4, 4]]);
});

function barrierBattle(damage = 0) {
  const config = structuredClone(battle);
  config.cards[0]!.effects = [{ kind: "barrier", target: "self", amount: 5 }];
  config.enemies[0]!.pattern = { mode: "cycle", actions: [{
    id: "brace", effects: [{ kind: "barrier", target: "self", amount: 3 }, attack(damage, "player")],
  }] };
  const game = createEngine(config);
  assert.ok(game.dispatch(start));
  return (turn: number) => {
    const card = game.snapshot()!.zones.hand[0]!;
    assert.ok(game.dispatch({ type: "play_card", id: "p" + turn, card, target: "unitA" }));
    assert.ok(game.dispatch({ type: "end_turn", id: "e" + turn }));
    return game.snapshot()!;
  };
}

test("player barrier survives the next player turn start", () => {
  const nextTurn = barrierBattle();
  assert.equal(nextTurn(1).barrier, 5);
});

test("enemy barrier survives its next turn and stacks", () => {
  const nextTurn = barrierBattle();
  assert.equal(nextTurn(1).enemies[0]!.barrier, 3);
  assert.equal(nextTurn(2).enemies[0]!.barrier, 6);
});

test("attack consumes only absorbed barrier and excess reaches HP", () => {
  const partial = barrierBattle(3)(1);
  assert.equal(partial.barrier, 2);
  assert.equal(partial.hp, battle.playerHp);
  const excess = barrierBattle(7)(1);
  assert.equal(excess.barrier, 0);
  assert.equal(excess.hp, battle.playerHp - 2);
});

test("player barrier accumulates across three turns", () => {
  const nextTurn = barrierBattle();
  assert.deepEqual([1, 2, 3].map(turn => nextTurn(turn).barrier), [5, 10, 15]);
});

test("dead source and target cancel, all resolves live slots, intent death skips next roll", () => {
  const { state: s, config: b } = setup("base");
  s.energy = 3;
  s.statuses = {};
  s.relics = [];
  b.cards[0]!.effects = [attack(3), attack(3), attack(1, "all")];
  s.enemies[1]!.intent = { id: "self", effects: [attack(20, "self"), attack(50, "player")] };
  const rows: Row[] = [];
  resolve(s, b, play, rows);
  assert.equal(s.enemies[1]!.hp, 9);
  assert.equal(s.hp, 27);
  resolve(s, b, end, rows);
  assert.equal(s.hp, 27);
  assert.equal(s.result, "victory");
  assert.equal(s.streams.combat.draws, 0);
  assert.deepEqual(rows.filter(x => x.event === "effect:cancel").map(x => x["reason"]), ["dead_target", "dead_source"]);
});

test("lethal heat overrides last kill, lethal leak interrupts ticks", () => {
  for (const leak of [0, 9]) {
    const { state: s, config: b } = setup("V2");
    s.hp = 9;
    if (leak) s.statuses.leak = leak;
    resolve(s, b, end, []);
    assert.equal(s.result, "defeat");
    assert.equal(s.enemies[0]!.hp, leak ? 3 : 0);
  }
});

test("draw excludes resolving, exhaust, barrier addition, retained hand and relic order", () => {
  const { state: s, config: b } = setup("base");
  s.energy = 3;
  s.zones.draw.push(s.zones.discard.shift()!);
  const barrier: Effect = { kind: "barrier", target: "self", amount: 100 };
  b.cards[0]!.effects = [barrier, barrier, { kind: "draw", amount: 3 }];
  b.cards[0]!.exhaust = true;
  resolve(s, b, play, []);
  assert.deepEqual(s.zones.hand, ["c11", "c17"]);
  assert.deepEqual(s.zones.exhaust, ["c04"]);
  assert.equal(s.barrier, 200);
  b.relics.push({ id: "extra", triggers: [{ on: "death", effects: [barrier] }] });
  s.relics.unshift("extra");
  const rows: Row[] = [];
  b.rules.draw = 1;
  resolve(s, b, end, rows);
  assert.equal(s.zones.hand.length, 2);
  assert.deepEqual(rows.filter(r => r.event === "trigger:enqueue").map(r => r["owner"]),
    ["enemyA", "relic:extra", "relic:circuit", "relic:core"]);
});

test("queue limits abort the whole dispatch without committing", () => {
  const config = structuredClone(battle);
  config.cards[0]!.effects = Array(65).fill(attack(1));
  const engine = createEngine(config);
  engine.dispatch(start);
  const before = engine.record();
  assert.throws(() => engine.dispatch({ ...play, target: "unitA" }), /pending limit/);
  assert.deepEqual(engine.record(), before);
});

test("burst ignores vulnerable expired after enqueue", () => {
  const { state, config } = setup("base");
  state.statuses.vulnerable = 1;
  resolve(state, config, end, [], { stopAtEnemyStart: true });
  assert.equal(state.statuses.vulnerable, undefined);
  assert.equal(state.hp, 21);
});

test("second queued burst sees vulnerable applied by the first death relic", () => {
  const { state, config } = setup("V6");
  config.relics[0]!.triggers[0]!.effects.push({
    kind: "status", status: "vulnerable", target: "self", amount: 1,
  });
  const rows: Row[] = [];
  resolve(state, config, end, rows, { stopAtEnemyStart: true });
  assert.deepEqual(rows.filter(r => r.event === "damage:dealt" && r["target"] === "player")
    .map(r => r["damage"]), [3, 4, 6]);
});

test("burst reads dead source power and weak, heat bypasses still active vulnerable", () => {
  const { state: s, config: b } = setup("barrier");
  s.statuses.vulnerable = 2;
  s.enemies[0]!.statuses = { power: 3, weak: 2, leak: 3 };
  const rows: Row[] = [];
  resolve(s, b, end, rows, { stopAtEnemyStart: true });
  assert.equal(s.statuses.vulnerable, 1);
  assert.deepEqual(rows.filter(r => r.event === "damage:dealt").map(r => r["damage"]), [3, 6, 6]);
  assert.equal(s.hp, 23);
});

test("defeat during a card cleans resolving and discards pending draws", () => {
  const { state: s, config: b } = setup("V1");
  s.energy = 2;
  b.cards[0]!.exhaust = true;
  resolve(s, b, play, []);
  assert.equal(s.result, "defeat");
  assert.deepEqual(s.zones.exhaust, ["c04"]);
  assert.deepEqual(s.zones.resolving, []);
  assert.deepEqual(s.zones.hand, []);
});

test("reverse placement area deaths use placement for both hits and both pairs of triggers", () => {
  const { state: s, config: b } = setup("V6");
  s.energy = 2;
  s.enemies.reverse();
  b.placement.reverse();
  b.cards[0]!.target = "all";
  b.cards[0]!.effects = [attack(3, "all")];
  const rows: Row[] = [];
  resolve(s, b, { ...play, target: "all" }, rows);
  assert.deepEqual(rows.filter(r => r.event === "death:confirmed").map(r => r["actor"]), ["enemyB", "enemyA"]);
  assert.deepEqual(rows.filter(r => r.event === "effect:resolve").map(r => r["source"]),
    ["enemyB", "relic:circuit", "enemyA", "relic:circuit"]);
  assert.equal(s.hp, 24);
});

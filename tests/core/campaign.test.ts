import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { canonical, fingerprint } from "../../src/core/hash.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { replayRun } from "../../src/core/replay.ts";
import { load, save, saveKey, SaveError } from "../../src/core/save.ts";
import { campaign as c } from "../_fixtures/campaign.ts";

function memory() {
  const entries = new Map<string, string>();
  return { getItem: (k: string) => entries.get(k) ?? null,
    setItem: (k: string, v: string) => { entries.set(k, v); } };
}

for (const first of ["reward", "rest"] as const) for (const second of ["reward", "rest"] as const) {
  test("four battles and node reload " + first + "/" + second, () => {
    let run = createRun(c);
    const store = memory();
    const send = (cmd: RunCommand) => assert.ok(run.dispatch(cmd), JSON.stringify(cmd));
    send(startCommand(c, 11, "start"));
    assert.ok(!run.dispatch({ type: "map_select", node: "N2", id: "bad" }));
    let owned = 1;
    let upgraded = false;
    for (const n of c.map) {
      const node = n.node;
      const id = "select" + node;
      if ("placement" in n) {
        send({ type: "map_select", node, id });
        assert.throws(() => save(c, store, run, "now"), /boundary/);
        const b = run.snapshot()!.battle!;
        assert.deepEqual(b.zones.exhaust, []);
        assert.deepEqual(b.statuses, {});
        assert.equal(b.energy, 3);
        assert.equal(b.zones.hand.length + b.zones.draw.length, b.deck.length);
        if (node === "N1" || node === "N2" || node === "N4") send({ type: "end_turn", id: "end" + node });
        const card = run.snapshot()!.battle!.zones.hand[0]!;
        send({ type: "play_card", id: "play" + node, card, target: "unitA" });
        if (node === "N6") break;
        assert.equal(run.snapshot()!.screen, "reward");
        assert.equal(new Set(run.snapshot()!.options).size, 3);
        if (node === "N1") send({ type: "reward_pick", id: "pick", card: "two" });
        else send({ type: "reward_skip", id: "skip" + node });
        assert.equal(run.snapshot()!.deck.length, 11);
      } else {
        const choice = node === "N3" ? first : second;
        const before = run.record().streams;
        send({ type: "map_select", id, node, choice });
        if (choice === "reward") {
          const options = run.snapshot()!.options;
          assert.deepEqual(options, owned === 1 ? ["first", "second"] : ["second"]);
          assert.ok(!run.dispatch({ type: "relic_pick", relic: "start", id: "invalid" }));
          send({ type: "relic_pick", relic: options[0]!, id: "relic" + node });
          owned++;
        } else if (!upgraded) {
          send({ type: "rest_choose", action: "upgrade", card: "c03", id: "up" });
          upgraded = true;
        } else {
          assert.ok(!run.dispatch({ type: "rest_choose", action: "upgrade", card: "c03", id: "again" }));
          const hp = run.snapshot()!.hp;
          send({ type: "rest_choose", action: "heal", id: "heal" });
          assert.equal(run.snapshot()!.hp, Math.min(31, hp + 10));
        }
        assert.deepEqual(run.record().streams, before);
      }
      const old = store.getItem(saveKey);
      save(c, store, run, "2026-12-30T00:00:00Z");
      if (old) assert.equal(store.getItem(saveKey + ":backup"), old);
      const before = run.record();
      run = load(c, store)!;
      assert.deepEqual(run.record(), before);
      assert.deepEqual(run.snapshot()!.deck.filter(x => x.upgraded).map(x => x.id), upgraded ? ["c03"] : []);
    }
    assert.equal(run.snapshot()?.screen, "victory");
    assert.deepEqual(run.snapshot()?.relics, ["start", "first", "second"].slice(0, owned));
    const record = run.record();
    assert.equal(record.streams.reward.draws, 9);
    assert.equal(record.streams.map.draws, 0);
    assert.equal(record.trace.filter(r => r["phase"] === "combat_start" && r.event === "phase:enter").length, 4);
    assert.deepEqual(replayRun(c, record).record(), record);
  });
}

const frozen = readFileSync(new URL("../_fixtures/save-v1.json", import.meta.url), "utf8");

test("schema v1 reload preserves the frozen payload", () => {
  const { checksum, ...old } = JSON.parse(frozen);
  assert.equal(checksum, fingerprint(canonical(old)));
  assert.equal(old.engineVersion, "m0-2b-v1");
  const store = memory();
  const fresh = createRun(c);
  assert.ok(fresh.dispatch(startCommand(c, 11, "start")));
  save(c, store, fresh, old.savedAt);
  const original = store.getItem(saveKey)!;
  assert.deepEqual(JSON.parse(original).payload, old.payload);
  const run = load(c, store)!;
  save(c, store, run, "later");
  assert.deepEqual(load(c, store)?.snapshot(), run.snapshot());
  assert.equal(store.getItem(saveKey + ":backup"), original);
});

const future = '{"gameId":"pyero","schemaVersion":2}';

test("load distinguishes version mismatch from damage without writing", () => {
  const store = memory();
  const run = createRun(c);
  assert.ok(run.dispatch(startCommand(c, 12, "new")));
  save(c, store, run, "now");
  const current = store.getItem(saveKey)!;
  for (const [text, code] of [
    [frozen, "version_mismatch"], [future, "version_mismatch"],
    [current.replace("c01", "c99"), "damaged"], ["{", "damaged"], ["null", "damaged"],
  ] as const) {
    store.setItem(saveKey, text);
    assert.throws(() => load(c, store), error => error instanceof SaveError && error.code === code);
    assert.equal(store.getItem(saveKey), text);
    assert.equal(store.getItem(saveKey + ":backup"), null);
  }
});

test("new run replaces old engine, future schema and damaged saves with verbatim backup", () => {
  const run = createRun(c);
  assert.ok(run.dispatch(startCommand(c, 12, "new")));
  for (const text of [frozen, future, " {broken\n", ""]) {
    const store = memory();
    store.setItem(saveKey, text);
    save(c, store, run, "now");
    assert.deepEqual(load(c, store)?.record(), run.record());
    assert.equal(store.getItem(saveKey + ":backup"), text);
  }
});

test("failed backup leaves the old primary intact", () => {
  const store = memory();
  store.setItem(saveKey, frozen);
  const run = createRun(c);
  assert.ok(run.dispatch(startCommand(c, 12, "new")));
  assert.throws(() => save(c, { ...store, setItem(key, value) {
    if (key === saveKey + ":backup") throw new Error("quota");
    store.setItem(key, value);
  } }, run, "now"), /quota/);
  assert.equal(store.getItem(saveKey), frozen);
});

test("branch skip and heal clamp leave reward RNG untouched", () => {
  const run = createRun(c);
  run.dispatch(startCommand(c, 12, "start"));
  for (const node of ["N1", "N2", "N3", "N4", "N5"]) {
    if (node === "N3" || node === "N5") {
      const before = run.record().streams;
      assert.ok(run.dispatch({ type: "map_select", id: node, node, choice: node === "N3" ? "reward" : "rest" }));
      if (node === "N3") assert.ok(run.dispatch({ type: "relic_skip", id: "skip" }));
      else assert.ok(run.dispatch({ type: "rest_choose", action: "heal", id: "heal" }));
      assert.deepEqual(run.record().streams, before);
      continue;
    }
    assert.ok(run.dispatch({ type: "map_select", id: node, node }));
    const card = run.snapshot()!.battle!.zones.hand[0]!;
    assert.ok(run.dispatch({ type: "play_card", id: "p" + node, card, target: "unitA" }));
    assert.ok(run.dispatch({ type: "reward_skip", id: "s" + node }));
  }
  assert.equal(run.snapshot()!.hp, c.maxHp);
  assert.deepEqual(run.snapshot()!.relics, ["start"]);
});

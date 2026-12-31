import { EffectQueue } from "./effect-queue.ts";
import { stateHash } from "./hash.ts";
import { next, shuffle } from "./rng.ts";
import { handRefreshLimit, removableStatuses } from "./types.ts";
import type { Battle, BattleState, Command, Effect, Foe, Phase, Row, Status, Zone } from "./types.ts";

type Unit = Foe | BattleState;
const name = (a: Unit) => "id" in a ? a.id : "player";
const alive = (a: Unit) => a.hp > 0;
const stacks = (a: Unit, key: Status) => a.statuses[key] ?? 0;
const checked = (n: number) => {
  if (!Number.isSafeInteger(n)) throw new RangeError("unsafe combat value");
  return n;
};

// Diagnostics are internal to the resolver, never part of the content or command API.
type Probe = { stopAtEnemyStart: true; afterDraw?: Effect; shuffled?: BattleState["zones"][] };
export function resolve(s: BattleState, battle: Battle, cmd: Command, rows: Row[], probe?: Probe) {
  const queue = new EffectQueue();
  const { zones, streams } = s;
  const { rules } = battle;
  const checkpoint = () => ({ turn: s.turn, hash: stateHash(s) });
  const definition = (a: Foe) => battle.enemies.find(e => e.id === a.enemy)!;
  function log(event: string, fields: Record<string, string | number> = {}) {
    rows.push({ turn: s.turn, event, ...fields });
  }
  function enter(phase: Phase) {
    s.phase = phase;
    log("phase:enter", { phase });
  }
  function exit() {
    log("phase:exit", { phase: s.phase });
  }
  function move(card: string, from: Zone, to: Zone) {
    const index = zones[from].indexOf(card);
    if (index < 0) throw new Error("Missing card: " + card);
    zones[from].splice(index, 1);
    zones[to].push(card);
    log("zone:move", { card, from, to });
  }
  function mix(from: "deck" | "discard") {
    if (from === "discard") {
      zones.draw = zones.discard;
      zones.discard = [];
    }
    shuffle(zones.draw, streams);
    probe?.shuffled?.push(structuredClone(zones));
    log("zone:shuffle", { from, count: zones.draw.length, rng: "shuffle", draws: streams.shuffle.draws });
  }
  function draw(count: number) {
    let shuffled = false;
    for (let i = 0; i < count && s.hp; i++) {
      if (!zones.draw.length && zones.discard.length) {
        mix("discard");
        shuffled = true;
      }
      if (!zones.draw.length) break;
      move(zones.draw[0]!, "draw", "hand");
      if (probe?.afterDraw) enqueue(probe.afterDraw, s, "probe", "draw");
    }
    return shuffled;
  }
  function status(a: Unit, key: Status, value: number, event: string) {
    if (!a.hp) return;
    const before = stacks(a, key);
    const after = checked(key === "overheat" ? value : Math.min(value, rules.cap));
    if (after) a.statuses[key] = after;
    else delete a.statuses[key];
    log(event, { actor: name(a), status: key, before, after });
  }
  function decay(a: Unit, key: Status) {
    if (stacks(a, key)) status(a, key, stacks(a, key) - 1, "status:decay");
  }
  function decayOwner(a: Unit) {
    decay(a, "weak");
    decay(a, "vulnerable");
  }
  function hit(target: Unit, source: string, base: number, attacker?: Unit) {
    const before = target.hp;
    let damage = base;
    if (attacker) {
      const raw = checked(base + stacks(attacker, "power"));
      damage = Math.floor(checked(raw * (attacker.statuses.weak ? 3 : 4) * (target.statuses.vulnerable ? 3 : 2)) / 8);
    }
    const absorbed = attacker ? Math.min(damage, target.barrier) : 0;
    target.barrier -= absorbed;
    target.hp = Math.max(0, before - (damage - absorbed));
    log("damage:dealt", { source, target: name(target), damage, absorbed, before, after: target.hp });
    if (target.hp) return;
    log("death:confirmed", { actor: name(target), cause: source });
    if (!("id" in target)) {
      log("queue:discarded", { pending: queue.pending, effects: JSON.stringify(queue.labels), reason: "player_death" });
      queue.discard();
      if (cmd.type === "play_card") {
        const card = s.deck.find(x => x.id === cmd.card)!;
        const exhaust = battle.cards.find(x => x.id === card.card)!.exhaust;
        move(cmd.card, "resolving", exhaust ? "exhaust" : "discard");
      }
      s.phase = "combat_end";
      s.result = "defeat";
      log("combat:end", { result: s.result });
      return;
    }
    if (source === "status:leak") log("status:decay_skipped", { actor: target.id, status: "leak", reason: "dead" });
    if (definition(target).death === "leak_burst") {
      const label = target.id + ":leak_burst";
      log("trigger:enqueue", { on: "death", owner: target.id, effect: "leak_burst" });
      queue.enqueue(() => {
        const amount = stacks(target, "leak");
        log("effect:resolve", { effect: "leak_burst", source: target.id, target: "player", base: amount });
        hit(s, label, amount, target);
      }, label);
    }
    relics("death", target.id);
  }

  function relics(on: "death" | "player_turn_end", cause: string) {
    if (!s.hp) return;
    for (const id of s.relics) {
      const relic = battle.relics.find(r => r.id === id)!;
      for (const t of relic.triggers) {
        if (t.on === on) for (const e of t.effects) enqueue(e, s, "relic:" + id, on, cause);
      }
    }
  }
  function enqueue(e: Effect, actor: Unit, source: string, on = "", cause = "") {
    const effect = e.kind === "status" ? e.status : e.kind;
    const label = [cause, source, effect].filter(Boolean).join(":");
    if (on) log("trigger:enqueue", { on, owner: source, effect, cause });
    queue.enqueue(() => {
      if (!actor.hp) {
        log("effect:cancel", { label, reason: "dead_source" });
        return;
      }
      if (e.kind === "draw") {
        log("effect:resolve", { effect, count: e.amount, source });
        draw(e.amount);
        return;
      }
      if (e.kind === "cleanse") {
        log("effect:resolve", { effect, source, target: "player" });
        for (const key of removableStatuses) {
          if (s.statuses[key] !== undefined) status(s, key, 0, "status:remove");
        }
        return;
      }
      if (e.kind === "heal") {
        log("effect:resolve", { effect, source, target: "player", amount: e.amount });
        const before = s.hp;
        const actual = Math.min(e.amount, battle.maxHp - before);
        s.hp += actual;
        log("heal", { before, actual, after: s.hp });
        return;
      }
      const targets = e.target === "all" ? s.enemies.filter(alive)
        : e.target === "self" ? [actor] : e.target === "player" ? [s]
        : s.enemies.filter(a => cmd.type === "play_card" && a.id === cmd.target && alive(a));
      if (!targets.length) log("effect:cancel", { label, reason: "dead_target" });
      for (const target of targets) {
        if (on || e.kind !== "attack") log("effect:resolve", { effect, source, target: name(target), amount: e.amount });
        if (e.kind === "attack") hit(target, source, e.amount, actor);
        else if (e.kind === "status") status(target, e.status, stacks(target, e.status) + e.amount, "status:apply");
        else {
          target.barrier = checked(target.barrier + e.amount);
          log("barrier:add", { actor: name(target), after: target.barrier });
        }
      }
    }, label);
  }
  function drain(stage?: number) {
    queue.drain();
    if (s.hp) log("queue:drained", { pending: queue.pending, ...(stage ? { stage } : {}) });
    return alive(s);
  }
  function checkEnd() {
    const remaining = s.enemies.filter(alive).length;
    if (!remaining) s.result = "victory";
    log("combat:check_end", { alive: remaining, result: s.result });
    if (remaining) return false;
    exit();
    s.phase = "combat_end";
    log("combat:end", { result: s.result });
    return true;
  }
  function startTurn() {
    enter("player_turn_start");
    s.handRefreshRemaining = handRefreshLimit;
    s.energy = rules.energy;
    log("energy:reset", { energy: s.energy });
    draw(rules.draw);
    exit();
    enter("player_action");
  }
  function chooseIntents() {
    for (const a of s.enemies.filter(alive)) {
      const def = definition(a);
      if (!a.second && def.second && a.hp * 100 <= def.hp * def.second.percent) {
        a.second = true;
        a.cursor = 0;
        a.intentBag = [];
      }
      const { actions, mode } = a.second ? def.second!.pattern : def.pattern;
      const roll = next(streams.intent);
      if (mode === "cycle") {
        a.intent = actions[a.cursor]!;
        a.cursor = (a.cursor + 1) % actions.length;
      } else if (mode === "shuffle") {
        // Lazy Fisher?Yates: choose only the announced action, once per living slot.
        if (!a.intentBag.length) a.intentBag = actions.map((_, i) => i);
        const bag = a.intentBag;
        const index = Math.floor(roll * bag.length);
        a.intent = actions[bag[index]!]!;
        bag[index] = bag[bag.length - 1]!;
        bag.pop();
      } else {
        let ticket = Math.floor(roll * actions.reduce((sum, x) => sum + (x.weight ?? 1), 0));
        a.intent = actions.find(x => (ticket -= x.weight ?? 1) < 0)!;
      }
      log("intent:set", { actor: a.id, intent: a.intent.id, draws: streams.intent.draws });
    }
  }

  log("command:accepted", { type: cmd.type, id: cmd.id });
  if (cmd.type === "run_start") {
    enter("combat_start");
    mix("deck");
    chooseIntents();
    exit();
    startTurn();
    return;
  }
  if (cmd.type === "hand_refresh") {
    const discarded = zones.hand.length;
    for (const card of [...zones.hand]) move(card, "hand", "discard");
    const shuffled = draw(discarded);
    s.handRefreshRemaining--;
    log("hand:refresh", { discarded, drawn: zones.hand.length, shuffled: Number(shuffled) });
    return;
  }
  if (cmd.type === "play_card") {
    const instance = s.deck.find(c => c.id === cmd.card)!;
    const card = battle.cards.find(c => c.id === instance.card)!;
    s.energy -= card.cost;
    log("energy:pay", { cost: card.cost, energy: s.energy });
    move(cmd.card, "hand", "resolving");
    for (const effect of instance.upgraded ? card.upgraded : card.effects) enqueue(effect, s, cmd.card);
    const survived = drain();
    if (survived) move(cmd.card, "resolving", card.exhaust ? "exhaust" : "discard");
    return !survived || checkEnd() ? checkpoint() : undefined;
  }

  enter("player_turn_end");
  for (const card of [...zones.hand]) move(card, "hand", "discard");
  for (const a of [s, ...s.enemies]) {
    const count = stacks(a, "leak");
    if (!a.hp || !count) continue;
    log("status:tick", { actor: name(a), status: "leak", stacks: count });
    hit(a, "status:leak", count);
    if (!s.hp) return checkpoint();
    decay(a, "leak");
  }
  decayOwner(s);
  if (!drain(3)) return checkpoint();
  relics("player_turn_end", "player");
  if (!drain(4)) return checkpoint();
  const heat = stacks(s, "overheat");
  if (heat >= rules.threshold) {
    log("status:threshold", { actor: "player", status: "overheat", stacks: heat, threshold: rules.threshold });
    hit(s, "status:overheat", heat);
    if (!s.hp) return checkpoint();
    status(s, "overheat", 0, "status:set");
  }
  if (checkEnd()) return checkpoint();
  exit();
  enter("enemy_turn_start");
  if (probe?.stopAtEnemyStart) return checkpoint();
  exit();
  enter("enemy_action");
  for (const a of s.enemies) {
    if (!a.hp) continue;
    for (const effect of a.intent.effects) enqueue(effect, a, a.id);
    if (!drain() || checkEnd()) return checkpoint();
  }
  exit();
  enter("enemy_turn_end");
  for (const a of s.enemies.filter(alive)) decayOwner(a);
  chooseIntents();
  if (checkEnd()) return checkpoint();
  exit();
  const completed = checkpoint();
  s.turn++;
  startTurn();
  return completed;
}

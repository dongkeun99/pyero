import assert from "node:assert/strict";
import { test } from "node:test";
import type { Card, Effect } from "../../src/core/types.ts";
import { createRun, startCommand, type RunCommand, type Snapshot } from "../../src/core/map.ts";
import { campaign } from "../../src/content/campaign.ts";

const nodes = ["N1", "N2", "N3", "N4", "N5", "N6"] as const;
const sum = (effects: readonly Effect[], kind: "attack" | "barrier") =>
  effects.reduce((a, f) => a + (f.kind === kind ? f.amount : 0), 0);
const toPlayer = (effects: readonly Effect[]) =>
  effects.filter(f => f.kind !== "draw" && f.target === "player");

type Policy = { forks: "reward" | "rest"; rest: "heal" | "upgrade" };
type Driver = { snapshot: () => Snapshot | undefined; dispatch: (c: RunCommand) => boolean };

// 전투 한 수. 들어올 피해가 방벽을 넘고 위험하면 막고, 아니면 가장 센 공격을 쓴다.
// 전략이 아니라 **재현 가능한 입력 생성기**다.
function battleStep(run: Driver, s: Snapshot, id: () => string) {
  const b = s.battle!;
  const defOf = (instance: string): Card => {
    const held = b.deck.find(d => d.id === instance)!;
    return campaign.cards.find(c => c.id === held.card)!;
  };
  const alive = b.enemies.filter(e => e.hp > 0);
  const incoming = alive.reduce((a, e) => a + sum(toPlayer(e.intent.effects), "attack"), 0);
  const hand = b.zones.hand.map(i => ({ i, d: defOf(i) })).filter(x => x.d.cost <= b.energy);
  const weakest = [...alive].sort((p, q) => p.hp - q.hp)[0];
  const aim = (c: Card) => (c.target === "chosen" ? weakest?.id : c.target);
  const byBarrier = hand.filter(x => sum(x.d.effects, "barrier") > 0)
    .sort((p, q) => sum(q.d.effects, "barrier") - sum(p.d.effects, "barrier"));
  const byAttack = hand.filter(x => sum(x.d.effects, "attack") > 0)
    .sort((p, q) => sum(q.d.effects, "attack") - sum(p.d.effects, "attack"));
  const lethal = incoming > b.barrier && b.hp - (incoming - b.barrier) <= 12;
  const order = lethal ? [...byBarrier, ...byAttack, ...hand] : [...byAttack, ...byBarrier, ...hand];
  for (const x of order) {
    const target = aim(x.d);
    if (target && run.dispatch({ type: "play_card", id: id(), card: x.i, target })) return;
  }
  run.dispatch({ type: "end_turn", id: id() });
}

// 전투 밖 화면 한 수. 멈추고 싶은 화면이면 false 를 돌려준다.
function outsideStep(run: Driver, s: Snapshot, id: () => string, policy: Policy) {
  if (s.screen === "map") {
    const node = nodes[s.index]!;
    const fork = node === "N3" || node === "N5";
    run.dispatch(fork ? { type: "map_select", id: id(), node, choice: policy.forks }
                      : { type: "map_select", id: id(), node });
    return true;
  }
  if (s.screen === "reward") {
    if (!run.dispatch({ type: "reward_pick", id: id(), card: s.options[0]! })) run.dispatch({ type: "reward_skip", id: id() });
    return true;
  }
  if (s.screen === "relic") {
    if (!run.dispatch({ type: "relic_pick", id: id(), relic: s.options[0]! })) run.dispatch({ type: "relic_skip", id: id() });
    return true;
  }
  if (s.screen === "rest") {
    const target = s.deck.find(d => !d.upgraded);
    if (policy.rest === "upgrade" && target) run.dispatch({ type: "rest_choose", id: id(), action: "upgrade", card: target.id });
    else run.dispatch({ type: "rest_choose", id: id(), action: "heal" });
    return true;
  }
  return true;
}

function drive(seed: number, policy: Policy, stopAt?: Snapshot["screen"], nth = 1) {
  const run = createRun(campaign);
  let serial = 0;
  let seen = 0;
  const id = () => "c" + ++serial;
  assert.ok(run.dispatch(startCommand(campaign, seed, id())), "run_start 거부");
  let guard = 0;
  while (guard++ < 10_000) {
    const s = run.snapshot()!;
    if (s.screen === stopAt && ++seen === nth) return { run, id, stopped: s, result: s.screen, node: nodes[s.index], hp: s.hp, steps: serial, deck: s.deck.length };
    if (s.screen === "victory" || s.screen === "defeat") {
      return { run, id, stopped: undefined, result: s.screen, node: nodes[s.index], hp: s.hp, steps: serial, deck: s.deck.length };
    }
    if (s.screen === "battle") battleStep(run, s, id);
    else outsideStep(run, s, id, policy);
  }
  return { run, id, stopped: undefined, result: "guard" as const, node: "?", hp: -1, steps: serial, deck: -1 };
}

const outcome = (seed: number, policy: Policy) => {
  const { result, node, hp, steps, deck } = drive(seed, policy);
  return { seed, result, node, hp, steps, deck };
};

// 밸런스 트립와이어용 시드.
// 이 16시드 실측(고정 정책 reward/heal): **13승 3패** (2026-12-30 방벽 유지 개정 후).
// 개정 전에는 4승 12패였다 — 같은 시드에서 승률이 25% → 81%로 올랐다.
// 승률은 시드 집합마다 다르다 — i*7919+13 꼴 40시드는 28%, 1~40 은 38%였다.
// 전패 확률을 25~40% 승률 구간으로 보면 0.75^16 ≈ 1.0% ~ 0.60^16 ≈ 0.03% 다.
const seeds = [1, 5, 7, 42, 101, 777, 1009, 2027, 4099, 8191, 12345, 20261230, 31337, 65537, 99991, 123457];

test("캠페인이 엔진에 들어가고 시작 상태가 선언과 일치한다", () => {
  const run = createRun(campaign);
  assert.equal(run.snapshot(), undefined, "시작 전 snapshot 은 undefined");
  assert.ok(run.dispatch(startCommand(campaign, 20261230, "start")));
  const s = run.snapshot()!;
  assert.equal(s.screen, "map");
  assert.equal(s.hp, campaign.maxHp);
  assert.deepEqual(s.relics, [campaign.startingRelic]);
  assert.deepEqual(s.deck.map(d => d.card), campaign.startingDeck);
  assert.ok(s.deck.every(d => !d.upgraded), "시작 덱은 전부 미강화");
  assert.equal(new Set(s.deck.map(d => d.id)).size, 10, "인스턴스 ID 유일");
});

test("모든 카드가 한 턴 안에 낼 수 있는 비용이다", () => {
  for (const c of campaign.cards) {
    assert.ok(c.cost <= campaign.rules.energy, `${c.id} 비용 ${c.cost} > 에너지 ${campaign.rules.energy}`);
  }
});

test("런이 완주 가능하고 자동으로는 이기지 못하는 판도 있다", () => {
  const results = seeds.map(seed => outcome(seed, { forks: "reward", rest: "heal" }));
  for (const r of results) {
    assert.notEqual(r.result, "guard", `seed ${r.seed}: 런이 끝나지 않았다`);
  }
  const wins = results.filter(r => r.result === "victory");
  // **완주 가능성** — 고정 정책으로도 이기는 시드가 있어야 콘텐츠를 깰 수 있는 것이다.
  assert.ok(wins.length > 0, "어떤 시드로도 이기지 못한다 — 너무 어렵다");
  // **비자명성** — 전부 이기면 긴장이 없다. 오너 플레이 판정(§6.3) 전의 최소 방어선이다.
  assert.ok(wins.length < results.length, "모든 시드를 이긴다 — 너무 쉽다");
  // **변화 감지** — 0 < 승리 < 16 만 보면 4승이 13승이 돼도 울리지 않는다.
  // 실제로 방벽 유지 개정에서 그렇게 지나갔다 (reviews/0052 F-3).
  // 기준값을 박아 두고, 밸런스가 움직이면 **의도한 변경임을 명시하게** 만든다.
  const expected = 13;
  assert.equal(wins.length, expected,
    "승률이 기준과 다르다: " + wins.length + "/16 (기준 " + expected + "/16). "
    + "콘텐츠나 규칙을 의도적으로 바꿨다면 이 수치를 갱신하고 리뷰에 사유를 남긴다.");
  for (const r of wins) assert.equal(r.node, "N6", `seed ${r.seed}: 보스 아닌 곳에서 승리`);
});

test("같은 시드와 같은 정책이면 결과가 같다", () => {
  for (const seed of [7, 101]) {
    assert.deepEqual(outcome(seed, { forks: "reward", rest: "heal" }),
                     outcome(seed, { forks: "reward", rest: "heal" }), `seed ${seed}: 결과가 갈렸다`);
  }
});

test("정책을 바꾸면 결과가 달라진다 — 분기와 휴식 선택이 실제로 작동한다", () => {
  const base = seeds.map(s => outcome(s, { forks: "reward", rest: "heal" }));
  const rest = seeds.map(s => outcome(s, { forks: "rest", rest: "heal" }));
  const up = seeds.map(s => outcome(s, { forks: "rest", rest: "upgrade" }));
  assert.notDeepEqual(base, rest, "분기 선택이 결과에 영향이 없다");
  assert.notDeepEqual(rest, up, "휴식 선택(회복/강화)이 결과에 영향이 없다");
});

test("강화를 고르면 덱의 카드가 실제로 강화된다", () => {
  const { run, id, stopped } = drive(101, { forks: "rest", rest: "heal" }, "rest");
  assert.ok(stopped, "휴식 화면에 도달하지 못했다");
  const target = stopped.deck.find(d => !d.upgraded)!;
  assert.ok(run.dispatch({ type: "rest_choose", id: id(), action: "upgrade", card: target.id }));
  const after = run.snapshot()!;
  assert.equal(after.deck.find(d => d.id === target.id)?.upgraded, true);
  assert.equal(after.deck.filter(d => d.upgraded).length, 1, "정확히 한 장만 강화된다");
  // 휴식을 쓰면 화면이 map 으로 넘어간다 — 여기서 재강화가 거부되는 것은
  // REQ-29b 가 아니라 화면 때문이므로 그것으로 29b 를 주장하지 않는다 (reviews/0031 필수 2).
  assert.notEqual(run.snapshot()?.screen, "rest");
});

test("이미 강화된 카드는 다시 강화할 수 없다 (REQ-29b)", () => {
  // 두 번째 휴식 화면에서, 첫 휴식에 강화한 바로 그 인스턴스를 다시 지정한다.
  const first = drive(101, { forks: "rest", rest: "upgrade" }, "rest", 1);
  assert.ok(first.stopped, "첫 휴식 화면에 도달하지 못했다");
  const target = first.stopped.deck.find(d => !d.upgraded)!;
  assert.ok(first.run.dispatch({ type: "rest_choose", id: first.id(), action: "upgrade", card: target.id }));

  const second = drive(101, { forks: "rest", rest: "upgrade" }, "rest", 2);
  assert.ok(second.stopped, "두 번째 휴식 화면에 도달하지 못했다");
  const upgraded = second.stopped.deck.filter(d => d.upgraded);
  assert.ok(upgraded.length >= 1, "첫 휴식의 강화가 유지되지 않았다");
  assert.equal(second.stopped.screen, "rest", "휴식 화면에서 시험해야 한다");
  // 강화된 인스턴스 재지정 → 거부. 화면은 rest 그대로다.
  assert.equal(second.run.dispatch({ type: "rest_choose", id: second.id(), action: "upgrade", card: upgraded[0]!.id }), false,
    "이미 강화된 카드가 수용됐다");
  assert.equal(second.run.snapshot()?.screen, "rest", "거부됐으므로 화면이 그대로여야 한다");
  // 미강화 카드는 같은 화면에서 수용된다 — 거부가 화면 탓이 아님을 가른다.
  const fresh = second.stopped.deck.find(d => !d.upgraded)!;
  assert.ok(second.run.dispatch({ type: "rest_choose", id: second.id(), action: "upgrade", card: fresh.id }),
    "미강화 카드까지 거부되면 화면 문제다");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Card, Effect, Pattern } from "../../src/core/types.ts";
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
// 이 16시드 실측(고정 정책 reward/heal): **9승 7패** (2026-12-31 적 순서 shuffle 개정 후).
// 직전 8승에서 하나 올랐다.
//
// **그 1승을 shuffle 때문이라고 말할 수 없다** (reviews/0081 F-9). 같은 시드 집합을
// `cycle` 로 재면 7승이고(Codex 0078 실측) 지금이 9승이니, 8 → 9 라는 단일 방향으로
// 설명되지 않는다. 적 행동 순서만 달라져도 승패가 서로 상쇄되며 이동한다.
// 난이도가 어느 쪽으로 움직였는지는 이 수치로 판정하지 않는다.
// 직전에는 10승(중간 구간 압박), 그 전에는 13승, 그 전(방벽 유지 개정 전)에는 4승이었다.
//
// **이 수치는 밸런스 목표가 아니라 변화 감지기다.** 자동 플레이어는 전략이 아니라
// 재현 가능한 입력 생성기이므로(위 battleStep 주석) 승률의 절대값에 의미를 두지 않는다.
// 16시드는 표본이 작아 치우친다 — 같은 정책을 200시드로 재면 다음과 같다.
// **아래 reward/heal 줄은 2027-01-01 에 다시 쟀다** (Claude·Codex 가 각각 같은 값을 얻었다).
// 나머지 줄은 그때그때의 과거 측정이므로 지금 값이 아니다.
//
//   정책            16트립      1~200          i*7919+13 계열 200
//   reward/heal      9 (56%)   104/200 (52%)  112/200 (56%)   ← 2027-01-01, guard 0건
//   (shuffle 전)     8 (50%)    60%            55%            ← 회복·정화 카드 추가 후
//   (회복 추가 전)  10 (63%)    63%            57%
//   rest/heal       12 (75%)    77%            79%   (회복 추가 전 측정)
//   rest/upgrade     5 (31%)    47%            39%   (회복 추가 전 측정)
//
// **3pp 하락을 난이도 상승으로 읽으면 안 된다.** 위 `battleStep` 은 `byAttack`·`byBarrier`
// 만 정렬하므로 **봇은 회복·정화를 고를 줄 모른다** — 낼 카드가 없을 때만 집는다.
// 1~200 에서 손에 든 횟수가 2444 회인데도 거의 쓰지 않았다. 게다가 보상에서 `options[0]`
// 을 집는 정책이라 **쓸 줄 모르는 카드를 덱에 넣어** 덱이 묽어진다. 사람에게는 회복이
// 생존을 올리므로 방향이 반대다. 이 수치는 그저 "콘텐츠가 바뀌었다"는 신호다.
//
// 더 앞선 개정 전 reward/heal 은 각각 81% / 72% / 69% 였다.
// `rest/upgrade` 가 낮은 것은 봇이 **덱 순서상 첫 미강화 카드**를 아무거나 강화하기
// 때문이며(위 outsideStep), 강화가 실제로 나쁘다는 근거로 쓰면 안 된다.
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
  const expected = 9;
  assert.equal(wins.length, expected,
    "승률이 기준과 다르다: " + wins.length + "/16 (기준 " + expected + "/16). "
    + "콘텐츠나 규칙을 의도적으로 바꿨다면 이 수치를 갱신하고 리뷰에 사유를 남긴다.");
  for (const r of wins) assert.equal(r.node, "N6", `seed ${r.seed}: 보스 아닌 곳에서 승리`);
});

test("모든 적이 단계마다 방벽을 무시하는 압박 수단을 가진다", () => {
  // 승패가 정해진 채 시계만 도는 구간을 막는 **구조적 불변식**이다 (오너 7차 판정).
  //
  // 방벽은 일반 공격으로만 깎이고 누출·과열은 방벽을 무시한다
  // (docs/contracts.md — "누출·과열은 세 보정과 방벽을 모두 무시한다").
  // 그러므로 우회 수단이 **하나도 없는** 적은 마지막에 혼자 남았을 때,
  // 플레이어의 턴당 방벽 생산이 그 적의 턴당 피해를 넘기만 하면
  // **체력을 한 점도 못 깎는다.** 실제로 격벽 감시기가 그랬다 — N4 체력 손실 중앙값 0.
  // 승률 트립와이어로는 이것을 잡을 수 없다. 승률은 맞으면서 특정 전투만 공짜일 수 있다.
  // **효과가 있는 압박만 인정한다** (reviews/0067 F-1). 전에는 `kind`·`status` 만 봐서
  // ⑴ 대상이 `self` 이거나 ⑵ 수량이 0 이어도 통과했다. 둘 다 플레이어를 전혀 압박하지 않는다.
  // 그리고 **단계마다** 본다. 단계를 뭉쳐 보면 보스 2단계의 과열을 0 으로 만들어도
  // 1단계 `bleed` 덕에 통과했다 — 실제로 시험 9개가 전부 통과하는 것을 확인했다.
  const bypass = new Set(["leak", "overheat"]);
  const presses = (p: Pattern): boolean => p.actions.some(a => a.effects.some(f =>
    f.kind === "status" && bypass.has(f.status) && f.target === "player" && f.amount > 0));
  for (const e of campaign.enemies) {
    assert.ok(presses(e.pattern),
      `${e.id} 1단계에 방벽을 무시하는 압박이 없다 — 방벽만 쌓으면 공짜가 된다`);
    if (e.second !== undefined) {
      assert.ok(presses(e.second.pattern),
        `${e.id} 2단계에 방벽을 무시하는 압박이 없다 — 2단계가 공짜가 된다`);
    }
  }
});

test("전투마다 체력을 실제로 깎는다 — 공짜 전투가 없다", () => {
  // 위 불변식의 **실측 짝**이다. 구조가 있어도 수치가 약하면 여전히 공짜가 된다.
  //
  // **중앙값 바닥은 쓰지 않는다** (reviews/0067 F-2). 두 방향 모두 틀렸다:
  //   - 거짓 실패: 정상 콘텐츠인데 시드 177~192 에서는 N1 중앙값이 2 라 바닥 3 에 걸린다.
  //   - 거짓 통과: 감시기 누출을 0 으로 만들어도 시드 17~32 에서는 N4 중앙값이 3 이라 통과한다.
  //
  // 재려는 것은 "대표 손실"이 아니라 **공짜 전투의 빈도**다. 무손실 비율로 바꾸니
  // 간격이 압도적으로 벌어진다 (2026-12-31 실측, reward/heal):
  //
  //   사례                    N1 무손실   N2      N4 무손실    N6
  //   현행 · 1~64             4/64       0/64    **0/64**     0/60
  //   현행 · 1~200            9/200      0/200   **0/199**    1/183
  //   감시기 덧대기 방벽8 복원     4/64       0/64    **31/64**    0/63
  //   감시기 누출량 0            4/64       0/64    **32/64**    0/63
  //
  // 정상은 N4 무손실이 **어느 표본에서도 0** 이고 결함판은 전부 약 50% 다.
  // N1 은 단일 적이라 잘 막으면 무손실이 정상적으로 나오므로(최대 6.3%) 상한을 25% 로 둔다.
  // 트립와이어 16시드는 표본이 작아 흔들리므로 **여기서는 고정 64시드**를 쓴다.
  const sample = Array.from({ length: 64 }, (_, i) => i + 1);
  const perNode: Record<string, number[]> = {};
  for (const seed of sample) {
    const run = createRun(campaign);
    let serial = 0; const id = () => "c" + ++serial;
    assert.ok(run.dispatch(startCommand(campaign, seed, id())));
    let node: string | null = null; let hpIn = 0; let guard = 0;
    while (guard++ < 10_000) {
      const s = run.snapshot()!;
      if (s.screen === "victory" || s.screen === "defeat") break;
      const here = nodes[s.index]!;
      if (s.screen === "battle") {
        if (node !== here) { node = here; hpIn = s.hp; }
        battleStep(run, s, id);
        const after = run.snapshot()!;
        if (after.screen !== "battle" || nodes[after.index] !== here) {
          (perNode[here] ??= []).push(hpIn - after.hp);
          node = null;
        }
        continue;
      }
      outsideStep(run, s, id, { forks: "reward", rest: "heal" });
    }
  }
  // 전투가 있는 노드는 넷이다. 하나라도 빠지면 측정이 잘못된 것이다.
  assert.deepEqual(Object.keys(perNode).sort(), ["N1", "N2", "N4", "N6"], "전투 노드를 다 재지 못했다");
  const limit = 0.25;
  for (const [node, losses] of Object.entries(perNode)) {
    const free = losses.filter(v => v <= 0).length;
    assert.ok(free / losses.length <= limit,
      `${node} 무손실 ${free}/${losses.length} — 승패가 정해진 채 시계만 도는 전투다`);
  }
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

/**
 * 뷰모델 — snapshot 을 화면 서술로 바꾸는 **순수 함수**다.
 *
 * DOM 을 전혀 건드리지 않으므로 node 에서 그대로 테스트할 수 있다.
 * UI 가 §5.4 를 지키는지(읽기 전용 snapshot + dispatch 단일 입구)를
 * 이 경계 덕에 기계로 검사할 수 있다.
 *
 * 명령에는 `id` 를 붙이지 않는다. 호출자가 dispatch 직전에 채운다 —
 * 그래야 같은 뷰를 여러 번 만들어도 ID 가 소비되지 않는다.
 */

import { createRun } from "../core/map.ts";
import type { Campaign, RunCommand, Snapshot } from "../core/map.ts";
import type { Card, Effect, Status, Target } from "../core/types.ts";
import { cardText, enemyText, intentText, relicText, statusText, termText } from "../content/text/ko.ts";

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
export type Move = WithoutId<RunCommand>;

/**
 * 다음 명령 ID. **런이 이미 가진 명령 수**에서 뽑는다.
 *
 * 세션(모듈 스코프) 카운터를 쓰면 새로고침 때 카운터만 0 으로 돌아가고
 * 이어받은 런은 u1…uN 을 이미 갖고 있어 재접속 직후 N번의 입력이
 * 중복 ID 로 조용히 거부된다 (reviews/0034 C-1, 실측 seed 101 에서 24회).
 * 그래서 **무상태 규칙**으로 두고, DOM 없는 이 모듈에 둬서 회귀 시험 대상으로 만든다.
 */
export function nextCommandId(run: ReturnType<typeof createRun>): string {
  // 시작 전에는 record() 가 예외를 던진다. 그때가 첫 명령이다.
  const used = run.snapshot() === undefined ? 0 : run.record().commands.length;
  return "u" + (used + 1);
}

export type Action = {
  readonly key: string;
  readonly label: string;
  readonly detail: string;
  readonly move: Move;
  readonly tone: "primary" | "normal" | "quiet";
  /** 고르기 **전에** 읽어야 할 문장. 보상·휴식은 고르면 맵이라 무를 수 없다. */
  readonly brief?: string;
  /** 이 선택이 건드리는 용어. 카드 상세와 같은 내용을 선택지에도 붙인다. */
  readonly terms?: readonly Term[];
};

/** 용어 한 줄. 이름과 **규칙 설명**을 함께 들고 다닌다 (오너 판정: 이름만으로는 뭔지 모른다). */
export type Term = { readonly name: string; readonly text: string };

export type Meter = {
  readonly label: string;
  readonly value: string;
  readonly tone?: "warn" | "cool";
  /** 있으면 이 계기·상태가 무슨 규칙인지 설명한다. */
  readonly help?: string;
};
export type Combatant = {
  readonly key: string;
  readonly name: string;
  readonly hp: string;
  readonly ratio: number;
  readonly barrier: number;
  readonly statuses: readonly Meter[];
  readonly intent?: { readonly name: string; readonly detail: string };
  readonly selectable: boolean;
  /** 플레이어 자신이면 true. 오너가 첫 판에서 누가 자기인지 몰랐다. */
  readonly isYou?: true;
};

export type View = {
  readonly screen: Snapshot["screen"];
  readonly title: string;
  readonly lead: string;
  readonly meters: readonly Meter[];
  readonly foes: readonly Combatant[];
  readonly you?: Combatant;
  readonly hand: readonly {
    readonly key: string; readonly name: string; readonly cost: string;
    readonly detail: string; readonly upgraded: boolean; readonly playable: boolean;
    /** 카드가 하는 일을 문장으로. 호버·포커스에서 펼친다. */
    readonly brief: string;
    /** 이 카드가 건드리는 용어 설명. 카드를 보는 자리에서 바로 읽게 한다. */
    readonly terms: readonly Term[];
  }[];
  readonly actions: readonly Action[];
  readonly note?: string;
  /** 지금 판에 실제로 올라와 있는 용어만 모은 설명. 쓰이지 않는 용어는 넣지 않는다. */
  readonly glossary: readonly Term[];
};

export type UiState = { readonly picked?: string };

const SCREEN: Record<Snapshot["screen"], { title: string; lead: string }> = {
  map: { title: "경로", lead: "다음으로 갈 곳을 고른다. 고른 길은 닫힌다." },
  battle: { title: "교전", lead: "전력을 배분해 설비를 멈춘다." },
  reward: { title: "보상", lead: "도면 한 장을 덱에 넣는다." },
  relic: { title: "회수", lead: "쓸 만한 부품을 하나 챙긴다." },
  rest: { title: "휴식", lead: "회복하거나 도면 한 장을 고친다." },
  victory: { title: "정지 완료", lead: "노심이 식었다." },
  defeat: { title: "작업 중단", lead: "여기서 멈춘다." },
};

const NODE_LABEL: Record<string, string> = {
  N1: "1구역", N2: "2구역", N3: "3구역", N4: "4구역", N5: "5구역", N6: "노심",
};

/**
 * 효과를 내는 쪽. 같은 `self` 라도 카드면 플레이어, 적 행동이면 그 적이다
 * (`docs/contracts.md`: "self는 발생원… 적 행동에는 self와 player만 쓴다").
 */
export type Side = "player" | "enemy";

/** 효과가 **누구에게** 가는지. 오너 판정: 어느 쪽에 피해·디버프가 들어가는지 안 보인다. */
function aimOf(target: Target, side: Side): string {
  if (side === "enemy") return target === "player" ? "나에게" : "자신에게";
  switch (target) {
    case "all": return "적 전체에게";
    case "chosen": return "적 하나에게";
    default: return "나에게";
  }
}

/** 효과 한 줄을 사람 말로. 방향을 앞에 붙여 누구에게 가는지 먼저 읽히게 한다. */
export function describe(effect: Effect, side: Side = "player"): string {
  if (effect.kind === "draw") return `도면 ${effect.amount}장`;
  const aim = aimOf(effect.target, side);
  if (effect.kind === "status") return `${aim} ${statusText[effect.status]?.name ?? effect.status} ${effect.amount}`;
  return effect.kind === "attack" ? `${aim} 피해 ${effect.amount}` : `${aim} 방벽 ${effect.amount}`;
}

export function describeAll(effects: readonly Effect[], side: Side = "player"): string {
  return effects.map(e => describe(e, side)).join(" · ");
}

/**
 * 화면에 붙일 용어집. **이름 집합**을 받아 고정 순서로 되돌려준다.
 * 상태를 먼저, 그다음 늘 쓰이는 용어(전력·방벽·예고)를 둔다.
 * `always` 는 그 화면에서 늘 설명할 용어 키다. 화면마다 다르다 —
 * 보상 화면에 "예고"를 설명해 봐야 읽을 적이 없다.
 */
function glossaryFor(names: ReadonlySet<string>, always: readonly string[]): Term[] {
  const out: Term[] = [];
  for (const key of ORDER) {
    const entry = statusText[key];
    if (entry !== undefined && names.has(entry.name)) out.push({ name: entry.name, text: entry.text });
  }
  for (const key of always) {
    const entry = termText[key];
    if (entry !== undefined && !out.some(t => t.name === entry.name)) {
      out.push({ name: entry.name, text: entry.text });
    }
  }
  return out;
}

/** 효과들이 건드리는 용어 설명. 중복 없이 등장 순서대로. */
function termsOf(effects: readonly Effect[]): Term[] {
  const out: Term[] = [];
  const seen = new Set<string>();
  const add = (key: string, entry: { name: string; text: string } | undefined) => {
    if (entry === undefined || seen.has(key)) return;
    seen.add(key);
    out.push({ name: entry.name, text: entry.text });
  };
  for (const effect of effects) {
    if (effect.kind === "status") add(effect.status, statusText[effect.status]);
    if (effect.kind === "barrier") add("barrier", termText["barrier"]);
  }
  return out;
}

const ORDER: Status[] = ["leak", "overheat", "power", "weak", "vulnerable"];

function statusMeters(statuses: Partial<Record<Status, number>>): Meter[] {
  return ORDER.flatMap(key => {
    const amount = statuses[key];
    if (amount === undefined || amount === 0) return [];
    const tone = key === "overheat" || key === "leak" ? "warn" as const : "cool" as const;
    const entry = statusText[key];
    return [{ label: entry?.name ?? key, value: String(amount), tone, ...(entry ? { help: entry.text } : {}) }];
  });
}

function cardOf(campaign: Campaign, id: string): Card {
  const card = campaign.cards.find(c => c.id === id);
  if (card === undefined) throw new Error("선언되지 않은 카드: " + id);
  return card;
}

function nodeKind(campaign: Campaign, index: number): string {
  const node = campaign.map[index];
  if (node === undefined) return "";
  return "placement" in node
    ? (index === campaign.map.length - 1 ? "보스 교전" : "교전")
    : "분기";
}

/** 전투 화면의 적 목록. `picked` 가 있으면 대상 지정 단계다. */
function foesOf(s: Snapshot, campaign: Campaign, picking: boolean): Combatant[] {
  const battle = s.battle;
  if (battle === null) return [];
  return battle.enemies.map(foe => {
    const definition = campaign.enemies.find(e => e.id === foe.enemy);
    const max = definition?.hp ?? foe.hp;
    const intent = intentText[foe.intent.id];
    return {
      key: foe.id,
      name: enemyText[foe.enemy]?.name ?? foe.enemy,
      hp: `${foe.hp} / ${max}`,
      ratio: max > 0 ? foe.hp / max : 0,
      barrier: foe.barrier,
      statuses: statusMeters(foe.statuses),
      ...(foe.hp > 0 ? { intent: { name: intent?.name ?? foe.intent.id, detail: describeAll(foe.intent.effects, "enemy") } } : {}),
      selectable: picking && foe.hp > 0,
    };
  });
}

export function buildView(s: Snapshot, campaign: Campaign, ui: UiState = {}): View {
  const head = SCREEN[s.screen];
  const meters: Meter[] = [{ label: "체력", value: `${s.hp} / ${campaign.maxHp}` }];
  const actions: Action[] = [];

  if (s.screen === "map") {
    const node = campaign.map[s.index];
    meters.push({ label: "덱", value: `${s.deck.length}장` });
    meters.push({ label: "부품", value: s.relics.map(id => relicText[id]?.name ?? id).join(" · ") || "없음" });
    if (node !== undefined && "choices" in node) {
      for (const choice of node.choices) {
        actions.push({
          key: `${node.node}:${choice}`,
          label: choice === "rest" ? "휴식으로" : "회수로",
          detail: choice === "rest" ? "회복 또는 도면 보강" : "부품 하나를 챙긴다",
          move: { type: "map_select", node: node.node, choice },
          tone: "primary",
        });
      }
    } else if (node !== undefined) {
      actions.push({
        key: node.node,
        label: `${NODE_LABEL[node.node] ?? node.node}으로`,
        detail: nodeKind(campaign, s.index),
        move: { type: "map_select", node: node.node },
        tone: "primary",
      });
    }
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions, glossary: [] };
  }

  if (s.screen === "reward" || s.screen === "relic") {
    const isCard = s.screen === "reward";
    const picked_terms = new Set<string>();
    for (const id of s.options) {
      const entry = isCard ? cardText[id] : relicText[id];
      const effects = isCard ? cardOf(campaign, id).effects : [];
      const detail = isCard
        ? `${cardOf(campaign, id).cost} 전력 · ${describeAll(effects)}`
        : (relicText[id]?.text ?? "");
      actions.push({
        key: id,
        label: entry?.name ?? id,
        detail,
        move: isCard ? { type: "reward_pick", card: id } : { type: "relic_pick", relic: id },
        tone: "normal",
        // 고르면 맵으로 넘어가 되돌릴 수 없다. 설명을 여기서 읽혀야 한다 (reviews/0040 F-3).
        ...(isCard && entry !== undefined ? { brief: entry.text } : {}),
        ...(isCard && effects.length > 0 ? { terms: termsOf(effects) } : {}),
      });
      for (const term of termsOf(effects)) picked_terms.add(term.name);
    }
    actions.push({
      key: "skip",
      label: "건너뛴다",
      detail: isCard ? "덱을 얇게 유지한다" : "지금은 챙기지 않는다",
      move: isCard ? { type: "reward_skip" } : { type: "relic_skip" },
      tone: "quiet",
    });
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions,
      glossary: glossaryFor(picked_terms, ["energy"]) };
  }

  if (s.screen === "rest") {
    const heal = Math.ceil(campaign.maxHp * campaign.healPercent / 100);
    actions.push({
      key: "heal",
      label: "회복",
      detail: `체력 ${heal} 회복 (최대치까지)`,
      move: { type: "rest_choose", action: "heal" },
      tone: "primary",
    });
    for (const held of s.deck) {
      if (held.upgraded) continue;
      const card = cardOf(campaign, held.card);
      actions.push({
        key: "up:" + held.id,
        label: `${cardText[held.card]?.name ?? held.card} 보강`,
        detail: describeAll(card.upgraded),
        move: { type: "rest_choose", action: "upgrade", card: held.id },
        tone: "normal",
      });
    }
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions, glossary: [],
      note: "보강한 도면은 런이 끝날 때까지 유지된다." };
  }

  if (s.screen === "battle" && s.battle !== null) {
    const battle = s.battle;
    const picked = ui.picked !== undefined && battle.zones.hand.includes(ui.picked) ? ui.picked : undefined;
    const alive = battle.enemies.filter(e => e.hp > 0);
    meters.push({ label: "전력", value: `${battle.energy} / ${campaign.rules.energy}`, tone: "cool" });
    meters.push({ label: "방벽", value: String(battle.barrier) });
    meters.push({ label: "턴", value: String(battle.turn) });

    const hand = battle.zones.hand.map(instance => {
      const held = battle.deck.find(d => d.id === instance);
      const card = cardOf(campaign, held?.card ?? "");
      const effects = held?.upgraded === true ? card.upgraded : card.effects;
      const entry = cardText[held?.card ?? ""];
      return {
        key: instance,
        name: entry?.name ?? held?.card ?? instance,
        cost: String(card.cost),
        detail: describeAll(effects),
        upgraded: held?.upgraded === true,
        playable: card.cost <= battle.energy,
        brief: entry?.text ?? "",
        terms: termsOf(effects),
      };
    });

    if (picked !== undefined) {
      const held = battle.deck.find(d => d.id === picked);
      const card = cardOf(campaign, held?.card ?? "");
      for (const foe of alive) {
        actions.push({
          key: "hit:" + foe.id,
          label: enemyText[foe.enemy]?.name ?? foe.enemy,
          detail: `${cardText[held?.card ?? ""]?.name ?? ""} 적용 · ${describeAll(held?.upgraded === true ? card.upgraded : card.effects)}`,
          move: { type: "play_card", card: picked, target: foe.id },
          tone: "primary",
        });
      }
    } else {
      for (const entry of hand) {
        if (!entry.playable) continue;
        const held = battle.deck.find(d => d.id === entry.key);
        const card = cardOf(campaign, held?.card ?? "");
        // chosen 카드이고 생존 적이 둘 이상이면 대상 지정 단계로 넘긴다.
        if (card.target === "chosen" && alive.length > 1) continue;
        const target = card.target === "chosen" ? alive[0]?.id : card.target;
        if (target === undefined) continue;
        actions.push({
          key: "play:" + entry.key,
          label: entry.name,
          detail: `${entry.cost} 전력 · ${entry.detail}`,
          move: { type: "play_card", card: entry.key, target },
          tone: "normal",
        });
      }
      actions.push({
        key: "end",
        label: "턴 종료",
        detail: "남은 손패를 버리고 상대에게 넘긴다",
        move: { type: "end_turn" },
        tone: "quiet",
      });
    }

    // 판에 올라온 것 + **곧 올라올 것**을 모은다. 맞고 나서 읽으면 늦다 (reviews/0040 F-3).
    const live = new Set<string>();
    const mark = (key: string) => { const e = statusText[key]; live.add(e?.name ?? key); };
    for (const key of Object.keys(battle.statuses)) if (battle.statuses[key as Status]) mark(key);
    for (const foe of battle.enemies) {
      for (const key of Object.keys(foe.statuses)) if (foe.statuses[key as Status]) mark(key);
      // 살아 있는 적의 **예고**에 들어 있는 상태도 지금 설명해야 한다.
      if (foe.hp > 0) for (const effect of foe.intent.effects) {
        if (effect.kind === "status") mark(effect.status);
      }
    }
    for (const entry of hand) for (const term of entry.terms) live.add(term.name);
    // 터질 때 누출을 쏟는 적이 있으면 그 규칙도 설명한다. 누출 피해와 방벽 처리가 다르다.
    const bursts = battle.enemies.some(foe =>
      foe.hp > 0 && campaign.enemies.find(e => e.id === foe.enemy)?.death !== undefined);
    const glossary = glossaryFor(live, bursts ? ["energy", "barrier", "intent", "burst"] : ["energy", "barrier", "intent"]);

    return {
      screen: s.screen, title: head.title, lead: head.lead, meters, glossary,
      foes: foesOf(s, campaign, picked !== undefined),
      you: {
        key: "player", name: "작업자", hp: `${s.hp} / ${campaign.maxHp}`,
        ratio: campaign.maxHp > 0 ? s.hp / campaign.maxHp : 0,
        barrier: battle.barrier, statuses: statusMeters(battle.statuses), selectable: false, isYou: true,
      },
      hand, actions,
      ...(picked !== undefined ? { note: "대상을 고른다." } : {}),
    };
  }

  // 승리·패배 — 입력이 닫힌다.
  meters.push({ label: "덱", value: `${s.deck.length}장` });
  return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions, glossary: [],
    note: "새로 시작하려면 아래 버튼을 누른다." };
}

/**
 * 하단 행동 목록에 **남길** 행동. 화면 안에 이미 전용 조작이 있는 수는 뺀다.
 *
 * - 손패 카드는 손패가 담당한다 (`play:`).
 * - 대상 지정 중에는 적 카드 안의 "이 대상" 버튼이 담당한다 (`hit:`).
 *
 * 같은 수를 두 군데 두면 탭 정지가 두 배가 되고 어느 쪽을 눌러야 하는지 모호해진다
 * (reviews/0034 C-4). 적 카드에 버튼이 실제로 그려지는 조건(`selectable`)에서
 * 집합을 만들므로, 그 조건이 바뀌면 이 규칙도 함께 따라간다.
 */
export function listedActions(view: View): readonly Action[] {
  if (view.screen !== "battle") return view.actions;
  const inline = new Set(view.foes.filter(foe => foe.selectable).map(foe => "hit:" + foe.key));
  return view.actions.filter(action => !action.key.startsWith("play:") && !inline.has(action.key));
}

/** 런 하나. `createRun` 의 반환 타입이다. */
export type Run = ReturnType<typeof createRun>;

/**
 * 지금 되돌릴 수 있는 수의 개수.
 *
 * **직전 `map_select` 다음까지만** 되돌린다. 맵에 도착하면 그 구역은 닫힌다.
 * 두 가지를 동시에 지키는 선이다:
 *
 * 1. 폐로의 전제 — "고른 길은 닫히고, 덱은 그 선택의 기록으로 남는다."
 * 2. **저장 체크포인트를 거슬러 올라가지 않는다.** 세이브는 맵 화면에서만 쓰므로
 *    (REQ-50), 맵을 넘어 되돌리면 저장소가 메모리보다 앞서게 된다. 그 상태로
 *    새로고침하면 이미 무른 선택이 되살아난다. 범위를 구역 안으로 묶으면
 *    그 불일치가 **생길 수 없다.** (Codex 설계 질의 3번 답변)
 */
export function undoDepth(run: Run): number {
  if (run.snapshot() === undefined) return 0;
  // 맵 화면에서는 되돌리지 않는다 — 방금 저장된 지점이다.
  if (run.snapshot()?.screen === "map") return 0;
  const commands = run.record().commands;
  let depth = 0;
  for (let i = commands.length - 1; i >= 0; i--) {
    if (commands[i]?.type === "map_select") break;
    depth++;
  }
  // run_start 는 지우지 않는다. 그것까지 세었다면 하나 뺀다.
  return commands[0]?.type === "run_start" && depth >= commands.length ? depth - 1 : depth;
}

/**
 * 직전 명령 하나를 무른 **새 런**을 만든다. 되돌리기를 명령으로 만들지 않는다 —
 * 짧아진 입력 로그를 처음부터 재생할 뿐이므로 §5.2 결정론과 §5.4 레코더 소유권이
 * 그대로 유지된다. 기존 ID 를 그대로 재생해야 trace 가 같아진다.
 *
 * 실패하면 `undefined` 를 돌려주고 **호출자는 기존 런을 그대로 둔다.**
 */
export function undo(campaign: Campaign, run: Run): Run | undefined {
  if (undoDepth(run) <= 0) return undefined;
  const commands = run.record().commands;
  const candidate = createRun(campaign);
  for (const command of commands.slice(0, -1)) {
    // 재생에서는 새 ID 를 발급하지 않는다. 원래 ID 를 그대로 쓴다.
    if (!candidate.dispatch(command)) return undefined;
  }
  return candidate;
}

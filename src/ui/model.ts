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

import type { Campaign, createRun, RunCommand, Snapshot } from "../core/map.ts";
import type { Card, Effect, Status } from "../core/types.ts";
import { cardText, enemyText, intentText, relicText, statusText } from "../content/text/ko.ts";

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
};

export type Meter = { readonly label: string; readonly value: string; readonly tone?: "warn" | "cool" };
export type Combatant = {
  readonly key: string;
  readonly name: string;
  readonly hp: string;
  readonly ratio: number;
  readonly barrier: number;
  readonly statuses: readonly Meter[];
  readonly intent?: { readonly name: string; readonly detail: string };
  readonly selectable: boolean;
};

export type View = {
  readonly screen: Snapshot["screen"];
  readonly title: string;
  readonly lead: string;
  readonly meters: readonly Meter[];
  readonly foes: readonly Combatant[];
  readonly you?: Combatant;
  readonly hand: readonly { readonly key: string; readonly name: string; readonly cost: string;
    readonly detail: string; readonly upgraded: boolean; readonly playable: boolean }[];
  readonly actions: readonly Action[];
  readonly note?: string;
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

/** 효과 한 줄 요약. 수치는 선언에서 읽고 이름만 표시 데이터에서 가져온다. */
export function describe(effect: Effect): string {
  if (effect.kind === "draw") return `도면 ${effect.amount}장`;
  const scope = effect.target === "all" ? "전체 " : "";
  if (effect.kind === "status") return `${scope}${statusText[effect.status] ?? effect.status} ${effect.amount}`;
  return effect.kind === "attack" ? `${scope}피해 ${effect.amount}` : `방벽 ${effect.amount}`;
}

export function describeAll(effects: readonly Effect[]): string {
  return effects.map(describe).join(" · ");
}

function statusMeters(statuses: Partial<Record<Status, number>>): Meter[] {
  const order: Status[] = ["leak", "overheat", "power", "weak", "vulnerable"];
  return order.flatMap(key => {
    const amount = statuses[key];
    if (amount === undefined || amount === 0) return [];
    const tone = key === "overheat" || key === "leak" ? "warn" as const : "cool" as const;
    return [{ label: statusText[key] ?? key, value: String(amount), tone }];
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
      ...(foe.hp > 0 ? { intent: { name: intent?.name ?? foe.intent.id, detail: describeAll(foe.intent.effects) } } : {}),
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
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions };
  }

  if (s.screen === "reward" || s.screen === "relic") {
    const isCard = s.screen === "reward";
    for (const id of s.options) {
      const entry = isCard ? cardText[id] : relicText[id];
      const detail = isCard
        ? `${cardOf(campaign, id).cost} 전력 · ${describeAll(cardOf(campaign, id).effects)}`
        : (relicText[id]?.text ?? "");
      actions.push({
        key: id,
        label: entry?.name ?? id,
        detail,
        move: isCard ? { type: "reward_pick", card: id } : { type: "relic_pick", relic: id },
        tone: "normal",
      });
    }
    actions.push({
      key: "skip",
      label: "건너뛴다",
      detail: isCard ? "덱을 얇게 유지한다" : "지금은 챙기지 않는다",
      move: isCard ? { type: "reward_skip" } : { type: "relic_skip" },
      tone: "quiet",
    });
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions };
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
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions,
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
      return {
        key: instance,
        name: cardText[held?.card ?? ""]?.name ?? held?.card ?? instance,
        cost: String(card.cost),
        detail: describeAll(effects),
        upgraded: held?.upgraded === true,
        playable: card.cost <= battle.energy,
      };
    });

    if (picked !== undefined) {
      const held = battle.deck.find(d => d.id === picked);
      const card = cardOf(campaign, held?.card ?? "");
      for (const foe of alive) {
        actions.push({
          key: "hit:" + foe.id,
          label: enemyText[foe.enemy]?.name ?? foe.enemy,
          detail: `${cardText[held?.card ?? ""]?.name ?? ""} 적용`,
          move: { type: "play_card", card: picked, target: foe.id },
          tone: "primary",
        });
      }
      void card;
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

    return {
      screen: s.screen, title: head.title, lead: head.lead, meters,
      foes: foesOf(s, campaign, picked !== undefined),
      you: {
        key: "player", name: "작업자", hp: `${s.hp} / ${campaign.maxHp}`,
        ratio: campaign.maxHp > 0 ? s.hp / campaign.maxHp : 0,
        barrier: battle.barrier, statuses: statusMeters(battle.statuses), selectable: false,
      },
      hand, actions,
      ...(picked !== undefined ? { note: "대상을 고른다." } : {}),
    };
  }

  // 승리·패배 — 입력이 닫힌다.
  meters.push({ label: "덱", value: `${s.deck.length}장` });
  return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions,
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

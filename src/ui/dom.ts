/**
 * DOM 칠하기 — 뷰모델을 화면에 그린다. 판단은 하지 않는다.
 *
 * - 콘텐츠 문자열은 **전부 textContent** 로 넣는다. `innerHTML` 을 쓰지 않는다 (CLAUDE.md §6.3).
 * - 조작 요소는 전부 `<button type="button">` 이다. div 를 눌러서 쓰지 않는다.
 * - 최소 터치 영역과 보이는 focus 는 styles/base.css 의 `--tap` 과 `:focus-visible` 이 맡는다.
 */

import { listedActions } from "./model.ts";
import type { Action, Combatant, Meter, View } from "./model.ts";

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, className?: string, text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function meterList(meters: readonly Meter[]): HTMLElement {
  const list = el("dl", "meters");
  for (const meter of meters) {
    const row = el("div", "meter" + (meter.tone !== undefined ? ` meter--${meter.tone}` : ""));
    row.append(el("dt", "meter-label", meter.label));
    row.append(el("dd", "meter-value", meter.value));
    list.append(row);
  }
  return list;
}

function combatantCard(unit: Combatant, onPick?: (key: string) => void): HTMLElement {
  const host = el("div", "unit" + (unit.selectable ? " unit--selectable" : ""));
  host.append(el("p", "unit-name", unit.name));
  host.append(el("p", "unit-hp", unit.hp));

  const bar = el("div", "bar");
  const fill = el("div", "bar-fill");
  // 폭은 연출이지 상태가 아니다. 값은 snapshot 에서만 온다.
  fill.style.width = `${Math.max(0, Math.min(1, unit.ratio)) * 100}%`;
  bar.append(fill);
  // 바로 위 .unit-hp 가 같은 수치를 글로 읽어 준다. 막대는 장식이다 (reviews/0034 C-4).
  bar.setAttribute("aria-hidden", "true");
  host.append(bar);

  if (unit.barrier > 0) host.append(el("p", "unit-barrier", `방벽 ${unit.barrier}`));
  if (unit.statuses.length > 0) host.append(meterList(unit.statuses));
  if (unit.intent !== undefined) {
    const intent = el("p", "unit-intent");
    intent.append(el("span", "intent-name", unit.intent.name));
    intent.append(document.createTextNode(" · " + unit.intent.detail));
    host.append(intent);
  }

  if (unit.selectable && onPick !== undefined) {
    // 보이는 글자가 접근성 이름에 그대로 들어가야 한다 — aria-label 로 갈아치우지 않는다.
    const pick = el("button", "btn btn--target", `이 대상: ${unit.name}`);
    pick.type = "button";
    pick.dataset["target"] = unit.key;
    pick.addEventListener("click", () => onPick(unit.key));
    host.append(pick);
  }
  return host;
}

function handList(view: View, onPick: (key: string) => void): HTMLElement {
  const list = el("ul", "hand");
  for (const card of view.hand) {
    const item = el("li", "card" + (card.playable ? "" : " card--locked") + (card.upgraded ? " card--up" : ""));
    const button = el("button", "card-face");
    button.type = "button";
    button.disabled = !card.playable;
    button.append(el("span", "card-cost", card.cost));
    button.append(el("span", "card-name", card.name + (card.upgraded ? "+" : "")));
    button.append(el("span", "card-detail", card.detail));
    // Tab 에서 빠지는 disabled 버튼이라 이유를 **화면에도** 적는다.
    if (!card.playable) item.append(el("p", "card-why", "전력 부족"));
    button.addEventListener("click", () => onPick(card.key));
    item.append(button);
    list.append(item);
  }
  return list;
}

function actionList(actions: readonly Action[], onAct: (action: Action) => void): HTMLElement {
  const group = el("div", "actions");
  for (const action of actions) {
    const button = el("button", `btn btn--${action.tone}`);
    button.type = "button";
    button.append(el("span", "btn-label", action.label));
    if (action.detail.length > 0) button.append(el("span", "btn-detail", action.detail));
    button.addEventListener("click", () => onAct(action));
    group.append(button);
  }
  return group;
}

export type Handlers = {
  readonly onAct: (action: Action) => void;
  readonly onPickCard: (key: string) => void;
  readonly onPickTarget: (key: string) => void;
  readonly onRestart: () => void;
};

/** 그린 뒤 포커스를 둘 자리를 돌려준다. 대상 선택 중이면 첫 대상 버튼이다. */
export function paint(host: HTMLElement, view: View, handlers: Handlers): HTMLElement | null {
  const root = el("section", `screen screen--${view.screen}`);
  root.setAttribute("aria-labelledby", "screen-title");

  const title = el("h2", "screen-title", view.title);
  title.id = "screen-title";
  // 화면이 통째로 갈리므로 포커스를 받을 자리가 필요하다 (reviews/0034 F-2).
  title.tabIndex = -1;
  root.append(title);
  root.append(el("p", "screen-lead", view.lead));
  root.append(meterList(view.meters));

  if (view.foes.length > 0) {
    const field = el("div", "field");
    field.setAttribute("role", "group");
    field.setAttribute("aria-label", "교전 상대");
    for (const foe of view.foes) field.append(combatantCard(foe, handlers.onPickTarget));
    root.append(field);
  }
  if (view.you !== undefined) {
    const mine = el("div", "field field--mine");
    mine.setAttribute("role", "group");
    mine.setAttribute("aria-label", "작업자");
    mine.append(combatantCard(view.you));
    root.append(mine);
  }
  if (view.hand.length > 0) root.append(handList(view, handlers.onPickCard));
  // 화면 안에 전용 조작이 있는 수는 하단 목록에서 뺀다 (규칙은 model.ts 에 있다).
  const listed = listedActions(view);
  if (listed.length > 0) root.append(actionList(listed, handlers.onAct));

  if (view.screen === "victory" || view.screen === "defeat") {
    const again = el("button", "btn btn--primary", "다시 시작");
    again.type = "button";
    again.addEventListener("click", handlers.onRestart);
    const group = el("div", "actions");
    group.append(again);
    root.append(group);
  }
  if (view.note !== undefined) root.append(el("p", "screen-note", view.note));

  host.replaceChildren(root);
  const firstTarget = root.querySelector<HTMLButtonElement>(".btn--target");
  return firstTarget ?? title;
}

/**
 * 보조기기 알림. **제목은 보내지 않는다** — 전환 때 제목에 포커스를 주므로
 * 같은 문장을 live 로 또 보내면 두 번 읽힌다 (reviews/0034 F-2).
 * 포커스로 전달되지 않는 변경분(저장 실패, 선택 중인 카드)만 보낸다.
 */
export function announce(message: string): void {
  const live = document.getElementById("live");
  if (live === null) return;
  live.textContent = message;
}

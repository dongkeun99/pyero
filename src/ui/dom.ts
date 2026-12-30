/**
 * DOM 칠하기 — 뷰모델을 화면에 그린다. 판단은 하지 않는다.
 *
 * - 콘텐츠 문자열은 **전부 textContent** 로 넣는다. `innerHTML` 을 쓰지 않는다 (CLAUDE.md §6.3).
 * - 조작 요소는 전부 `<button type="button">` 이다. div 를 눌러서 쓰지 않는다.
 * - 최소 터치 영역과 보이는 focus 는 styles/base.css 의 `--tap` 과 `:focus-visible` 이 맡는다.
 */

import { listedActions } from "./model.ts";
import type { Action, Combatant, Guide, Meter, Term, View } from "./model.ts";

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
    // 규칙 설명이 있으면 보조기기에도 읽히게 둔다. 화면에는 용어집이 따로 나온다.
    if (meter.help !== undefined) {
      const help = el("dd", "meter-help sr-only", meter.help);
      row.append(help);
    }
    list.append(row);
  }
  return list;
}

/** 아래를 가리키는 화살표. 열리면 위를 보도록 CSS 가 돌린다. 장식이라 보조기기에서 숨긴다. */
function chevron(): HTMLElement {
  const mark = el("span", "chev");
  mark.setAttribute("aria-hidden", "true");
  return mark;
}

/**
 * 화면 우측 설명 패널. **2단 접힘**이다 —
 * 묶음(용어 설명 / 카드 설명)을 열면 항목이 나오고, 항목을 열면 설명이 나온다.
 *
 * 접힘 상태는 호출자가 넘기는 집합이 들고 있다. paint 는 DOM 을 통째로 새로 만들기 때문에
 * UI 쪽에 상태가 남아 있지 않으면 수를 둘 때마다 열어 둔 설명이 닫힌다.
 */
function guidePanel(guides: readonly Guide[], open: ReadonlySet<string>,
                    onToggle: (key: string, isOpen: boolean) => void): HTMLElement {
  const aside = el("aside", "guides");
  aside.setAttribute("aria-label", "설명");
  for (const guide of guides) {
    const box = el("details", "guide");
    box.open = open.has(guide.key);
    const head = el("summary", "guide-head");
    head.append(el("span", "guide-title", guide.title));
    head.append(chevron());
    box.append(head);
    box.addEventListener("toggle", () => onToggle(guide.key, box.open));

    // 항목은 **이 묶음 안에서만** 스크롤한다. 머리글은 고정된다.
    const body = el("div", "guide-body");
    for (const item of guide.items) {
      const row = el("details", "guide-item");
      const itemKey = guide.key + ":" + item.key;
      row.open = open.has(itemKey);
      const label = el("summary", "guide-name");
      const word = el("span", "guide-word", item.name);
      // 전력은 이름 **바로 오른쪽**에 작게 붙인다 (오너 4차 판정). 화살표는 줄 끝이다.
      if (item.cost !== undefined) word.append(el("span", "guide-cost", item.cost + " 전력"));
      label.append(word);
      label.append(chevron());
      row.append(label);
      row.append(el("p", "guide-text", item.text));
      row.addEventListener("toggle", () => onToggle(itemKey, row.open));
      body.append(row);
    }
    box.append(body);
    aside.append(box);
  }
  return aside;
}


function combatantCard(unit: Combatant, onPick?: (key: string) => void): HTMLElement {
  const host = el("div", "unit" + (unit.selectable ? " unit--selectable" : "") + (unit.isYou === true ? " unit--you" : ""));
  const name = el("p", "unit-name", unit.name);
  // 오너가 첫 판에서 누가 자기인지 몰랐다. 이름 옆에 바로 표시한다.
  if (unit.isYou === true) name.append(el("span", "unit-you", "나"));
  host.append(name);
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
    // "다음 동작: 후려치기(나에게 피해 7)" — 무엇이 **다음에** 올지가 먼저 읽혀야 한다.
    const intent = el("p", "unit-intent");
    intent.append(el("span", "intent-lead", "다음 동작: "));
    intent.append(el("span", "intent-name", unit.intent.name));
    if (unit.intent.detail.length > 0) {
      intent.append(document.createTextNode("(" + unit.intent.detail + ")"));
    }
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
    const row = el("div", "choice");
    const button = el("button", `btn btn--${action.tone}`);
    button.type = "button";
    button.append(el("span", "btn-label", action.label));
    if (action.detail.length > 0) button.append(el("span", "btn-detail", action.detail));
    button.addEventListener("click", () => onAct(action));
    row.append(button);

    group.append(row);
  }
  return group;
}

export type Handlers = {
  readonly onAct: (action: Action) => void;
  readonly onPickCard: (key: string) => void;
  readonly onPickTarget: (key: string) => void;
  readonly onRestart: () => void;
  /** 직전 수를 무른다. undefined 면 지금 무를 수 없다. */
  readonly onUndo?: () => void;
  /** 타이틀로 나간다. 되돌릴 수 없는 이동이라 두 번 눌러야 한다. */
  readonly onLeave?: () => void;
  /** 설명 접힘 상태를 UI 쪽에 기록한다. 게임 상태가 아니므로 dispatch 하지 않는다. */
  readonly onToggleGuide?: (key: string, isOpen: boolean) => void;
};

/** 화면 위쪽 조작줄. 게임 조작이 아니라 **세션 조작**이라 손패와 떼어 놓는다. */
function topBar(view: View, handlers: Handlers, leaving: boolean, warning?: string): HTMLElement {
  const bar = el("div", "topbar");
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "화면 조작");

  if (handlers.onLeave !== undefined) {
    const leave = el("button", "btn btn--quiet btn--small", leaving ? "나가기" : "메인으로");
    leave.type = "button";
    leave.dataset["leave"] = leaving ? "confirm" : "ask";
    // 브라우저 confirm 은 쓰지 않는다 — 모달이 화면을 막고 보조기기 흐름을 끊는다.
    // 대신 같은 버튼이 두 번째 누름에서 확정된다. 안내는 아래 줄에 글로 나온다.
    leave.addEventListener("click", () => handlers.onLeave?.());
    bar.append(leave);
  }
  if (handlers.onUndo !== undefined) {
    const undo = el("button", "btn btn--quiet btn--small", "되돌리기");
    undo.type = "button";
    undo.dataset["undo"] = "1";
    undo.addEventListener("click", () => handlers.onUndo?.());
    bar.append(undo);
  }
  // 확인 안내는 **버튼 옆**에 둔다. 화면 끝에 붙이면 손패가 길 때 멀어진다 (reviews/0040 F-5).
  if (leaving && warning !== undefined) bar.append(el("p", "topbar-warn", warning));
  void view;
  return bar;
}

/** 그린 뒤 포커스를 둘 자리를 돌려준다. 대상 선택 중이면 첫 대상 버튼이다. */
export function paint(host: HTMLElement, view: View, handlers: Handlers, leaving = false, warning?: string,
                      openGuides: ReadonlySet<string> = new Set()): HTMLElement | null {
  const root = el("section", `screen screen--${view.screen}`);
  root.setAttribute("aria-labelledby", "screen-title");

  // 좌측 상단. 제목보다 앞에 둬야 Tab 순서에서도 먼저 잡힌다.
  if (handlers.onLeave !== undefined || handlers.onUndo !== undefined) {
    root.append(topBar(view, handlers, leaving, warning));
  }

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

  if (view.guides.length > 0 && handlers.onToggleGuide !== undefined) {
    const layout = el("div", "layout");
    layout.append(root);
    layout.append(guidePanel(view.guides, openGuides, handlers.onToggleGuide));
    host.replaceChildren(layout);
    const aimed = layout.querySelector(".btn--target");
    return aimed instanceof HTMLElement ? aimed : title;
  }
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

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

/**
 * 화면 안 확인 상자. 브라우저 `confirm` 은 쓰지 않는다 —
 * 모달이 화면을 막고 보조기기 흐름을 끊는다 (reviews/0034 에서 같은 판단을 했다).
 *
 * 포커스를 상자 안에 가두고 Escape 로 취소한다. 취소가 기본이다.
 */
export type Choice = {
  readonly title: string;
  /** 본문. **한 줄이 한 항목**이다 — 줄바꿈은 배열로 표현한다 (오너 9차 판정). */
  readonly body: readonly string[];
  /** 본문에서 **강조할 조각**. 그 글자만 굵게·다른 색으로 그린다. 카드 이름 같은 것. */
  readonly mark?: string;
  readonly cancel: string;
  readonly confirm: string;
};

export function askModal(host: HTMLElement, choice: Choice,
                         onCancel: () => void, onConfirm: () => void): () => void {
  const veil = el("div", "veil");
  const box = el("div", "modal");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");

  const title = el("h3", "modal-title", choice.title);
  title.id = "modal-title";
  box.setAttribute("aria-labelledby", title.id);
  box.append(title);
  // 줄마다 따로 문단을 만든다. **강조 조각도 textContent 로만 넣는다** — innerHTML 금지(§6.3).
  const mark = choice.mark;
  for (const line of choice.body) {
    const paragraph = el("p", "modal-body");
    const at = mark === undefined || mark.length === 0 ? -1 : line.indexOf(mark);
    if (mark === undefined || at < 0) {
      paragraph.textContent = line;
    } else {
      paragraph.append(document.createTextNode(line.slice(0, at)));
      paragraph.append(el("strong", "modal-mark", mark));
      paragraph.append(document.createTextNode(line.slice(at + mark.length)));
    }
    box.append(paragraph);
  }

  const row = el("div", "modal-row");
  const no = el("button", "btn btn--quiet", choice.cancel);
  no.type = "button";
  const yes = el("button", "btn btn--primary", choice.confirm);
  yes.type = "button";
  // 왼쪽이 취소, 오른쪽이 확정이다 (오너 6차 판정).
  row.append(no);
  row.append(yes);
  box.append(row);
  veil.append(box);

  // 뒤쪽을 막기 **전에** 부른 자리를 잡아 둔다. inert 를 씌운 뒤에 읽으면
  // 브라우저가 포커스를 이미 옮긴 뒤일 수 있다 (reviews/0070 F-1).
  const caller = document.activeElement;

  let done = false;
  /**
   * 닫기는 **한 곳으로 모은다.** 전에는 Esc 와 배경 클릭이 `close(onCancel)` 을 직접 불러
   * 배경 복원과 포커스 복귀를 건너뛰었고, 그래서 상자는 사라지는데 뒤쪽이 `inert` 로 남아
   * **다음 재렌더까지 게임을 조작할 수 없었다** (reviews/0070 F-1). 취소 버튼만 복원 경로를
   * 지났기 때문에 눈에 띄지 않았다. 이제 모든 경로가 같은 뒷정리를 거친다.
   */
  const close = (run: () => void) => {
    if (done) return;
    done = true;
    veil.remove();
    document.removeEventListener("keydown", onKey, true);
    restore();
    if (caller instanceof HTMLElement && caller.isConnected) caller.focus();
    run();
  };
  function onKey(event: KeyboardEvent): void {
    if (event.key === "Escape") { event.preventDefault(); close(onCancel); return; }
    if (event.key !== "Tab") return;
    // 포커스를 상자 안에 가둔다.
    const inside = document.activeElement === no || document.activeElement === yes;
    if (!inside) { event.preventDefault(); no.focus(); return; }
    event.preventDefault();
    (document.activeElement === no ? yes : no).focus();
  }
  // 바깥을 눌러도 취소한다. 실수로 확정되지 않게 기본은 취소다.
  veil.addEventListener("click", event => { if (event.target === veil) close(onCancel); });
  document.addEventListener("keydown", onKey, true);

  // 뒤쪽은 조작 대상이 아니다. inert 를 받지 못하는 브라우저를 위해 aria-hidden 도 둔다.
  const behind = [...host.children].filter(node => node !== veil);
  for (const node of behind) {
    if (node instanceof HTMLElement) { node.inert = true; node.setAttribute("aria-hidden", "true"); }
  }
  const restore = () => {
    for (const node of behind) {
      if (node instanceof HTMLElement) { node.inert = false; node.removeAttribute("aria-hidden"); }
    }
  };

  host.append(veil);
  no.focus();

  // 네 경로(취소·확정·Escape·배경)가 **모두 같은 `close`** 를 지난다. 뒷정리는 그 안에 있다.
  no.addEventListener("click", () => close(onCancel));
  yes.addEventListener("click", () => close(onConfirm));

  /** 바깥에서 강제로 닫는다. **리스너를 반드시 정리**해야 Tab 이 막히지 않는다. */
  return () => close(() => { /* 조용히 닫는다 — 취소도 확정도 아니다 */ });
}

/** 아래를 가리키는 화살표. 열리면 위를 보도록 CSS 가 돌린다. 장식이라 보조기기에서 숨긴다. */
function chevron(): HTMLElement {
  const mark = el("span", "chev");
  mark.setAttribute("aria-hidden", "true");
  return mark;
}

/**
 * 펼친 항목을 **그 자리에서 보이게** 올린다 (오너 9차 판정).
 *
 * 설명 본문은 `overflow-y: auto` 로 잘리므로, 아래쪽까지 스크롤한 상태에서 단어를 누르면
 * 펼쳐진 글이 보이지 않는 곳에 생긴다. **컨테이너만** 움직인다 —
 * `scrollIntoView` 는 페이지까지 끌고 가므로 쓰지 않는다.
 */
function revealIn(box: HTMLElement, row: HTMLElement): void {
  const inner = row.getBoundingClientRect();
  const outer = box.getBoundingClientRect();
  // 위로 벗어났거나 아래로 넘치면 **항목의 머리를 상자 맨 위에** 붙인다.
  // 그래야 펼쳐진 본문이 처음부터 보인다.
  if (inner.top < outer.top || inner.bottom > outer.bottom) {
    box.scrollTop += inner.top - outer.top;
  }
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
    // 상자마다 자기 영역만 가진다. 바깥에는 스크롤이 없다 (오너 6차 판정).
    const box = el("details", "guide");
    box.setAttribute("aria-label", guide.title);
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
      row.addEventListener("toggle", () => {
        onToggle(itemKey, row.open);
        if (row.open) revealIn(body, row);
      });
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

/**
 * 손패 격자의 **열 수**. 3장 이하는 한 줄, 그보다 많으면 `ceil(n/2)` 다 (오너 9차 판정).
 * 4→2, 5→3, 6→3, 7→4, 8→4 … 가 되어 줄이 고르게 나뉘고 **마지막 한 장이 혼자 늘어나지 않는다.**
 * 다섯 열을 넘기면 카드가 너무 좁아지므로 거기서 묶는다.
 */
export function handColumns(count: number): number {
  if (count <= 0) return 1;
  if (count <= 3) return count;
  return Math.min(5, Math.ceil(count / 2));
}

function handList(view: View, onPick: (key: string) => void): HTMLElement {
  const list = el("ul", "hand");
  // 폭은 CSS 가 정하고 **열 수만** 넘긴다. 연출 값이지 게임 상태가 아니다 (§5.4).
  list.style.setProperty("--cards", String(handColumns(view.hand.length)));
  for (const card of view.hand) {
    const item = el("li", "card" + (card.playable ? "" : " card--locked") + (card.upgraded ? " card--up" : ""));
    const button = el("button", "card-face");
    button.type = "button";
    button.disabled = !card.playable;
    button.append(el("span", "card-cost", card.cost));
    button.append(el("span", "card-name", card.name + (card.upgraded ? "+" : "")));
    button.append(el("span", "card-detail", card.detail));
    // 전력이 모자라면 **화면에는 흐림과 비활성으로만** 말한다 (오너 8차 판정).
    // 문구를 얹으면 카드 앞면이 좁아지고 비용·전력과 같은 말을 세 번 하게 된다.
    // 다만 **보조기기에서는 남긴다** — disabled 버튼은 Tab 에서 빠져 색만으로는 이유가 안 간다.
    // 눈에 보이는 글자는 아니므로 "문구 삭제"와 어긋나지 않는다.
    if (!card.playable) button.append(el("span", "sr-only", "전력 부족"));
    button.addEventListener("click", () => onPick(card.key));
    item.append(button);

    list.append(item);
  }
  return list;
}

/** 아이콘 글리프. 장식이라 보조기기에서 숨긴다 — 이름은 옆 글자가 말한다. */
function glyph(mark: string): HTMLElement {
  const icon = el("span", "ico", mark);
  icon.setAttribute("aria-hidden", "true");
  return icon;
}

/**
 * 머리 쪽에 인라인으로 놓는 작은 버튼 (오너 9차 판정).
 * 하단 목록과 달리 **한 줄에 아이콘 + 이름**만 둔다. 설명은 title 로 남긴다.
 */
function inlineButton(action: Action, mark: string, onAct: (action: Action) => void): HTMLElement {
  const button = el("button", "inline-btn");
  button.type = "button";
  button.append(glyph(mark));
  button.append(el("span", "inline-label", action.label));
  if (action.detail.length > 0) {
    // **`title` 만으로는 부족하다** (reviews/0075 F-4). 터치와 키보드 사용자는 title 을 보지
    // 못하는데, 새로고침은 교전과 보상에서 **이름이 같고 버리는 범위와 횟수가 다르다.**
    // 보조기기에는 `aria-describedby` 로 범위를 읽히고, 포인터에는 title 을 남긴다.
    const about = el("span", "sr-only", action.detail);
    about.id = "about-" + action.key.replace(/[^a-zA-Z0-9_-]/g, "-");
    button.append(about);
    button.setAttribute("aria-describedby", about.id);
    button.setAttribute("title", action.detail);
  }
  button.addEventListener("click", () => onAct(action));
  return button;
}

/** 인라인 슬롯에 놓을 행동을 키로 뽑는다. 없으면 undefined 다. */
function pick(view: View, key: string): Action | undefined {
  return view.actions.find(a => a.key === key);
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
  /** 방금 저장됐는지. 제목 오른쪽에 표시한다 (오너 6차 판정). */
  readonly savedMark?: string;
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
  // 제목과 한 줄에 둔다. 저장이 언제 일어나는지 플레이어가 볼 수 있어야 한다.
  //
  // **표시 유무와 무관하게 같은 구조를 그린다.** 전에는 표시가 있을 때만 `.screen-head` 로
  // 감쌌다. 구조가 바뀌는 것 자체는 실측에서 0px 였고 (reviews/0063 F-1 — `.screen` 이 이미
  // flex 라 상쇄될 margin 이 없다) 밀림 12.67px 은 전부 `.saved-mark` 의 UA 기본 margin 에서
  // 나왔다. 그래도 구조를 고정하는 이유는 **대역에서 검증 가능한 불변식**이 되기 때문이다 —
  // 레이아웃을 모르는 node 시험도 "표시 유무로 트리가 달라지지 않는다"는 잡을 수 있다.
  //
  // 빈 `role="status"` 를 늘 두는 것이 낭독을 보장하지는 **않는다.** 아래 `replaceChildren` 이
  // 화면을 통째로 갈아 이 노드도 매번 새로 만들어지기 때문이다 (reviews/0064 F-2).
  // 낭독을 보장하려면 `index.html` 의 살아 있는 `#live` 로 보내야 한다 — 이번 범위 밖이다.
  const head = el("div", "screen-head");
  head.append(title);
  const mark = el("p", "saved-mark", handlers.savedMark ?? "");
  mark.setAttribute("role", "status");
  head.append(mark);
  root.append(head);
  // 머리글 줄 오른쪽 끝에 **교전 조작**을 붙인다 (오너 9차 판정: 한 화면에 모두 보이게).
  // 턴 종료를 하단 목록까지 내려가서 찾지 않아도 된다.
  const endTurn = pick(view, "end");
  const handRefresh = pick(view, "refresh");
  if (endTurn !== undefined || handRefresh !== undefined) {
    const line = el("div", "lead-row");
    line.append(el("p", "screen-lead", view.lead));
    const side = el("div", "lead-actions");
    if (handRefresh !== undefined) side.append(inlineButton(handRefresh, "↻", handlers.onAct));
    if (endTurn !== undefined) side.append(inlineButton(endTurn, "⏭", handlers.onAct));
    line.append(side);
    root.append(line);
  } else {
    root.append(el("p", "screen-lead", view.lead));
  }
  // 종료 화면의 안내는 **버튼보다 위**에 둔다. 아래에 두면 "아래 버튼을 누른다" 가
  // 가리키는 버튼이 정작 자기 위에 있게 된다 (오너 8차 판정).
  const terminal = view.screen === "victory" || view.screen === "defeat";
  if (terminal && view.note !== undefined) root.append(el("p", "screen-note", view.note));
  // 보상 화면은 **계기판 줄 오른쪽 끝**에 새로고침과 건너뛰기를 둔다 (오너 8·9차 판정).
  const reroll = pick(view, "reroll");
  const skip = view.screen === "reward" ? pick(view, "skip") : undefined;
  if (reroll !== undefined || skip !== undefined) {
    const row = el("div", "meter-row");
    row.append(meterList(view.meters));
    const side = el("div", "lead-actions");
    if (reroll !== undefined) side.append(inlineButton(reroll, "↻", handlers.onAct));
    if (skip !== undefined) side.append(inlineButton(skip, "→", handlers.onAct));
    row.append(side);
    root.append(row);
  } else {
    root.append(meterList(view.meters));
  }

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
    const again = el("button", "btn btn--primary", "다시하기");
    again.type = "button";
    again.addEventListener("click", handlers.onRestart);
    const group = el("div", "actions");
    group.append(again);
    root.append(group);
  }
  if (!terminal && view.note !== undefined) root.append(el("p", "screen-note", view.note));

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

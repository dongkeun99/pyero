/**
 * paint() 를 node 에서 돌리기 위한 **최소 DOM 대역**.
 *
 * 이것은 브라우저가 아니다. 레이아웃·CSS·실제 포커스는 흉내 내지 않는다.
 * 잡으려는 것은 하나다 — **paint 가 무엇을 만들고 무엇을 안 만드는가.**
 * 소스 문자열 검사로는 "함수는 있는데 호출하지 않는" 경우를 못 잡는다
 * (reviews/0046 F-6: layout.append(guidePanel(...)) 를 통째로 지워도 시험이 통과했다).
 *
 * 브라우저에서만 확인되는 것(폭·겹침·스크롤·실제 포커스 이동)은 여전히 실측이 필요하다.
 */

export type StubNode = {
  tag: string;
  className: string;
  textContent: string;
  id: string;
  type: string;
  tabIndex: number;
  disabled: boolean;
  open: boolean;
  readonly dataset: Record<string, string>;
  /**
   * `style` 대역. 값 대입과 `setProperty` 둘 다 받는다 —
   * `paint` 가 손패 열 수를 `--cards` 사용자 속성으로 넘긴다 (오너 9차 판정).
   */
  readonly style: Record<string, string> & { setProperty(name: string, value: string): void };
  readonly attrs: Record<string, string>;
  readonly children: StubNode[];
  readonly listeners: Record<string, (() => void)[]>;
  childElementCount: number;
  /** 확인 상자가 쓰는 것들. 대역이라 실제 레이아웃은 없다. */
  inert: boolean;
  isConnected: boolean;
  parent: StubNode | undefined;
  remove(): void;
  append(...nodes: StubNode[]): void;
  replaceChildren(...nodes: StubNode[]): void;
  setAttribute(name: string, value: string): void;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): void;
  addEventListener(name: string, fn: () => void): void;
  focus(): void;
  querySelector(selector: string): StubNode | null;
  querySelectorAll(selector: string): StubNode[];
};

/** 한 조각(".a" · "#id" · "tag")이 이 노드에 맞는가. */
function matchesOne(node: StubNode, part: string): boolean {
  if (part.startsWith(".")) return node.className.split(" ").includes(part.slice(1));
  if (part.startsWith("#")) return node.id === part.slice(1);
  return node.tag === part;
}

/**
 * `".a"` · `"tag"` · `".a, .b"` 에 더해 **후손 선택자** `".a .b"` 까지 본다.
 *
 * 전에는 한 조각만 해석해서 `".unit--selectable .unit-pick"` 이 **아무것도 찾지 못했다** —
 * `paint` 의 반환값(초점 대상)이 그 선택자를 쓰는데, 대역에서는 늘 제목이 돌아와
 * **두 반환을 `title` 로 바꿔도 시험이 통과했다** (reviews/0085 F-1).
 * 조합·형제 결합자(`>`, `+`, `~`)와 속성 선택자는 여전히 지원하지 않는다 —
 * 그 이상이 필요하면 대역이 아니라 브라우저가 필요하다.
 */
function matches(node: StubNode, selector: string): boolean {
  return selector.split(",").map(s => s.trim()).filter(s => s.length > 0).some(one => {
    const parts = one.split(/\s+/).filter(p => p.length > 0);
    const last = parts[parts.length - 1];
    if (last === undefined || !matchesOne(node, last)) return false;
    // 남은 조각은 **조상 중에** 순서대로 있으면 된다 (후손 결합자).
    let want = parts.length - 2;
    let up = node.parent;
    while (want >= 0 && up !== undefined) {
      if (matchesOne(up, parts[want]!)) want--;
      up = up.parent;
    }
    return want < 0;
  });
}

function walk(node: StubNode, out: StubNode[]): void {
  for (const child of node.children) { out.push(child); walk(child, out); }
}

/** paint 가 `instanceof HTMLElement` 로 거르므로 대역도 생성자를 가져야 한다. */
export class StubElement {}

/** 값 대입과 `setProperty` 를 함께 받는 style 대역. */
function makeStyle(): StubNode["style"] {
  const bag: Record<string, string> = {};
  return Object.assign(bag, {
    setProperty(name: string, value: string) { bag[name] = value; },
  });
}

export function makeNode(tag: string): StubNode {
  const node: StubNode = Object.assign(new StubElement(), {
    tag, className: "", textContent: "", id: "", type: "", tabIndex: 0,
    disabled: false, open: false, inert: false, isConnected: true, parent: undefined,
    dataset: {}, style: makeStyle(), attrs: {}, children: [], listeners: {},
    childElementCount: 0,
    append(...nodes: StubNode[]) {
      for (const child of nodes) { child.parent = node; node.children.push(child); }
      node.childElementCount = node.children.filter(c => c.tag !== "#text").length;
    },
    remove() {
      const owner = node.parent;
      if (owner === undefined) return;
      const at = owner.children.indexOf(node);
      if (at >= 0) owner.children.splice(at, 1);
      owner.childElementCount = owner.children.filter(c => c.tag !== "#text").length;
      node.parent = undefined;
      node.isConnected = false;
    },
    replaceChildren(...nodes: StubNode[]) {
      node.children.length = 0;
      node.append(...nodes);
    },
    setAttribute(name: string, value: string) { node.attrs[name] = value; },
    getAttribute(name: string) { return node.attrs[name] ?? null; },
    removeAttribute(name: string) { delete node.attrs[name]; },
    addEventListener(name: string, fn: () => void) { (node.listeners[name] ??= []).push(fn); },
    focus() { /* 대역에서는 포커스를 흉내 내지 않는다 */ },
    querySelector(selector: string): StubNode | null {
      const all: StubNode[] = [];
      walk(node, all);
      return all.find(n => matches(n, selector)) ?? null;
    },
    querySelectorAll(selector: string): StubNode[] {
      const all: StubNode[] = [];
      walk(node, all);
      return all.filter(n => matches(n, selector));
    },
  }) as StubNode;
  return node;
}

/** 재귀로 모은 텍스트. 브라우저의 textContent 와 같은 성질이다. */
export function textOf(node: StubNode): string {
  if (node.tag === "#text") return node.textContent;
  return node.textContent + node.children.map(textOf).join("");
}

/** paint 가 쓰는 전역을 깔아 둔다. 끝나면 돌려준 함수로 치운다. */
export function installDom(): () => void {
  const globals = globalThis as unknown as Record<string, unknown>;
  const had = Object.prototype.hasOwnProperty.call(globals, "document");
  const previous = globals["document"];
  const hadEl = Object.prototype.hasOwnProperty.call(globals, "HTMLElement");
  const previousEl = globals["HTMLElement"];
  // `askModal` 은 문서에 `keydown` 을 걸고 `activeElement` 를 읽는다. 그것까지 있어야
  // **확인 상자를 실제로 열고 닫는** 시험을 쓸 수 있다 (reviews/0087 F-8).
  const listeners: Record<string, ((event: unknown) => void)[]> = {};
  globals["document"] = {
    createElement: (tag: string) => makeNode(tag),
    createTextNode: (text: string) => { const n = makeNode("#text"); n.textContent = text; return n; },
    /** `announce` 가 쓰는 `#live`. 대역에서는 없는 것으로 둔다(그쪽은 따로 검사한다). */
    getElementById: () => null,
    listeners,
    activeElement: undefined,
    addEventListener(name: string, fn: (event: unknown) => void) {
      (listeners[name] ??= []).push(fn);
    },
    removeEventListener(name: string, fn: (event: unknown) => void) {
      const list = listeners[name];
      if (list === undefined) return;
      const at = list.indexOf(fn);
      if (at >= 0) list.splice(at, 1);
    },
  };
  globals["HTMLElement"] = StubElement;
  return () => {
    if (had) globals["document"] = previous; else delete globals["document"];
    if (hadEl) globals["HTMLElement"] = previousEl; else delete globals["HTMLElement"];
  };
}

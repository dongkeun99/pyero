import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { campaign } from "../../src/content/campaign.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { installDom, makeNode, textOf, type StubNode } from "./dom-stub.ts";
import { buildView, flatten, gateFor, healOverflow, nextCommandId, nounLines, planAct, planPickCard, planPickTarget, planPlay, runStep, SCREEN, type Action } from "../../src/ui/model.ts";

const NEWLINE = String.fromCharCode(10);

/**
 * 함수 본문만 자른다. **줄끝을 가린다.**
 *
 * 소스가 CRLF 라 `indexOf("\n}\n")` 는 **절대 맞지 않고** -1 을 돌려준다.
 * 그걸 그대로 slice 에 넣으면 `slice(at, -1)` 이 되어 **파일 끝까지** 잘려 나왔고,
 * 함수 하나만 본다고 믿은 단언들이 실제로는 파일 전체를 뒤졌다
 * (reviews/0075 F-2 를 고치다 발견 — 12곳이 모두 그랬다).
 */
function bodyOf(source: string, marker: string): string {
  const at = source.indexOf(marker);
  assert.ok(at >= 0, marker + " 를 찾지 못했다");
  return bodyFrom(source, at);
}

/**
 * `at` 부터 시작하는 블록의 본문. **중괄호를 세어** 끝을 찾는다.
 *
 * 전에는 "열 0 의 닫는 괄호" 를 찾았는데, 그러면 `onAct: action => {` 처럼 **들여쓴**
 * 블록은 끝을 찾지 못하고 **뒤의 본문까지 통째로** 가져왔다 (reviews/0083 F-8).
 * 그 상태로 "이 블록 안에 dispatch 가 없다" 를 검사하면 엉뚱한 함수를 보고 있는 것이다.
 * 문자열·주석 안의 괄호는 세지 않는다.
 */
function bodyFrom(source: string, at: number): string {
  const rest = source.slice(at);
  const open = rest.indexOf("{");
  assert.ok(open >= 0, "블록의 여는 괄호를 찾지 못했다");
  let depth = 0;
  let quote = "";
  let comment = "";
  for (let i = open; i < rest.length; i++) {
    const c = rest.charAt(i);
    const next = rest.charAt(i + 1);
    if (comment === "line") { if (c === NEWLINE) comment = ""; continue; }
    if (comment === "block") { if (c === "*" && next === "/") { comment = ""; i++; } continue; }
    if (quote !== "") {
      if (c === String.fromCharCode(92)) { i++; continue; }
      if (c === quote) quote = "";
      continue;
    }
    if (c === "/" && next === "/") { comment = "line"; i++; continue; }
    if (c === "/" && next === "*") { comment = "block"; i++; continue; }
    if (c === '"' || c === "'" || c === String.fromCharCode(96)) { quote = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return rest.slice(0, i + 1); }
  }
  assert.fail("블록의 끝을 찾지 못했다");
}

/**
 * paint() 가 **실제로 무엇을 그리는지** 본다.
 *
 * 소스 문자열 검사는 "함수는 정의돼 있는데 호출하지 않는" 경우를 놓친다
 * (reviews/0046 F-6). 여기서는 만들어진 트리를 직접 뒤진다.
 * 대역이라 폭·겹침·스크롤은 보지 못한다 — 그건 브라우저 실측 몫이다.
 */

type Game = ReturnType<typeof createRun>;

const noop = () => { /* 대역에서는 입력을 흘린다 */ };
const handlers = {
  onAct: noop, onPickCard: noop, onPickTarget: noop, onRestart: noop,
  onUndo: noop, onLeave: noop, onToggleGuide: noop,
};

/** paint 를 대역 위에서 한 번 돌리고 host 를 돌려준다. */
async function render(game: Game, open: ReadonlySet<string> = new Set()): Promise<StubNode> {
  const restore = installDom();
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    const host = makeNode("div");
    const view = buildView(game.snapshot()!, campaign);
    paint(host as never, view as never, handlers as never, false, undefined, open);
    return host;
  } finally {
    restore();
  }
}

/** 핸들러를 바꿔 가며 그린다. 표시 유무처럼 **그리는 조건**을 비교할 때 쓴다. */
async function renderWith(game: Game, extra: Record<string, unknown>): Promise<StubNode> {
  const restore = installDom();
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    const host = makeNode("div");
    const view = buildView(game.snapshot()!, campaign);
    paint(host as never, view as never, { ...handlers, ...extra } as never, false, undefined, new Set());
    return host;
  } finally {
    restore();
  }
}

/** 글자를 뺀 **구조만** 적는다. 같은 구조면 같은 문자열이 나온다. */
function shapeOf(node: StubNode): string {
  const cls = node.className === "" ? "" : "." + node.className.trim().split(/\s+/).join(".");
  const self = node.tag + cls;
  if (node.children.length === 0) return self;
  return `${self}(${node.children.map(shapeOf).join(",")})`;
}

function started(seed: number): Game {
  const game = createRun(campaign);
  assert.ok(game.dispatch(startCommand(campaign, seed, nextCommandId(game))));
  return game;
}

/**
 * 런을 한 걸음 나아간다. **카드를 낼 수 있으면 낸다** — `actions[0]` 만 계속 고르면
 * 전투에서 져서 맵 갈림길까지 가지 못한다 (실측: 시드 101 이 N2 에서 끝난다).
 * 대상 지정이 필요하면 첫 적을 고른다. 더 둘 수가 없으면 false.
 */
function stepRun(game: Game): boolean {
  const snapshot = game.snapshot();
  if (snapshot === undefined) return false;
  const view = buildView(snapshot, campaign);
  const send = (move: Action["move"]) =>
    game.dispatch({ ...move, id: nextCommandId(game) } as RunCommand);
  if (snapshot.screen === "battle") {
    const play = view.actions.find(a => a.key.startsWith("play:"));
    if (play !== undefined) return send(play.move);
    // 대상 지정이 필요한 카드 — 낼 수 있는 첫 장을 골라 첫 적에게 적용한다.
    const card = view.hand.find(c => c.playable);
    if (card !== undefined) {
      const aiming = buildView(snapshot, campaign, { picked: card.key });
      const hit = aiming.actions.find(a => a.key.startsWith("hit:"));
      if (hit !== undefined) return send(hit.move);
    }
    const end = view.actions.find(a => a.key === "end");
    return end === undefined ? false : send(end.move);
  }
  const next = view.actions[0];
  return next === undefined ? false : send(next.move);
}

function toBattle(game: Game): boolean {
  for (let i = 0; i < 600; i++) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "battle") return true;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") return false;
    const action = buildView(snapshot, campaign).actions[0];
    if (action === undefined) return false;
    if (!game.dispatch({ ...action.move, id: nextCommandId(game) } as RunCommand)) return false;
  }
  return false;
}

test("paint 가 설명 패널을 실제로 붙인다", async () => {
  // dom.ts 에서 layout.append(guidePanel(...)) 를 지우면 여기서 걸린다.
  const game = started(101);
  const host = await render(game);
  const panel = host.querySelector(".guides");
  assert.ok(panel !== null, "설명 패널이 그려지지 않았다");

  const titles = panel.querySelectorAll(".guide-title").map(textOf);
  assert.deepEqual(titles, ["용어 설명", "카드 설명"], "설명 묶음이 둘이 아니다");

  // 묶음과 항목 모두 화살표를 가진다.
  const summaries = panel.querySelectorAll(".guide-head, .guide-name");
  assert.ok(summaries.length > 2, "접을 수 있는 자리가 너무 적다");
  for (const summary of summaries) {
    assert.ok(summary.querySelector(".chev") !== null,
      "화살표 없는 접힘 자리가 있다 — " + textOf(summary).slice(0, 12));
  }
  // 화살표는 장식이라 보조기기에서 숨긴다.
  for (const chev of panel.querySelectorAll(".chev")) {
    assert.equal(chev.getAttribute("aria-hidden"), "true");
  }
  assert.equal(panel.getAttribute("aria-label"), "설명");
});

test("paint 가 호버 툴팁을 더 이상 만들지 않는다", async () => {
  const game = started(101);
  assert.ok(toBattle(game), "전투에 도달하지 못했다");
  const host = await render(game);
  assert.equal(host.querySelectorAll(".card-more").length, 0, "카드 툴팁이 남아 있다");
  assert.equal(host.querySelectorAll(".choice-more").length, 0, "선택지 툴팁이 남아 있다");
  // 손패는 있어야 한다 — 아무것도 안 그려서 통과하는 일이 없도록.
  assert.ok(host.querySelectorAll(".card-face").length > 0, "손패가 그려지지 않았다");
});

test("열어 둔 설명은 다시 그려도 열린 채다", async () => {
  const game = started(101);
  const open = new Set(["terms", "terms:leak"]);
  const host = await render(game, open);
  const boxes = host.querySelectorAll(".guide");
  assert.ok(boxes[0]!.open, "열어 둔 묶음이 닫혔다");
  const items = boxes[0]!.querySelectorAll(".guide-item");
  assert.ok(items.some(i => i.open), "열어 둔 항목이 닫혔다");
  // 열지 않은 것은 닫혀 있어야 한다.
  assert.ok(!boxes[1]!.open, "열지 않은 묶음이 열려 있다");
});

test("적 예고가 '다음 동작:' 형식으로 그려진다", async () => {
  const game = started(101);
  assert.ok(toBattle(game));
  const host = await render(game);
  const intents = host.querySelectorAll(".unit-intent");
  assert.ok(intents.length > 0, "예고가 그려지지 않았다");
  for (const intent of intents) {
    const line = textOf(intent).replace(/\s+/g, " ").trim();
    assert.ok(line.startsWith("다음 동작: "), "예고 형식이 다르다 — " + line);
    assert.ok(line.includes("(") && line.endsWith(")"), "괄호 안 내용이 없다 — " + line);
  }
});

test("플레이어 영역에만 '나' 표시가 붙는다", async () => {
  const game = started(101);
  assert.ok(toBattle(game));
  const host = await render(game);
  const badges = host.querySelectorAll(".unit-you");
  assert.equal(badges.length, 1, "'나' 표시가 하나가 아니다");
  assert.equal(textOf(badges[0]!), "나");
  const mine = host.querySelector(".unit--you");
  assert.ok(mine !== null, "플레이어 유닛에 표시가 없다");
  assert.ok(textOf(mine).includes("작업자"), "플레이어가 아닌 유닛에 붙었다");
});

// ── 시작·나가기·이어하기 경로 (reviews/0055 F-5) ─────────────────
// 기존 시험은 save() 를 직접 불러 확인했다. **시작 이벤트 자체**는 보지 않았다.
// 그래서 start() 의 persist() 를 지워도 통과했다.

test("main.ts 는 새 런을 시작 즉시 저장한다", () => {
  // 지우면 1구역을 끝내야 첫 저장이 되고, 그 전에 나가면 **이전 런**이 남는다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const at = main.indexOf("function start(");
  assert.ok(at >= 0, "start() 를 찾지 못했다");
  const body = bodyFrom(main, at);
  assert.ok(body.includes("persist()"),
    "start() 가 저장하지 않는다 — 새 런의 첫 저장이 1구역 뒤로 밀린다");
});

test("새로 시작은 이어받을 세이브가 있으면 한 번 묻는다", () => {
  // 시작 즉시 저장은 기존 진행을 **바로** 덮는다. UI 에 복구 수단이 없다 (reviews/0055 F-1).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("replacing"), "교체 확인 상태가 없다");
  const at = main.indexOf("const guarded =");
  assert.ok(at >= 0, "새로 시작 가드를 찾지 못했다");
  const body = main.slice(at, at + 900);
  assert.ok(body.includes("saveState() === \"ready\""),
    "이어받을 수 있는 세이브인지 보지 않는다");
  assert.ok(body.includes("if (guarded && !replacing)"), "첫 누름에서 묻지 않는다");
  // 첫 누름이 start() 를 부르면 확인이 의미 없다.
  const firstPress = body.slice(body.indexOf("if (guarded && !replacing)"), body.indexOf("return;"));
  assert.ok(!firstPress.includes("start("), "첫 누름이 곧바로 새 런을 시작한다");
});

test("나가기 안내는 이 판의 저장 여부로 갈린다", () => {
  // 저장소에 세이브가 있다는 것만으로 "마지막 저장 구역부터"라고 말하면
  // **다른 판의 세이브**를 이 판처럼 안내한다 (reviews/0055 F-2).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("savedThisRun"), "이 판의 저장 여부를 추적하지 않는다");
  const at = main.indexOf("function leaveWarning(");
  const body = bodyFrom(main, at);
  assert.ok(body.includes("savedThisRun"), "나가기 안내가 이 판의 저장 여부를 보지 않는다");
  assert.ok(body.includes("다른 판"), "다른 판의 세이브라는 사실을 말하지 않는다");
  // persist 성공에서만 참이 되어야 한다.
  const persistAt = main.indexOf("function persist(");
  const persistBody = bodyFrom(main, persistAt);
  assert.ok(persistBody.includes("savedThisRun = true"), "저장 성공을 기록하지 않는다");
});

test("설명 묶음은 묶음마다 읽던 위치를 지킨다", () => {
  // 바깥 .guides 만 복원하면 안쪽 본문은 맨 위로 튄다 (reviews/0055 F-4).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes(".guide-body"), "묶음 본문 위치를 다루지 않는다");
  const at = main.indexOf("const bodyScroll");
  assert.ok(at >= 0, "묶음별 위치를 기억하지 않는다");
  assert.ok(main.includes("node.scrollTop = bodyScroll[index]"), "묶음별 위치를 되돌리지 않는다");
});

// ── 오너 6차 판정 ───────────────────────────────────────────────

test("전력이 남으면 턴 종료 전에 묻는다", () => {
  // 모달은 브라우저 confirm 이 아니라 화면 안 상자다. 왼쪽 취소, 오른쪽 턴 종료.
  const dom = readFileSync("src/ui/dom.ts", "utf8");
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(dom.includes("askModal"), "확인 상자가 없다");
  assert.ok(!dom.includes("window.confirm") && !main.includes("confirm("),
    "브라우저 confirm 을 쓰고 있다 — 화면을 막고 보조기기 흐름을 끊는다");
  const modal = dom.slice(dom.indexOf("export function askModal"), dom.indexOf("export function", dom.indexOf("askModal") + 10));
  assert.ok(modal.includes("aria-modal"), "모달임을 알리지 않는다");
  assert.ok(modal.includes("Escape"), "Escape 로 취소할 수 없다");
  assert.ok(modal.includes("no.focus()"), "기본 포커스가 취소가 아니다");
  // 왼쪽이 취소여야 한다 — row 에 취소를 먼저 넣는다.
  assert.ok(modal.indexOf("row.append(no)") < modal.indexOf("row.append(yes)"),
    "취소가 왼쪽이 아니다");
  // **전력이 남을 때만 묻는다** — 문자열이 아니라 실제 판단으로 확인한다.
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const end = (g: Game) => {
    const view = buildView(g.snapshot()!, campaign);
    return gateFor(view.actions.find(a => a.key === "end")!, g.snapshot()!, campaign);
  };
  // 턴 1 은 전력이 가득이므로 반드시 묻는다.
  const asked = end(game);
  assert.ok(asked !== undefined, "전력이 남았는데 묻지 않는다");
  assert.match(asked.body.join(" "), /전력이 \d+ 남아/, "남은 전력을 말하지 않는다");
  // 전력을 다 쓰면 묻지 않는다.
  let guard = 0;
  while (guard++ < 40 && (buildView(game.snapshot()!, campaign).energyLeft ?? 0) > 0) {
    const view = buildView(game.snapshot()!, campaign);
    const play = view.actions.find(a => a.key.startsWith("play:"));
    if (play === undefined) break;
    if (!game.dispatch({ ...play.move, id: nextCommandId(game) } as RunCommand)) break;
  }
  if ((buildView(game.snapshot()!, campaign).energyLeft ?? 0) === 0) {
    assert.equal(end(game), undefined, "전력이 없는데도 턴 종료를 묻는다");
  }
});

test("확인이 필요한 수와 아닌 수가 실제 판단에서 갈린다", () => {
  // **소스 문자열 검사로는 부족하다** (reviews/0083 F-8) — `over <= 0` 을 `>= 0` 으로
  // 바꿔도, `onAct` 가 확인 전에 보내도 84건이 전부 통과했다. 판단을 **실제로 호출**한다.
  const game = started(101);
  /** 그 화면의 모든 수에 대해 확인 여부를 모은다. */
  const gates = (): { key: string; type: string; asked: boolean; title?: string }[] => {
    const snapshot = game.snapshot()!;
    return buildView(snapshot, campaign).actions.map(a => {
      const choice = gateFor(a, snapshot, campaign);
      return { key: a.key, type: a.move.type, asked: choice !== undefined,
        ...(choice === undefined ? {} : { title: choice.title }) };
    });
  };
  const seen = new Map<string, boolean>();
  let guard = 0;
  let forks = 0;
  let singles = 0;
  while (guard++ < 2000) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    for (const g of gates()) {
      // 같은 명령 종류는 같은 답이어야 한다 — 화면마다 다르면 문구가 갈라진다.
      // 단 map_select 와 end_turn 은 조건부라 종류만으로 정해지지 않는다.
      if (g.type !== "map_select" && g.type !== "end_turn") {
        const before = seen.get(g.type);
        if (before !== undefined) {
          assert.equal(g.asked, before, g.type + ": 같은 종류인데 확인 여부가 갈린다");
        }
        seen.set(g.type, g.asked);
      }
    }
    if (snapshot.screen === "map") {
      const all = gates().filter(g => g.type === "map_select");
      if (all.length > 1) { forks++; for (const g of all) assert.ok(g.asked, "갈림길을 묻지 않는다"); }
      else { singles++; for (const g of all) assert.ok(!g.asked, "길이 하나뿐인데 묻는다"); }
    }
    if (!stepRun(game)) break;
  }
  assert.ok(forks > 0, "갈림길을 한 번도 만나지 못했다");
  assert.ok(singles > 0, "단일 경로를 한 번도 만나지 못했다");
  // 되돌릴 수 없는 수는 전부 물어야 한다.
  for (const type of ["reward_pick", "reward_skip", "relic_pick", "relic_skip", "rest_choose"]) {
    if (seen.has(type)) assert.equal(seen.get(type), true, type + " 를 묻지 않는다");
  }
  // 되돌릴 수 있는 수는 묻지 않는다 — 확인 피로를 만들지 않는다.
  for (const type of ["play_card", "hand_refresh", "reward_reroll"]) {
    if (seen.has(type)) assert.equal(seen.get(type), false, type + " 까지 묻는다");
  }
});

test("회복 초과는 실제로 넘칠 때만 묻는다", () => {
  // `over <= 0` → `over >= 0` 변조가 84건을 통과했다 (reviews/0083 F-8).
  //
  // **체력이 가득한 판만 보면 부족하다.** 시작 직후에는 어떤 회복이든 넘치므로
  // "안 넘치는데도 1 을 돌려주는" 변조와 구별되지 않는다 — 실제로 `Math.max(0, …)` 를
  // `Math.max(1, …)` 로 바꿔도 통과했다. 체력을 낮춘 판까지 함께 본다.
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const live = game.snapshot()!;
  const healCard = campaign.cards.find(c =>
    c.effects.some(e => e.kind === "heal") && !c.effects.some(e => e.kind !== "heal"));
  assert.ok(healCard !== undefined, "순수 회복 카드가 콘텐츠에 없다");
  const amount = healCard.effects.reduce((s, e) => s + (e.kind === "heal" ? e.amount : 0), 0);
  assert.ok(amount > 1, "회복량이 1 이하라 경계를 만들 수 없다");

  /** 체력과 덱을 바꾼 **사본**. `healOverflow` 는 순수 함수라 snapshot 만 보면 된다. */
  const withHp = (hp: number) => {
    // 사본이므로 readonly 를 풀어도 실제 상태는 건드리지 않는다 (§5.4 — UI 는 읽기만 한다).
    const copy = structuredClone(live) as unknown as
      { hp: number; battle: { deck: { id: string; card: string }[] } };
    copy.hp = hp;
    copy.battle.deck = [...copy.battle.deck, { id: "probe", card: healCard.id }];
    return copy as unknown as typeof live;
  };
  const max = campaign.maxHp;
  for (const [hp, want] of [
    [max - amount - 5, 0],  // 한참 모자람 — 묻지 않는다
    [max - amount, 0],      // **정확히 꽉 참** — 버려지는 것이 없으므로 묻지 않는다
    [max - amount + 1, 1],  // 1 넘침
    [max, amount],          // 만피 — 전부 버려진다
  ] as [number, number][]) {
    assert.equal(healOverflow(withHp(hp), "probe", campaign), want,
      `체력 ${hp}/${max} 에 회복 ${amount}: 초과량이 ${want} 여야 한다`);
  }

  // 회복이 없는 카드는 **체력과 무관하게** 0 이다.
  const plain = live.battle!.deck.find(d => {
    const c = campaign.cards.find(x => x.id === d.card)!;
    const es = d.upgraded === true ? c.upgraded : c.effects;
    return !es.some(e => e.kind === "heal");
  });
  assert.ok(plain !== undefined, "회복 없는 카드를 찾지 못했다");
  for (const hp of [1, max - 1, max]) {
    assert.equal(healOverflow(withHp(hp), plain.id, campaign), 0,
      plain.card + ": 회복이 없는데 초과를 말한다");
  }

  // 있지도 않은 인스턴스는 0 이다 (물어서는 안 된다).
  assert.equal(healOverflow(live, "없는카드", campaign), 0, "모르는 카드를 묻는다");
  assert.equal(healOverflow(undefined, "c01", campaign), 0, "판이 없는데 묻는다");
});

test("만피 회복 확인은 회복량 0을 가리킨다", () => {
  // `mark: "0"` 은 `indexOf` 가 "최대치 40" 의 0 을 먼저 집는다 (reviews/0083 F-4).
  const game = started(101);
  const snapshot = game.snapshot()!;
  const rest = { key: "heal", label: "회복", detail: "",
    move: { type: "rest_choose", action: "heal" }, tone: "normal" } as Action;
  // 만피 상태 (시작 직후)
  assert.equal(snapshot.hp, campaign.maxHp, "시작이 만피가 아니다");
  const full = gateFor(rest, snapshot, campaign);
  assert.ok(full !== undefined, "회복을 묻지 않는다");
  const line = full.body.find(b => b.includes("회복량")) ?? "";
  assert.ok(line.length > 0, "회복량을 말하지 않는다: " + full.body.join(" / "));
  assert.ok(full.mark !== undefined && full.mark.length > 1,
    "강조가 한 글자다 — 앞선 숫자의 자릿수를 집는다: " + full.mark);
  assert.ok(line.includes(full.mark), "강조 구절이 본문에 없다: " + full.mark);
  // **구절 전체를 비교한다.** 시작점부터 문장 끝만 보면 `"회복량"` 처럼 **짧은** 구절도
  // 통과한다 — 수치가 강조 밖으로 빠져도 모른다 (reviews/0085 F-4).
  assert.equal(full.mark, "회복량은 0",
    "강조가 회복량 수치를 포함하지 않는다: " + full.mark);
  // 본문에서 **처음 나오는 자리**가 그 구절이어야 한다 ("최대치 40" 의 0 이 먼저 잡히면 안 된다).
  const at = line.indexOf(full.mark);
  assert.equal(line.slice(at), "회복량은 0입니다.",
    "강조가 회복량이 아닌 곳을 가리킨다: " + line.slice(0, at) + "[" + full.mark + "]");
  // 본문 전체에서 **정확히 한 번**만 나와야 `indexOf` 가 틀릴 수 없다.
  const whole = full.body.join(" ");
  assert.equal(whole.split(full.mark).length - 1, 1,
    "강조 구절이 본문에 여러 번 나온다: " + full.mark);

  // **다른 확인 문구에도 같은 함정이 없는지** 함께 본다 — mark 가 본문에 정확히 한 번
  // 나오고, 한 글자가 아니어야 한다 (reviews/0085 F-4 가 전수로 확인한 성질이다).
  const seen: string[] = [];
  const walk = started(7);
  let guard = 0;
  while (guard++ < 2000) {
    const snap = walk.snapshot()!;
    if (snap.screen === "victory" || snap.screen === "defeat") break;
    for (const action of buildView(snap, campaign).actions) {
      const choice = gateFor(action, snap, campaign);
      if (choice?.mark === undefined) continue;
      seen.push(action.key);
      const text = choice.body.join(" ");
      assert.ok(choice.mark.length > 1,
        action.key + ": 강조가 한 글자다 — 엉뚱한 자릿수를 집는다: " + choice.mark);
      assert.equal(text.split(choice.mark).length - 1, 1,
        action.key + ": 강조 구절이 본문에 " + (text.split(choice.mark).length - 1) + "번 나온다");
    }
    if (!stepRun(walk)) break;
  }
  assert.ok(seen.length >= 3, "강조가 있는 확인 문구를 충분히 보지 못했다: " + seen.length);
});

test("수를 둘 때마다, 그리고 쉬는 동안에도 저장한다", () => {
  // 오너 6차 판정: 카드 선택·턴 종료마다, 그리고 10초마다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const dispatchAt = main.indexOf("function dispatch(");
  const body = bodyFrom(main, dispatchAt);
  assert.ok(body.includes("persist()"), "수를 둬도 저장하지 않는다");
  assert.ok(body.includes("restartIdleSave()"), "주기 저장을 다시 세지 않는다");
  assert.ok(main.includes("20_000"), "20초 주기가 아니다 (오너 9차 판정으로 10초 → 20초)");
  // 되돌린 직후에도 저장해야 새로고침 때 되돌리기 전 상태가 살아나지 않는다.
  const undoAt = main.indexOf("function undoOnce(");
  const undoBody = bodyFrom(main, undoAt);
  assert.ok(undoBody.includes("persist()"), "되돌린 뒤 저장하지 않는다 (reviews/0058 F-2)");
  // 끝난 판은 저장하지 않는다.
  const persistAt = main.indexOf("function persist(");
  const persistBody = bodyFrom(main, persistAt);
  assert.ok(persistBody.includes("victory") && persistBody.includes("defeat"),
    "끝난 판도 저장한다");
  assert.ok(!persistBody.includes("!== \"map\""), "아직 맵 화면으로 제한하고 있다");
});

test("주기 저장은 확인 상자를 부수지 않는다", () => {
  // 주기 저장이 render 를 부르면 상자가 사라지고 리스너만 남아 Tab 이 막힌다
  // (reviews/0061 F-3). 저장은 하되 다시 그리지 않아야 한다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const at = main.indexOf("function restartIdleSave(");
  assert.ok(at >= 0, "주기 저장을 찾지 못했다");
  const body = bodyFrom(main, at);
  assert.ok(body.includes("persist()"), "주기 저장이 저장하지 않는다");
  // **주기 틱은 아예 다시 그리지 않는다** (reviews/0075 F-2 로 개정).
  // 전에는 `closeModal === undefined` 로 모달만 피했는데, 그래도 호버 테두리가 깜빡이고
  // 포커스가 제목으로 돌아갔다. 이제 표시 두 글자만 갈아 끼우므로 셋 다 사라진다.
  assert.ok(!body.includes("render()"),
    "주기 저장이 아직 화면을 통째로 다시 그린다 — 호버 깜빡임과 포커스 탈취가 남는다");
  assert.ok(body.includes("syncSaveMark()"), "주기 저장이 표시를 갱신하지 않는다");
  // 화면을 갈기 전에 반드시 상자를 닫아 리스너를 치운다.
  const renderFn = main.slice(main.indexOf("function render(): void {"));
  assert.ok(renderFn.slice(0, 400).includes("closeModal()"),
    "다시 그리기 전에 상자를 닫지 않는다");
});

test("주기 저장은 런과 함께 시작하고 끝난다", () => {
  // 타이틀·승패에서 돌면 저장 없이 화면만 반복해 갈린다 (reviews/0061 F-2).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("function stopIdleSave("), "주기를 멈추는 길이 없다");
  const startAt = main.indexOf("function start(");
  const startBody = bodyFrom(main, startAt);
  assert.ok(startBody.includes("restartIdleSave()"), "런을 시작해도 주기가 돌지 않는다");
  // 끝난 판과 타이틀에서는 멈춘다.
  const renderAt = main.indexOf("function render(): void {");
  const renderBody = bodyFrom(main, renderAt);
  assert.ok(renderBody.includes("stopIdleSave()"), "끝난 판에서 주기를 멈추지 않는다");
  // **핸들러 안으로 잘라야 한다.** 넉넉히 자르면 아래 함수 정의까지 읽어 거짓 통과한다.
  const leaveAt = main.indexOf("onLeave:");
  const leaveEnd = main.indexOf(NEWLINE + "};", leaveAt);
  assert.ok(leaveEnd > leaveAt, "onLeave 핸들러의 끝을 찾지 못했다");
  const leaveBody = main.slice(leaveAt, leaveEnd);
  assert.ok(leaveBody.includes("stopIdleSave()"), "타이틀로 나가도 주기가 남는다");
  // 틱마다 또 간격을 재면 경계에서 건너뛴다.
  const idleAt = main.indexOf("function restartIdleSave(");
  const idleBody = bodyFrom(main, idleAt);
  assert.ok(!idleBody.includes("< 20_000"), "틱 안에서 간격을 또 재 경계 틱을 건너뛴다");
});

test("저장됨은 마지막 시도가 성공했을 때만 뜬다", () => {
  // savedThisRun 은 과거 성공 여부다. 방금 실패한 수에도 뜨면 거짓말이 된다 (F-4).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("lastSaveOk"), "마지막 시도의 결과를 추적하지 않는다");
  // 조건은 `markNow()` 한 곳에 모였다 (reviews/0075 F-2). 전체 렌더와 부분 갱신이
  // **같은 판단**을 써야 둘이 어긋나지 않는다.
  const at = main.indexOf("function markNow(): boolean {");
  assert.ok(at >= 0, "표시 조건 함수를 찾지 못했다");
  const line = main.slice(at, main.indexOf(NEWLINE + "}", at));
  assert.ok(line.includes("lastSaveOk"), "표시가 마지막 시도 결과를 보지 않는다");
  assert.ok(line.includes("saveNote === undefined"), "실패 경고와 함께 뜬다");
  // 두 경로가 모두 이 함수를 써야 한다.
  assert.ok(main.includes("const fresh = markNow();"), "전체 렌더가 다른 판단을 쓴다");
  assert.ok(main.includes("mark.textContent = markNow()"), "부분 갱신이 다른 판단을 쓴다");
  // 수를 두지 않아도 스스로 사라져야 한다.
  assert.ok(main.includes("markTimer"), "표시 만료를 예약하지 않는다");
});

test("저장 표시가 떠도 화면 구조가 그대로다", async () => {
  // 표시 유무로 구조가 바뀌면 **그것만으로** 아래 내용이 밀린다 (오너 7차 판정).
  // 대역은 레이아웃을 모르므로 여기서는 구조가 고정됐는지까지만 본다.
  // 실제 밀림 0px 은 브라우저 실측 몫이다 (reviews/0063 측정표).
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const quiet = await renderWith(game, {});
  const loud = await renderWith(game, { savedMark: "저장됨" });
  assert.equal(shapeOf(loud), shapeOf(quiet), "표시 유무로 구조가 바뀐다");

  // 구조가 고정됐다는 것은 **표시가 없을 때도 자리가 있다**는 뜻이다.
  assert.ok(quiet.querySelector(".screen-head") !== null, "표시가 없으면 제목 머리가 사라진다");
  const slot = quiet.querySelector(".saved-mark");
  assert.ok(slot !== null, "표시 자리가 비는 게 아니라 아예 없다");
  assert.equal(textOf(slot), "", "표시가 없어야 할 때 글자가 남아 있다");
  // 읽는 쪽은 영역이 먼저 있고 내용이 나중에 바뀌어야 변화를 알아챈다.
  assert.equal(slot.getAttribute("role"), "status", "빈 자리가 live region 이 아니다");
  assert.equal(textOf(loud.querySelector(".saved-mark")!), "저장됨", "표시 글자가 다르다");

  // 제목은 여전히 aria-labelledby 가 가리키는 자리여야 한다.
  assert.equal(quiet.querySelector(".screen-title")?.id, "screen-title", "제목 id 가 바뀌었다");
});

test("저장 표시가 제목 줄 높이를 키우지 않는다", () => {
  // flex 안에서는 margin 이 collapse 되지 않는다. `<p>` 의 UA 기본 margin(상하 1em)을
  // 남기면 margin-box 가 제목 줄상자 밖으로 나가 줄 높이가 커진다 — 밀림의 실제 원인이다.
  //
  // **문자열 포함 검사로는 안 된다** (reviews/0064 F-1). `margin: 0 0 1em auto` 는
  // `margin: 0` 을 포함하지만 아래 여백이 살아 있고, 주석 안의 `auto` 도 정렬 근거로 세어진다.
  // 그래서 주석을 걷어내고 **선언을 파싱해 실제 값**을 본다.
  const css = readFileSync("styles/base.css", "utf8");
  const decls = soleRuleFor(css, ".saved-mark");

  // margin 축약을 1~4값 규칙으로 펼쳐 상·하가 정말 0 인지 본다.
  const box = marginOf(decls);
  assert.equal(box.top, "0", `위 margin 이 ${box.top} 다 — 제목 줄상자를 넘는다`);
  assert.equal(box.bottom, "0", `아래 margin 이 ${box.bottom} 다 — 제목 줄상자를 넘는다`);
  // 오른쪽 끝 정렬은 유지한다. 주석이 아니라 **선언**에서 확인한다.
  assert.equal(box.left, "auto", `왼쪽 margin 이 ${box.left} 라 오른쪽 끝으로 밀리지 않는다`);

  // 줄 높이와 글자 크기도 묶는다. 둘 중 하나만 커져도 머리 줄이 커진다.
  assert.equal(decls["line-height"], "1.6", "줄 높이가 본문과 다르다");
  const size = /^([\d.]+)rem$/.exec(decls["font-size"] ?? "");
  assert.ok(size !== null, `표시 글자 크기가 rem 이 아니다 (${decls["font-size"]})`);
  const titleSize = /^([\d.]+)rem$/.exec(soleRuleFor(css, ".screen-title")["font-size"] ?? "");
  assert.ok(titleSize !== null, "제목 글자 크기를 찾지 못했다");
  assert.ok(Number(size[1]) < Number(titleSize[1]), "표시가 제목보다 커 줄 높이를 키운다");
});

test("화면 제목이 저장 표시와 한 줄에 들어갈 만큼 짧다", () => {
  // `.screen-head` 는 `flex-wrap: wrap` 이라 제목이 길면 표시가 **다음 줄로 넘어가고**,
  // 그러면 머리 높이가 한 줄만큼 커져 밀림이 되살아난다. 실측(320px, 2026-12-31):
  // 11자부터 33px 밀렸고, 10자까지는 0px 였다. 현재 가장 긴 제목은 "정지 완료" 5자다.
  // 여기서 8자로 묶어 두 방향 모두 여유를 남긴다. 제목을 늘리려면 이 수를 올리기 전에
  // 브라우저에서 밀림을 다시 재야 한다 — node 대역은 글자 폭을 모른다.
  // **소스 정규식으로 읽지 않는다** (reviews/0064 F-3). `title: "12345" + "678901"` 처럼
  // 식으로 쓰면 정규식은 앞 조각만 보고 통과한다. 런타임 값을 직접 본다.
  const screens: (keyof typeof SCREEN)[] =
    ["map", "battle", "reward", "relic", "rest", "victory", "defeat"];
  // 화면을 빠뜨리면 여기서 걸린다. `Record` 라 새 화면이 생기면 키도 늘어난다.
  assert.deepEqual(Object.keys(SCREEN).sort(), [...screens].sort(), "화면 머리글 표의 칸이 다르다");
  for (const key of screens) {
    const one = SCREEN[key].title;
    assert.ok(one.length > 0, `${key} 제목이 비었다`);
    assert.ok(one.length <= 8, `${key} 제목 "${one}" 이 ${one.length}자다 — 표시가 다음 줄로 넘어간다`);
  }
});

test("설명 두 상자는 바깥 스크롤을 공유하지 않는다", () => {
  // 바깥에 스크롤이 있으면 용어 설명을 내리다 카드 설명 버튼이 같은 칸에서 따라 나온다.
  const css = readFileSync("styles/base.css", "utf8");
  const outer = cssBlocksOf(css, ".guides");
  assert.ok(!outer.includes("overflow-y: auto"), "바깥 상자가 스크롤한다");
  const body = cssBlocksOf(css, ".guide-body");
  assert.ok(body.includes("overflow-y: auto"), "묶음 본문이 스크롤하지 않는다");
  assert.ok(body.includes("max-height"), "묶음 본문 높이가 묶이지 않았다");
});

test("이어서 하기 라는 이름을 쓴다", () => {
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("\"이어서 하기\""), "버튼 이름이 다르다");
  assert.ok(!main.includes("\"이어서 작업\""), "옛 이름이 남아 있다");
});

/**
 * 그 선택자를 쓰는 규칙이 **저장소 전체에 하나뿐인지** 확인하고 선언을 파싱해 돌려준다.
 *
 * 블록을 이어 붙이는 `cssBlocksOf` 로는 **뒤에서 다시 선언해 값을 덮는 경우**를 구별할 수
 * 없다 (reviews/0064 F-1). 미디어쿼리 안의 재선언도 마찬가지다. 그래서 규칙이 둘 이상이면
 * 그 자체를 결함으로 본다 — 하나면 우선순위를 따질 필요가 없다.
 * 같은 블록 안의 중복 선언은 CSS 대로 **뒤가 이긴다.**
 */
function soleRuleFor(css: string, selector: string): Record<string, string> {
  // 주석을 먼저 걷는다. 주석 안의 글자가 근거로 세어지면 안 된다.
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (let m = re.exec(bare); m !== null; m = re.exec(bare)) {
    const heads = (m[1] ?? "").split(",").map(s => s.trim());
    // `.saved-mark` 와 `.saved-mark:hover` 는 다른 규칙이다. 정확히 일치하는 것만 센다.
    if (heads.includes(selector)) found.push(m[2] ?? "");
  }
  assert.equal(found.length, 1, `${selector} 규칙이 ${found.length}개다 — 뒤에서 값을 덮을 수 있다`);
  const out: Record<string, string> = {};
  for (const one of (found[0] ?? "").split(";")) {
    const at = one.indexOf(":");
    if (at < 0) continue;
    out[one.slice(0, at).trim()] = one.slice(at + 1).trim();
  }
  return out;
}

/**
 * margin 축약과 낱개 선언을 합쳐 네 변의 실제 값을 낸다. 1~4값 규칙을 그대로 따른다.
 *
 * **미선언을 `0` 으로 보지 않는다.** `<p>` 의 UA 기본값은 `1em 0` 이므로 "이 규칙이 아무것도
 * 적지 않았다"는 곧 "상하 1em 이 살아 있다"는 뜻이다 — 이번 밀림의 원인 그 자체다.
 * 초기값을 0 으로 두면 `margin-left: auto` 만 남긴 변조가 거짓 통과한다 (reviews/0064 F-1).
 */
const UNSET = "(미선언)";
function marginOf(decls: Record<string, string>): Record<"top" | "right" | "bottom" | "left", string> {
  const box = { top: UNSET, right: UNSET, bottom: UNSET, left: UNSET };
  const short = decls["margin"];
  if (short !== undefined) {
    const v = short.split(/\s+/).filter(s => s.length > 0);
    const [a, b, c, d] = [v[0] ?? UNSET, v[1], v[2], v[3]];
    box.top = a;
    box.right = b ?? a;
    box.bottom = c ?? a;
    box.left = d ?? b ?? a;
  }
  // 낱개·논리 선언이 축약 뒤에 오면 그것이 이긴다. 되살리는 경로를 빠짐없이 본다.
  const block = decls["margin-block"];
  if (block !== undefined) {
    const v = block.split(/\s+/).filter(s => s.length > 0);
    box.top = v[0] ?? box.top;
    box.bottom = v[1] ?? v[0] ?? box.bottom;
  }
  box.top = decls["margin-top"] ?? decls["margin-block-start"] ?? box.top;
  box.bottom = decls["margin-bottom"] ?? decls["margin-block-end"] ?? box.bottom;
  box.left = decls["margin-left"] ?? decls["margin-inline-start"] ?? box.left;
  box.right = decls["margin-right"] ?? decls["margin-inline-end"] ?? box.right;
  return box;
}

/** 그 선택자의 모든 블록을 이어 붙인다. */
function cssBlocksOf(css: string, selector: string): string {
  const out: string[] = [];
  let at = 0;
  for (;;) {
    const solo = css.indexOf(selector + " {", at);
    const grouped = css.indexOf(selector + ",", at);
    const head = solo < 0 ? grouped : grouped < 0 ? solo : Math.min(solo, grouped);
    if (head < 0) break;
    const tail = css.indexOf("}", head);
    if (tail < 0) break;
    const before = head === 0 ? NEWLINE : css.charAt(head - 1);
    if (before === NEWLINE || before === " " || before === ",") out.push(css.slice(head, tail));
    at = tail + 1;
  }
  return out.join(NEWLINE);
}

// ── 오너 8차 판정 ────────────────────────────────────────────────

test("손패는 줄당 장수마다 제 폭을 재서 한 열로 떨어진다", async () => {
  // 카드 앞면은 **글자가 없어도** 비용 1.75rem + 좌우 여백 1.4rem + 안쪽 간격 0.5rem +
  // 테두리 2px 를 쓴다. k장이 한 줄에 서면 그 사이 간격 (k−1) × 0.5rem 이 더 든다.
  //
  // 임계값을 5열 하나로 고정했더니 현 캠페인에서 깨졌다 (reviews/0087 F-11) —
  // 손패 교환이 "지금 장수만큼" 다시 뽑아 **9장·11장이 실제로 나오고**, 11장이면 윗줄이
  // 6장이라 루트 32px·손패 672px 에서 한 칸이 98.67px 다(필요 118.8px). 테두리 2px 를
  // 빠뜨린 것도 그때 함께 틀렸다. 그래서 **줄당 장수마다** 임계값을 둔다.
  const { handGrid, MAX_ROW } = await import("../../src/ui/dom.ts");
  const css = readFileSync("styles/base.css", "utf8");
  const hand = cssBlocksOf(css, ".hand");
  // **컨테이너는 바깥(.screen)이다** (reviews/0089 F-11) — 손패 자신에 걸면 질의가
  // 제 부모의 트랙을 바꿀 수 없어, span 만 풀려도 반복 트랙의 간격 합이 남는다.
  assert.ok(!/container-type/.test(hand),
    "손패 자신이 컨테이너다 — 그러면 제 트랙 목록을 질의로 바꿀 수 없다");
  assert.match(cssBlocksOf(css, ".screen"), /container-type:\s*inline-size/,
    "폭을 재는 바깥 컨테이너가 없다");

  // 최소 칸 폭의 구성요소를 **CSS 선언에서** 읽는다. 하나라도 바뀌면 임계값이 어긋난다.
  const read = (selector: string, re: RegExp, label: string) => {
    const at = css.indexOf(selector);
    assert.ok(at >= 0, selector + " 규칙이 없다");
    const m = re.exec(css.slice(at, css.indexOf("}", at)));
    assert.ok(m !== null, label + " 을 읽지 못했다");
    return Number(m[1]);
  };
  const cost = read(".card-cost {", /min-width:\s*([0-9.]+)rem/, "비용 칸 최소 폭");
  const pad = read(".card-face {", /padding:\s*[0-9.]+rem\s+([0-9.]+)rem/, "앞면 좌우 여백");
  const inner = read(".card-face {", /gap:\s*[0-9.]+rem\s+([0-9.]+)rem/, "앞면 안쪽 간격");
  const border = read(".card-face {", /border:\s*([0-9.]+)px/, "앞면 테두리");
  const gapAt = hand.indexOf("gap:");
  const colGap = /gap:\s*([0-9.]+)rem/.exec(hand.slice(gapAt));
  assert.ok(colGap !== null, "손패 열 간격을 읽지 못했다");
  const gap = Number(colGap[1]);
  const perCardRem = cost + 2 * pad + inner;
  const perCardPx = 2 * border;

  // 줄당 장수별 규칙을 전부 모아 **공식과 대조**한다.
  const rules = [...css.matchAll(
    /@container \(max-width: calc\(([0-9.]+)rem \+ ([0-9.]+)px\)\)\s*\{\s*\.hand\[data-row="(\d+)"\] \{ grid-template-columns: minmax\(0, 1fr\) !important; \}\s*\.hand\[data-row="\d+"\] > \.card \{ grid-column: auto !important; \}\s*\}/g)];
  assert.ok(rules.length > 0, "줄당 장수별 폭 규칙이 하나도 없다");
  const covered = new Set<number>();
  for (const [, remRaw, pxRaw, kRaw] of rules) {
    const k = Number(kRaw);
    covered.add(k);
    const wantRem = k * perCardRem + (k - 1) * gap;
    const wantPx = k * perCardPx;
    assert.ok(Math.abs(Number(remRaw) - wantRem) < 0.01,
      `${k}장 임계값이 ${remRaw}rem 인데 공식은 ${wantRem.toFixed(2)}rem 이다`);
    assert.equal(Number(pxRaw), wantPx,
      `${k}장 임계값의 테두리 몫이 ${pxRaw}px 인데 ${wantPx}px 여야 한다`);
  }
  // 2장부터 `MAX_ROW` 까지 **빠짐없이** 있어야 한다 — 빠진 줄 수는 판정이 없다.
  for (let k = 2; k <= MAX_ROW; k++) {
    assert.ok(covered.has(k), k + "장 줄의 폭 규칙이 없다");
  }
  assert.ok(!covered.has(MAX_ROW + 1),
    "규칙이 MAX_ROW 를 넘어간다 — dom.ts 의 한 열 대체와 범위가 어긋난다");

  // **현 캠페인에서 실제로 나오는 장수**를 전부 덮는지. handGrid 의 윗줄 수가 기준이다.
  for (const count of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const top = handGrid(count).top;
    assert.ok(top <= MAX_ROW || count > 2 * MAX_ROW,
      `${count}장이면 윗줄 ${top}장인데 규칙이 ${MAX_ROW}장까지뿐이다`);
  }
  // 9장·11장은 Codex 가 시드 11·1 로 실제 재현했다. 그 줄 수가 덮이는지 명시한다.
  assert.equal(handGrid(9).top, 5, "9장의 윗줄이 5장이 아니다");
  assert.equal(handGrid(11).top, 6, "11장의 윗줄이 6장이 아니다");
  assert.ok(covered.has(5) && covered.has(6), "9장·11장의 줄 수가 덮이지 않는다");
});

test("규칙이 덮지 못하는 긴 손패는 한 열로 그린다", async () => {
  // 폭 판정 규칙은 `MAX_ROW` 장까지뿐이다. 그보다 긴 줄은 **코드가** 한 열로 떨어뜨린다 —
  // 상수 하나를 키우는 쪽은 다음 한계에서 또 깨진다 (reviews/0087 F-11).
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const restore = installDom();
  const seen: { count: number; cols: string; row: string; spans: string[] }[] = [];
  try {
    const { paint, handGrid, MAX_ROW } = await import("../../src/ui/dom.ts");
    const base = buildView(game.snapshot()!, campaign);
    const card = base.hand[0]!;
    // 손패 길이만 늘린 **뷰**를 만든다. 엔진 상태는 건드리지 않는다 (§5.4 — 연출 값이다).
    for (const count of [2 * MAX_ROW, 2 * MAX_ROW + 1, 2 * MAX_ROW + 6]) {
      const hand = Array.from({ length: count }, (_, i) => ({ ...card, key: "k" + i }));
      const host = makeNode("div");
      paint(host as never, { ...base, hand } as never, handlers as never,
        false, undefined, new Set());
      const list = host.querySelector(".hand")!;
      seen.push({ count, cols: list.style["--cards"] ?? "", row: list.dataset["row"] ?? "",
        spans: [...new Set(list.querySelectorAll(".card").map(c => c.style["grid-column"] ?? "none"))] });
    }
    // 경계: MAX_ROW 장 줄까지는 격자 그대로다.
    assert.equal(handGrid(2 * MAX_ROW).top, MAX_ROW, "경계 계산이 어긋났다");
    assert.notEqual(seen[0]!.cols, "1", `${2 * MAX_ROW}장은 아직 격자여야 한다`);
    // 그 위부터는 한 열이고 span 이 없다.
    for (const got of seen.slice(1)) {
      assert.equal(got.cols, "1", `${got.count}장이 한 열로 떨어지지 않았다 (열 ${got.cols})`);
      assert.deepEqual(got.spans, ["none"], `${got.count}장에 span 이 남아 있다`);
    }
    // `data-row` 는 **자른 뒤가 아니라 자연 값**이어야 CSS 가 임계값을 고를 수 있다.
    assert.equal(seen[0]!.row, String(MAX_ROW), "줄당 장수를 알려 주지 않는다");
  } finally { restore(); }
});

test("고른 카드에 테두리 표시가 붙는다", async () => {
  // 하단 안내 문구를 없앤 대신 카드 자체로 알린다 (오너 10차 판정).
  // **모델이 표시를 내도 dom 이 class 를 안 붙이면 아무 일도 없다** — 실제로 그랬다.
  //
  // **자리를 여러 개 바꿔 가며 본다** (reviews/0081 F-8). 한 자리만 보면
  // "언제나 N번에 붙인다" 는 버그가 그 자리에서만 정답과 겹쳐 통과한다 —
  // 실제로 `index === 1` 변조가 둘째만 검사하던 판을 그대로 통과했다.
  // 고르지 않은 판(0개)까지 함께 봐야 "늘 하나는 붙인다" 도 걸린다.
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const restore = installDom();
  const seen: { want: number; got: number[] }[] = [];
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    const base = buildView(game.snapshot()!, campaign);
    assert.ok(base.hand.length >= 3, "손패가 셋 미만이라 자리를 구별할 수 없다");
    // -1 은 "아무것도 고르지 않은" 판이다.
    for (const want of [-1, 0, 2, base.hand.length - 1]) {
      const host = makeNode("div");
      const key = want < 0 ? undefined : base.hand[want]!.key;
      const aiming = { ...base,
        hand: base.hand.map(c => (c.key === key ? { ...c, picked: true } : c)) };
      paint(host as never, aiming as never, handlers as never, false, undefined, new Set());
      const cards = host.querySelector(".hand")!.querySelectorAll(".card");
      const marked = cards.filter(li => li.className.includes("card--picked"));
      seen.push({ want, got: marked.map(li => cards.indexOf(li)) });
    }
  } finally { restore(); }
  for (const { want, got } of seen) {
    assert.deepEqual(got, want < 0 ? [] : [want],
      `고른 자리 ${want} 인데 표시는 [${got.join(",")}] 에 붙었다`);
  }
  // 테두리는 CSS 가 그린다.
  const css = readFileSync("styles/base.css", "utf8");
  const at = css.indexOf(".card--picked");
  assert.ok(at >= 0, "고른 카드를 꾸미는 규칙이 없다");
  assert.ok(css.slice(at, css.indexOf("}", at)).includes("border-color"), "테두리를 바꾸지 않는다");
});

// ── reviews/0081 F-8: 메모리 변조에서 살아남은 것들 ───────────────

test("적은 네이티브 버튼으로 고르고, 체력·예고는 이름에 섞이지 않는다", async () => {
  // `div` 에 `role="button"` 을 씌우면 §6.3 의 semantic button 요구를 어기고
  // 카드 안의 체력·상태·예고가 전부 버튼 이름으로 합쳐진다 (reviews/0081 F-1).
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const picks: string[] = [];
  const restore = installDom();
  let host: StubNode;
  let keys: string[];
  let view: ReturnType<typeof buildView>;
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    host = makeNode("div");
    const base = buildView(game.snapshot()!, campaign);
    // 대상을 고르는 중이어야 적이 selectable 이 된다.
    view = buildView(game.snapshot()!, campaign, { picked: base.hand[0]!.key });
    keys = view.foes.filter(f => f.selectable).map(f => f.key);
    assert.ok(keys.length >= 1, "고를 수 있는 적이 없다");
    paint(host as never, view as never,
      { ...handlers, onPickTarget: (k: string) => picks.push(k) } as never,
      false, undefined, new Set());
  } finally { restore(); }

  const units = host.querySelectorAll(".unit").filter(u => u.className.includes("unit--selectable"));
  assert.equal(units.length, keys.length, "고를 수 있는 적 수가 다르다");
  for (const unit of units) {
    // **div 를 눌러서 쓰지 않는다** (dom.ts 머리 주석 = §6.3 구현 원칙).
    assert.equal(unit.getAttribute("role"), null, "적 카드 div 가 아직 role=button 이다");
    // div 자체에는 누름도 키도 달리지 않는다. (대역의 `tabIndex` 는 기본값이 0 이라
    // 그것으로는 "안 건드렸다"를 구별할 수 없다 — 리스너로 본다.)
    assert.equal((unit.listeners["click"] ?? []).length, 0, "적 카드 div 가 직접 눌린다");
    assert.equal((unit.listeners["keydown"] ?? []).length, 0, "적 카드 div 가 키를 직접 받는다");
    const buttons = unit.querySelectorAll(".unit-pick");
    assert.equal(buttons.length, 1, "누를 버튼이 하나가 아니다");
    const button = buttons[0]!;
    assert.equal(button.tag, "button", "누를 것이 button 이 아니다");
    assert.equal(button.type, "button", "type=button 이 아니다");
    // 버튼 이름은 **그 적의 이름 그 자체**다. "없는지" 만 보면 빈 이름도 통과한다
    // (reviews/0083 F-8: `unit.name` → `""` 변조가 84건을 통과했다).
    const want = view.foes.find(f => f.key === unit.dataset["target"]);
    assert.ok(want !== undefined, "그린 적이 뷰에 없다: " + unit.dataset["target"]);
    assert.equal(textOf(button), want.name, "버튼 이름이 적 이름과 다르다");
    assert.ok(textOf(button).length > 0, "버튼에 이름이 없다");
    assert.ok(!textOf(button).includes("/"), "버튼 이름에 체력이 섞였다: " + textOf(button));
    assert.ok(!textOf(button).includes("다음 동작"), "버튼 이름에 예고가 섞였다");

    // 체력과 **예고**가 설명으로 붙는다. id 가 존재하는지만 보면
    // `described.push(intent)` 를 지워도 통과한다 (reviews/0083 F-8) —
    // **무엇이 붙었는지**를 본다.
    const described = button.getAttribute("aria-describedby");
    assert.ok(described !== null && described.length > 0, "체력·예고가 설명으로 연결되지 않았다");
    const ids = described.split(" ");
    const nodes = ids.map(id => {
      const found = [...unit.querySelectorAll("p"), ...unit.querySelectorAll("dl"),
        ...unit.querySelectorAll("div")].find(n => n.id === id);
      assert.ok(found !== undefined, "aria-describedby 가 없는 id 를 가리킨다: " + id);
      return found;
    });
    const said = nodes.map(n => textOf(n)).join(" | ");
    assert.ok(said.includes(want.hp), "설명에 체력이 없다: " + said);
    if (want.intent !== undefined) {
      assert.ok(said.includes(want.intent.name),
        "설명에 예고가 없다 — 다음에 무엇이 오는지 모르고 고르게 된다: " + said);
    }
    if (want.barrier > 0) {
      assert.ok(said.includes(String(want.barrier)), "설명에 방벽이 없다: " + said);
    }
  }
  // **누름이 실제로 연결돼 있다.** 등록을 지워도 통과하던 자리다 (reviews/0081 F-8).
  const first = units[0]!.querySelectorAll(".unit-pick")[0]!;
  assert.ok((first.listeners["click"] ?? []).length > 0, "적을 눌러도 아무 일도 없다");
  for (const fn of first.listeners["click"] ?? []) fn();
  assert.deepEqual(picks, [keys[0]], "누른 적이 아닌 대상이 전달됐다");
});

test("수치 강조가 화면에 실제로 그려진다", async () => {
  // `chunk.accent === true` 를 false 로 바꿔도 78개 시험이 전부 통과했다 (reviews/0081 F-8).
  // 모델이 강조를 내는 것과 DOM 이 `<strong>` 을 만드는 것은 별개다.
  const game = started(101);
  let guard = 0;
  while (guard++ < 600 && game.snapshot()!.screen !== "reward") {
    const action = buildView(game.snapshot()!, campaign).actions[0];
    if (action === undefined) break;
    if (!game.dispatch({ ...action.move, id: nextCommandId(game) } as RunCommand)) break;
  }
  assert.equal(game.snapshot()!.screen, "reward", "보상 화면까지 가지 못했다");
  const host = await render(game);
  const accents = host.querySelectorAll(".detail-accent");
  assert.ok(accents.length > 0, "강조 조각이 하나도 그려지지 않았다");
  for (const node of accents) {
    assert.equal(node.tag, "strong", "강조가 strong 이 아니다 — 굵기가 글자에서 나오지 않는다");
    assert.ok(/[0-9]/.test(textOf(node)) || textOf(node).includes("·"),
      "수치가 아닌 것을 강조한다: " + textOf(node));
  }
  // 모델이 낸 강조 조각 수와 그려진 수가 같아야 한다 — 하나라도 빠지면 그만큼 평문이 된다.
  // **행동 목록만 센다.** 설명 패널도 같은 렌더러를 쓰므로(reviews/0081 F-2) 한꺼번에
  // 세면 어느 쪽이 빠졌는지 알 수 없다. 패널은 아래에서 따로 본다.
  const view = buildView(game.snapshot()!, campaign);
  const wanted = view.actions.flatMap(a => a.lines ?? [])
    .flatMap(line => line.filter(c => c.accent === true));
  const inActions = host.querySelector(".actions")!.querySelectorAll(".detail-accent");
  assert.equal(inActions.length, wanted.length,
    `행동 목록의 강조가 ${wanted.length}개인데 ${inActions.length}개 그려졌다`);
  // 설명 패널도 같은 강조를 받는다 — 한쪽만 평문이면 세 화면이 다르게 읽힌다.
  assert.ok(host.querySelector(".guides")!.querySelectorAll(".detail-accent").length > 0,
    "설명 패널에는 수치 강조가 없다");
  // 색과 굵기는 CSS 가 준다.
  const css = readFileSync("styles/base.css", "utf8");
  const at = css.indexOf(".detail-accent");
  assert.ok(at >= 0, "강조를 꾸미는 규칙이 없다");
  const rule = css.slice(at, css.indexOf("}", at));
  assert.ok(rule.includes("color:"), "강조에 색이 없다");
  assert.match(rule, /font-weight:\s*700/, "강조가 굵지 않다");
});

test("보상·휴식·카드 설명이 같은 효과 줄을 쓴다", async () => {
  // 오너 10차 판정: "보상 화면과 카드 설명 패널에도 똑같이 적용해주세요."
  // 보상의 `...nounLines(effects)` 를 `...[]` 로 바꿔도, 카드 설명이 평문이어도
  // 78개 시험이 전부 통과했다 (reviews/0081 F-2·F-8).
  const game = started(101);
  let guard = 0;
  while (guard++ < 600 && game.snapshot()!.screen !== "reward") {
    const action = buildView(game.snapshot()!, campaign).actions[0];
    if (action === undefined) break;
    if (!game.dispatch({ ...action.move, id: nextCommandId(game) } as RunCommand)) break;
  }
  assert.equal(game.snapshot()!.screen, "reward", "보상 화면까지 가지 못했다");
  const view = buildView(game.snapshot()!, campaign);

  // 1. 보상 후보마다 효과 줄이 있고, 그 줄이 그 카드의 효과에서 나온다.
  const options = game.snapshot()!.options;
  assert.ok(options.length > 0, "보상 후보가 없다");
  for (const id of options) {
    const action = view.actions.find(a => a.key === id);
    assert.ok(action !== undefined, id + ": 후보가 행동에 없다");
    const card = campaign.cards.find(c => c.id === id)!;
    const lines = action.lines ?? [];
    // **전력은 줄이 아니라 `cost` 다** (오너 11차 판정 — 제목 오른쪽으로 옮겼다).
    // 줄은 효과만 남는다.
    assert.equal(lines.length, card.effects.length,
      `${id}: 효과 ${card.effects.length}줄이 아니다 (${lines.length}줄)`);
    assert.equal(action.cost, `${card.cost} 전력`,
      `${id}: 전력이 제목 옆에 붙지 않았다 — ${String(action.cost)}`);
    assert.ok(!flatten(lines).includes("전력"),
      `${id}: 전력이 아직 효과 줄에 남아 있다 — ${flatten(lines)}`);
    // 평문은 보조기기가 한 줄로 읽으므로 **비용이 빠지면 안 된다**.
    assert.ok(action.detail.includes(`${card.cost} 전력`),
      `${id}: 평문에서 전력이 사라졌다 — ${action.detail}`);
    assert.ok(flatten(lines).includes(flatten(nounLines(card.effects))),
      `${id}: 효과 줄이 명사형 생성기에서 나오지 않았다 — ${flatten(lines)}`);
  }

  // 2. 카드 설명 패널의 같은 카드가 **같은 효과 줄**을 쓴다.
  const cards = view.guides.find(g => g.key === "cards");
  assert.ok(cards !== undefined, "카드 설명 묶음이 없다");
  for (const id of options) {
    const item = cards.items.find(i => i.key === id);
    if (item === undefined) continue;
    const card = campaign.cards.find(c => c.id === id)!;
    assert.ok(item.lines !== undefined && item.lines.length > 0,
      id + ": 카드 설명이 아직 평문 한 덩어리다");
    assert.ok(flatten(item.lines).includes(flatten(nounLines(card.effects))),
      `${id}: 카드 설명이 다른 생성기를 쓴다 — ${flatten(item.lines)}`);
  }

  // 2.5 **전력이 DOM 에서 제목 안, 효과 줄 밖**에 있다 (reviews/0097 F-5).
  // 모델 값만 보면 `dom.ts` 가 append 를 지우거나 효과 뒤에 붙여도 통과한다.
  const rewardHost = await render(game);
  const byLabel = (id: string) => rewardHost.querySelectorAll(".choice button")
    .find(b => textOf(b.querySelector(".btn-label")!).startsWith(
      view.actions.find(a => a.key === id)!.label));
  for (const id of options) {
    const button = byLabel(id);
    assert.ok(button !== undefined, id + ": 보상 버튼이 그려지지 않았다");
    const label = button.querySelector(".btn-label");
    assert.ok(label !== null, id + ": 제목이 없다");
    // **제목 안**이어야 제목 오른쪽에 붙는다. 버튼 바로 밑이면 제목 아래로 내려간다.
    const costs = label.querySelectorAll(".btn-cost");
    assert.equal(costs.length, 1, `${id}: 제목 안의 전력이 1개가 아니다 (${costs.length})`);
    assert.equal(button.querySelectorAll(".btn-cost").length, 1,
      `${id}: 버튼 전체의 전력이 1개가 아니다 — 딴 곳에도 그렸다`);
    const card = campaign.cards.find(c => c.id === id)!;
    assert.equal(textOf(costs[0]!), `${card.cost} 전력`, id + ": 전력 값이 다르다");
    // 효과 줄에는 전력이 없어야 한다.
    for (const box of button.querySelectorAll(".btn-detail")) {
      assert.ok(!textOf(box).includes("전력"), `${id}: 효과 줄에 아직 전력이 있다`);
    }
  }
  // `.btn-cost` 가 블록이면 **줄이 바뀌어** 제목 오른쪽이 아니게 된다.
  const costRule = cssBlocksOf(readFileSync("styles/base.css", "utf8"), ".btn-cost");
  assert.ok(costRule.length > 0, ".btn-cost 규칙이 없다");
  assert.ok(!/display:\s*block/.test(costRule),
    ".btn-cost 가 블록이다 — 제목 오른쪽이 아니라 아랫줄로 내려간다");

  // 3. 그 줄이 **DOM 까지** 간다. 설명 패널을 펼쳐서 확인한다.
  const host = await render(game, new Set(["cards"]));
  const panel = host.querySelector(".guides");
  assert.ok(panel !== null, "설명 패널이 없다");
  const texts = panel.querySelectorAll(".guide-text");
  assert.ok(texts.length > 0, "카드 설명 본문이 그려지지 않았다");
  assert.ok(texts.some(t => t.querySelectorAll(".detail-line").length > 0),
    "카드 설명이 줄로 나뉘지 않았다 — 평문 한 덩어리다");
  assert.ok(texts.some(t => t.querySelectorAll(".detail-accent").length > 0),
    "카드 설명에 수치 강조가 없다");
});

test("알림은 보조기기에 두 번 읽히지 않고 포인터를 가로채지 않는다", async () => {
  // `role="status"` 를 또 붙이면 살아 있는 영역이 둘이 된다 (reviews/0081 F-3).
  const restore = installDom();
  let note: StubNode | null;
  let hostAfter: StubNode;
  try {
    const { toast, TOAST_MS } = await import("../../src/ui/dom.ts");
    const host = makeNode("div");
    toast(host as never, "대상을 고르세요.");
    toast(host as never, "대상을 고르세요.");
    note = host.querySelector(".toast");
    assert.ok(note !== null, "알림이 그려지지 않았다");
    assert.equal(host.querySelectorAll(".toast").length, 1, "같은 알림이 겹쳐 떴다");
    // 다른 알림은 **갈아 끼운다** — 둘이 쌓이면 아래가 가려진다.
    toast(host as never, "다른 안내.");
    assert.equal(host.querySelectorAll(".toast").length, 1, "알림이 쌓였다");
    hostAfter = host;
    // 들고 나는 연출을 넣으며 3초로 내렸다 (오너 11차 판정).
    assert.equal(TOAST_MS, 3000, "알림이 떠 있는 시간이 3초가 아니다");
  } finally { restore(); }
  assert.equal(note.getAttribute("role"), null,
    "알림이 두 번째 live 영역을 만든다 — #live 하나로만 알린다");
  assert.equal(hostAfter.querySelector(".toast")!.getAttribute("aria-hidden"), "true",
    "눈으로만 보는 사본인데 보조기기에도 읽힌다");
  // 손패를 가려도 누름은 통과한다.
  const css = readFileSync("styles/base.css", "utf8");
  const at = css.indexOf(".toast {");
  assert.ok(at >= 0, "알림을 꾸미는 규칙이 없다");
  const rule = css.slice(at, css.indexOf("}", at));
  assert.ok(rule.includes("pointer-events: none"), "알림이 아래 카드의 누름을 먹는다");
  assert.ok(rule.includes("position: fixed"), "알림이 내용을 밀어낸다");
});

test("대상을 고르는 중이면 초점이 적 버튼으로 간다", async () => {
  // **`paint` 의 반환값이 초점 대상이다** — `main.ts` 의 키보드·포인터 경로가 둘 다
  // 그것에 `focus()` 한다. 전에는 `.unit--selectable` 인 `div` 를 돌려줬고 그 div 에는
  // `tabindex` 가 없어 아무 일도 하지 않았다 (reviews/0083 F-1).
  //
  // 반환값을 **버리는** 시험만 있어서 두 경로를 `title` 로 바꿔도 통과했다
  // (reviews/0085 F-1). 두 경로를 각각 확인한다 — 설명 패널이 있는 경로와 없는 경로다.
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const snapshot = game.snapshot()!;
  const base = buildView(snapshot, campaign);
  const aiming = buildView(snapshot, campaign, { picked: base.hand[0]!.key });
  assert.ok(aiming.foes.some(f => f.selectable), "고를 수 있는 적이 없다");

  const restore = installDom();
  const got: Record<string, { cls: string; text: string; isFirstPick: boolean }> = {};
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    // onToggleGuide 가 있으면 layout 경로, 없으면 root 경로다.
    for (const [name, extra] of [["패널 있음", {}], ["패널 없음", { onToggleGuide: undefined }]] as
      [string, Record<string, unknown>][]) {
      for (const [state, view] of [["선택 중", aiming], ["선택 전", base]] as
        [string, typeof base][]) {
        const host = makeNode("div");
        const back = paint(host as never, view as never,
          { ...handlers, ...extra } as never, false, undefined, new Set()) as unknown as StubNode;
        const first = host.querySelector(".unit--selectable .unit-pick");
        got[name + " / " + state] = { cls: back.className, text: textOf(back).slice(0, 10),
          isFirstPick: first !== null && back === first };
      }
    }
  } finally { restore(); }

  for (const where of ["패널 있음", "패널 없음"]) {
    const aim = got[where + " / 선택 중"]!;
    assert.ok(aim.isFirstPick,
      `${where}: 초점이 첫 적 버튼이 아니다 — ${aim.cls} "${aim.text}"`);
    assert.equal(aim.cls, "unit-pick", where + ": 반환된 것이 버튼이 아니다");
    // 고르는 중이 아니면 제목으로 간다 (화면 전환을 읽어 주는 자리).
    const idle = got[where + " / 선택 전"]!;
    assert.equal(idle.cls, "screen-title",
      `${where}: 고르지도 않았는데 초점이 ${idle.cls} 로 간다`);
  }
});

test("주 버튼의 상세는 제 글자색을 물려받는다", () => {
  // `.btn-detail` 에 `--ink-dim` 을 주면 주 버튼(`--rust-dim` 바탕, 흰 글자)의 상세가
  // 흰색 상속을 덮어써 2.14:1(어두운)·1.09:1(밝은) 로 무너진다 (reviews/0083 F-9).
  // 그 복구 규칙을 **지워도 97/97 이 통과했다** (reviews/0085 F-9) — 규칙 자체를 묶는다.
  const css = readFileSync("styles/base.css", "utf8");
  const rule = cssBlocksOf(css, ".btn--primary .btn-detail");
  assert.ok(rule.length > 0,
    "주 버튼 상세의 색 복구 규칙이 없다 — 흐린 색이 흰 글자를 덮어쓴다");
  assert.match(rule, /color:\s*inherit/,
    "주 버튼 상세가 제 글자색을 물려받지 않는다: " + rule);

  // 주 버튼이 흰 글자를 쓴다는 전제도 함께 묶는다. 바뀌면 위 inherit 의 뜻이 달라진다.
  const primary = cssBlocksOf(css, ".btn--primary");
  assert.match(primary, /color:\s*#fff/, "주 버튼이 흰 글자가 아니다");
  assert.match(primary, /background:\s*var\(--rust-dim\)/, "주 버튼 바탕이 --rust-dim 이 아니다");

  // 흰색 / --rust-dim 대비가 AA 를 넘는지 **계산**한다 (어두운·밝은 테마 모두).
  const hex = (h: string) => {
    const s = h.replace("#", "");
    const n = s.length === 3 ? s.split("").map(c => c + c).join("") : s;
    return [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16));
  };
  const lum = (rgb: number[]) => {
    const [r, g, b] = rgb.map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
    return (x! + 0.05) / (y! + 0.05);
  };
  const rootAt = css.indexOf(":root {");
  const dark = css.slice(rootAt, css.indexOf("}", rootAt));
  const lightAt = css.indexOf("@media (prefers-color-scheme: light)");
  const light = css.slice(lightAt, css.indexOf("}", css.indexOf("}", lightAt) + 1));
  for (const [theme, block] of [["어두운", dark], ["밝은", light]] as [string, string][]) {
    const m = /--rust-dim:\s*(#[0-9a-fA-F]{3,8})/.exec(block);
    assert.ok(m !== null, theme + " 테마에 --rust-dim 이 없다");
    const got = ratio("#ffffff", m[1]!);
    assert.ok(got >= 4.5,
      `${theme} 테마에서 주 버튼 글자가 ${got.toFixed(2)}:1 — AA(4.5:1) 미만`);
  }
});

test("수치 강조가 두 테마 모두에서 대비를 지킨다", () => {
  // §6.3 "충분한 대비". **부모의 `opacity` 가 강조까지 투과시킨다** — 자식은 그룹 투명도를
  // 되돌릴 수 없으므로 강조만 예외로 둘 수 없다. 실측으로 밝은 테마의 수치 강조가
  // 5.37:1 에서 3.96:1 로 떨어져 AA(4.5:1) 아래로 내려가 있었다 (reviews/0082).
  const css = readFileSync("styles/base.css", "utf8");
  const detail = cssBlocksOf(css, ".btn-detail");
  assert.ok(detail.length > 0, ".btn-detail 규칙이 없다");
  assert.ok(!/opacity:/.test(detail),
    "상세가 아직 opacity 로 흐려진다 — 안의 수치 강조까지 바탕과 섞인다");
  const guide = cssBlocksOf(css, ".guide-text");
  assert.ok(!/opacity:/.test(guide), "카드 설명이 opacity 로 흐려진다");

  // 토큰 값으로 실제 대비를 계산한다. 선언을 바꾸면 여기서 걸린다.
  const hex = (h: string) => {
    const s = h.replace("#", "");
    const n = s.length === 3 ? s.split("").map(c => c + c).join("") : s;
    return [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16));
  };
  const lum = (rgb: number[]) => {
    const [r, g, b] = rgb.map(v => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const ratio = (a: string, b: string) => {
    const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
    return (x! + 0.05) / (y! + 0.05);
  };
  /** 그 블록 안에서 토큰 하나를 읽는다. */
  const tokenIn = (block: string, name: string) => {
    const m = new RegExp("--" + name + ":\\s*(#[0-9a-fA-F]{3,8})").exec(block);
    assert.ok(m !== null, "토큰을 찾지 못했다: --" + name);
    return m![1]!;
  };
  const rootAt = css.indexOf(":root {");
  const dark = css.slice(rootAt, css.indexOf("}", rootAt));
  const lightAt = css.indexOf("@media (prefers-color-scheme: light)");
  const light = css.slice(lightAt, css.indexOf("}", css.indexOf("}", lightAt) + 1));
  for (const [theme, block] of [["어두운", dark], ["밝은", light]] as [string, string][]) {
    for (const bg of ["panel", "base"]) {
      const got = ratio(tokenIn(block, "warn"), tokenIn(block, bg));
      assert.ok(got >= 4.5,
        `${theme} 테마에서 수치 강조가 --${bg} 위에서 ${got.toFixed(2)}:1 — AA(4.5:1) 미만`);
    }
    const plain = ratio(tokenIn(block, "ink-dim"), tokenIn(block, "panel"));
    assert.ok(plain >= 4.5,
      `${theme} 테마에서 상세 평문이 ${plain.toFixed(2)}:1 — AA(4.5:1) 미만`);
  }
});

test("확인 상자의 글자 크기와 간격이 고정돼 있다", () => {
  // 오너 10차 판정: "카드를 덱에 넣습니다 문구는 폰트를 좀 더 키워주시고".
  // 값이 없어도 `modal` 시험은 통과했다 (reviews/0081 F-8).
  const css = readFileSync("styles/base.css", "utf8");
  const title = cssBlocksOf(css, ".modal-title");
  assert.ok(title.length > 0, ".modal-title 규칙이 없다");
  const size = /font-size:\s*([0-9.]+)rem/.exec(title);
  assert.ok(size !== null, "확인 상자 제목에 글자 크기가 없다");
  assert.ok(Number(size[1]) >= 1.2,
    `확인 상자 제목이 본문과 구별되지 않는다: ${size[1]}rem`);
  const body = cssBlocksOf(css, ".modal-body");
  assert.ok(body.length > 0, ".modal-body 규칙이 없다");
  assert.ok(body.includes("margin"), "본문 줄 간격이 정해지지 않았다");
  // 강조 조각은 색과 굵기를 함께 가진다.
  const markRule = cssBlocksOf(css, ".modal-mark");
  assert.ok(markRule.includes("color:") && /font-weight:\s*700/.test(markRule),
    "확인 상자의 강조가 눈에 띄지 않는다");
});

test("전력이 모자란 카드는 문구 없이 흐림과 비활성으로만 말한다", async () => {
  // **낼 수 없는 카드가 실제로 그려지는 상태를 만들어야 한다.** 턴 1 은 전력이 가득이라
  // 손패가 전부 playable 이고, 그 상태로는 이 시험이 아무것도 보지 않는다(실제로 그랬다).
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const restore = installDom();
  let host: StubNode;
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    host = makeNode("div");
    const base = buildView(game.snapshot()!, campaign);
    assert.ok(base.hand.length > 0, "손패가 비었다");
    const broke = { ...base, hand: base.hand.map(c => ({ ...c, playable: false })) };
    paint(host as never, broke as never, handlers as never, false, undefined, new Set());
  } finally {
    restore();
  }
  const faces = host.querySelector(".hand")!.querySelectorAll(".card-face");
  assert.ok(faces.length > 0, "손패가 그려지지 않았다");
  assert.ok(faces.every(f => f.disabled), "낼 수 없는 카드가 비활성이 아니다");
  assert.equal(host.querySelectorAll(".card-why").length, 0, "전력 부족 문구가 남아 있다");
  // **보이는** 글자여야 걸린다. sr-only 는 화면에 나오지 않으므로 남아도 된다.
  for (const li of host.querySelector(".hand")!.querySelectorAll(".card")) {
    const visible = li.querySelectorAll("span, p").filter(c => !c.className.includes("sr-only"));
    const text = visible.map(textOf).join(" ");
    assert.ok(!text.includes("전력 부족"), "카드에 전력 부족이 보인다: " + text);
  }
  // 그래도 보조기기에는 이유가 가야 한다 — disabled 버튼은 Tab 에서 빠진다.
  assert.ok(faces.every(f => f.querySelectorAll("span").some(c => c.className.includes("sr-only") && textOf(c) === "전력 부족")),
    "비활성 카드가 보조기기에도 이유를 말하지 않는다");
  // 흐림은 CSS 가 맡는다.
  const css = readFileSync("styles/base.css", "utf8");
  // **흐림이 실제로 걸리는지** 본다 — `:disabled` 가 어딘가 있다는 것만으로는 부족하다
  // (reviews/0070 F-7: 잠금 opacity 를 1 로 바꿔도 통과했다).
  const at = css.indexOf(".card--locked");
  assert.ok(at >= 0, "잠금 상태를 꾸미는 규칙이 없다");
  const lock = css.slice(at, css.indexOf("}", at));
  const dim = /opacity:\s*([\d.]+)/.exec(lock);
  assert.ok(dim !== null, "잠긴 카드를 흐리게 하지 않는다: " + lock);
  assert.ok(Number(dim[1]) < 0.9, "흐림이 눈에 띄지 않는다: opacity " + dim[1]);
  // 잠긴 카드에 실제로 그 클래스가 붙어야 한다.
  for (const li of host.querySelector(".hand")!.querySelectorAll(".card")) {
    assert.ok(li.className.includes("card--locked"), "잠긴 카드에 잠금 표시가 없다: " + li.className);
  }
});

test("종료 화면의 안내는 버튼보다 위에 있다", async () => {
  // "아래 버튼을 누른다" 가 가리키는 버튼이 정작 자기 위에 있었다 (오너 8차 판정).
  const game = started(101);
  const restore = installDom();
  let host: StubNode;
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    host = makeNode("div");
    // **안내 문구를 시험이 직접 만들면 model 이 안 만들어도 통과한다** (reviews/0070 F-7).
    // snapshot 의 screen 만 종료로 바꾸고 **문구는 buildView 가 만들게 둔다.**
    const ended = buildView({ ...game.snapshot()!, screen: "victory" } as never, campaign);
    assert.ok(ended.note !== undefined && ended.note.length > 0, "model 이 종료 안내를 만들지 않는다");
    assert.match(ended.note, /아래/, "안내가 아래 버튼을 가리키지 않는다: " + ended.note);
    paint(host as never, ended as never, handlers as never, false, undefined, new Set());
  } finally {
    restore();
  }
  const kids = host.querySelector(".screen")!.children.map(c => c.className);
  const noteAt = kids.findIndex(c => c.includes("screen-note"));
  const buttonAt = kids.findIndex(c => c === "actions");
  assert.ok(noteAt >= 0, "안내가 그려지지 않았다");
  assert.ok(buttonAt >= 0, "다시하기 버튼이 그려지지 않았다");
  assert.ok(noteAt < buttonAt, `안내(${noteAt})가 버튼(${buttonAt})보다 아래에 있다`);
  // 바로 뒤가 lead 여야 한다 — "노심이 식었다." 밑에 붙인다.
  const leadAt = kids.findIndex(c => c === "screen-lead");
  assert.equal(noteAt, leadAt + 1, "안내가 머리글 바로 밑에 있지 않다");
  // 버튼 이름은 다시하기다.
  const again = host.querySelector(".actions")!.children[0]!;
  assert.equal(textOf(again), "다시하기", "버튼 이름이 다시하기가 아니다");
});

test("휴식 안내도 설명 바로 밑에 온다", async () => {
  // 오너 11차 판정: "강화한 카드는 런이 끝날 때까지 유지된다 를
  // 회복하거나 카드 한 장을 강화한다 의 밑에 넣어주세요."
  // 전에는 종료 화면만 머리글 밑이었고 나머지는 **화면 맨 아래**로 떨어졌다.
  // 휴식은 갈림길에서 고르는 쪽이라 순진한 정책으로는 닿지 않는다(이기면 회수로 간다).
  // 종료 화면 시험과 같은 수법으로 snapshot 의 `screen` 만 휴식으로 돌린다 —
  // **문구는 시험이 만들지 않고 buildView 가 만들게 둔다** (reviews/0070 F-7).
  const game = started(101);
  const rested = buildView({ ...game.snapshot()!, screen: "rest" } as never, campaign);
  assert.ok(rested.note !== undefined && rested.note.includes("런이 끝날 때까지"),
    "model 이 휴식 안내를 만들지 않는다: " + String(rested.note));

  const restore = installDom();
  let host: StubNode;
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    host = makeNode("div");
    paint(host as never, rested as never, handlers as never, false, undefined, new Set());
  } finally {
    restore();
  }
  const kids = host.querySelector(".screen")!.children.map(c => c.className);
  const noteAt = kids.findIndex(c => c.includes("screen-note"));
  const leadAt = kids.findIndex(c => c === "screen-lead" || c === "lead-row");
  assert.ok(noteAt >= 0, "휴식 안내가 그려지지 않았다");
  assert.ok(leadAt >= 0, "설명 줄이 없다");
  assert.equal(noteAt, leadAt + 1,
    `안내가 설명 바로 밑이 아니다 (설명 ${leadAt}, 안내 ${noteAt}): ${kids.join(" > ")}`);
  // 선택지보다 **위**에 있어야 고를 때 읽힌다.
  const actionsAt = kids.findIndex(c => c === "actions");
  assert.ok(actionsAt < 0 || noteAt < actionsAt,
    `안내(${noteAt})가 선택지(${actionsAt})보다 아래에 있다`);
});

test("확인·취소·확정이 실제로 보내는 횟수와 내용", () => {
  // **소스 문자열 검사로는 부족하다** (reviews/0085 F-8). 콜백 소속도 실행 순서도
  // 보장하지 못해서 "확정 콜백 밖에서 보낸다" · "취소인데 보낸다" 가 살아남았다.
  // 이제 계획(`Step`)이 데이터이고 `runStep` 이 그것을 수행하므로 **대역 IO 로 실제
  // 실행해** 전송 횟수와 payload 를 센다.

  /** 세 가지 상자 반응: 띄울 수 없음 · 취소 · 확정. */
  const modes = ["없음", "취소", "확정"] as const;
  /** 그 계획을 각 반응으로 실행하고 전송된 명령을 모은다. */
  const runAll = (step: ReturnType<typeof planAct>) => {
    const out: Record<string, { sent: unknown[]; asked: number; picked: unknown[] }> = {};
    for (const mode of modes) {
      const sent: unknown[] = [];
      const picked: unknown[] = [];
      let asked = 0;
      runStep(step, {
        send: move => { sent.push(move); },
        ask: (_choice, confirm) => {
          asked++;
          // "없음" 은 상자를 띄울 자리가 없는 경우다 — 아무것도 부르지 않는다.
          // "취소" 도 confirm 을 부르지 않는다.
          if (mode === "확정") confirm();
        },
        pick: (card, notice) => { picked.push({ card, notice }); },
      });
      out[mode] = { sent, asked, picked };
    }
    return out;
  };

  const game = started(101);
  let guard = 0;
  const kinds = new Set<string>();
  let forks = 0;
  let rests = 0;
  while (guard++ < 2000) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const view = buildView(snapshot, campaign);

    for (const action of view.actions) {
      const step = planAct(action, snapshot, campaign);
      kinds.add(action.move.type + ":" + step.kind);
      const got = runAll(step);
      if (step.kind === "send") {
        // 확인이 필요 없는 수는 **반응과 무관하게 정확히 한 번** 보낸다.
        for (const mode of modes) {
          assert.deepEqual(got[mode]!.sent, [action.move],
            `${action.key}: 확인 없는 수인데 ${mode} 에서 전송이 ${got[mode]!.sent.length}건`);
          assert.equal(got[mode]!.asked, 0, action.key + ": 묻지 않아야 하는데 물었다");
        }
      } else if (step.kind === "ask") {
        // 확인이 필요한 수는 **확정에서만** 한 번, 그 외에는 0 건이다.
        assert.equal(got["없음"]!.sent.length, 0, action.key + ": 상자 없이 보냈다");
        assert.equal(got["취소"]!.sent.length, 0, action.key + ": 취소인데 보냈다");
        assert.deepEqual(got["확정"]!.sent, [action.move],
          action.key + ": 확정에서 보낸 명령이 다르다");
        for (const mode of modes) {
          assert.equal(got[mode]!.asked, 1, action.key + ": 상자를 한 번 띄우지 않았다");
        }
        // 묻는 내용에 취소·확정 글자가 있고 취소가 기본이다.
        assert.ok(step.choice.cancel.length > 0 && step.choice.confirm.length > 0,
          action.key + ": 확인 상자의 버튼 이름이 비었다");
      } else {
        assert.fail(action.key + ": 하단 조작이 pick/none 으로 계획됐다");
      }
    }

    if (snapshot.screen === "map" && view.actions.length > 1) forks++;
    if (snapshot.screen === "rest") rests++;
    if (!stepRun(game)) break;
  }

  // **도달 자체를 단언한다** — 안 거친 종류는 위 루프가 아무것도 보지 않는다
  // (reviews/0085 F-8: 두 갈림길에서 모두 회수를 골라 rest_choose 를 못 봤다).
  for (const want of ["reward_pick:ask", "reward_skip:ask", "relic_pick:ask", "relic_skip:ask",
    "map_select:send", "map_select:ask", "end_turn:send"]) {
    assert.ok(kinds.has(want), "이 라운드에서 " + want + " 를 한 번도 보지 못했다");
  }
  assert.ok(forks > 0, "갈림길을 만나지 못했다");

  // 휴식은 **따로 들어가서** 본다. 위 걸음은 갈림길에서 늘 첫 경로를 고른다.
  const rested = started(7);
  let g2 = 0;
  while (g2++ < 2000 && rested.snapshot()!.screen !== "rest") {
    const snapshot = rested.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    if (snapshot.screen === "map") {
      const view = buildView(snapshot, campaign);
      const rest = view.actions.find(a => /휴식/.test(a.label)) ?? view.actions[0]!;
      if (!rested.dispatch({ ...rest.move, id: nextCommandId(rested) } as RunCommand)) break;
      continue;
    }
    if (!stepRun(rested)) break;
  }
  assert.equal(rested.snapshot()!.screen, "rest", "휴식 화면에 들어가지 못했다 (rests=" + rests + ")");
  const restView = buildView(rested.snapshot()!, campaign);
  assert.ok(restView.actions.length >= 2, "휴식 선택지가 둘 미만이다");
  let heals = 0;
  let upgrades = 0;
  for (const action of restView.actions) {
    const step = planAct(action, rested.snapshot()!, campaign);
    assert.equal(step.kind, "ask", action.key + ": 휴식 선택을 묻지 않는다");
    const got = runAll(step);
    assert.equal(got["취소"]!.sent.length, 0, action.key + ": 취소인데 보냈다");
    assert.deepEqual(got["확정"]!.sent, [action.move], action.key + ": 확정 명령이 다르다");

    // **무엇을 묻는지까지 본다** — 횟수만 세면 강화 분기가 회복 문구로 떨어져도
    // 통과한다 (reviews/0085 F-8: 강화 분기를 지워도 97/97 이었다).
    assert.ok(step.kind === "ask", "위에서 확인했다");
    const said = step.choice.title + " " + step.choice.body.join(" ");
    const move = action.move as { type: string; action?: string };
    if (move.action === "upgrade") {
      upgrades++;
      const name = action.label.replace(/ ?강화$/, "");
      assert.match(said, /강화/, action.key + ": 강화라고 말하지 않는다 — " + said);
      assert.ok(said.includes(name),
        action.key + ": 어느 카드를 강화하는지 말하지 않는다 (" + name + ") — " + said);
      assert.ok(said.includes("한 장"), action.key + ": 몇 장인지 말하지 않는다 — " + said);
      assert.ok(!/체력이 \d+에서/.test(said), action.key + ": 강화인데 회복 문구다 — " + said);
    } else {
      heals++;
      assert.match(said, /체력/, action.key + ": 회복이라고 말하지 않는다 — " + said);
      assert.ok(/회복됩니다|회복량은 0/.test(said),
        action.key + ": 실제 회복 결과를 말하지 않는다 — " + said);
      assert.ok(!said.includes("한 장"), action.key + ": 회복인데 강화 문구다 — " + said);
    }
  }
  assert.ok(heals === 1, "휴식의 회복 선택지가 하나가 아니다: " + heals);
  assert.ok(upgrades >= 1, "휴식의 강화 선택지를 보지 못했다");
});

test("배선이 전송 지점을 하나로 유지한다", () => {
  // 제품 배선(`wire.ts`)의 동작은 위 시험이 **실행으로** 본다. 여기서는 구조만 본다 —
  // 전송 지점이 하나이고, 핸들러가 계획을 수행하기만 하는지.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const wire = readFileSync("src/ui/wire.ts", "utf8");

  // `ask` 는 확정 콜백에서만 `confirm` 을 부른다. 두 콜백 모두 닫기 함수를 비운다.
  const askFn = bodyOf(wire, "export function ask(");
  const closes = [...askFn.matchAll(/setCloser\(undefined\)/g)].map(m => m.index!);
  assert.equal(closes.length, 2, "뒷정리가 두 콜백 모두에 있지 않다 (" + closes.length + ")");
  const confirms = [...askFn.matchAll(/confirm\(\)/g)].map(m => m.index!);
  assert.equal(confirms.length, 1, "ask 가 confirm 을 " + confirms.length + "번 부른다");
  assert.ok(confirms[0]! > closes[1]!, "confirm 이 확정 콜백 안에 있지 않다");
  const nullAt = askFn.indexOf("host === null");
  assert.ok(nullAt >= 0 && nullAt < closes[0]!, "host 없음 분기가 상자보다 뒤에 있다");

  // `makeIo` 의 전송 지점은 하나다.
  const io = bodyOf(wire, "export function makeIo(");
  assert.equal([...io.matchAll(/wire\.send\(/g)].length, 1, "전송 지점이 하나가 아니다");

  // 핸들러는 계획을 수행하기만 한다 — 직접 보내지 않는다.
  for (const name of ["  onAct: action => {", "  onPickCard: key => {", "  onPickTarget: key => {"]) {
    const body = bodyOf(main, name);
    assert.ok(body.length < 220, name.trim() + " 가 커졌다 — 판단이 되돌아왔다: " + body.length);
    assert.ok(body.includes("runStep("), name.trim() + " 가 계획을 쓰지 않는다");
    assert.ok(!body.includes("dispatch("), name.trim() + " 가 직접 보낸다");
  }
  // 전송은 wire 한 곳에서만 엔진에 닿는다.
  const bridge = bodyOf(main, "const wire = {");
  assert.equal([...bridge.matchAll(/dispatch\(/g)].length, 1, "wire 의 전송 지점이 하나가 아니다");
});

test("카드 선택부터 모달 응답까지, 제품 배선으로", async () => {
  // **제품의 `makeIo`·`ask` 를 그대로 쓴다** (reviews/0089 F-8). 전에는 같은 모양의 대역을
  // 새로 써서 `confirm` 을 빈 함수로 바꾸거나 확정 콜백 밖으로 옮겨도 통과했다.
  // 배선만 `wire.ts` 로 떼어 두었으므로 여기서 **진짜 구현**에 기록용 wire 를 물린다.
  //
  // 또 **직접 사용도 카드 선택(`planPickCard`)에서 시작한다.** 적이 하나면 모든 카드에
  // `play:` 가 있어 `needsTarget` 이 undefined 가 되고, 그러면 선택·해제 단언이
  // **0회** 돈다 — 실제로 그랬다. 적 둘인 구역에서 한다.
  const game = started(101);
  let guard = 0;
  // 적이 둘인 전투까지 간다 (N2). 그래야 대상 지정 단계가 생긴다.
  while (guard++ < 2000) {
    const snap = game.snapshot()!;
    if (snap.screen === "victory" || snap.screen === "defeat") break;
    if (snap.screen === "battle" && (snap.battle?.enemies.filter(e => e.hp > 0).length ?? 0) > 1) break;
    if (!stepRun(game)) break;
  }
  const live = game.snapshot()!;
  const alive = live.battle?.enemies.filter(e => e.hp > 0) ?? [];
  assert.ok(alive.length > 1, "적이 둘인 전투를 만들지 못했다: " + alive.length);

  const healCard = campaign.cards.find(c =>
    c.effects.some(e => e.kind === "heal") && !c.effects.some(e => e.kind !== "heal"));
  assert.ok(healCard !== undefined, "순수 회복 카드가 없다");
  const amount = healCard.effects.reduce((s, e) => s + (e.kind === "heal" ? e.amount : 0), 0);

  /**
   * 체력을 바꾸고 **손패에** 카드를 넣은 사본.
   * `self` 회복 카드는 직접 사용 경로(적이 둘이어도 `play:` 가 생긴다)에 쓰고,
   * `chosen` 공격 카드는 대상 지정 경로에 쓴다.
   */
  const withHand = (hp: number, card: string, id: string) => {
    const copy = structuredClone(live) as unknown as {
      hp: number;
      battle: { deck: { id: string; card: string }[]; zones: { hand: string[] } };
    };
    copy.hp = hp;
    copy.battle.deck = [...copy.battle.deck, { id, card }];
    copy.battle.zones.hand = [...copy.battle.zones.hand, id];
    return copy as unknown as typeof live;
  };
  const aimCard = campaign.cards.find(c => c.target === "chosen" && c.cost === 0)
    ?? campaign.cards.find(c => c.target === "chosen")!;

  const restore = installDom();
  const seen: string[] = [];
  try {
    const { makeIo } = await import("../../src/ui/wire.ts");

    /** 제품 배선에 물릴 기록용 wire. `answer` 가 상자를 어떻게 닫을지 정한다. */
    const makeWire = (answer: "없음" | "취소" | "Escape" | "확정", trace: unknown[]) => {
      const host = makeNode("div");
      host.append(makeNode("div"));  // 뒤쪽에 가려질 내용
      let closer: (() => void) | undefined;
      return {
        wire: {
          host: () => (answer === "없음" ? null : host),
          send: (move: unknown) => { trace.push({ send: move }); },
          render: () => { trace.push({ render: true }); },
          setPicked: (card: string | undefined) => { trace.push({ picked: card ?? null }); },
          setCloser: (close: (() => void) | undefined) => { closer = close; },
          notify: (_host: unknown, message: string) => { trace.push({ notify: message }); },
        },
        /** 상자가 떠 있으면 `answer` 대로 닫는다. */
        respond: () => {
          const veil = host.querySelector(".veil");
          if (veil === null) return false;
          const buttons = veil.querySelectorAll(".btn");
          assert.equal(buttons.length, 2, "상자에 버튼이 둘이 아니다");
          if (answer === "취소") buttons[0]!.listeners["click"]!.forEach(f => f());
          else if (answer === "확정") buttons[1]!.listeners["click"]!.forEach(f => f());
          else {
            const keys = (globalThis as unknown as
              { document: { listeners: Record<string, ((e: unknown) => void)[]> } })
              .document.listeners["keydown"] ?? [];
            for (const fn of keys) fn({ key: "Escape", preventDefault: () => { /* 대역 */ } });
          }
          assert.equal(host.querySelectorAll(".veil").length, 0, answer + ": 상자가 닫히지 않았다");
          assert.equal(host.children.filter(c => c.getAttribute("aria-hidden") === "true").length, 0,
            answer + ": 뒤쪽이 inert 로 남았다");
          assert.equal(closer, undefined, answer + ": 닫은 뒤에도 닫기 함수가 남았다");
          return true;
        },
        opened: () => host.querySelectorAll(".veil").length > 0,
      };
    };

    /** 계획을 **제품 io** 로 수행하고 기록을 돌려준다. */
    const run = (step: unknown, answer: "없음" | "취소" | "Escape" | "확정") => {
      const trace: unknown[] = [];
      const rig = makeWire(answer, trace);
      runStep(step as never, makeIo(rig.wire as never));
      const asked = rig.opened() || answer === "없음";
      rig.respond();
      return { trace, sends: trace.filter(t => "send" in (t as object)), asked };
    };

    const max = campaign.maxHp;
    for (const [label, hp, over] of [["초과 0", max - amount, 0], ["초과 1", max - amount + 1, 1],
      ["초과 전량", max, amount]] as [string, number, number][]) {
      // **직접 경로도 카드 선택에서 시작한다.**
      const selfSnap = withHand(hp, healCard.id, "probe");
      const directStep = planPickCard("probe", undefined, selfSnap, campaign);
      assert.equal((directStep as { kind: string }).kind, over === 0 ? "send" : "ask",
        label + ": 직접 사용 계획이 예상과 다르다 — " + (directStep as { kind: string }).kind);
      // 대상 지정 경로: 카드를 고르면 pick, 그 뒤 적을 고르면 play 다.
      const aimSnap = withHand(hp, aimCard.id, "aim");
      const pickStep = planPickCard("aim", undefined, aimSnap, campaign);
      assert.equal((pickStep as { kind: string }).kind, "pick",
        label + ": 대상 지정이 필요한 카드가 pick 으로 계획되지 않았다");
      const aimStep = planPickTarget(alive[0]!.id, "aim", aimSnap, campaign);

      for (const [path, step, move] of [
        ["직접", directStep, { type: "play_card", card: "probe", target: "self" }],
        ["대상", aimStep, { type: "play_card", card: "aim", target: alive[0]!.id }],
      ] as [string, unknown, unknown][]) {
        for (const answer of ["없음", "취소", "Escape", "확정"] as const) {
          const key = `${label}/${path}/${answer}`;
          seen.push(key);
          const got = run(step, answer);
          const asks = got.trace.filter(t => "send" in (t as object)).length;
          void asks;
          // 대상 경로의 초과는 **그 카드**에 달렸다 — 공격 카드는 회복이 없으므로 늘 즉시다.
          const overHere = path === "직접" ? over : 0;
          if (overHere === 0) {
            assert.deepEqual(got.sends, [{ send: move }], key + ": 확인 없이 한 번 보내지 않았다");
          } else if (answer === "확정") {
            assert.deepEqual(got.sends, [{ send: move }], key + ": 확정 전송이 다르다");
          } else {
            assert.deepEqual(got.sends, [], key + ": 확정이 아닌데 보냈다");
          }
        }
      }

      // **선택과 해제는 무조건 돈다.**
      const pick = run(pickStep, "확정");
      assert.deepEqual(pick.trace,
        [{ picked: "aim" }, { render: true }, { notify: "카드를 적용할 적을 고르세요." }],
        label + ": 카드를 고르면 기억 → 다시 그리기 → 알림 순서여야 한다");
      const off = run(planPickCard("aim", "aim", aimSnap, campaign), "확정");
      assert.deepEqual(off.trace, [{ picked: null }, { render: true }],
        label + ": 같은 카드를 다시 누르면 해제되고 알림은 없어야 한다");
      // 자리가 없으면 알림만 빠지고 해제·그리기는 그대로다.
      const quiet = run(pickStep, "없음");
      assert.deepEqual(quiet.trace, [{ picked: "aim" }, { render: true }],
        label + ": 알림 자리가 없을 때 다른 것까지 빠졌다");
    }

    // 고른 카드가 없는데 적을 누르면 **아무 일도 없다.**
    assert.deepEqual(run(planPickTarget(alive[0]!.id, undefined, live, campaign), "확정").trace, [],
      "고른 카드가 없는데 무언가 했다");
  } finally { restore(); }

  assert.equal(seen.length, 24, "24가지 조합을 돌지 않았다: " + seen.length);
});

test("카드 사용은 초과를 확인한 뒤에만 보낸다", () => {
  // 직접 사용과 대상 지정 뒤 사용이 **같은 계획 함수**를 지난다 (reviews/0081 F-5).
  // 0083 의 `over <= 0` → `over >= 0` 변조가 88/88 을 통과한 자리다 (reviews/0085 F-8) —
  // 조건을 뒤집으면 "안 넘치는데 묻는다" 가 되므로 **양쪽 다** 단언한다.
  const game = started(101);
  assert.ok(toBattle(game), "교전까지 가지 못했다");
  const live = game.snapshot()!;
  const healCard = campaign.cards.find(c =>
    c.effects.some(e => e.kind === "heal") && !c.effects.some(e => e.kind !== "heal"));
  assert.ok(healCard !== undefined, "순수 회복 카드가 없다");
  const basic = healCard.effects.reduce((s, e) => s + (e.kind === "heal" ? e.amount : 0), 0);
  const upped = healCard.upgraded.reduce((s, e) => s + (e.kind === "heal" ? e.amount : 0), 0);
  assert.ok(upped > basic, "강화 회복량이 더 크지 않아 강화 여부를 구별할 수 없다");

  const withHp = (hp: number, upgraded: boolean) => {
    const copy = structuredClone(live) as unknown as
      { hp: number; battle: { deck: { id: string; card: string; upgraded?: boolean }[] } };
    copy.hp = hp;
    copy.battle.deck = [...copy.battle.deck,
      { id: "probe", card: healCard.id, ...(upgraded ? { upgraded: true } : {}) }];
    return copy as unknown as typeof live;
  };
  const exercise = (snapshot: typeof live) => {
    const move = { type: "play_card", card: "probe", target: "self" } as const;
    const step = planPlay("probe", move as never, snapshot, campaign);
    const sent: unknown[] = [];
    let asked = 0;
    runStep(step, { send: m => { sent.push(m); }, ask: (_c, ok) => { asked++; ok(); },
      pick: () => { /* 안 쓴다 */ } });
    const cancelled: unknown[] = [];
    runStep(step, { send: m => { cancelled.push(m); }, ask: () => { /* 취소 */ },
      pick: () => { /* 안 쓴다 */ } });
    return { kind: step.kind, asked, sent, cancelled };
  };

  const max = campaign.maxHp;
  // 안 넘치면 **묻지 않고** 바로 보낸다.
  for (const hp of [max - basic - 5, max - basic]) {
    const got = exercise(withHp(hp, false));
    assert.equal(got.kind, "send", `체력 ${hp}: 넘치지 않는데 묻는다`);
    assert.equal(got.asked, 0, `체력 ${hp}: 묻지 않아야 한다`);
    assert.equal(got.sent.length, 1, `체력 ${hp}: 한 번 보내지 않았다`);
    assert.equal(got.cancelled.length, 1, `체력 ${hp}: 확인이 없으므로 취소와 무관해야 한다`);
  }
  // 넘치면 **묻고, 확정에서만** 보낸다.
  for (const hp of [max - basic + 1, max]) {
    const got = exercise(withHp(hp, false));
    assert.equal(got.kind, "ask", `체력 ${hp}: 넘치는데 묻지 않는다`);
    assert.equal(got.asked, 1, `체력 ${hp}: 상자를 한 번 띄우지 않았다`);
    assert.equal(got.sent.length, 1, `체력 ${hp}: 확정에서 한 번 보내지 않았다`);
    assert.equal(got.cancelled.length, 0, `체력 ${hp}: 취소인데 보냈다`);
  }
  // **강화 여부를 본다** — 늘 기본 효과를 쓰면 여기서 갈린다 (reviews/0085 F-8).
  const between = max - basic;  // 기본은 딱 맞고 강화는 넘친다
  assert.equal(exercise(withHp(between, false)).kind, "send", "기본본이 넘친다고 본다");
  assert.equal(exercise(withHp(between, true)).kind, "ask", "강화본의 초과를 보지 못한다");
});

test("이어서 할 게임이 없으면 말없이 새 판을 시작하지 않는다", () => {
  const main = readFileSync("src/ui/main.ts", "utf8");
  const at = main.indexOf("if (restored === undefined)");
  assert.ok(at >= 0, "복원 실패 경로를 찾지 못했다");
  const body = main.slice(at, main.indexOf(NEWLINE + "      }", at));
  assert.ok(body.includes("이어서 할 게임이 없습니다"), "안내 문구가 없다");
  assert.ok(!body.includes("start("), "말없이 새 판을 시작한다");
  assert.ok(body.includes("announce("), "보조기기에 알리지 않는다");
  // 안내만 적고 다시 그리지 않으면 **화면에 아무 변화가 없다** (reviews/0070 F-7).
  assert.ok(body.includes("renderTitle("), "안내를 적고도 타이틀을 다시 그리지 않는다");
});

// ── 판이 도는 동안의 머리말 ──────────────────────────────────────

test("판이 도는 동안 머리말이 한 줄로 줄고 게임명은 남는다", () => {
  // 교전에서 머리말 173px + `.shell` 의 gap 32px 가 손패를 `top: 706px` 로 밀었다.
  // 세로 695px 창에서 손패 바닥이 856px — **161px 가 화면 밖**이고 자동 스크롤도 없었다.
  // 처음엔 통째로 접었는데 **게임명이 판 내내 사라졌다** (오너 11차 판정). 한 줄만 남긴다.
  const css = readFileSync("styles/base.css", "utf8");

  // 1. 군더더기 둘만 낭독에 남기고 화면에서 뺀다.
  const hidden = cssBlocksOf(css, ".shell:has(.screen) .tagline");
  assert.ok(hidden.length > 0, "판이 도는 동안 타그라인을 접는 규칙이 없다");
  assert.ok(/\.shell:has\(\.screen\) \.eyebrow/.test(css), "구획 표시를 접는 규칙이 없다");

  // **흐름에서 빼야** 자리를 돌려받는다. `height` 만 줄이면 간격이 남는다.
  assert.ok(/position:\s*absolute/.test(hidden), "접은 조각이 아직 흐름 안에 있다");
  assert.ok(/height:\s*1px/.test(hidden), "접은 조각의 높이가 줄지 않는다");
  // **흐름 이탈과 시각적 숨김은 다르다** (reviews/0093 F-2). 절대 위치와 1px 를 남긴 채
  // `clip-path: none` · `overflow: visible` 로 되돌리면 글자가 1px 상자 **밖에** 그려진다.
  assert.ok(/clip-path:\s*inset\(/.test(hidden), "접은 조각을 잘라내지 않는다");
  assert.ok(/overflow:\s*hidden/.test(hidden), "접은 조각의 넘침을 숨기지 않는다");

  // 2. **게임명은 남는다.** 접는 규칙에 걸리면 안 되고, 작아지기만 해야 한다.
  assert.ok(!/\.shell:has\(\.screen\)[^{,]*\.wordmark\s*,/.test(hidden),
    "게임명까지 같이 접었다 — 판이 도는 내내 제목이 사라진다 (오너 11차 판정)");
  const small = cssBlocksOf(css, ".shell:has(.screen) .wordmark");
  assert.ok(small.length > 0, "판이 도는 동안 게임명을 줄이는 규칙이 없다");
  assert.ok(!/position:\s*absolute/.test(small) && !/display:\s*none/.test(small),
    "게임명이 화면에서 빠졌다 — 작게 남겨야 한다");
  const size = /font-size:\s*([0-9.]+)rem/.exec(small);
  assert.ok(size !== null, "줄인 게임명의 크기가 rem 으로 고정돼 있지 않다");
  // 원래 상한은 clamp 의 4.5rem 이다. 그보다 **확실히 작아야** 자리가 돌아온다.
  assert.ok(Number(size[1]) <= 2,
    `줄인 게임명이 ${size[1]}rem — 2rem 이하가 아니면 손패가 다시 밀린다`);

  // 3. **바깥 여백도 줄여야 한다.** 한 줄 제목(24px)을 되살리면 `.shell` 의
  // `padding-top: 2rem` + `gap: 2rem` 이 같이 돌아와 손패 바닥이 651 → 707px 가 되고
  // 695px 창에서 12px 잘린다 (실측). 줄인 뒤 659px.
  const shell = cssBlocksOf(css, ".shell:has(.screen)");
  assert.ok(shell.length > 0, "판이 도는 동안 바깥 여백을 줄이는 규칙이 없다");
  const pad = /padding-top:\s*([0-9.]+)rem/.exec(shell);
  const gap = /gap:\s*([0-9.]+)rem/.exec(shell);
  assert.ok(pad !== null && gap !== null, "줄인 여백이 rem 으로 고정돼 있지 않다");
  // **합으로 본다** (reviews/0097 F-5). 각각 ≤1rem 만 보면 **둘 다 1rem** 이 통과하는데,
  // 그러면 16px 가 더 붙어 688 → 704px 로 오너 창(695)을 9px 넘긴다.
  assert.ok(Number(pad[1]) + Number(gap[1]) <= 1,
    `바깥 여백 합이 ${Number(pad[1]) + Number(gap[1])}rem — 1rem 이하여야 손패가 들어간다`);
  // 타이틀 화면의 여백은 그대로여야 한다 — 줄이는 규칙이 `:has(.screen)` 안에 있어야 한다.
  const base = cssBlocksOf(css, ".shell");
  assert.match(base, /gap:\s*2rem/, "타이틀 화면의 바깥 여백까지 줄였다");

  // 4. `display: none` 이면 **문서의 유일한 h1** 이 접근성 트리에서 사라진다 (§6.3).
  assert.ok(!/display:\s*none/.test(hidden),
    "머리말을 display:none 으로 지운다 — 판이 도는 내내 h1 없는 문서가 된다");
  // 조상(`.masthead`)을 숨기면 안의 제목도 같이 사라진다. 그 규칙 자체가 없어야 한다.
  assert.ok(!/\.shell:has\(\.screen\)\s+\.masthead\s*\{/.test(css),
    "판이 도는 동안 머리말 전체를 겨냥하는 규칙이 있다 — 제목까지 같이 사라질 수 있다");

  // 5. **뒤에서 덮어쓰면 앞의 선언은 소용없다** (reviews/0097 F-5). 같은 선택자가 한 번만
  // 나와야 "뒤에 풀어 주는 규칙을 덧붙이는" 변조가 통과하지 못한다.
  const countOf = (needle: string) => css.split(needle).length - 1;
  for (const sel of [".shell:has(.screen) .tagline", ".shell:has(.screen) .eyebrow",
                     ".shell:has(.screen) .wordmark {", ".shell:has(.screen) {"]) {
    assert.equal(countOf(sel), 1,
      `선택자 "${sel}" 가 ${countOf(sel)}번 나온다 — 뒤에서 덮어쓰면 앞 선언이 무효가 된다`);
  }

  // 4. **`.sr-only` 와 한 규칙으로 묶으면 안 된다** (reviews/0093 F-1).
  // 일반 선택자 목록은 미지원 의사 클래스 하나로 **전체가 무효**가 된다
  // (W3C Selectors 4). `:has()` 를 모르는 브라우저에서 `.sr-only` 까지 죽어
  // 보조기기 전용 글자가 화면에 드러난다 — 고치려던 것보다 큰 회귀다.
  const grouped = new RegExp("\\.sr-only\\s*,[^{]*:has\\(");
  assert.ok(!grouped.test(css),
    ".sr-only 를 :has() 선택자와 한 목록에 묶었다 — 미지원 브라우저에서 둘 다 무효가 된다");
});

test("알림 연출이 수명과 같은 길이이고 동작 축소를 존중한다", async () => {
  // 오너 11차 판정: "스르륵 떴다가 스르륵 없어지도록(3초)".
  const css = readFileSync("styles/base.css", "utf8");
  const { TOAST_MS } = await import("../../src/ui/dom.ts");

  const anim = /animation:\s*toast-life\s+([0-9.]+)s/.exec(css);
  assert.ok(anim !== null, "알림에 들고 나는 연출이 없다");
  // **CSS 와 JS 가 어긋나면** 사라지기 전에 DOM 에서 빠지거나 투명해진 채 남는다.
  assert.equal(Number(anim[1]) * 1000, TOAST_MS,
    `연출 ${anim[1]}s 와 수명 ${TOAST_MS}ms 가 다르다`);

  const at = css.indexOf("@keyframes toast-life");
  assert.ok(at >= 0, "키프레임이 없다");
  // **중괄호를 세어** 블록 끝을 찾는다. 첫 `}` 로 자르면 마지막 프레임의 닫는 괄호가
  // 잘려 나가 그 프레임을 읽지 못한다.
  const body = bodyFrom(css, at);
  // **프레임을 하나씩 읽는다** (reviews/0097 F-5). `/0%\s*\{/` 는 `100%` 에도 맞아서
  // 0% 를 불투명하게 바꿔도 100% 가 대신 맞아 통과했다.
  const frame = (key: string) => {
    const m = new RegExp("(?:^|[\\s,{])" + key + "\\s*\\{([^}]*)\\}").exec(body);
    assert.ok(m !== null, `${key} 프레임이 없다`);
    return m![1]!;
  };
  // 양 끝이 투명하고 가운데가 불투명해야 "스르륵 떴다가 스르륵" 이 된다.
  assert.match(frame("0%"), /opacity:\s*0\s*;/, "시작이 투명하지 않다 — 툭 뜬다");
  assert.match(frame("100%"), /opacity:\s*0\s*;/, "끝이 투명하지 않다 — 툭 사라진다");
  assert.match(frame("8%"), /opacity:\s*1/, "들어온 뒤가 불투명하지 않다 — 읽을 수 없다");
  assert.match(frame("88%"), /opacity:\s*1/, "나가기 전이 불투명하지 않다");
  // `.toast` 는 `translateX(-50%)` 로 가운데 정렬한다. 키프레임에서 빼면 왼쪽으로 튄다.
  assert.ok(!/transform:\s*translate(?!\(-50%)/.test(body),
    "키프레임이 -50% 를 빠뜨렸다 — 알림이 왼쪽으로 튄다");

  // **동작 축소에서 사라지면 안 된다.** 전역 축소 규칙이 지속을 0.01ms 로 강제하는데
  // `both` 와 만나면 마지막 키프레임(투명)으로 건너뛴다. `no-preference` 안에 둬야
  // 축소 환경에서 연출만 빠지고 알림은 불투명하게 남는다.
  //
  // **중괄호 범위로 본다** (reviews/0097 F-5). 앞뒤 위치만 비교하면 빈 보호 블록을 두고
  // 그 뒤에 연출을 내놓아도 통과한다.
  const guardAt = css.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(guardAt >= 0, "동작 축소 보호 블록이 없다");
  const guard = bodyFrom(css, guardAt);
  assert.ok(/\.toast\s*\{[^}]*animation:\s*toast-life/.test(guard),
    "알림 연출이 동작 축소 보호 블록 **안**에 없다 — 축소 환경에서 알림이 아예 안 보인다");

  // **예약 인수가 상수여야 한다** (reviews/0097 F-5). `TOAST_MS` 값만 비교하면
  // `setTimeout(..., 500)` 처럼 **인수를 직접 바꾼** 변조를 못 잡는다.
  const dom = readFileSync("src/ui/dom.ts", "utf8");
  // 콜백 안에 `;` 가 있으므로 `[^;]*` 로는 건너뛰지 못한다 (한 번 당했다).
  assert.match(dom, /setTimeout\([\s\S]*?,\s*TOAST_MS\s*\)/,
    "알림 제거 예약이 TOAST_MS 를 쓰지 않는다 — 연출과 어긋날 수 있다");
  assert.ok(!/setTimeout\([\s\S]*?,\s*[0-9]+\s*\)/.test(dom),
    "알림 제거 예약에 숫자를 직접 적었다 — TOAST_MS 와 따로 놀 수 있다");
});

test("머리말을 접는 조건이 타이틀 화면을 건드리지 않는다", async () => {
  // 규칙의 전제는 "판이 도는 화면만 `.screen` 을 그린다" 다. 그 전제가 깨지면
  // 타이틀에서도 로고가 사라진다 — CSS 만 봐서는 드러나지 않는다.
  // 설명 패널이 있으면 paint 가 `.layout` 으로 한 겹 감싼다 — 깊이를 가정하지 않고 찾는다.
  const hasClass = (node: StubNode, name: string) =>
    node.className.trim().split(/\s+/).includes(name);
  const find = (node: StubNode, name: string): StubNode | undefined => {
    if (hasClass(node, name)) return node;
    for (const child of node.children) {
      const hit = find(child, name);
      if (hit !== undefined) return hit;
    }
    return undefined;
  };
  const host = await render(started(101));
  assert.ok(find(host, "screen") !== undefined,
    "판이 도는 화면이 .screen 을 달지 않는다 — 머리말이 접히지 않는다");

  // 타이틀·오류 화면은 `renderPanel` 로 `.panel` 을 그린다. `.screen` 이 붙으면
  // 타이틀에서도 로고가 접힌다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const panel = bodyOf(main, "function renderPanel");
  assert.ok(panel.includes("`panel panel--${spec.kind}`"),
    "타이틀 패널의 class 가 바뀌었다");
  assert.ok(!/["'`]screen/.test(panel),
    "타이틀 패널이 .screen 을 단다 — 타이틀에서도 머리말이 사라진다");
});

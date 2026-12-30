import assert from "node:assert/strict";
import { test } from "node:test";
import { campaign } from "../../src/content/campaign.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { installDom, makeNode, textOf, type StubNode } from "./dom-stub.ts";
import { buildView, nextCommandId } from "../../src/ui/model.ts";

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

function started(seed: number): Game {
  const game = createRun(campaign);
  assert.ok(game.dispatch(startCommand(campaign, seed, nextCommandId(game))));
  return game;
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

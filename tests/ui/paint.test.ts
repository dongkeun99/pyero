import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { campaign } from "../../src/content/campaign.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { installDom, makeNode, textOf, type StubNode } from "./dom-stub.ts";
import { buildView, nextCommandId } from "../../src/ui/model.ts";

const NEWLINE = String.fromCharCode(10);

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

// ── 시작·나가기·이어하기 경로 (reviews/0055 F-5) ─────────────────
// 기존 시험은 save() 를 직접 불러 확인했다. **시작 이벤트 자체**는 보지 않았다.
// 그래서 start() 의 persist() 를 지워도 통과했다.

test("main.ts 는 새 런을 시작 즉시 저장한다", () => {
  // 지우면 1구역을 끝내야 첫 저장이 되고, 그 전에 나가면 **이전 런**이 남는다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const at = main.indexOf("function start(");
  assert.ok(at >= 0, "start() 를 찾지 못했다");
  const body = main.slice(at, main.indexOf(NEWLINE + "}" + NEWLINE, at));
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
  const body = main.slice(at, main.indexOf(NEWLINE + "}" + NEWLINE, at));
  assert.ok(body.includes("savedThisRun"), "나가기 안내가 이 판의 저장 여부를 보지 않는다");
  assert.ok(body.includes("다른 판"), "다른 판의 세이브라는 사실을 말하지 않는다");
  // persist 성공에서만 참이 되어야 한다.
  const persistAt = main.indexOf("function persist(");
  const persistBody = main.slice(persistAt, main.indexOf(NEWLINE + "}" + NEWLINE, persistAt));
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
  // 전력이 남을 때만 묻는다.
  const act = main.slice(main.indexOf("onAct: action =>"), main.indexOf("onPickCard"));
  assert.ok(act.includes("energyLeft"), "남은 전력을 보지 않는다");
  assert.ok(act.includes("left > 0"), "전력이 남았는지 보지 않는다");
});

test("수를 둘 때마다, 그리고 쉬는 동안에도 저장한다", () => {
  // 오너 6차 판정: 카드 선택·턴 종료마다, 그리고 10초마다.
  const main = readFileSync("src/ui/main.ts", "utf8");
  const dispatchAt = main.indexOf("function dispatch(");
  const body = main.slice(dispatchAt, main.indexOf(NEWLINE + "}" + NEWLINE, dispatchAt));
  assert.ok(body.includes("persist()"), "수를 둬도 저장하지 않는다");
  assert.ok(body.includes("restartIdleSave()"), "주기 저장을 다시 세지 않는다");
  assert.ok(main.includes("10_000"), "10초 주기가 아니다");
  // 되돌린 직후에도 저장해야 새로고침 때 되돌리기 전 상태가 살아나지 않는다.
  const undoAt = main.indexOf("function undoOnce(");
  const undoBody = main.slice(undoAt, main.indexOf(NEWLINE + "}" + NEWLINE, undoAt));
  assert.ok(undoBody.includes("persist()"), "되돌린 뒤 저장하지 않는다 (reviews/0058 F-2)");
  // 끝난 판은 저장하지 않는다.
  const persistAt = main.indexOf("function persist(");
  const persistBody = main.slice(persistAt, main.indexOf(NEWLINE + "}" + NEWLINE, persistAt));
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
  const body = main.slice(at, main.indexOf(NEWLINE + "}" + NEWLINE, at));
  assert.ok(body.includes("persist()"), "주기 저장이 저장하지 않는다");
  const renderAt = body.indexOf("render()");
  assert.ok(renderAt >= 0, "주기 저장이 화면을 갱신하지 않는다");
  // render 바로 앞에 상자 여부를 보는 조건이 있어야 한다.
  const guard = body.slice(Math.max(0, renderAt - 60), renderAt);
  assert.ok(guard.includes("closeModal === undefined"),
    "확인 상자가 떠 있어도 다시 그린다 — 상자가 사라지고 포커스를 빼앗는다");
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
  const startBody = main.slice(startAt, main.indexOf(NEWLINE + "}" + NEWLINE, startAt));
  assert.ok(startBody.includes("restartIdleSave()"), "런을 시작해도 주기가 돌지 않는다");
  // 끝난 판과 타이틀에서는 멈춘다.
  const renderAt = main.indexOf("function render(): void {");
  const renderBody = main.slice(renderAt, main.indexOf(NEWLINE + "}" + NEWLINE, renderAt));
  assert.ok(renderBody.includes("stopIdleSave()"), "끝난 판에서 주기를 멈추지 않는다");
  // **핸들러 안으로 잘라야 한다.** 넉넉히 자르면 아래 함수 정의까지 읽어 거짓 통과한다.
  const leaveAt = main.indexOf("onLeave:");
  const leaveEnd = main.indexOf(NEWLINE + "};", leaveAt);
  assert.ok(leaveEnd > leaveAt, "onLeave 핸들러의 끝을 찾지 못했다");
  const leaveBody = main.slice(leaveAt, leaveEnd);
  assert.ok(leaveBody.includes("stopIdleSave()"), "타이틀로 나가도 주기가 남는다");
  // 틱마다 또 간격을 재면 경계에서 건너뛴다.
  const idleAt = main.indexOf("function restartIdleSave(");
  const idleBody = main.slice(idleAt, main.indexOf(NEWLINE + "}" + NEWLINE, idleAt));
  assert.ok(!idleBody.includes("< 10_000"), "틱 안에서 간격을 또 재 경계 틱을 건너뛴다");
});

test("저장됨은 마지막 시도가 성공했을 때만 뜬다", () => {
  // savedThisRun 은 과거 성공 여부다. 방금 실패한 수에도 뜨면 거짓말이 된다 (F-4).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("lastSaveOk"), "마지막 시도의 결과를 추적하지 않는다");
  const at = main.indexOf("const fresh =");
  assert.ok(at >= 0, "표시 조건을 찾지 못했다");
  const line = main.slice(at, main.indexOf(";", at));
  assert.ok(line.includes("lastSaveOk"), "표시가 마지막 시도 결과를 보지 않는다");
  assert.ok(line.includes("saveNote === undefined"), "실패 경고와 함께 뜬다");
  // 수를 두지 않아도 스스로 사라져야 한다.
  assert.ok(main.includes("markTimer"), "표시 만료를 예약하지 않는다");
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

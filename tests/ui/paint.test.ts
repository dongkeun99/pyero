import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { campaign } from "../../src/content/campaign.ts";
import { createRun, startCommand, type RunCommand } from "../../src/core/map.ts";
import { installDom, makeNode, textOf, type StubNode } from "./dom-stub.ts";
import { buildView, nextCommandId, SCREEN } from "../../src/ui/model.ts";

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

/** `at` 부터 시작하는 블록의 본문. 열 0 의 닫는 괄호까지다. */
function bodyFrom(source: string, at: number): string {
  const rest = source.slice(at);
  // 줄끝이 CRLF 라 정규식 대신 **줄 단위**로 열 0 의 닫는 괄호를 찾는다.
  const lines = rest.split(NEWLINE);
  let used = 0;
  for (let i = 1; i < lines.length; i++) {
    used += lines[i - 1]!.length + 1;
    if (lines[i]!.replace(String.fromCharCode(13), "") === "}") return rest.slice(0, used);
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
  // 전력이 남을 때만 묻는다.
  const act = main.slice(main.indexOf("onAct: action =>"), main.indexOf("onPickCard"));
  assert.ok(act.includes("energyLeft"), "남은 전력을 보지 않는다");
  assert.ok(act.includes("left > 0"), "전력이 남았는지 보지 않는다");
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

test("보상 카드는 넣기 전에 한 번 묻는다", () => {
  // 덱에 영구히 들어가는데 되돌릴 수 없다 (오너 8차 판정).
  const main = readFileSync("src/ui/main.ts", "utf8");
  const at = main.indexOf("onAct:");
  assert.ok(at >= 0, "onAct 를 찾지 못했다");
  const body = main.slice(at, main.indexOf(NEWLINE + "  onPickCard:", at));
  assert.ok(body.includes("reward_pick"), "보상 선택을 가로채지 않는다");
  assert.ok(body.includes("선택하신 카드는"), "확인 문구가 없다");
  assert.ok(body.includes("askModal"), "브라우저 confirm 을 쓰거나 모달이 없다");
  // 취소가 기본이고 진행이 오른쪽이다 (오너 6차 판정과 같은 규칙).
  const call = body.slice(body.indexOf("reward_pick"));
  const cancelAt = call.indexOf("cancel: \"취소\"");
  const confirmAt = call.indexOf("confirm: \"진행\"");
  assert.ok(cancelAt >= 0 && confirmAt >= 0, "취소·진행 문구를 찾지 못했다");
  assert.ok(cancelAt < confirmAt, "취소가 왼쪽이 아니다");
  // **확인 전에 보내면 모달이 장식이 된다.** 분기 안의 첫 dispatch 가 confirm 보다
  // 앞에 있으면 카드가 먼저 들어가 버린다 — reviews/0070 F-7 이 이 구멍을 재현했다.
  const firstSend = call.indexOf("dispatch(");
  assert.ok(firstSend >= 0, "분기 안에서 보내지 않는다");
  assert.ok(firstSend > confirmAt,
    "확인 전에 이미 보낸다 — 모달이 장식이 된다 (dispatch " + firstSend + " < confirm " + confirmAt + ")");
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

import assert from "node:assert/strict";
import { test } from "node:test";
import { installDom, makeNode, textOf, type StubNode } from "./dom-stub.ts";

/**
 * 확인 상자의 **동작**을 본다. 소스 문자열 검사로는 Tab 이 실제로 갇히는지,
 * 리스너가 정리되는지, 뒤쪽이 막히는지 알 수 없다 (reviews/0061 F-6).
 *
 * 대역이라 실제 포커스 이동과 브라우저 기본 동작은 흉내 내지 않는다 —
 * 등록된 리스너를 직접 불러 **우리 코드가 무엇을 하는지**만 본다.
 */

type Keyed = { key: string; prevented: boolean; preventDefault(): void };

function keyEvent(key: string): Keyed {
  const event: Keyed = { key, prevented: false, preventDefault() { event.prevented = true; } };
  return event;
}

/** document 에 붙은 keydown 리스너를 세고 부를 수 있는 대역. */
function installWithDoc(): { restore: () => void; keys: Array<(e: Keyed) => void> } {
  const restore = installDom();
  const globals = globalThis as unknown as Record<string, unknown>;
  const doc = globals["document"] as Record<string, unknown>;
  const keys: Array<(e: Keyed) => void> = [];
  doc["addEventListener"] = (name: string, fn: (e: Keyed) => void) => {
    if (name === "keydown") keys.push(fn);
  };
  doc["removeEventListener"] = (name: string, fn: (e: Keyed) => void) => {
    if (name !== "keydown") return;
    const at = keys.indexOf(fn);
    if (at >= 0) keys.splice(at, 1);
  };
  doc["activeElement"] = null;
  return { restore, keys };
}

async function openModal(onCancel: () => void, onConfirm: () => void) {
  const { restore, keys } = installWithDoc();
  const { askModal } = await import("../../src/ui/dom.ts");
  const host = makeNode("div");
  const behind = makeNode("section");
  behind.className = "screen";
  host.append(behind);
  const close = askModal(host as never, {
    title: "턴 종료 하시겠습니까?",
    body: ["아직 사용할 수 있는 전력이 1 남아 있습니다."],
    cancel: "취소",
    confirm: "턴 종료",
  }, onCancel, onConfirm);
  return { host, behind, close, keys, restore };
}

test("확인 상자는 왼쪽이 취소, 오른쪽이 확정이다", async () => {
  const seen: string[] = [];
  const { host, close, restore } = await openModal(() => seen.push("cancel"), () => seen.push("confirm"));
  try {
    const row = host.querySelector(".modal-row");
    assert.ok(row !== null, "버튼 줄이 없다");
    const labels = row.children.map(textOf);
    assert.deepEqual(labels, ["취소", "턴 종료"], "버튼 순서가 다르다");
    const modal = host.querySelector(".modal")!;
    assert.equal(modal.getAttribute("role"), "dialog");
    assert.equal(modal.getAttribute("aria-modal"), "true");
    assert.equal(modal.getAttribute("aria-labelledby"), host.querySelector(".modal-title")!.id);
    close();
  } finally { restore(); }
  assert.deepEqual(seen, [], "열기만 했는데 결과가 났다");
});

test("확인 상자가 열리면 뒤쪽은 조작 대상에서 빠진다", async () => {
  const { host, behind, close, restore } = await openModal(() => {}, () => {});
  try {
    assert.equal(behind.getAttribute("aria-hidden"), "true", "뒤쪽이 보조기기에 그대로 노출된다");
    close();
    assert.equal(behind.getAttribute("aria-hidden"), null, "닫은 뒤에도 뒤쪽이 숨겨져 있다");
  } finally { restore(); }
});

test("Escape 로 취소되고 문서 리스너가 정리된다", async () => {
  const seen: string[] = [];
  const { keys, restore } = await openModal(() => seen.push("cancel"), () => seen.push("confirm"));
  try {
    assert.equal(keys.length, 1, "keydown 리스너가 하나가 아니다");
    keys[0]!(keyEvent("Escape"));
    assert.deepEqual(seen, ["cancel"], "Escape 가 취소하지 않는다");
    assert.equal(keys.length, 0, "닫은 뒤 리스너가 남았다 — Tab 이 계속 막힌다");
  } finally { restore(); }
});

test("강제로 닫아도 리스너가 남지 않는다", async () => {
  // 주기 저장이 화면을 다시 그릴 때 호출자가 강제로 닫는다 (reviews/0061 F-3).
  const seen: string[] = [];
  const { keys, close, restore } = await openModal(() => seen.push("cancel"), () => seen.push("confirm"));
  try {
    assert.equal(keys.length, 1);
    close();
    assert.equal(keys.length, 0, "강제로 닫았는데 리스너가 남았다");
    assert.deepEqual(seen, [], "강제로 닫으면서 취소·확정이 불렸다");
    close();
    assert.equal(keys.length, 0, "두 번 닫아도 안전해야 한다");
  } finally { restore(); }
});

test("Tab 은 상자 안에서만 돈다", async () => {
  const { keys, close, restore } = await openModal(() => {}, () => {});
  try {
    const event = keyEvent("Tab");
    keys[0]!(event);
    assert.ok(event.prevented, "Tab 이 상자 밖으로 나간다");
    close();
  } finally { restore(); }
});

test("확정은 한 번만 일어난다", async () => {
  const seen: string[] = [];
  const { host, restore } = await openModal(() => seen.push("cancel"), () => seen.push("confirm"));
  try {
    const yes = host.querySelector(".modal-row")!.children[1]!;
    for (const fn of yes.listeners["click"] ?? []) fn();
    for (const fn of yes.listeners["click"] ?? []) fn();
    assert.deepEqual(seen, ["confirm"], "확정이 두 번 일어났다");
  } finally { restore(); }
});

test("어떻게 닫든 뒤쪽이 되살아난다", async () => {
  // **reviews/0070 F-1.** Esc 와 배경 클릭은 `close(onCancel)` 을 직접 불러
  // `restore()` 를 건너뛰었다. 그러면 모달은 사라지는데 뒤쪽은 `inert` 와
  // `aria-hidden` 을 쓴 채 남아 **다음 재렌더까지 게임을 조작할 수 없다.**
  // 취소 버튼만 `finish()` 를 거쳤기 때문에 기존 시험이 이것을 놓쳤다.
  for (const how of ["취소 버튼", "Escape", "배경 클릭"] as const) {
    let cancels = 0;
    let confirms = 0;
    const { host, behind, keys, restore } = await openModal(() => { cancels++; }, () => { confirms++; });
    try {
      assert.equal(behind.inert, true, `${how}: 열렸는데 뒤쪽이 막히지 않았다`);
      if (how === "취소 버튼") {
        host.querySelector(".btn--quiet")!.listeners["click"]!.forEach(fn => fn());
      } else if (how === "Escape") {
        keys.forEach(fn => fn(keyEvent("Escape")));
      } else {
        const veil = host.querySelector(".veil")!;
        veil.listeners["click"]!.forEach(fn => (fn as unknown as (e: unknown) => void)({ target: veil }));
      }
      assert.equal(cancels, 1, `${how}: 취소가 한 번 나지 않았다`);
      assert.equal(confirms, 0, `${how}: 확정이 났다`);
      assert.equal(host.querySelector(".veil"), null, `${how}: 상자가 남아 있다`);
      // **여기가 핵심이다.** 셋 다 뒤쪽을 되돌려야 한다.
      assert.equal(behind.inert, false, `${how}: 뒤쪽이 inert 로 남아 조작할 수 없다`);
      assert.equal(behind.getAttribute("aria-hidden"), null,
        `${how}: 뒤쪽이 보조기기에서 숨겨진 채 남았다`);
      assert.equal(keys.length, 0, `${how}: keydown 리스너가 남았다`);
    } finally { restore(); }
  }
});

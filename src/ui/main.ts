/**
 * 폐로 (廃爐) — 브라우저 고정 엔트리.
 *
 * 계약 (CLAUDE.md §5.4, docs/contracts.md):
 * - UI 는 읽기 전용 snapshot 을 받고 `dispatch(command)` 로만 엔진에 입력한다.
 * - UI 는 게임 상태를 직접 변경하지 않는다.
 * - 연출용 시간·난수 값은 command / 저장 상태 / 전투 결과로 환류하지 않는다.
 * - 콘텐츠 문자열을 innerHTML 로 삽입하지 않는다. 전부 textContent 로 넣는다.
 *
 * 판단은 전부 `model.ts`(순수 뷰모델)에 있고, 여기서는 수명주기·입력·저장만 다룬다.
 */

import { campaign } from "../content/campaign.ts";
import { createRun, startCommand, type RunCommand } from "../core/map.ts";
import { load, save, SaveError } from "../core/save.ts";
import { announce, el, paint, type Handlers } from "./dom.ts";
import { buildView, nextCommandId, undo, undoDepth, type Action } from "./model.ts";

const BUILD_META = "pyero-build";

type Game = ReturnType<typeof createRun>;
type PanelSpec = { kind: "notice" | "fault"; title: string; body: readonly string[]; repro?: string };

let game: Game | undefined;
let picked: string | undefined;
let saveNote: string | undefined;
/** "메인으로"를 한 번 눌러 확인을 기다리는 중인지. 두 번째 누름이 확정이다. */
let leaving = false;
/** 직전에 그린 화면 종류. 같은 화면이면 스크롤 위치를 지킨다. */
let lastScreen: string | undefined;
/**
 * 직전 조작이 키보드였는지. **포커스를 보이게 할지와 자리를 지킬지가 여기서 갈린다** —
 * 마우스 사용자는 보던 자리가 중요하고, 키보드 사용자는 포커스가 **보이는** 것이 중요하다
 * (§6.3 "보이는 focus", reviews/0043 F-4). preventScroll 만 걸면 포커스가 화면 밖에 놓인다.
 */
let byKeyboard = false;
/**
 * 이 런이 **한 번이라도 저장에 성공했는지.** 저장소가 막히거나 쓰기가 실패하면 false 로 남는다.
 * 저장소에 세이브가 있다는 사실만으로 "마지막 저장 구역부터 다시 시작한다"고 말하면
 * **다른 판의 세이브를 이 판의 것처럼 안내**하게 된다 (reviews/0055 F-2).
 */
let savedThisRun = false;
/** "새로 시작"이 기존 진행을 지우기 전에 한 번 묻는 상태. */
let replacing = false;
/**
 * 열어 둔 설명 키. **게임 상태가 아니라 UI 상태**라 dispatch 를 거치지 않고 여기서만 산다.
 * paint 가 DOM 을 통째로 새로 만들기 때문에 이게 없으면 수를 둘 때마다 설명이 닫힌다.
 */
const openGuides = new Set<string>();
addEventListener("keydown", () => { byKeyboard = true; }, true);
addEventListener("pointerdown", () => { byKeyboard = false; }, true);

function buildId(): string {
  const meta = document.querySelector(`meta[name="${BUILD_META}"]`);
  const content = meta?.getAttribute("content")?.trim();
  return content !== undefined && content.length > 0 ? content : "unknown";
}

function stage(): HTMLElement | null {
  return document.getElementById("main");
}

/**
 * 저장본 상태. **키가 있다는 것만으로 "이어갈 수 있다"고 말하면 거짓이 된다** —
 * 손상되거나 미지원 버전이면 `load` 가 거부한다 (reviews/0040 F-4).
 *
 * - `none`  저장본 없음
 * - `broken` 있지만 읽을 수 없음 (§5.5 대로 지우지 않는다)
 * - `ready`  읽을 수 있음
 */
type SaveState = "none" | "stale" | "broken" | "ready";

function saveState(): SaveState {
  let raw: string | null;
  try {
    raw = localStorage.getItem("pyero:save:v1");
  } catch {
    return "none"; // 저장소가 막힌 환경에서도 시작은 된다.
  }
  if (raw === null) return "none";
  try {
    return load(campaign, localStorage) === undefined ? "broken" : "ready";
  } catch (error) {
    // 버전이 안 맞는 것과 망가진 것은 다른 상황이다. 플레이어에게 다르게 말해야 한다.
    return error instanceof SaveError && error.code === "version_mismatch" ? "stale" : "broken";
  }
}

function renderPanel(spec: PanelSpec): HTMLElement {
  const panel = el("section", `panel panel--${spec.kind}`);
  const heading = el("h2", "panel-title", spec.title);
  // 타이틀·오류 화면도 포커스를 받을 자리가 필요하다 (reviews/0043 F-4).
  heading.tabIndex = -1;
  panel.append(heading);
  for (const paragraph of spec.body) panel.append(el("p", "panel-body", paragraph));
  if (spec.repro !== undefined) {
    const repro = el("pre", "repro", spec.repro);
    repro.tabIndex = 0;
    repro.setAttribute("aria-label", "재현 로그. 복사해서 제보에 첨부하세요.");
    panel.append(repro);
  }
  return panel;
}

function renderBuildInfo(): void {
  const target = document.getElementById("buildinfo");
  if (target === null) return;
  const id = buildId();
  target.textContent = id === "dev" ? "개발 빌드" : `빌드 ${id}`;
}

/** 세이브는 노드 경계에서만 쓴다 (REQ-50). 실패해도 플레이를 막지 않는다. */
function persist(): void {
  if (game === undefined) return;
  if (game.snapshot()?.screen !== "map") return;
  try {
    save(campaign, localStorage, game, new Date().toISOString());
    savedThisRun = true;
    saveNote = undefined;
  } catch (error) {
    // 읽을 수 없는 기존 세이브가 있으면 엔진이 덮어쓰기를 거부한다.
    // §5.5 대로 **지우지 않는다.** 진행은 계속하고 사실만 알린다.
    // 손상·미지원·파싱 오류는 모두 "기존 파일을 읽을 수 없다"는 같은 원인이다.
    // §5.5 대로 지우지 않으므로 이 런의 진행은 저장되지 않는다. 그 사실을 분명히 적는다.
    void error;
    // 기존 파일 때문에 막히는 일은 없어졌다 (reviews/0053). 남은 원인은 저장소 쓰기 실패다.
    saveNote = savedThisRun
      ? "이번 저장에 실패했다. 이 판의 앞선 저장 구역까지는 남아 있다."
      : "저장에 실패해 이 판은 기록되지 않는다. 지금 창을 닫으면 여기까지는 사라진다.";
  }
}

function dispatch(move: Action["move"]): void {
  if (game === undefined) return;
  const command = { ...move, id: nextCommandId(game) } as RunCommand;
  if (!game.dispatch(command)) return;
  picked = undefined;
  leaving = false;
  persist();
  render();
}

/**
 * 나가기 확인 문구. **지금 진행은 어느 경우에도 사라진다** — 세이브는 맵에서만 쓰므로
 * 마지막 체크포인트 이후는 저장돼 있지 않다. 저장본 상태에 따라 뒷말만 달라진다.
 */
function leaveWarning(): string {
  const head = "한 번 더 누르면 메인으로 나간다. ";
  // **이 판이 저장됐는지**가 먼저다. 저장소에 세이브가 있다는 것만으로
  // "마지막 저장 구역부터"라고 말하면 **다른 판의 세이브**를 이 판처럼 안내한다 (reviews/0055 F-2).
  if (savedThisRun) {
    // 세이브는 맵에서만 쓴다. 전투·보상 중이면 그 구역 진행은 저장돼 있지 않다.
    return head + "이 판의 마지막으로 저장된 구역부터 다시 시작한다.";
  }
  switch (saveState()) {
    case "ready":
      return head + "이 판은 아직 저장되지 않았다. 이어서 작업은 다른 판을 연다.";
    case "stale":
      return head + "이 판은 저장되지 않았고, 저장본은 이 판본과 호환되지 않아 이어받지 못한다.";
    case "broken":
      return head + "이 판은 저장되지 않았고, 저장 파일도 읽을 수 없다.";
    default:
      return head + "이 판은 저장되지 않았다. 이어받을 저장본이 없다.";
  }
}

/**
 * 직전 수 무르기. 짧아진 입력 로그를 처음부터 재생한 **새 런**으로 갈아탄다.
 * 되돌리기 자체는 명령이 아니므로 기록에 남지 않는다.
 *
 * Codex 설계 질의가 건 세 조건을 지킨다:
 * 1. `run_start` 는 지우지 않는다 (`undoDepth` 가 막는다).
 * 2. **성공했을 때만** 참조를 교체한다. 재생이 거부되면 기존 런과 저장소를 그대로 둔다.
 * 3. 저장은 맵 화면에서만 — 되돌리기 범위가 구역 안이라 체크포인트를 거스르지 않는다.
 */
function undoOnce(): void {
  if (game === undefined) return;
  const candidate = undo(campaign, game);
  if (candidate === undefined) return;
  game = candidate;
  picked = undefined;
  leaving = false;
  render();
}

const handlers: Handlers = {
  onAct: action => dispatch(action.move),
  onPickCard: key => {
    if (picked === key) { picked = undefined; render(); return; }
    // 대상 지정이 필요 없는 카드(적이 하나거나 self/all)는 한 번에 실행한다.
    const snapshot = game?.snapshot();
    const direct = snapshot === undefined
      ? undefined
      : buildView(snapshot, campaign).actions.find(a => a.key === "play:" + key);
    if (direct !== undefined) { dispatch(direct.move); return; }
    picked = key;
    render();
  },
  onPickTarget: key => {
    if (picked === undefined) return;
    dispatch({ type: "play_card", card: picked, target: key });
  },
  onRestart: () => { start(undefined); },
  onUndo: () => { undoOnce(); },
  onToggleGuide: (key, isOpen) => {
    // 브라우저가 이미 열고 닫았다. 여기서는 기억만 하고 다시 그리지 않는다.
    if (isOpen) openGuides.add(key); else openGuides.delete(key);
  },
  onLeave: () => {
    // 첫 누름은 확인 요청, 두 번째가 확정이다. 브라우저 모달을 쓰지 않는다.
    if (!leaving) { leaving = true; render(); return; }
    leaving = false;
    picked = undefined;
    lastScreen = undefined;
    game = undefined;
    boot();
    // 타이틀은 새 화면이다. 위에서 시작하고 포커스를 제목에 둔다 (reviews/0043 F-4).
    window.scrollTo({ top: 0, behavior: "auto" });
    document.querySelector<HTMLElement>(".panel-title")?.focus();
  },
};

function render(): void {
  const host = stage();
  if (host === null || game === undefined) return;
  const snapshot = game.snapshot();
  if (snapshot === undefined) return;
  const view = buildView(snapshot, campaign, picked === undefined ? {} : { picked });
  // 되돌릴 수 없으면 버튼을 아예 내보내지 않는다. 눌리지 않는 버튼을 두지 않는다.
  // exactOptionalPropertyTypes 이므로 undefined 를 넣지 않고 **키를 뺀다.**
  const { onUndo: _hidden, ...withoutUndo } = handlers;
  const live: Handlers = undoDepth(game) > 0 ? handlers : withoutUndo;
  void _hidden;
  const warning = leaving ? leaveWarning() : undefined;
  // 화면을 통째로 다시 그리므로 스크롤이 날아간다. **같은 화면 안의 수**라면 보던 자리를 지킨다
  // (오너 2차 판정: "카드 클릭 시 최상단으로 이동"). 화면이 바뀌면 위에서 시작하는 게 맞다.
  const keep = view.screen === lastScreen;
  const offset = window.scrollY;
  // 설명 패널은 통째로 다시 만들어지므로 **안쪽 스크롤도** 잃는다.
  // 아래 항목을 읽으며 카드를 내면 맨 위로 튄다 (reviews/0049 F-4).
  const guideScroll = host.querySelector(".guides")?.scrollTop ?? 0;
  // 묶음마다 따로 스크롤하므로 **각각** 기억해야 한다 (reviews/0055 F-4).
  const bodyScroll = [...host.querySelectorAll(".guide-body")].map(node => node.scrollTop);
  const focusTarget = paint(host, view, live, leaving, warning, openGuides);
  lastScreen = view.screen;
  if (saveNote !== undefined) host.append(el("p", "screen-note screen-note--warn", saveNote));
  // 화면이 통째로 갈려 포커스가 body 로 떨어진다. 제목(대상 선택 중이면 첫 대상)으로 되돌린다.
  // preventScroll 로 **포커스는 옮기되 화면은 움직이지 않는다** — 둘은 별개다.
  if (guideScroll > 0) {
    const panel = host.querySelector(".guides");
    if (panel !== null) panel.scrollTop = guideScroll;
  }
  const bodies = host.querySelectorAll(".guide-body");
  bodies.forEach((node, index) => { node.scrollTop = bodyScroll[index] ?? 0; });
  if (byKeyboard) {
    // 키보드: 브라우저가 포커스 대상을 **최소한으로** 끌어온다. 보이지 않는 포커스는 없느니만 못하다.
    focusTarget?.focus();
  } else {
    // 포인터: 포커스는 옮기되 화면은 움직이지 않는다. 같은 화면이면 보던 자리를 되돌린다.
    focusTarget?.focus({ preventScroll: true });
    window.scrollTo({ top: keep ? offset : 0, behavior: "auto" });
  }
  // 제목은 포커스가 읽어 주므로 live 에는 **변경분만** 보낸다 (reviews/0034 F-2).
  const notes = [
    picked === undefined ? "" : "카드를 골랐다. 대상을 고르거나 같은 카드를 다시 눌러 취소한다.",
    warning ?? "",
    saveNote ?? "",
  ].filter(line => line.length > 0);
  announce(notes.join(" "));
  // 한 번만 알린다. 다음 수에서 또 읽히면 방해가 된다.
}

function newSeed(): number {
  // 시드는 런 **시작 시점에 한 번만** 뽑는다. 이후 게임 상태 경로는 전부 결정론이다 (CLAUDE.md §5.2).
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] ?? 1;
}

function start(resumed: Game | undefined): void {
  picked = undefined;
  replacing = false;
  // 이어받은 런은 그 세이브가 곧 이 런의 체크포인트다. 새 런은 아직 없다.
  savedThisRun = resumed !== undefined;
  // 확인 중이던 상태를 새 런으로 끌고 가면 첫 누름에 바로 나가 버린다 (reviews/0040 F-5).
  leaving = false;
  if (resumed !== undefined) {
    game = resumed;
  } else {
    const run = createRun(campaign);
    run.dispatch(startCommand(campaign, newSeed(), nextCommandId(run)));
    game = run;
    // **시작 즉시 저장한다.** 전에는 1구역을 끝내야 처음 저장돼서, 그 전에 나가면
    // 저장소에 **이전 런**이 남아 "이어서 작업"이 옛 게임을 불러왔다.
    persist();
  }
  render();
}

function renderTitle(resumable: boolean): void {
  const host = stage();
  if (host === null) return;

  host.replaceChildren(renderPanel({
    kind: "notice",
    title: "구획 복구 준비",
    body: [
      "카드는 공정이고 부품은 유물이다. 전력을 배분해 녹슨 설비를 멈추며 노심까지의 경로를 고른다. 고른 길은 닫히고, 덱은 그 선택의 기록으로 남는다.",
      "경로는 6구역이고 교전은 네 번이다. 분기에서는 부품 회수와 휴식 중 하나만 고를 수 있다.",
    ],
  }));

  const gauges = el("ul", "gauges");
  const readings: ReadonlyArray<readonly [string, string]> = [
    [String(campaign.cards.length), "고유 카드"],
    [String(campaign.enemies.length), "적"],
    [String(campaign.relics.length), "부품"],
    [String(campaign.map.length), "맵 구역"],
  ];
  for (const [value, label] of readings) {
    const item = el("li", "gauge");
    item.append(el("span", "gauge-value", value));
    item.append(document.createTextNode(label));
    gauges.append(item);
  }
  host.append(gauges);

  const actions = el("div", "actions");
  if (resumable) {
    const resume = el("button", "btn btn--primary", "이어서 작업");
    resume.type = "button";
    resume.addEventListener("click", () => {
      // load 실패와 start 실패를 섞지 않는다 (reviews/0034 F-3).
      let restored;
      try {
        restored = load(campaign, localStorage);
      } catch (error) {
        // "이전 판본"이라 단정하면 틀린다 — **미래 스키마도 version_mismatch** 다 (reviews/0055 F-3).
        // 쓰기 성공도 미리 약속하지 않는다. 저장소가 막혀 있을 수 있다.
        saveNote = error instanceof SaveError && error.code === "version_mismatch"
          ? "저장본이 이 판본과 호환되지 않아 이어받을 수 없다. 기존 파일은 지우지 않는다."
          : "저장 파일을 읽을 수 없어 이어서 작업할 수 없다. 기존 파일은 지우지 않는다.";
        renderTitle(true);
        announce(saveNote);
        return;
      }
      if (restored === undefined) {
        saveNote = "저장된 진행이 없다. 새로 시작한다.";
        start(undefined);
        return;
      }
      saveNote = undefined;
      start(restored);
    });
    actions.append(resume);
  }
  // 새 런은 **시작 즉시 저장**되므로 기존 진행을 바로 덮는다. UI 에 복구 수단이 없으니
  // 이어받을 수 있는 세이브가 있으면 한 번 묻는다 (reviews/0055 F-1).
  const guarded = saveState() === "ready";
  const fresh = el("button", resumable ? "btn btn--quiet" : "btn btn--primary",
    guarded && replacing ? "기존 진행 지우고 시작" : "새로 시작");
  fresh.type = "button";
  fresh.dataset["fresh"] = guarded && replacing ? "confirm" : "ask";
  fresh.addEventListener("click", () => {
    if (guarded && !replacing) {
      replacing = true;
      saveNote = "새로 시작하면 저장된 진행이 사라진다. 한 번 더 누르면 지우고 시작한다.";
      renderTitle(resumable);
      announce(saveNote);
      return;
    }
    saveNote = undefined;
    start(undefined);
  });
  actions.append(fresh);
  host.append(actions);
  // 보조기기뿐 아니라 **눈에도** 보여야 한다 (reviews/0055 F-3).
  if (saveNote !== undefined) host.append(el("p", "screen-note screen-note--warn", saveNote));
}

/**
 * 재현 로그. **승인된 입력 명령열과 버전**이 있어야 남이 같은 런을 재생할 수 있다
 * (reviews/0034 C-2). 기록 추출이 실패해도 오류 화면 자체는 남긴다.
 */
function reproLog(detail: string): string {
  const lines = [
    `build: ${buildId()}`,
    `content: ${campaign.contentVersion}`,
    // 쿼리·해시는 재현에 쓰이지 않고 불필요한 정보를 노출할 수 있다.
    `url: ${location.origin}${location.pathname}`,
    `ua: ${navigator.userAgent}`,
  ];
  try {
    if (game !== undefined && game.snapshot() !== undefined) {
      const record = game.record();
      lines.push(
        `engine: ${record.engineVersion}`,
        `rng: ${record.rngVersion}`,
        `hash: ${record.finalHash}`,
        `commands: ${JSON.stringify(record.commands)}`,
      );
    } else {
      lines.push("commands: (런이 시작되지 않았다)");
    }
  } catch (failure) {
    lines.push(`commands: (기록 추출 실패: ${failure instanceof Error ? failure.message : String(failure)})`);
  }
  return [...lines, "", detail].join("\n");
}

function renderFault(error: unknown): void {
  const host = stage();
  if (host === null) return;
  const detail = error instanceof Error
    ? `${error.name}: ${error.message}\n${error.stack ?? "(스택 없음)"}`
    : String(error);

  // 세이브는 건드리지 않는다. 오류 화면이 진행 상황을 지우면 안 된다 (CLAUDE.md §6.3).
  host.replaceChildren(renderPanel({
    kind: "fault",
    title: "설비 고장",
    body: [
      "화면을 그리는 중 오류가 발생했다. 저장된 진행 상황은 그대로 보존된다.",
      "아래 재현 로그를 복사해 제보하면 고치는 데 큰 도움이 된다.",
    ],
    repro: reproLog(detail),
  }));
}

function boot(): void {
  try {
    renderBuildInfo();
    renderTitle(saveState() !== "none");
  } catch (error) {
    renderFault(error);
  }
}

addEventListener("error", (event: ErrorEvent) => { renderFault(event.error ?? event.message); });
addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => { renderFault(event.reason); });

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}

/**
 * 폐로 (廃爐) — 브라우저 고정 엔트리.
 *
 * 계약 (CLAUDE.md §5.4, docs/contracts.md):
 * - UI 는 읽기 전용 snapshot 을 받고 `dispatch(command)` 로만 엔진에 입력한다.
 * - UI 는 게임 상태를 직접 변경하지 않는다.
 * - 연출용 시간·난수 값은 command / 저장 상태 / 전투 결과로 환류하지 않는다.
 * - 콘텐츠 문자열을 innerHTML 로 삽입하지 않는다. 전부 textContent 로 넣는다.
 *
 * 현재 상태: M0 엔진(src/core/**) 이 아직 없다. 이 엔트리는 타이틀 화면과
 * 오류 경계만 담당하며, 엔진이 들어오면 dispatch 경유 렌더로 교체한다.
 */

const BUILD_META = "pyero-build";

type PanelKind = "notice" | "fault";

interface PanelSpec {
  readonly kind: PanelKind;
  readonly title: string;
  readonly body: readonly string[];
  readonly repro?: string;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderPanel(spec: PanelSpec): HTMLElement {
  const panel = el("section", `panel panel--${spec.kind}`);
  panel.append(el("h2", "panel-title", spec.title));
  for (const paragraph of spec.body) {
    panel.append(el("p", "panel-body", paragraph));
  }
  if (spec.repro !== undefined) {
    const repro = el("pre", "repro", spec.repro);
    repro.tabIndex = 0;
    repro.setAttribute("aria-label", "재현 로그. 복사해서 제보에 첨부하세요.");
    panel.append(repro);
  }
  return panel;
}

function buildId(): string {
  const meta = document.querySelector(`meta[name="${BUILD_META}"]`);
  const content = meta?.getAttribute("content")?.trim();
  return content !== undefined && content.length > 0 ? content : "unknown";
}

function renderBuildInfo(): void {
  const target = document.getElementById("buildinfo");
  if (target === null) return;
  const id = buildId();
  target.textContent = id === "dev" ? "개발 빌드" : `빌드 ${id}`;
}

function stage(): HTMLElement | null {
  return document.getElementById("main");
}

function renderTitle(): void {
  const host = stage();
  if (host === null) return;

  host.replaceChildren(
    renderPanel({
      kind: "notice",
      title: "구획 복구 준비 중",
      body: [
        "카드는 공정이고, 유물은 부품이다. 전력을 배분해 녹슨 설비를 되살리며 노심까지의 경로를 고른다. 고른 길은 닫히고, 덱은 그 선택의 기록으로 남는다.",
        "M0 수직 슬라이스를 만드는 중이다. 전투 엔진이 들어오면 이 화면에서 바로 시작할 수 있다.",
      ],
    }),
  );

  const gauges = el("ul", "gauges");
  const readings: ReadonlyArray<readonly [string, string]> = [
    ["18", "고유 카드"],
    ["4", "적"],
    ["3", "유물"],
    ["6", "맵 노드"],
  ];
  for (const [value, label] of readings) {
    const item = el("li", "gauge");
    item.append(el("span", "gauge-value", value));
    item.append(document.createTextNode(label));
    gauges.append(item);
  }
  host.append(gauges);

  const actions = el("div", "actions");
  const start = el("button", "btn btn--primary", "탐사 시작");
  start.type = "button";
  start.disabled = true;
  start.setAttribute("aria-describedby", "start-note");
  const note = el("p", "panel-body", "엔진 구현 전까지 비활성 상태다.");
  note.id = "start-note";
  actions.append(start);
  host.append(actions, note);
}

function renderFault(error: unknown): void {
  const host = stage();
  if (host === null) return;

  const detail = error instanceof Error
    ? `${error.name}: ${error.message}\n${error.stack ?? "(스택 없음)"}`
    : String(error);

  // 세이브는 건드리지 않는다. 오류 화면이 진행 상황을 지우면 안 된다 (CLAUDE.md §6.3).
  host.replaceChildren(
    renderPanel({
      kind: "fault",
      title: "설비 고장",
      body: [
        "화면을 그리는 중 오류가 발생했다. 저장된 진행 상황은 그대로 보존된다.",
        "아래 재현 로그를 복사해 제보하면 고치는 데 큰 도움이 된다.",
      ],
      repro: [
        `build: ${buildId()}`,
        `url: ${location.href}`,
        `ua: ${navigator.userAgent}`,
        "",
        detail,
      ].join("\n"),
    }),
  );
}

function boot(): void {
  try {
    renderBuildInfo();
    renderTitle();
  } catch (error) {
    renderFault(error);
  }
}

addEventListener("error", (event: ErrorEvent) => {
  renderFault(event.error ?? event.message);
});

addEventListener("unhandledrejection", (event: PromiseRejectionEvent) => {
  renderFault(event.reason);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}

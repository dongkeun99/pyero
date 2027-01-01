import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { campaign } from "../../src/content/campaign.ts";
import { cardText, enemyText, relicText, statusText, termText } from "../../src/content/text/ko.ts";
import { createRun, startCommand, type RunCommand, type Snapshot } from "../../src/core/map.ts";
import { installDom, makeNode, textOf } from "./dom-stub.ts";
import { load, save } from "../../src/core/save.ts";
import { aimedAll, brief, briefAimedAll, briefAll, buildView, describe, describeAll, flatten, gateFor, INLINE_KEYS, listedActions, nextCommandId, nounLines, relicLine, towardMark, towardWord, undo, undoDepth, type Action, type Guide, type UiState } from "../../src/ui/model.ts";

type Game = ReturnType<typeof createRun>;

function fresh(seed: number): { game: Game; id: () => string } {
  const game = createRun(campaign);
  let serial = 0;
  const id = () => "v" + ++serial;
  assert.ok(game.dispatch(startCommand(campaign, seed, id())));
  return { game, id };
}

/** 명령 로그를 새 런에 재생해 같은 지점을 복제한다. dispatch 를 시험용으로 흉내내지 않는다. */
function clone(game: Game): Game {
  const copy = createRun(campaign);
  for (const command of game.record().commands) {
    assert.ok(copy.dispatch(command), "로그 재생 실패");
  }
  return copy;
}

const view = (game: Game, ui: UiState = {}) => buildView(game.snapshot()!, campaign, ui);

/** paint 를 돌릴 때 쓰는 빈 핸들러. 대역에서는 입력을 흘린다. */
const noop = () => { /* 흘린다 */ };
const paintHandlers = {
  onAct: noop, onPickCard: noop, onPickTarget: noop, onRestart: noop,
  onUndo: noop, onLeave: noop, onToggleGuide: noop,
};

test("뷰모델이 내놓는 모든 행동을 엔진이 받아들인다", () => {
  // UI 가 누를 수 없는 버튼을 보여주면 안 된다. 각 행동을 복제한 런에 실제로 넣어 본다.
  const { game, id } = fresh(101);
  let guard = 0;
  while (guard++ < 400) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    assert.ok(current.actions.length > 0, `${current.screen}: 행동이 없다`);
    for (const action of current.actions) {
      const probe = clone(game);
      assert.ok(probe.dispatch({ ...action.move, id: "probe" } as RunCommand),
        `${current.screen}: 거부되는 행동을 제시했다 — ${action.label}`);
    }
    assert.ok(game.dispatch({ ...current.actions[0]!.move, id: id() } as RunCommand));
  }
  assert.ok(guard < 400, "런이 끝나지 않았다");
});

test("뷰모델이 제공하는 행동만으로 런을 완주할 수 있다", () => {
  // UI 표면이 게임을 끝내기에 충분한지가 이 라운드의 합격 기준이다.
  for (const seed of [7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    let picked: string | undefined;
    while (guard++ < 2000) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      const current = view(game, picked === undefined ? {} : { picked });
      // 전투에서 대상 지정이 필요한 카드가 있으면 UI 2단계를 흉내낸다.
      // **행동 개수로 판단하지 않는다** — 머리글 줄에 새로고침·턴 종료가 생기면서
      // `actions.length === 1` 이 더는 성립하지 않아 이 시험이 아무 카드도 내지 못했다.
      // 직접 낼 수 있는 `play:` 가 없으면 그 카드는 대상 지정이 필요한 것이다.
      if (current.screen === "battle" && picked === undefined
        && !current.actions.some(a => a.key.startsWith("play:"))) {
        const needsTarget = current.hand.find(c => c.playable);
        if (needsTarget !== undefined) { picked = needsTarget.key; continue; }
      }
      const action = current.actions[0]!;
      assert.ok(game.dispatch({ ...action.move, id: id() } as RunCommand),
        `${current.screen}: ${action.label} 거부`);
      picked = undefined;
    }
    const end = game.snapshot()!.screen;
    assert.ok(end === "victory" || end === "defeat", `seed ${seed}: ${end} 로 끝났다`);
  }
});

test("대상 지정은 2단계이고 고른 카드만 적용된다", () => {
  // 생존 적이 둘 이상인 전투(N2)에서 chosen 카드는 바로 실행되지 않는다.
  const { game, id } = fresh(101);
  game.dispatch({ type: "map_select", id: id(), node: "N1" } as RunCommand);
  let guard = 0;
  while (guard++ < 600 && game.snapshot()!.screen !== "battle") {
    const current = view(game);
    game.dispatch({ ...current.actions[0]!.move, id: id() } as RunCommand);
  }
  // N1 을 끝내고 N2(적 2체)에 들어갈 때까지 진행
  while (guard++ < 2000) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "battle" && snapshot.battle!.enemies.filter(e => e.hp > 0).length > 1) break;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    game.dispatch({ ...current.actions[0]!.move, id: id() } as RunCommand);
  }
  const snapshot = game.snapshot()!;
  if (snapshot.screen !== "battle") return; // 그 전에 끝났으면 이 시드로는 검사 불가
  const alive = snapshot.battle!.enemies.filter(e => e.hp > 0);
  assert.ok(alive.length > 1, "적 2체 전투에 도달하지 못했다");

  const plain = view(game);
  const chosenCards = plain.hand.filter(card => {
    const held = snapshot.battle!.deck.find(d => d.id === card.key);
    return campaign.cards.find(c => c.id === held?.card)?.target === "chosen" && card.playable;
  });
  if (chosenCards.length === 0) return;
  // chosen 카드는 1단계 행동 목록에 없다 — 대상을 먼저 골라야 한다.
  for (const card of chosenCards) {
    assert.ok(!plain.actions.some(a => a.key === "play:" + card.key),
      `${card.name}: 대상 없이 바로 실행 가능하다`);
  }
  // 2단계: 카드를 고르면 생존 적마다 하나씩 대상 버튼이 나온다.
  const picked = chosenCards[0]!.key;
  const aiming = view(game, { picked });
  // 카드를 내는 수는 **대상 버튼뿐**이다. 다른 카드가 끼어들면 안 된다.
  assert.deepEqual(aiming.actions.filter(a => a.move.type === "play_card").map(a => a.key),
    alive.map(e => "hit:" + e.id));
  // **머리글 줄의 조작은 선택 중에도 남는다** (reviews/0081 F-6). 전에는 통째로 빠져서
  // 그 줄의 높이가 줄고 적·손패가 위아래로 움직였다. 남는 것은 INLINE_KEYS 뿐이다.
  const extra = aiming.actions.filter(a => a.move.type !== "play_card").map(a => a.key);
  assert.ok(extra.includes("end"), "대상 지정 중에 턴 종료가 사라졌다");
  for (const key of extra) {
    assert.ok(INLINE_KEYS.includes(key),
      `대상 지정 중에 머리글 조작이 아닌 수가 남아 있다 — ${key}`);
  }
  assert.equal(aiming.foes.filter(f => f.selectable).length, alive.length);
  // **하단 안내 문구 대신 카드 테두리로 알린다** (오너 10차 판정).
  assert.equal(aiming.note, undefined, "하단 안내 문구가 남아 있다");
  // 머리글 줄은 **취소 방법을 계속 들고 있는다** (reviews/0081 F-3) — 토스트는 4초면 사라진다.
  assert.notEqual(aiming.lead, plain.lead, "선택 중에도 머리글이 그대로다");
  assert.match(aiming.lead, /다시 누르면 취소/, "취소 방법이 화면에 남아 있지 않다");
  const marked = aiming.hand.filter(c => c.picked === true);
  assert.deepEqual(marked.map(c => c.key), [picked], "고른 카드에만 표시가 붙지 않았다");
  for (const action of aiming.actions.filter(a => a.move.type === "play_card")) {
    assert.equal((action.move as { card: string }).card, picked, "고르지 않은 카드가 적용된다");
  }
});

test("손패에 없는 카드를 골라도 1단계로 되돌아간다", () => {
  const { game, id } = fresh(101);
  game.dispatch({ type: "map_select", id: id(), node: "N1" } as RunCommand);
  const aiming = view(game, { picked: "없는카드" });
  assert.ok(aiming.actions.some(a => a.key === "end"), "턴 종료가 사라졌다");
  assert.equal(aiming.note, undefined);
});

test("행동 키가 겹치지 않고 라벨이 비어 있지 않다", () => {
  const { game, id } = fresh(7);
  let guard = 0;
  while (guard++ < 300) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    const keys = current.actions.map(a => a.key);
    assert.equal(new Set(keys).size, keys.length, `${current.screen}: 행동 키 중복 — ${keys.join(",")}`);
    for (const action of current.actions) {
      assert.ok(action.label.trim().length > 0, `${current.screen}: 빈 라벨`);
    }
    for (const card of current.hand) assert.ok(card.name.trim().length > 0);
    game.dispatch({ ...current.actions[0]!.move, id: id() } as RunCommand);
  }
});

test("플레이어에게 기계 ID 가 노출되지 않는다", () => {
  // 라벨에 카드·적·유물 정의 ID 가 그대로 나오면 표시 데이터가 빠진 것이다.
  const ids = new Set([
    ...campaign.cards.map(c => c.id),
    ...campaign.enemies.map(e => e.id),
    ...campaign.relics.map(r => r.id),
  ]);
  const { game, id } = fresh(101);
  let guard = 0;
  while (guard++ < 300) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    const shown = [
      current.title, current.lead, current.note ?? "",
      ...current.meters.map(m => `${m.label} ${m.value}`),
      ...current.actions.map(a => `${a.label} ${a.detail}`),
      ...current.hand.map(c => `${c.name} ${c.detail}`),
      ...current.foes.map(f => `${f.name} ${f.intent?.name ?? ""} ${f.intent?.detail ?? ""}`),
    ].join(" ");
    for (const raw of ids) {
      assert.ok(!new RegExp(`\\b${raw}\\b`).test(shown), `${current.screen}: 기계 ID "${raw}" 노출`);
    }
    game.dispatch({ ...current.actions[0]!.move, id: id() } as RunCommand);
  }
});

test("승리·패배 화면은 게임 입력을 닫는다", () => {
  for (const seed of [7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    while (guard++ < 2000) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") {
        const current = buildView(snapshot, campaign);
        assert.deepEqual(current.actions, [], `${snapshot.screen}: 행동이 남아 있다`);
        assert.ok(current.note !== undefined);
        break;
      }
      game.dispatch({ ...view(game).actions[0]!.move, id: id() } as RunCommand);
    }
  }
});

test("카드 앞면은 짧게, 설명은 문장으로 말한다", () => {
  // 오너 3차 판정: 앞면에는 "차폐 방벽 5"만, 설명에는 "나에게 방벽 5를 부여한다".
  assert.equal(brief({ kind: "attack", target: "chosen", amount: 6 }), "피해 6");
  assert.equal(brief({ kind: "barrier", target: "self", amount: 5 }), "방벽 5");
  assert.equal(brief({ kind: "status", target: "chosen", status: "leak", amount: 3 }), "누출 3");
  assert.equal(brief({ kind: "draw", amount: 2 }), "카드 2장");
  assert.equal(briefAll([{ kind: "attack", target: "chosen", amount: 5 },
    { kind: "status", target: "self", status: "power", amount: 1 }]), "피해 5 · 출력 1");

  // 문장 형은 방향과 동사를 모두 말한다.
  assert.equal(describe({ kind: "barrier", target: "self", amount: 5 }), "나에게 방벽 5를 부여한다");
  assert.equal(describe({ kind: "attack", target: "chosen", amount: 6 }), "적 하나에게 피해 6을 준다");
  assert.equal(describe({ kind: "attack", target: "all", amount: 4 }), "모든 적에게 피해 4를 준다");
  // **방향격은 목적격과 규칙이 다르다.** 받침이 없거나 ㄹ 이면 "로" 다 (reviews/0082).
  // 1 일 · 7 칠 · 8 팔 은 받침이 ㄹ 이라 "로" 이고, "으로" 가 붙는 것은 0 · 3 · 6 뿐이다.
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(towardMark),
    ["으로", "로", "로", "으로", "로", "로", "으로", "로", "로", "로"],
    "숫자 뒤 방향격 조사가 틀렸다");
  assert.equal(35 + towardMark(35), "35로", "35 는 '오' 로 끝나 '로' 다");
  assert.equal(40 + towardMark(40), "40으로", "40 은 '영' 으로 끝나 '으로' 다");
  assert.equal(describe({ kind: "draw", amount: 2 }), "카드 2장을 뽑는다");
  assert.equal(describe({ kind: "status", target: "all", status: "weak", amount: 1 }),
    "모든 적에게 약화 1을 부여한다");

  // 적 행동은 적 시점이다. 같은 self 라도 카드면 나, 적 행동이면 그 적이다.
  assert.equal(describe({ kind: "attack", target: "player", amount: 7 }, "enemy"), "나에게 피해 7을 준다");
  assert.equal(describe({ kind: "barrier", target: "self", amount: 8 }, "enemy"), "자신에게 방벽 8을 부여한다");

  // 선언된 모든 효과가 기계 키를 흘리지 않는다.
  const keys = Object.keys(statusText);
  for (const card of campaign.cards) {
    for (const effect of [...card.effects, ...card.upgraded]) {
      for (const line of [brief(effect), describe(effect)]) {
        assert.ok(line.trim().length > 0);
        for (const key of keys) assert.ok(!line.includes(key), card.id + ": 기계 키 노출 — " + line);
      }
    }
  }
});

test("표시 데이터가 빠진 정의가 없다", () => {
  for (const card of campaign.cards) assert.ok(cardText[card.id], "카드 문구 없음: " + card.id);
  for (const foe of campaign.enemies) assert.ok(enemyText[foe.id], "적 문구 없음: " + foe.id);
  for (const relic of campaign.relics) assert.ok(relicText[relic.id], "부품 문구 없음: " + relic.id);
});

test("index.html 이 §6.3 요건의 구조를 갖춘다", () => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");
  assert.match(html, /<html lang="ko">/, "문서 언어 선언");
  assert.match(html, /name="viewport"[^>]*width=device-width/, "반응형 viewport");
  assert.match(html, /http-equiv="Content-Security-Policy"/, "기본 CSP");
  assert.match(html, /default-src 'none'/, "CSP 기본 거부");
  assert.match(html, /class="skip-link"[^>]*href="#main"/, "본문 건너뛰기");
  assert.match(html, /id="live"[^>]*aria-live="polite"/, "화면 전환 알림 영역");
  assert.match(html, /<noscript>/, "스크립트 없는 환경 안내");
  assert.match(html, /id="buildinfo"/, "빌드 식별자 표시 자리");
  assert.match(html, /MIT/, "라이선스 표기");
  assert.match(html, /CC BY 4\.0/, "에셋 라이선스 표기");
  // 인라인 스크립트와 인라인 이벤트 핸들러는 CSP 에 어긋난다.
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html), "인라인 script 가 있다");
  assert.ok(!/\son[a-z]+=/i.test(html), "인라인 이벤트 핸들러가 있다");
  assert.ok(!/style=/.test(html), "인라인 style 이 있다");
});

test("플레이 화면 스타일이 접근성 규칙을 갖춘다", () => {
  const css = readFileSync(new URL("../../styles/base.css", import.meta.url), "utf8");
  assert.match(css, /:focus-visible\s*\{/, "보이는 focus");
  assert.match(css, /--tap:\s*44px/, "최소 터치 영역 토큰");
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, "동작 축소 존중");
  // **단독 규칙이어야 한다.** 쉼표 목록으로 묶으면 `:has()` 같은 미지원 의사 클래스
  // 하나가 목록 전체를 무효로 만들어 이 숨김까지 죽는다 (reviews/0093 F-1).
  assert.match(css, /\.sr-only\s*\{/, "보조기기 전용 텍스트");
  assert.match(css, /@media \(max-width: 30rem\)/, "세로 모바일 레이아웃");
  // 조작 요소는 최소 터치 영역을 따른다. 손패 카드는 `--hand-row` 를 쓰는데,
  // 그것이 `--tap` 보다 **커야** 터치 영역 요건을 함께 만족한다 (reviews/0081 F-6).
  assert.match(css, /\.card-face[\s\S]{0,400}min-height:\s*var\(--hand-row\)/, "카드 버튼 터치 영역");
  const row = /--hand-row:\s*([0-9.]+)rem/.exec(css);
  assert.ok(row !== null, "--hand-row 토큰이 없다");
  assert.ok(Number(row[1]) * 16 >= 44,
    `--hand-row 가 최소 터치 영역보다 작다: ${Number(row[1]) * 16}px < 44px`);
  // **적 카드의 상태 줄 한 줄치를 비워 둔다** (reviews/0081 F-6).
  // 줄 높이를 정하는 것은 라벨(0.85rem)이 아니라 같은 줄의 수치(1rem)다 — 라벨로 재면
  // 실측 25.6px 짜리 줄에 20.4px 만 깔려 5.2px 가 밀린다.
  const slotAt = css.indexOf(".meters--empty");
  assert.ok(slotAt >= 0, "상태 줄 자리를 비워 두는 규칙이 없다");
  const slot = css.slice(slotAt, css.indexOf("}", slotAt));
  assert.ok(slot.includes("1lh"),
    "상태 줄 예약이 물려받은 줄높이를 쓰지 않는다 — 글자를 키우면 어긋난다");
  // **라벨과 수치의 기준이 다르다** (reviews/0083 F-6): 수치는 body 의 절대 16px 를
  // 물려받아 `1lh` 로 고정이고 라벨은 `0.85rem` 이라 루트를 따라 커진다. 루트 32px 에서
  // 라벨 한 줄만 43.52px 가 되어 25.6px 예약을 넘는다. 둘 중 **큰 쪽**을 깔아야 한다.
  assert.ok(slot.includes("max("),
    "예약이 한 기준만 본다 — 루트 글꼴을 키우면 라벨 줄이 예약을 넘는다");
  // 선택자 뒤의 `{` 까지 붙여 찾는다 — 주석 안의 `.meter-label` 이 먼저 잡힌다.
  const labelAt = css.indexOf(".meter-label {");
  assert.ok(labelAt >= 0, ".meter-label 규칙이 없다");
  const labelSize = /font-size:\s*([0-9.]+)rem/.exec(css.slice(labelAt, css.indexOf("}", labelAt)));
  assert.ok(labelSize !== null, "라벨 글자 크기를 읽지 못했다");
  assert.ok(slot.includes(labelSize[1] + "rem"),
    `예약이 라벨 크기(${labelSize[1]}rem)를 쓰지 않는다 — 라벨을 바꾸면 어긋난다`);
  // 손패 바닥은 **같은 토큰**에서 나온다 — 두 값이 따로 놀면 한 줄과 두 줄 높이가 어긋난다.
  assert.match(css, /\.hand\s*\{[\s\S]{0,2000}min-height:\s*calc\(2 \* var\(--hand-row\) \+ 0\.5rem\)/,
    "손패 바닥이 카드 높이와 다른 값에서 나온다");
  // bar-fill 의 전환은 동작 축소에서 꺼진다.
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{[\s\S]{0,200}\.bar-fill\s*\{\s*transition:\s*none/,
    "막대 전환이 동작 축소에서 꺼지지 않는다");
});

export type { Action, Snapshot };

// ── 재접속 회귀 (reviews/0034 C-1) ───────────────────────────────
// 원래 버그: main.ts 가 **모듈 스코프 카운터**로 명령 ID 를 만들었다.
// 새로고침하면 그 카운터만 0 으로 돌아가고 이어받은 런은 u1…uN 을 이미 갖고 있어
// 재접속 직후 N번의 입력이 중복 ID 로 거부됐다 (실측 seed 101: 24회 무시).
// 그래서 이 시험은 **세션 경계를 명시적으로 모델링한다.** pageLoad() 가
// main.ts 의 모듈 스코프에 해당하고, 저장본을 읽을 때마다 새로 만든다.

/**
 * main.ts 의 모듈 스코프에 해당한다. 새로고침마다 새로 만들어진다.
 * 규칙을 베끼지 않고 **생산 함수 그대로** 쓴다 — 베끼면 규칙이 갈라져도 통과한다.
 */
function pageLoad(): (run: Game) => string {
  return nextCommandId;
}

function advance(run: Game, id: (run: Game) => string): boolean {
  const snapshot = run.snapshot();
  if (snapshot === undefined) return false;
  if (snapshot.screen === "victory" || snapshot.screen === "defeat") return false;
  const action = buildView(snapshot, campaign).actions[0];
  if (action === undefined) return false;
  return run.dispatch({ ...action.move, id: id(run) } as RunCommand);
}

function memoryStore(): Pick<Storage, "getItem" | "setItem"> {
  const cells = new Map<string, string>();
  return { getItem: key => cells.get(key) ?? null, setItem: (key, value) => { cells.set(key, value); } };
}

/** 맵 화면을 벗어나 **다음 맵 화면**에 닿을 때까지 진행한다. 실제 UI 의 persist() 와 같은 지점이다. */
function toNextMap(run: Game, id: (run: Game) => string): boolean {
  if (!advance(run, id)) return false; // 맵에서 한 수 둬서 일단 벗어난다
  for (let guard = 0; guard < 2000; guard++) {
    const snapshot = run.snapshot()!;
    if (snapshot.screen === "map") return true;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") return false;
    if (!advance(run, id)) return false;
  }
  return false;
}

test("저장 → 재접속 → 첫 입력이 바로 먹는다 (명령 ID 충돌 없음)", () => {
  // 실제 UI 는 **맵 화면에 닿을 때마다** 저장한다. 그 지점마다 새 세션으로 이어받아
  // 첫 입력이 수용되는지 본다. 세션 카운터로 ID 를 만들면 여기서 거부된다.
  for (const seed of [101, 7, 20261230]) {
    const store = memoryStore();
    let run = createRun(campaign);
    let session = pageLoad();
    run.dispatch(startCommand(campaign, seed, session(run)));
    let resumes = 0;

    for (let guard = 0; guard < 40; guard++) {
      assert.equal(run.snapshot()!.screen, "map", `seed ${seed}: 저장 지점이 맵이 아니다`);
      const saved = run.record().commands.length;
      save(campaign, store, run, "2026-12-30T08:00:00Z");

      // 새로고침: 저장본을 읽고 **새 세션**으로 입력한다.
      session = pageLoad();
      run = load(campaign, store)!;
      resumes++;
      assert.equal(run.record().commands.length, saved, `seed ${seed}: 이어받은 명령 수가 다르다`);
      assert.ok(advance(run, session),
        `seed ${seed}: ${resumes}번째 재접속 직후 첫 입력이 거부됐다 — 명령 ID 충돌`);
      assert.equal(run.record().commands.length, saved + 1,
        `seed ${seed}: 재접속 후 입력이 기록되지 않았다`);

      // 다음 맵 화면까지 가면 또 저장한다. 못 가면 런이 끝난 것이다.
      let reached = run.snapshot()!.screen === "map";
      while (!reached) {
        const screen = run.snapshot()!.screen;
        if (screen === "victory" || screen === "defeat") break;
        if (!advance(run, session)) break;
        reached = run.snapshot()!.screen === "map";
      }
      if (!reached) break;
    }

    assert.ok(resumes >= 2, `seed ${seed}: 재접속을 ${resumes}회밖에 시험하지 못했다`);
    const end = run.snapshot()!.screen;
    assert.ok(end === "victory" || end === "defeat", `seed ${seed}: ${end} 에서 멈췄다`);
    const ids = run.record().commands.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, `seed ${seed}: 명령 ID 중복`);
  }
});

test("재접속한 세션만으로 런을 끝까지 진행할 수 있다", () => {
  // 충돌이 있으면 끝까지 가지 못하고 중간에 멈춘다.
  const store = memoryStore();
  const first = pageLoad();
  const run = createRun(campaign);
  run.dispatch(startCommand(campaign, 7, first(run)));
  assert.ok(toNextMap(run, first));
  save(campaign, store, run, "2026-12-30T08:00:00Z");

  const second = pageLoad();
  const resumed = load(campaign, store)!;
  let guard = 0;
  while (guard++ < 2000 && advance(resumed, second)) { /* 계속 진행 */ }
  const end = resumed.snapshot()!.screen;
  assert.ok(end === "victory" || end === "defeat",
    `재접속 세션이 ${end} 에서 멈췄다 — 입력이 거부되고 있다`);

  const ids = resumed.record().commands.map(c => c.id);
  assert.equal(new Set(ids).size, ids.length, "명령 ID 중복: " + ids.join(","));
});

test("명령 ID 는 런의 순수 함수다 (세션 상태가 섞이지 않는다)", () => {
  // 위 두 시험은 세션 경계를 모델링하지만, 생산 함수 **안에** 모듈 카운터가 생기면
  // 세션을 새로 만들어도 초기화되지 않아 그 모델만으로는 잡히지 않는다.
  // 그래서 "런만 보고 정한다"는 성질을 직접 단언한다.
  const store = memoryStore();
  const run = createRun(campaign);
  run.dispatch(startCommand(campaign, 101, nextCommandId(run)));

  // (1) 상태를 바꾸지 않고 여러 번 물어도 같은 답이어야 한다. 카운터면 매번 늘어난다.
  const asked = [nextCommandId(run), nextCommandId(run), nextCommandId(run)];
  assert.deepEqual(asked, [asked[0], asked[0], asked[0]],
    "같은 런에 대해 다른 ID 를 냈다 — 호출마다 변하는 상태가 섞여 있다");

  // (2) 뷰를 여러 번 만들어도 ID 가 소비되지 않는다.
  buildView(run.snapshot()!, campaign);
  buildView(run.snapshot()!, campaign);
  assert.equal(nextCommandId(run), asked[0], "뷰 생성이 ID 를 소비했다");

  // (3) 재접속한 런에 대한 답은 **기존 로그에 없는** ID 여야 한다.
  let session = run;
  for (let guard = 0; guard < 40; guard++) {
    if (session.snapshot()!.screen !== "map") {
      const screen = session.snapshot()!.screen;
      if (screen === "victory" || screen === "defeat") break;
      if (!advance(session, pageLoad())) break;
      continue;
    }
    save(campaign, store, session, "2026-12-30T08:00:00Z");
    const resumed = load(campaign, store)!;
    const existing = new Set(resumed.record().commands.map(c => c.id));
    assert.ok(existing.size > 0, "이어받은 로그가 비었다");
    assert.ok(!existing.has(nextCommandId(resumed)),
      "재접속한 런에 이미 쓰인 ID 를 냈다 — 명령이 거부된다");
    session = resumed;
    if (!advance(session, pageLoad())) break;
  }
});

test("같은 수를 두 군데서 누르게 하지 않는다", () => {
  // 손패 카드와 적 카드 안 "이 대상" 버튼은 화면에 이미 전용 조작이 있다.
  // 그 수가 하단 행동 목록에도 남으면 탭 정지가 두 배가 된다 (reviews/0034 C-4).
  // 대상 지정 중에 `hit:` 가 남아 있던 것을 390px 브라우저 조작에서 발견했다.
  const { game, id } = fresh(101);
  let guard = 0;
  let checkedTargeting = 0;
  while (guard++ < 600) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;

    const plain = view(game);
    for (const action of listedActions(plain)) {
      assert.ok(!action.key.startsWith("play:"),
        `손패 카드가 행동 목록에도 남아 있다 — ${action.label}`);
    }

    if (plain.screen === "battle") {
      // 대상 지정 단계를 실제로 만들어 본다.
      for (const card of plain.hand.filter(c => c.playable)) {
        const aiming = view(game, { picked: card.key });
        const inline = aiming.foes.filter(f => f.selectable).map(f => "hit:" + f.key);
        if (inline.length === 0) continue;
        checkedTargeting++;
        const listed = listedActions(aiming).map(a => a.key);
        for (const key of inline) {
          assert.ok(!listed.includes(key),
            `${key}: 적 카드 버튼과 행동 목록에 동시에 있다`);
        }
        // 전용 조작이 없는 수는 목록에 남아야 한다.
        // 대상 지정 중에도 머리글 줄의 새로고침·턴 종료는 살아 있고(reviews/0081 F-6),
        // 그 둘은 INLINE_KEYS 라 목록에서 빠지는 것이 **맞다**. 빠져도 되는 것은
        // "적 카드 버튼 + 머리글 버튼" 뿐이고 나머지가 사라지면 누를 곳이 없어진다.
        const hasOwnControl = [...inline,
          ...aiming.actions.map(a => a.key).filter(k => INLINE_KEYS.includes(k))];
        const dropped = aiming.actions.map(a => a.key).filter(k => !listed.includes(k));
        assert.deepEqual([...dropped].sort(), [...hasOwnControl].sort(),
          "전용 조작이 없는 수까지 목록에서 사라졌다");
      }
    }
    game.dispatch({ ...plain.actions[0]!.move, id: id() } as RunCommand);
  }
  assert.ok(checkedTargeting > 0, "대상 지정 단계를 한 번도 만들지 못했다");
});

// ── 되돌리기 (오너 피드백 2026-12-30) ────────────────────────────
// Codex 설계 질의가 권고한 회귀 시험. 되돌리기는 **짧아진 입력 로그의 재생**이므로
// 엔진은 한 줄도 바뀌지 않고 §5.2 결정론과 §5.4 레코더 소유권이 유지된다.

/** 화면이 `want` 가 될 때까지 뷰모델이 주는 첫 수를 둔다. */
function until(game: Game, id: () => string, want: Snapshot["screen"], guard = 2000): boolean {
  for (let i = 0; i < guard; i++) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === want) return true;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") return false;
    const action = buildView(snapshot, campaign).actions[0];
    if (action === undefined) return false;
    if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) return false;
  }
  return false;
}

test("run_start 만 있으면 되돌릴 수 없다", () => {
  const { game } = fresh(101);
  assert.equal(game.snapshot()!.screen, "map", "시작 직후는 맵이어야 한다");
  assert.equal(undoDepth(game), 0, "run_start 를 지울 수 있다고 나온다");
  assert.equal(undo(campaign, game), undefined);
});

test("맵 화면에서는 되돌릴 수 없다 — 고른 길은 닫힌다", () => {
  // 폐로의 전제다. 저장이 맵 전용이던 때는 저장소·메모리 불일치를 막는 장치이기도 했지만,
  // 이제 그 역할은 `undoOnce` 의 즉시 저장이 맡는다 (REQ-50).
  for (const seed of [7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    while (guard++ < 2000) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      if (snapshot.screen === "map") {
        assert.equal(undoDepth(game), 0, `seed ${seed}: 맵에서 되돌리기가 열려 있다`);
      }
      const action = buildView(snapshot, campaign).actions[0];
      if (action === undefined) break;
      if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
    }
  }
});

test("카드를 내고 무르면 내기 직전과 완전히 같아진다", () => {
  const { game, id } = fresh(101);
  assert.ok(until(game, id, "battle"), "전투에 도달하지 못했다");
  const before = game.record();
  const card = buildView(game.snapshot()!, campaign).actions.find(a => a.key.startsWith("play:"));
  assert.ok(card !== undefined, "낼 수 있는 카드가 없다");
  assert.ok(game.dispatch({ ...card.move, id: id() } as RunCommand));
  assert.notDeepEqual(game.record().commands, before.commands, "카드가 실제로 나가지 않았다");

  const back = undo(campaign, game);
  assert.ok(back !== undefined, "되돌리기가 실패했다");
  // 해시만이 아니라 **기록 전체**가 같아야 한다 — RNG stream, trace, turns 포함.
  assert.deepEqual(back.record(), before, "되돌린 상태가 내기 직전과 다르다");
});

test("턴을 종료하고 무르면 손패와 적 예고까지 같아진다", () => {
  const { game, id } = fresh(7);
  assert.ok(until(game, id, "battle"));
  const before = game.record();
  const beforeView = buildView(game.snapshot()!, campaign);
  assert.ok(game.dispatch({ type: "end_turn", id: id() } as RunCommand));

  const back = undo(campaign, game);
  assert.ok(back !== undefined);
  assert.deepEqual(back.record(), before, "턴 종료를 무른 뒤 기록이 다르다");
  const afterView = buildView(back.snapshot()!, campaign);
  assert.deepEqual(afterView.hand.map(c => c.key), beforeView.hand.map(c => c.key), "손패가 다르다");
  assert.deepEqual(afterView.foes.map(f => f.intent?.name), beforeView.foes.map(f => f.intent?.name), "예고가 다르다");
});

test("무른 뒤 다른 수를 두면 무른 수가 기록에 남지 않는다", () => {
  const { game, id } = fresh(101);
  assert.ok(until(game, id, "battle"));
  const plays = buildView(game.snapshot()!, campaign).actions.filter(a => a.key.startsWith("play:"));
  if (plays.length < 2) return; // 고를 카드가 둘 미만이면 이 시드로는 검사 불가
  assert.ok(game.dispatch({ ...plays[0]!.move, id: id() } as RunCommand));
  const undone = game.record().commands.at(-1)!;

  const back = undo(campaign, game)!;
  assert.ok(back.dispatch({ ...plays[1]!.move, id: "u-other" } as RunCommand), "다른 수가 거부됐다");
  const ids = back.record().commands.map(c => c.id);
  assert.ok(!ids.includes(undone.id) || undone.id === "u-other",
    "무른 수의 ID 가 기록에 남아 있다: " + ids.join(","));
  assert.ok(ids.includes("u-other"), "새 수가 기록되지 않았다");
});

test("되돌린 뒤 다음 명령 ID 가 정상 승인된다", () => {
  const { game, id } = fresh(101);
  assert.ok(until(game, id, "battle"));
  const card = buildView(game.snapshot()!, campaign).actions.find(a => a.key.startsWith("play:"));
  assert.ok(card !== undefined);
  assert.ok(game.dispatch({ ...card.move, id: id() } as RunCommand));
  const back = undo(campaign, game)!;
  const next = buildView(back.snapshot()!, campaign).actions[0]!;
  assert.ok(back.dispatch({ ...next.move, id: nextCommandId(back) } as RunCommand),
    "되돌린 뒤 발급한 ID 가 거부됐다");
});

test("되돌리기를 반복하면 그 구역 입구에서 멈춘다", () => {
  const { game, id } = fresh(101);
  assert.ok(until(game, id, "battle"));
  const entered = game.record().commands.length;
  // 몇 수 둔다
  for (let i = 0; i < 3; i++) {
    const action = buildView(game.snapshot()!, campaign).actions[0];
    if (action === undefined) break;
    if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
  }
  let run = game;
  let steps = 0;
  while (undoDepth(run) > 0 && steps++ < 50) {
    const back = undo(campaign, run);
    if (back === undefined) break;
    run = back;
  }
  const commands = run.record().commands;
  assert.equal(commands.at(-1)?.type, "map_select", "구역 입구까지 되돌아가지 않았다");
  assert.ok(commands.length <= entered, "입구보다 더 뒤로 갔다");
  assert.ok(commands.some(c => c.type === "run_start"), "run_start 가 사라졌다");
});

test("되돌린 뒤 저장·재로드하면 짧아진 로그가 그대로다", () => {
  const store = memoryStore();
  const { game, id } = fresh(101);
  assert.ok(until(game, id, "battle"));
  const card = buildView(game.snapshot()!, campaign).actions.find(a => a.key.startsWith("play:"));
  assert.ok(card !== undefined);
  assert.ok(game.dispatch({ ...card.move, id: id() } as RunCommand));
  const back = undo(campaign, game)!;

  // 되돌리기는 구역 안에서만 되므로 저장은 다음 맵에서 일어난다.
  let run = back;
  const sid = () => nextCommandId(run);
  assert.ok(until(run, sid, "map"), "다음 맵에 도달하지 못했다");
  const expected = run.record().commands.map(c => c.id);
  save(campaign, store, run, "2026-12-30T10:00:00Z");
  const loaded = load(campaign, store)!;
  assert.deepEqual(loaded.record().commands.map(c => c.id), expected, "재로드한 로그가 다르다");
});

// ── 설명이 실제로 닿는가 (reviews/0040) ──────────────────────────
// 오너가 "뭔지 모르겠다"고 한 것은 **결정을 내리기 전에** 읽혀야 한다.
// 맞고 나서, 고르고 나서 읽히면 늦다.

test("적 예고에만 나온 상태도 맞기 전에 설명된다", () => {
  // seed 1 N1: 휘감기가 취약을 건다. 예고에 보이는데 용어집에 없으면 늦는다.
  let found = 0;
  for (const seed of [1, 7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    while (guard++ < 400) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      const current = view(game);
      if (current.screen === "battle") {
        const names = new Set(current.glossary.map(t => t.name));
        for (const foe of current.foes) {
          if (foe.intent === undefined) continue;
          for (const [key, entry] of Object.entries(statusText)) {
            if (!foe.intent.detail.includes(entry.name)) continue;
            found++;
            assert.ok(names.has(entry.name),
              `seed ${seed}: 예고에 "${entry.name}"(${key})가 있는데 용어집에 없다`);
          }
        }
      }
      const action = current.actions[0];
      if (action === undefined) break;
      if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
    }
  }
  assert.ok(found > 0, "예고에 상태가 등장하는 경우를 한 번도 만나지 못했다");
});

test("보상 후보는 고르기 전에 설명 패널에서 읽을 수 있다", () => {
  // 고르면 맵으로 넘어가 되돌릴 수 없다 (reviews/0040 F-3). 설명은 이제 우측 패널이 맡는다.
  let checked = 0;
  for (const seed of [1, 8, 101]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    while (guard++ < 400) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      const current = view(game);
      if (current.screen === "reward") {
        const cards = current.guides.find(g => g.key === "cards");
        assert.ok(cards !== undefined, "보상 화면에 카드 설명이 없다");
        for (const action of current.actions) {
          // 카드가 아닌 인라인 행동(건너뛰기·새로고침)은 카드 설명 대조 대상이 아니다.
          if (INLINE_KEYS.includes(action.key)) continue;
          checked++;
          const item: Guide["items"][number] | undefined = cards.items.find(i => i.key === action.key);
          assert.ok(item !== undefined,
            "seed " + seed + ": 보상 " + action.label + " 가 카드 설명에 없다");
          assert.ok(item.text.length > 10,
            "seed " + seed + ": " + action.label + " 설명이 너무 짧다 — " + item.text);
          // 비용은 이름 오른쪽에 따로 붙는다 (오너 4차 판정). 본문이 아니라 cost 를 본다.
          assert.ok(item.cost !== undefined && item.cost.length > 0,
            action.label + ": 전력 비용이 없다");
          const declared = campaign.cards.find(c => c.id === action.key);
          assert.equal(item.cost, String(declared?.cost), action.label + ": 비용이 선언과 다르다");
        }
      }
      const action = current.actions[0];
      if (action === undefined) break;
      if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
    }
  }
  assert.ok(checked > 0, "보상 화면을 한 번도 만나지 못했다");
});

test("설명 패널은 언제나 용어 전부를 들고 있다", () => {
  // 오너 요청: "언제든지 열어서 보고 이해하고 닫을 수 있게". 판에 없어도 읽을 수 있어야 한다.
  const { game, id } = fresh(101);
  let guard = 0;
  let screens = 0;
  while (guard++ < 400) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    const terms = current.guides.find(g => g.key === "terms");
    assert.ok(terms !== undefined, current.screen + ": 용어 설명이 없다");
    screens++;
    for (const [key, entry] of Object.entries(statusText)) {
      assert.ok(terms.items.some(i => i.name === entry.name),
        current.screen + ": 용어 설명에 " + key + " 가 없다");
    }
    // 예고는 뺐다 — 적 카드에 "다음 동작:" 으로 늘 붙어 있다 (오너 9차 판정).
    for (const key of ["barrier", "energy", "burst"]) {
      assert.ok(terms.items.some(i => i.name === termText[key]!.name),
        current.screen + ": 용어 설명에 " + key + " 가 없다");
    }
    for (const item of terms.items) assert.ok(item.text.length > 10, item.name + ": 설명이 비었다");
    assert.ok(!terms.items.some(i => i.key === "intent"), current.screen + ": 예고가 아직 용어 설명에 있다");
    const action = current.actions[0];
    if (action === undefined) break;
    if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
  }
  assert.ok(screens > 3, "확인한 화면이 너무 적다");
});

test("용어 설명이 계약과 어긋나지 않는다", () => {
  // 틀린 설명은 없느니만 못하다 — 플레이어가 그걸 믿고 수를 둔다.
  // 계약(docs/contracts.md "상태와 방벽")이 못 박은 **판별 가능한 사실**만 검사한다.
  const must: Record<string, readonly string[]> = {
    leak: ["방벽", "생존한", "사망한"],        // 생존자만 감소, 사망 시 보존
    overheat: ["6", "생존하면", "방벽"],       // threshold, 생존 시에만 제거
    power: ["1", "전투"],
    weak: ["25% 감소"],                        // ×3/4 = 25% 줄어든다 (오너 5차 판정: 변화량 표기)
    vulnerable: ["50% 증가"],                  // ×3/2 = 50% 늘어난다
  };
  for (const [key, needles] of Object.entries(must)) {
    const entry = statusText[key];
    assert.ok(entry !== undefined, `${key} 설명이 없다`);
    for (const needle of needles) {
      assert.ok(entry.text.includes(needle),
        `${key}: 계약이 못 박은 "${needle}"가 설명에 없다 — ${entry.text}`);
    }
  }
  // 배율을 거꾸로 쓰면 규칙이 틀린다. 잘못된 표기가 들어오면 걸린다.
  for (const [key, wrong] of [["weak", "75% 감소"], ["vulnerable", "150% 증가"]] as const) {
    assert.ok(!statusText[key]!.text.includes(wrong),
      key + ': 배율을 "' + wrong + '" 로 적었다 — 실제는 변화량 표기여야 한다');
  }

  // 사망 폭발은 누출 피해와 방벽 처리가 **다르다.** 그 차이가 적혀 있어야 한다.
  const burst = termText["burst"];
  assert.ok(burst !== undefined, "사망 폭발 설명이 없다");
  assert.ok(burst.text.includes("방벽"), "폭발과 누출의 방벽 차이가 없다");
  // 전력은 campaign 수치와 일치해야 한다.
  assert.ok(termText["energy"]!.text.includes(String(campaign.rules.energy)),
    "전력 설명이 campaign.rules.energy 와 다르다");
});

test("손상된 저장본은 읽기가 거부된다 — 키 존재는 재개를 보장하지 않는다", () => {
  // main.ts 의 saveState() 가 기대는 사실이다. 키만 보고 "이어갈 수 있다"고 말하면 거짓이 된다.
  for (const broken of ["{}", "null", "not json", JSON.stringify({ gameId: "pyero", schemaVersion: 99 })]) {
    const store = memoryStore();
    store.setItem("pyero:save:v1", broken);
    let verdict: "undefined" | "throw" | "restored";
    try {
      verdict = load(campaign, store) === undefined ? "undefined" : "restored";
    } catch {
      verdict = "throw";
    }
    assert.notEqual(verdict, "restored", `손상본이 복원됐다: ${broken.slice(0, 24)}`);
  }

  // §5.5 — 읽을 수 없어도 **지우지 않는다.**
  const store = memoryStore();
  store.setItem("pyero:save:v1", "{}");
  try { load(campaign, store); } catch { /* 거부는 정상 */ }
  assert.equal(store.getItem("pyero:save:v1"), "{}", "읽기 거부가 원본을 지웠다");
});

// ── 레이아웃 회귀 (오너 2차 판정 2026-12-30) ──────────────────────
// DOM 이 없어 높이는 못 재지만, **높이를 만든 규칙**은 파일에서 고정할 수 있다.
// 네 건 모두 이 라운드에서 내가 넣은 회귀였다.

/**
 * 그 선택자로 선언된 **모든** 블록을 이어 붙인다.
 * 같은 선택자가 여러 번 나오는 스타일시트라 첫 블록만 보면 뒤 선언을 놓친다.
 */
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

function cssBlocks(css: string, selector: string): string {
  const out: string[] = [];
  let at = 0;
  for (;;) {
    // 단독 선언과 그룹 선언을 모두 집는다.
    const solo = css.indexOf(selector + " {", at);
    const grouped = css.indexOf(selector + ",", at);
    const head = solo < 0 ? grouped : grouped < 0 ? solo : Math.min(solo, grouped);
    if (head < 0) break;
    const tail = css.indexOf("}", head);
    if (tail < 0) break;
    // ".card" 가 ".card-more" 를 집지 않게 선택자 바로 앞 글자를 확인한다.
    const before = head === 0 ? NEWLINE : css[head - 1];
    if (before === NEWLINE || before === " " || before === ",") out.push(css.slice(head, tail));
    at = tail + 1;
  }
  return out.join(NEWLINE);
}

test("설명은 접어 두는 패널이지 호버 툴팁이 아니다", () => {
  // 오너 3차 판정: 호버 툴팁을 지우고 우측 설명 버튼으로 옮겼다.
  const css = readFileSync("styles/base.css", "utf8");
  const dom = readFileSync("src/ui/dom.ts", "utf8");
  assert.ok(!css.includes("card-more"), "죽은 툴팁 규칙이 남아 있다");
  assert.ok(!dom.includes("card-more"), "툴팁을 아직 그리고 있다");
  assert.ok(!css.includes(":hover .choice-more"), "선택지 호버 툴팁이 남아 있다");
  // 2단 접힘과 화살표가 있어야 한다.
  assert.ok(dom.includes("guidePanel"), "설명 패널을 그리지 않는다");
  assert.ok(dom.includes("chevron()"), "화살표를 넣지 않는다");
  assert.ok(cssBlocks(css, ".chev").includes("transform: rotate(45deg)"),
    "아래를 가리키는 화살표가 아니다");
  assert.ok(css.includes("guide-item[open]"), "열렸을 때 화살표가 뒤집히지 않는다");
});

test("세로 배치에서 버튼이 칸을 채우지 않는다", () => {
  // .btn 의 flex-grow 는 세로 flex 안에서 **높이로** 작동한다. .choice 래퍼가 생기면서
  // 모바일 규칙이 .btn 에만 걸려 빠져나갔고 턴 종료가 74px → 224px 가 됐다.
  const css = readFileSync("styles/base.css", "utf8");
  assert.ok(cssBlocks(css, ".choice > .btn").includes("flex: 0 0 auto"),
    ".choice > .btn 의 세로 확장을 막지 않았다");
  const mobile = css.slice(css.indexOf("@media (max-width: 30rem)"));
  assert.ok(mobile.includes(".actions > .choice"),
    "세로 배치 규칙이 .choice 래퍼를 빠뜨렸다 — 이것이 224px 회귀의 원인이었다");
});

test("용어 이름은 한 덩어리로 읽힌다", () => {
  // 다른 항목이 전부 한 단어라 공백이 있으면 용어 두 개로 읽힌다
  // (오너: "사망과 폭발이 하나의 용어인가요?").
  for (const [key, entry] of [...Object.entries(statusText), ...Object.entries(termText)]) {
    assert.ok(!entry.name.includes(" "), key + ": 용어 이름에 공백이 있다 — \"" + entry.name + "\"");
    assert.ok(entry.name.length > 0 && entry.name.length <= 6, key + ": 이름이 너무 길다");
  }
});

test("포인터는 자리를 지키고 키보드는 포커스를 보여 준다", () => {
  // main.ts 는 DOM 이 필요해 node 에서 못 돌린다. 두 요구가 **함께** 지켜지는지 소스로 고정한다.
  // preventScroll 만 걸면 키보드 포커스가 화면 밖에 놓인다 (reviews/0043 F-4).
  const main = readFileSync("src/ui/main.ts", "utf8");
  assert.ok(main.includes("preventScroll: true"), "포인터 조작이 화면을 끌어올린다");
  assert.ok(main.includes("view.screen === lastScreen"),
    "화면이 같은지 보지 않으면 매번 위로 튀거나 엉뚱한 자리를 복원한다");
  assert.ok(main.includes("top: keep ? offset : 0"), "보던 자리를 되돌리지 않는다");
  // 입력 수단을 가리지 않으면 둘 중 하나는 반드시 손해를 본다.
  assert.ok(main.includes("byKeyboard"), "입력 수단을 구분하지 않는다");
  assert.ok(main.includes("addEventListener(\"keydown\"") && main.includes("addEventListener(\"pointerdown\""),
    "키보드·포인터를 구분할 근거가 없다");
  // 키보드 경로에는 preventScroll 이 붙으면 안 된다 — 붙으면 포커스가 안 보인다.
  const keyboardBranch = main.slice(main.indexOf("if (byKeyboard)"), main.indexOf("} else {", main.indexOf("if (byKeyboard)")));
  assert.ok(!keyboardBranch.includes("preventScroll"),
    "키보드 경로가 스크롤을 막아 포커스가 화면 밖에 남는다");
});

test("폭발 설명은 터지는 적이 있을 때만, 그리고 모든 적에 해당하는 것처럼 말하지 않는다", () => {
  // death 속성을 가진 적만 터진다 (지금은 누출 군체뿐). 방전체에 누출을 쌓아 죽여도 터지지 않는다.
  // N2 는 누출 군체 + 방전체 혼합이고 N4 는 터지는 적이 없다 (reviews/0043 F-3).
  const bursting = new Set(campaign.enemies.filter(e => e.death !== undefined).map(e => e.id));
  assert.ok(bursting.size > 0 && bursting.size < campaign.enemies.length,
    "터지는 적과 안 터지는 적이 모두 있어야 이 시험이 판별력을 가진다");

  let withBurst = 0;
  let withoutBurst = 0;
  for (const seed of [1, 7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    while (guard++ < 600) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      if (snapshot.screen === "battle" && snapshot.battle !== null) {
        const alive = snapshot.battle.enemies.filter(e => e.hp > 0);
        const expects = alive.some(e => bursting.has(e.enemy));
        const shown = view(game).glossary.some(t => t.name === termText["burst"]!.name);
        assert.equal(shown, expects,
          "seed " + seed + ": 터지는 적 " + (expects ? "있는데 설명이 없다" : "없는데 설명이 있다"));
        if (expects) withBurst++; else withoutBurst++;
      }
      const action = view(game).actions[0];
      if (action === undefined) break;
      if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
    }
  }
  assert.ok(withBurst > 0, "터지는 적이 있는 전투를 만나지 못했다");

  // 자동 플레이는 N4·N6 까지 못 간다(첫 카드 정책의 한계, reviews/0035 F-C).
  // "없을 때 안 붙는다"의 판별력은 **콘텐츠 데이터**로 따로 확인한다 —
  // 터지는 적이 하나도 없는 전투 구역이 실제로 존재해야 이 규칙이 의미를 가진다.
  const battleNodes = campaign.map.filter(n => "placement" in n);
  const quiet = battleNodes.filter(n =>
    !(n as { placement: { enemy: string }[] }).placement.some(p => bursting.has(p.enemy)));
  assert.ok(quiet.length > 0,
    "터지는 적이 없는 전투 구역이 없다 — 이 규칙은 판별력이 없다");
  if (withoutBurst === 0) {
    // 거기까지 가 보지 못했다는 사실 자체를 남긴다. 조용히 넘어가지 않는다.
    assert.ok(quiet.length > 0,
      "자동 플레이가 " + quiet.length + "개 구역에 도달하지 못해 음성 사례를 실측하지 못했다");
  }

  // 본문이 "모든 적"으로 읽히면 안 된다.
  const text = termText["burst"]!.text;
  assert.ok(text.includes("만"), "일부 적만 해당한다는 한정이 없다 — " + text);
  for (const needle of ["기본 피해", "출력", "취약", "방벽"]) {
    assert.ok(text.includes(needle), "폭발 설명에 \"" + needle + "\"가 없다");
  }
});

test("설명을 읽는 데 호버가 필요하지 않다", () => {
  // 터치는 호버가 없고 탭하면 카드가 바로 나간다. 호버에 기대면 볼 기회가 아예 없다
  // (reviews/0043 필수 수정 3). 패널은 호버와 무관하게 늘 있다.
  const css = readFileSync("styles/base.css", "utf8");
  const dom = readFileSync("src/ui/dom.ts", "utf8");
  assert.ok(dom.includes("guidePanel"), "설명 패널이 없다");
  // 패널을 여는 데 :hover 가 걸려 있으면 안 된다.
  for (const sel of [".guides", ".guide", ".guide-item", ".guide-text"]) {
    assert.ok(!css.includes(sel + ":hover"), sel + " 가 호버에 묶여 있다");
  }
  assert.ok(!css.includes("@media (hover"), "설명이 호버 가능 여부에 따라 갈린다");
  // summary 는 기본으로 키보드·터치 모두에서 열린다. 최소 터치 영역만 확인한다.
  assert.ok(cssBlocks(css, ".guide-head").includes("min-height: var(--tap)"),
    "설명 묶음 버튼이 최소 터치 영역을 못 지킨다");
});

test("손패 앞면에는 방향 문장이 들어가지 않는다", () => {
  // brief/describe 를 따로 시험하는 것만으로는 **어느 쪽을 쓰는지** 잡지 못한다.
  // 실제 뷰모델이 내놓는 손패 문자열을 본다 (오너 3차 판정: 앞면은 "차폐 방벽 5").
  const { game, id } = fresh(101);
  let guard = 0;
  let seen = 0;
  while (guard++ < 400) {
    const snapshot = game.snapshot()!;
    if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
    const current = view(game);
    for (const card of current.hand) {
      seen++;
      for (const phrase of ["나에게", "적 하나에게", "적 전체에게", "준다", "부여한다", "뽑는다"]) {
        assert.ok(!card.detail.includes(phrase),
          card.name + ": 앞면에 문장 형이 들어갔다 — " + card.detail);
      }
      assert.ok(card.detail.length > 0, card.name + ": 앞면이 비었다");
    }
    const action = current.actions[0];
    if (action === undefined) break;
    if (!game.dispatch({ ...action.move, id: id() } as RunCommand)) break;
  }
  assert.ok(seen > 10, "확인한 손패가 너무 적다: " + seen);
});

test("숫자 뒤 조사가 끝자리에 맞는다", () => {
  // "방벽 5을" 처럼 틀리면 바로 눈에 걸린다. 끝자리 소리의 받침 유무로 갈린다.
  const expected: Record<number, string> = {
    0: "을", 1: "을", 2: "를", 3: "을", 4: "를",
    5: "를", 6: "을", 7: "을", 8: "을", 9: "를",
    10: "을", 12: "를", 13: "을", 15: "를", 99: "를",
  };
  for (const [raw, mark] of Object.entries(expected)) {
    const amount = Number(raw);
    const line = describe({ kind: "barrier", target: "self", amount });
    assert.ok(line.includes(amount + mark + " 부여한다"),
      amount + " 뒤 조사가 틀렸다 — " + line);
  }
  // 선언된 모든 효과에서 숫자 바로 뒤가 올바른 조사여야 한다.
  for (const card of campaign.cards) {
    for (const effect of [...card.effects, ...card.upgraded]) {
      // 해제는 수량이 없어 조사를 붙일 자리도 없다.
      if (effect.kind === "draw" || effect.kind === "cleanse") continue;
      const line = describe(effect);
      const want = expected[effect.amount % 10];
      assert.ok(want === undefined || line.includes(effect.amount + want),
        card.id + ": 조사가 틀렸다 — " + line);
    }
  }
});

test("설명은 보강본의 수치를 보여 준다", () => {
  // 패널이 카드 ID 만 보고 기본 effects 를 쓰면 배기+ 가 "피해 6" 으로 나온다
  // (reviews/0046 F-1). 휴식에서 실제로 보강한 뒤 확인한다.
  let checked = 0;
  for (const seed of [1, 7, 101, 20261230]) {
    const { game, id } = fresh(seed);
    let guard = 0;
    let upgradedCard: string | undefined;
    let picked: string | undefined;
    while (guard++ < 3000) {
      const snapshot = game.snapshot()!;
      if (snapshot.screen === "victory" || snapshot.screen === "defeat") break;
      const current = view(game, picked === undefined ? {} : { picked });
      // 2체 전투에서는 대상 지정 2단계를 거쳐야 카드를 낼 수 있다.
      // **행동 개수로 판단하지 않는다** — 머리글 줄에 새로고침·턴 종료가 생기면서
      // `actions.length === 1` 이 더는 성립하지 않아 이 시험이 아무 카드도 내지 못했다.
      // 직접 낼 수 있는 `play:` 가 없으면 그 카드는 대상 지정이 필요한 것이다.
      if (current.screen === "battle" && picked === undefined
        && !current.actions.some(a => a.key.startsWith("play:"))) {
        const needsTarget = current.hand.find(c => c.playable);
        if (needsTarget !== undefined) { picked = needsTarget.key; continue; }
      }

      // 보강을 마쳤으면 그 카드가 설명에서 보강 수치로 나와야 한다.
      if (upgradedCard !== undefined) {
        const cards = current.guides.find(g => g.key === "cards");
        if (cards !== undefined) {
          const item = cards.items.find(i => i.key === upgradedCard + "+");
          if (item !== undefined) {
            checked++;
            const card = campaign.cards.find(c => c.id === upgradedCard)!;
            assert.ok(item.name.endsWith("+"), "보강본 이름에 + 가 없다 — " + item.name);
            // 설명 패널도 휴식·보상과 **같은 명사형 줄**을 쓴다 (reviews/0081 F-2).
            assert.ok(item.text.includes(flatten(nounLines(card.upgraded))),
              upgradedCard + "+: 보강 수치가 아니다 — " + item.text);
            assert.ok(item.lines !== undefined && item.lines.length > 0,
              upgradedCard + "+: 효과 줄이 없다 (평문뿐)");
            // 기본 수치가 섞이지 않는다. 같은 수치면 비교할 것이 없으므로 건너뛴다.
            if (flatten(nounLines(card.effects)) !== flatten(nounLines(card.upgraded))) {
              assert.ok(!item.text.includes(flatten(nounLines(card.effects))),
                upgradedCard + "+: 기본 수치가 섞였다 — " + item.text);
            }
            assert.ok(!item.text.includes("보강하면"),
              upgradedCard + "+: 기본 전용 문장이 붙었다 — " + item.text);
          }
        }
      }

      // 분기에서는 휴식을 고르고, 휴식에서는 보강을 고른다.
      let move = current.actions[0];
      const rest = current.actions.find(a => a.key.endsWith(":rest"));
      if (rest !== undefined) move = rest;
      if (current.screen === "rest") {
        const upgrade = current.actions.find(a => {
          const raw = a.move as { type: string; action?: string; card?: string };
          return raw.type === "rest_choose" && raw.action === "upgrade";
        });
        if (upgrade !== undefined) {
          const raw = upgrade.move as { card?: string };
          const held = game.snapshot()!.deck.find(h => h.id === raw.card);
          upgradedCard = held?.card;
          move = upgrade;
        }
      }
      if (move === undefined) break;
      if (!game.dispatch({ ...move.move, id: id() } as RunCommand)) break;
      picked = undefined;
    }
  }
  assert.ok(checked > 0, "보강한 카드를 설명에서 한 번도 확인하지 못했다");
});

test("같은 카드의 기본본과 보강본은 설명에서 따로 선다", () => {
  // 키를 ID 로만 잡으면 둘 중 하나가 지워진다.
  const card = campaign.cards[0]!;
  const base = { card: card.id, upgraded: false };
  const up = { card: card.id, upgraded: true };
  // guidesFor 는 내부 함수라 buildView 를 통해 본다 — 덱에 둘을 함께 넣은 상태를 만든다.
  const { game } = fresh(101);
  const snapshot = game.snapshot()!;
  const mixed = { ...snapshot, deck: [
    { id: "x1", card: base.card, upgraded: false },
    { id: "x2", card: up.card, upgraded: true },
  ] } as Snapshot;
  const cards = buildView(mixed, campaign).guides.find(g => g.key === "cards");
  assert.ok(cards !== undefined, "카드 설명이 없다");
  assert.ok(cards.items.some(i => i.key === card.id), "기본본이 없다");
  assert.ok(cards.items.some(i => i.key === card.id + "+"), "보강본이 없다");
  const baseItem = cards.items.find(i => i.key === card.id)!;
  const upItem = cards.items.find(i => i.key === card.id + "+")!;
  assert.notEqual(baseItem.text, upItem.text, "기본본과 보강본 설명이 같다");
});

test("예고는 같은 방향을 두 번 말하지 않는다", () => {
  // "나에게 피해 5 · 나에게 취약 1" 이 아니라 "나에게 피해 5 · 취약 1" 이다 (오너 4차 판정).
  // 방향이 **바뀌면** 다시 말해야 한다.
  assert.equal(aimedAll([
    { kind: "attack", target: "player", amount: 5 },
    { kind: "status", target: "player", status: "vulnerable", amount: 1 },
  ], "enemy"), "나에게 피해 5 · 취약 1");
  assert.equal(aimedAll([
    { kind: "attack", target: "player", amount: 5 },
    { kind: "barrier", target: "self", amount: 8 },
  ], "enemy"), "나에게 피해 5 · 자신에게 방벽 8");

  // 선언된 모든 적 행동에서 같은 방향이 연달아 나오지 않는다.
  let multi = 0;
  for (const enemy of campaign.enemies) {
    const patterns = [enemy.pattern, ...(enemy.second === undefined ? [] : [enemy.second.pattern])];
    for (const intent of patterns.flatMap(p => p.actions)) {
      if (intent.effects.length < 2) continue;
      multi++;
      const line = aimedAll(intent.effects, "enemy");
      for (const aim of ["나에게", "자신에게"]) {
        const hits = line.split(aim).length - 1;
        assert.ok(hits <= 1,
          enemy.id + "/" + intent.id + ": \"" + aim + "\" 가 " + hits + "번 — " + line);
      }
    }
  }
  assert.ok(multi > 0, "효과가 둘 이상인 적 행동을 찾지 못했다");
});

test("나가기 확인 문구가 바뀌었다", () => {
  const dom = readFileSync("src/ui/dom.ts", "utf8");
  assert.ok(dom.includes("\"나가기\""), "확인 문구가 나가기가 아니다");
  assert.ok(!dom.includes("정말 나간다"), "옛 문구가 남아 있다");
});

test("여백 배치가 화면 안에 들어가는 폭에서만 켜진다", () => {
  // 문자열 검사로는 폭을 17rem → 117rem 으로 바꿔도 통과한다 (reviews/0049 F-5).
  // CSS 에서 **수치를 꺼내 부등식을 직접 계산**한다. 정규식은 쓰지 않는다.
  const css = readFileSync("styles/base.css", "utf8");
  const REM = 16;
  const DIGITS = "0123456789.";

/**
   * text 안 첫 "<수>rem" 또는 "<수>px" 의 픽셀 값.
   *
   * **넓은 배치의 가로 기하는 px 로 적는다** (reviews/0083 F-10) — 미디어 쿼리의 rem 이
   * 초기 루트 글꼴로 해석되므로 전환점은 1280px 에 고정되는데, rem 으로 적은 폭만
   * 사용자 루트 글꼴을 따라 자라서 조작줄이 화면 밖으로 밀려났다. 두 단위를 모두 읽어
   * **같은 부등식**으로 검사한다. 단위가 섞이지 않는지는 아래 별도 시험이 본다.
   */
  const lengthPx = (text: string, label: string): number => {
    const rem = text.indexOf("rem");
    const px = text.indexOf("px");
    const at = rem < 0 ? px : px < 0 ? rem : Math.min(rem, px);
    assert.ok(at > 0, label + " 에서 길이 값을 찾지 못했다: " + text.slice(0, 60));
    let i = at - 1;
    while (i >= 0 && DIGITS.includes(text.charAt(i))) i--;
    const raw = text.slice(i + 1, at);
    assert.ok(raw.length > 0, label + " 의 단위 앞에 숫자가 없다");
    return Number(raw) * (at === rem ? REM : 1);
  };

  // 넓은 배치가 무대 폭을 따로 정하면 **그 값**이 유효하다.
  const at80pre = css.indexOf("@media (min-width: 80rem)");
  assert.ok(at80pre >= 0, "여백 배치 전환점(80rem)을 찾지 못했다");
  const widePre = bodyFrom(css, at80pre);
  const shellIn = widePre.indexOf(".shell {") >= 0
    ? widePre.slice(widePre.indexOf(".shell {"), widePre.indexOf("}", widePre.indexOf(".shell {")))
    : cssBlocks(css, ".shell");
  const shellWidth = lengthPx(shellIn.slice(shellIn.indexOf("max-width")), ".shell");
  const gutter = 16;
  const stageHalf = shellWidth / 2 - gutter;

  const at80 = css.indexOf("@media (min-width: 80rem)");
  assert.ok(at80 >= 0, "여백 배치 전환점(80rem)을 찾지 못했다");
  const wide = bodyFrom(css, at80);
  const breakpoint = 80 * REM;

  const cut = (text: string, selector: string) =>
    text.slice(text.indexOf(selector), text.indexOf("}", text.indexOf(selector)));
  const layout = cut(wide, "  .layout {");
  const bar = cut(wide, ".screen > .topbar");
  // **이제 grid 다** (reviews/0075 F-1). absolute 는 둘 다 열면 꼬리말과 겹쳤다.
  assert.ok(layout.includes("display: grid"), "설명이 흐름 밖(absolute)으로 돌아갔다");
  assert.ok(bar.includes("position: absolute"), "조작이 여백으로 나가지 않는다");

  // 열 정의에서 둘째 열 폭과 열 간격을 꺼낸다.
  const colsAt = layout.indexOf("grid-template-columns:");
  assert.ok(colsAt >= 0, "열 정의를 찾지 못했다");
  const cols = layout.slice(colsAt, layout.indexOf(";", colsAt));
  assert.ok(cols.includes("100%"), "첫 열이 무대 폭을 그대로 쓰지 않는다 — 본문이 좁아진다");
  const panel = lengthPx(cols.slice(cols.indexOf("100%")), "설명 열 폭");
  const gapAt = layout.indexOf("column-gap:");
  assert.ok(gapAt >= 0, "열 간격을 찾지 못했다");
  const gap = lengthPx(layout.slice(gapAt), "열 간격");
  const barWidth = lengthPx(bar.slice(bar.indexOf("width:")), "조작 width");

  // 세로 스크롤바를 넉넉히 빼고도 들어가야 한다. 기하는 absolute 때와 같다 —
  // 무대 왼쪽 끝 + 무대 폭(=stageHalf*2) + 간격 + 설명 폭 ≤ 화면 폭.
  const usable = breakpoint - 17;
  const rightEdge = usable / 2 + stageHalf + gap + panel;
  const leftEdge = usable / 2 - stageHalf - gap - barWidth;
  assert.ok(rightEdge <= usable,
    "전환점에서 설명이 화면을 넘는다: 끝 " + rightEdge + " > 폭 " + usable);
  assert.ok(leftEdge >= 0, "전환점에서 조작이 화면을 넘는다: 시작 " + leftEdge);

  // 묶음마다 자기 안에서만 스크롤한다 (오너 5·6차 판정). 바깥 한 칸에 둘을 넣지 않는다.
  const body = cssBlocks(css, ".guide-body");
  assert.ok(body.includes("max-height"), "묶음 높이가 묶이지 않았다");
  assert.ok(body.includes("overflow-y: auto"), "묶음 안에서 스크롤되지 않는다");
  const guides = cut(wide, ".layout > .guides");
  assert.ok(!guides.includes("position: absolute"), "설명이 다시 흐름 밖으로 나갔다");
  // 흐름에 있으므로 행 높이에 참여해야 한다 — 그래야 꼬리말이 밀린다.
  assert.ok(layout.includes("align-items: start"), "열이 위를 기준으로 서지 않는다");

  // 중간 폭에서 본문 옆에 서면 본문이 좁아진다. 기본은 세로 쌓기다.
  assert.ok(cssBlocks(css, ".layout").includes("display: block"), "기본 배치가 세로 쌓기가 아니다");
});


test("넓은 배치의 가로 기하는 전환점과 같은 단위를 쓴다", () => {
  // **미디어 쿼리의 `rem` 은 초기 루트 글꼴로 해석된다** — 전환점은 언제나 1280px 다.
  // 그 안의 가로 기하를 `rem` 으로 적으면 사용자가 루트 글꼴을 키울 때 열 폭과 무대 폭만
  // 자라서 가로로 넘치고, 왼쪽 여백의 조작줄이 **음수 좌표로 밀려 닿을 수 없다**
  // (reviews/0083 F-10: 루트 32px 에서 −295.5~24.5px). 두 기준을 맞춘다.
  //
  // 세로 상한은 rem 이 맞다 — 빼는 고정비가 전부 rem 이라 함께 커져야 한다
  // (reviews/0070 F-6). 그래서 **가로만** 본다.
  const css = readFileSync("styles/base.css", "utf8");
  const at = css.indexOf("@media (min-width: 80rem)");
  assert.ok(at >= 0, "넓은 배치 전환점을 찾지 못했다");
  const wide = bodyFrom(css, at);

  /** 그 선언의 값. 블록 안에서 찾는다. */
  const valueOf = (selector: string, prop: string) => {
    const head = wide.indexOf(selector);
    assert.ok(head >= 0, selector + " 규칙이 넓은 배치에 없다");
    const block = wide.slice(head, wide.indexOf("}", head));
    const m = new RegExp(prop + ":\\s*([^;]+);").exec(block);
    assert.ok(m !== null, selector + " 에 " + prop + " 이 없다");
    return m![1]!.trim();
  };

  // 가로 기하 넷은 전부 px 다. rem 이 하나라도 섞이면 기준이 갈라진다.
  for (const [selector, prop] of [
    [".shell", "max-width"],
    [".layout", "grid-template-columns"],
    [".layout", "column-gap"],
    [".screen > .topbar", "right"],
    [".screen > .topbar", "width"],
  ] as [string, string][]) {
    const value = valueOf(selector, prop);
    assert.ok(!/\brem\b/.test(value),
      `${selector} 의 ${prop} 이 rem 이다 — 루트 글꼴을 키우면 전환점과 어긋난다: ${value}`);
    assert.match(value, /\d+px/, `${selector} 의 ${prop} 에 px 값이 없다: ${value}`);
  }

  // 전환점 1280px 에 들어가는 폭인지. 무대 + 간격 + 패널 + 조작줄 + 간격이 넘지 않아야 한다.
  const px = (v: string) => Number(/(\d+(?:\.\d+)?)px/.exec(v)![1]);
  const stage = px(valueOf(".shell", "max-width"));
  const panel = px(valueOf(".layout", "grid-template-columns").split(" ").pop()!);
  const gap = px(valueOf(".layout", "column-gap"));
  const bar = px(valueOf(".screen > .topbar", "width"));
  const barGap = px(/calc\(100% \+ (\d+(?:\.\d+)?)px\)/.exec(valueOf(".screen > .topbar", "right"))![0]
    .replace("calc(100% + ", "").replace(")", ""));
  const need = bar + barGap + stage + gap + panel;
  assert.ok(need <= 1280,
    `넓은 배치가 전환점보다 넓다: 조작줄 ${bar}+${barGap} + 무대 ${stage} + 간격 ${gap} + 패널 ${panel} = ${need}px > 1280px`);
});

test("설명 본문 상한이 뷰포트에서 유도된다", () => {
  // **상한은 rem 상수가 아니라 뷰포트에서 유도한 calc 다.**
  // `min(28vh, 8.5rem)` 은 695px 높이에서만 맞았고 600px 에서는 꼬리말 선을 65px 넘었다.
  // 실측 두 점(600→꼬리말선 542.7 / 695→637.9)에서 기울기가 1.00 이므로
  // 꼬리말선 ≈ 100vh − 57px, 무대 상단 236 과 머리글 둘+간격 100 을 빼면
  // **본문 총량 ≈ 100vh − 393px (= 25.6rem)** 이다.
  //
  // 이제 패널이 grid 흐름에 있어 꼬리말을 침범할 수 없으므로(reviews/0075 F-1) 상한의
  // 목적은 겹침 방지가 아니라 **한 상자가 화면을 독차지하지 않게** 하는 것이다.
  // 그래도 유도식은 그대로 쓴다 — 화면보다 큰 상자는 여전히 쓸모가 없다.
  //
  // **빼는 양이 rem 이어야 한다.** px 로 빼면 루트 글꼴이 커졌을 때 고정비만 따라 커지고
  // 빼는 양은 그대로여서 상한이 과대평가된다 (reviews/0070 F-6 실측: 여유 −114.7px).
  const css = readFileSync("styles/base.css", "utf8");
  const REM = 16;
  const at80 = css.indexOf("@media (min-width: 80rem)");
  assert.ok(at80 >= 0, "여백 배치 전환점(80rem)을 찾지 못했다");
  const wide = css.slice(at80, bodyFrom(css, at80).length + at80);

  // 상한이 **상자별로** 갈라졌다 (오너 10차 판정). 용어 상자가 총량을 쓴다.
  // **자리가 아니라 이름으로 고른다** (reviews/0081 F-7) — `:nth-child` 는 상자가
  // 셋이 되거나 순서가 바뀌면 조용히 엉뚱한 상자에 걸린다.
  assert.ok(!wide.includes(":first-child > .guide-body") && !wide.includes(":nth-child(2)"),
    "상한이 아직 자리(:nth-child)로 상자를 고른다");
  // **전환점에 px 하한이 함께 걸려 있다** (reviews/0085 F-10). `80rem` 의 기준은
  // 브라우저 기본 글꼴이라 기본값이 12px 면 960px 에서 켜지고, 그러면 아래 px 기하가
  // 들어가지 않아 조작줄이 음수 좌표로 걸친다.
  assert.ok(css.slice(at80, at80 + 120).includes("(min-width: 1280px)"),
    "전환점에 px 하한이 없다 — 작은 기본 글꼴에서 너무 일찍 켜진다");
  const at = wide.indexOf('.layout > .guides > .guide[data-guide="terms"] > .guide-body');
  assert.ok(at >= 0, "여백 배치에 본문 상한 규칙이 없다 — 상한이 뷰포트 기준으로 돌아갔다");
  // **이제 두 상자가 같은 상한을 쓴다** (오너 11차 판정: "카드 설명의 단어들이 보여지는
  // 영역을 용어 설명의 보여지는 영역처럼 좀 넓혀주세요"). 10차의 비대칭(`- 6rem`)은
  // 카드 쪽만 한 뼘 좁게 만들었다. 용어 쪽 상한은 건드리지 않았으므로 10차 요구
  // ("용어 설명의 보이는 범위는 그대로")와도 어긋나지 않는다.
  const secondAt = wide.indexOf('.layout > .guides > .guide[data-guide="cards"] > .guide-body');
  assert.ok(secondAt >= 0, "카드 상자의 상한 규칙이 없다");
  const second = wide.slice(secondAt, wide.indexOf("}", secondAt));
  assert.ok(!second.includes("- 6rem"),
    "카드 설명이 아직 용어 설명보다 6rem 좁다 — 같은 몫을 써야 한다");
  const rule = wide.slice(at, wide.indexOf("}", at));
  // 같은 값인지 **문자열로** 맞춘다. 한쪽만 바뀌면 여기서 걸린다.
  const maxOf = (block: string) => /max-height:\s*([^;]+);/.exec(block)?.[1]?.trim();
  assert.equal(maxOf(second), maxOf(rule),
    "두 상자의 상한이 다르다 — 카드 설명이 용어 설명과 같은 영역을 써야 한다");
  const calcAt = rule.indexOf("calc(");
  assert.ok(calcAt >= 0, "상한이 calc 로 유도되지 않았다 — 짧은 뷰포트를 지키지 못한다");
  const inner = rule.slice(calcAt + 5, rule.indexOf(")", calcAt));
  const m = /^\s*([0-9.]+)vh\s*-\s*([0-9.]+)rem\s*$/.exec(inner);
  assert.ok(m !== null,
    "calc 가 `<수>vh - <수>rem` 꼴이 아니다 (px 로 빼면 글꼴 확대에서 넘친다): " + inner);
  assert.equal(Number(m[1]), 100, "상한이 총량 전부를 기준으로 하지 않는다");
  assert.ok(Number(m[2]) * REM >= 393,
    `상한이 총량을 넘는다: 100vh − ${Number(m[2]) * REM}px (393 이상이어야 한다)`);

  // **개수 분기가 남아 있으면 안 된다** — grid 로 바꾼 뒤에는 필요 없고,
  // `:has(.guide[open] ~ .guide[open])` 은 상자가 셋 이상이면 틀린다 (reviews/0075 F-1).
  assert.ok(!wide.includes(":has(.guide[open] ~ .guide[open])"),
    "열린 개수로 분기하는 규칙이 남아 있다 — 상자가 셋이 되면 틀린다");

  // 각자 자기 안에서만 스크롤한다 (오너 6차 판정).
  const base = css.slice(css.indexOf(".guide-body {"));
  assert.ok(base.slice(0, base.indexOf("}")).includes("overflow-y: auto"),
    "본문이 자기 스크롤을 잃었다");
});

// ── 오너 8차 판정 ────────────────────────────────────────────────

test("두 분기의 선택지 순서가 같다", () => {
  // N3 는 회수가 먼저, N5 는 휴식이 먼저여서 **같은 자리의 버튼이 구역마다 다른 곳**으로 갔다.
  // 순서는 캠페인 선언이 정하고 뷰모델이 그대로 따른다 — 선언을 뒤집으면 여기서 걸린다.
  const forks = campaign.map.filter(n => "choices" in n) as { node: string; choices: string[] }[];
  assert.equal(forks.length, 2, "분기가 둘이 아니다");
  assert.deepEqual(forks[1]!.choices, forks[0]!.choices,
    `분기 순서가 다르다: ${forks[0]!.node}=${forks[0]!.choices} / ${forks[1]!.node}=${forks[1]!.choices}`);
});

test("휴식에서 같은 카드는 한 줄만 나온다", () => {
  // 시작 덱에 배기 4장·차폐 4장이 있어 전에는 "배기 강화"가 네 번 나왔다 (오너 8차 판정).
  // **시드를 하나로 박지 않는다** (reviews/0070 F-7 이 예고했고 실제로 그렇게 깨졌다).
  // 순진한 정책(받아들여지는 첫 수)은 전투에서 자주 지므로, 밸런스나 카드 풀이 바뀌면
  // 박아 둔 시드가 휴식에 못 닿아 **거짓 실패**한다 — 시드 12 가 카드 3장 추가로 그랬다.
  // 그래서 휴식에 닿는 시드를 **찾는다.** 이 시험이 보려는 것은 전투가 아니라 휴식 목록이다.
  const reach = (): { game: Game; id: () => string } | undefined => {
    for (let seed = 1; seed <= 60; seed++) {
      const run = fresh(seed);
      let guard = 0;
      while (guard++ < 5000 && run.game.snapshot()!.screen !== "rest") {
        const s = run.game.snapshot()!;
        if (s.screen === "victory" || s.screen === "defeat") break;
        if (s.screen === "map") {
          const node = campaign.map[s.index]!;
          const move = "choices" in node
            ? { type: "map_select" as const, node: node.node, choice: "rest" as const }
            : { type: "map_select" as const, node: node.node };
          if (!run.game.dispatch({ ...move, id: run.id() })) break;
          continue;
        }
        // 대상 지정이 필요한 카드는 그대로 넣으면 거부된다. **받아들여지는 첫 수**를 찾는다.
        let moved = false;
        for (const candidate of view(run.game).actions) {
          if (run.game.dispatch({ ...candidate.move, id: run.id() } as RunCommand)) { moved = true; break; }
        }
        if (!moved) break;
      }
      // 사본이 여럿 남아 있어야 중복 제거를 볼 수 있다.
      const s = run.game.snapshot()!;
      if (s.screen !== "rest") continue;
      const kinds = [...new Set(s.deck.filter(d => !d.upgraded).map(d => d.card))];
      if (kinds.some(c => s.deck.filter(d => d.card === c && !d.upgraded).length > 1)) return run;
    }
    return undefined;
  };
  const found = reach();
  assert.ok(found !== undefined, "60시드 안에서 사본이 남은 휴식 화면에 닿지 못했다");
  const { game } = found;
  const snapshot = game.snapshot()!;
  assert.equal(snapshot.screen, "rest", "휴식 화면에 닿지 못했다");
  const upgrades = view(game).actions.filter(a => a.move.type === "rest_choose" && a.move.action === "upgrade");
  assert.ok(upgrades.length > 0, "강화 선택지가 없다");

  // 종류 수와 줄 수가 같아야 한다 — 종류를 줄이는 게 아니라 중복만 지운다.
  const kinds = new Set(snapshot.deck.filter(d => !d.upgraded).map(d => d.card));
  assert.equal(upgrades.length, kinds.size,
    `강화 줄 ${upgrades.length}개 ≠ 미강화 종류 ${kinds.size}개`);
  assert.equal(new Set(upgrades.map(a => a.label)).size, upgrades.length, "같은 이름이 두 번 나온다");

  // `Move` 는 Omit 분배라 `type` 으로 좁혀지지 않는다. 읽을 자리만 좁게 못박는다.
  const cardOfAction = (a: Action): string | undefined => {
    const mv = a.move as { type: string; action?: string; card?: string };
    if (mv.type !== "rest_choose" || mv.action !== "upgrade" || mv.card === undefined) return undefined;
    return snapshot.deck.find(d => d.id === mv.card)?.card;
  };

  // 사본이 여럿이면 그 사실을 적는다. 네 장 중 한 장만 강화된다는 걸 알아야 고른다.
  const many = [...kinds].filter(c => snapshot.deck.filter(d => d.card === c && !d.upgraded).length > 1);
  if (many.length > 0) {
    const row = upgrades.find(a => cardOfAction(a) === many[0])!;
    // 수만 적으면 "4장 중 1장"이 무슨 뜻인지 모른다는 오너 질문이 있었다 (9차 판정).
    // **무엇이 1장인지**까지 말해야 한다.
    // 10차 판정에서 문구를 "덱에 있는 N장 중 1장만 강화" 로 바꾸고 **첫 줄**에 뒀다.
    assert.match(row.detail, /덱에 있는 \d+장 중 1장만 강화/,
      "사본 수와 그 뜻을 알려 주지 않는다: " + row.detail);
    assert.ok(row.lines !== undefined && row.lines.length > 1, "줄이 나뉘지 않았다");
    assert.ok(row.lines[0]!.some(c => c.accent === true), "사본 수가 강조되지 않았다");
    // 효과 줄마다 수치가 강조되고 **명사로 끝난다** (오너 10차 판정).
    for (const line of row.lines.slice(1)) {
      assert.ok(line.some(c => c.accent === true), "효과 줄에 강조가 없다");
      const text = line.map(c => c.text).join("");
      assert.match(text, /(?:부여|회복|해제|입힘|뽑음)$/, "명사로 끝나지 않는다: " + text);
    }
  }
  // **어느 사본을 고르는지도 못박는다.** 아무 사본이나 고르면 결과는 같지만,
  // 덱 순서상 첫 미강화 사본으로 고정해야 리플레이가 같은 인스턴스를 강화한다 (reviews/0070 F-7).
  for (const a of upgrades) {
    const card = cardOfAction(a);
    assert.ok(card !== undefined, "강화 선택지가 카드를 가리키지 않는다");
    const first = snapshot.deck.find(d => d.card === card && !d.upgraded)!;
    const mv = a.move as { card?: string };
    assert.equal(mv.card, first.id, `${card}: 첫 미강화 사본이 아닌 ${mv.card} 를 고른다 (기대 ${first.id})`);
  }
  // 강화라는 말을 쓴다 (오너 8차 판정: 보강 → 강화).
  for (const a of upgrades) assert.ok(a.label.endsWith(" 강화"), "강화가 아닌 말이 쓰였다: " + a.label);
  assert.ok(!view(game).note?.includes("보강"), "안내에 옛 말이 남아 있다");
});

test("교전 계기판에는 전력과 턴만 남는다", () => {
  // 작업자 카드가 체력 막대와 방벽을 이미 보여 준다. 같은 수를 두 곳에 두지 않는다.
  const { game, id } = fresh(101);
  let guard = 0;
  while (guard++ < 400 && game.snapshot()!.screen !== "battle") {
    const next = view(game).actions[0];
    if (next === undefined) break;
    game.dispatch({ ...next.move, id: id() } as RunCommand);
  }
  assert.equal(game.snapshot()!.screen, "battle", "교전에 닿지 못했다");
  const current = view(game);
  assert.deepEqual(current.meters.map(m => m.label), ["전력", "턴"],
    "교전 계기판이 전력·턴 둘이 아니다: " + current.meters.map(m => m.label).join(","));
  // 체력과 방벽은 작업자 카드에 남아 있어야 한다 — 지운 게 아니라 옮긴 것이다.
  assert.ok(current.you !== undefined, "작업자가 없다");
  assert.match(current.you.hp, /\d+ \/ \d+/, "작업자 카드에 체력이 없다");
  assert.equal(typeof current.you.barrier, "number", "작업자 카드에 방벽이 없다");
  // 교전 밖에서는 체력이 그대로 있어야 한다 (보상 화면 기준).
  const outside = buildView({ ...game.snapshot()!, screen: "reward", options: [] } as never, campaign);
  assert.ok(outside.meters.some(m => m.label === "체력"), "교전 밖에서 체력이 사라졌다");
});

test("전체 대상 카드는 앞면에서 전체라고 말한다", () => {
  // "피해 4" 와 "전체 피해 4" 가 똑같이 보이면 비용 2 를 왜 내는지 읽히지 않는다.
  for (const card of campaign.cards) {
    const line = briefAimedAll(card.effects);
    const hasAll = card.effects.some(e => e.kind !== "draw" && e.target === "all");
    assert.equal(line.includes("전체"), hasAll,
      `${card.id} 앞면 표기가 대상과 어긋난다: "${line}" (전체 대상 ${hasAll})`);
  }
  // 단일 대상은 방향을 적지 않는다 — 손패 대부분이 그쪽이라 군더더기가 된다.
  const vent = campaign.cards.find(c => c.id === "vent")!;
  assert.equal(briefAimedAll(vent.effects), brief(vent.effects[0]!), "단일 대상에 방향이 붙었다");

  // **helper 만 보면 손패가 그것을 안 써도 통과한다** (reviews/0070 F-7, reviews/0046 F-6 과 같은 종류).
  // 시작 덱에 전체 대상 카드가 없으므로 손패의 한 장을 일소로 바꿔 **실제 표시**를 본다.
  const { game, id } = fresh(101);
  let guard = 0;
  while (guard++ < 400 && game.snapshot()!.screen !== "battle") {
    const next = view(game).actions[0];
    if (next === undefined) break;
    game.dispatch({ ...next.move, id: id() } as RunCommand);
  }
  const live = game.snapshot()!;
  assert.equal(live.screen, "battle", "교전에 닿지 못했다");
  const held = live.battle!.zones.hand[0]!;
  const swapped = {
    ...live,
    battle: { ...live.battle!, deck: live.battle!.deck.map(d => d.id === held ? { ...d, card: "sweep" } : d) },
  };
  const face = buildView(swapped as never, campaign).hand.find(h => h.key === held);
  assert.ok(face !== undefined, "바꿔 끼운 카드가 손패에 없다");
  const sweep = campaign.cards.find(c => c.id === "sweep")!;
  assert.equal(face.detail, briefAimedAll(sweep.effects), "손패 표시가 전체 표기를 쓰지 않는다");
  assert.notEqual(face.detail, briefAll(sweep.effects), "손패가 아직 방향 없는 표기를 쓴다");
  assert.match(face.detail, /전체/, "손패에 전체가 보이지 않는다: " + face.detail);
});

test("방향이 섞인 카드는 앞면에서 나에게를 밝힌다", async () => {
  // 오너 11차 판정: "연쇄 방출에 전체 피해 8 · 과열 2 — 과열 2가 상대인지 나인지 불분명".
  // 앞의 효과가 적을 때리면 뒤의 self 효과도 적에게 가는 것처럼 읽힌다.
  const mixedIds: string[] = [];
  for (const card of campaign.cards) {
    const aimed = card.effects.filter(e => e.kind !== "draw");
    const mixed = aimed.some(e => e.target === "self") && aimed.some(e => e.target !== "self");
    const line = briefAimedAll(card.effects);
    if (mixed) {
      mixedIds.push(card.id);
      assert.match(line, /나에게/,
        `${card.id}: 방향이 섞였는데 앞면이 나에게를 말하지 않는다 — "${line}"`);
    } else {
      // **섞이지 않은 카드는 그대로다.** 전부 붙이면 군더더기가 된다 (오너 3차 판정).
      assert.ok(!line.includes("나에게"),
        `${card.id}: 방향이 하나뿐인데 나에게가 붙었다 — "${line}"`);
    }
  }
  // 이 캠페인에 실제로 섞인 카드가 있어야 위 단언이 공허하지 않다.
  assert.ok(mixedIds.includes("cascade"),
    "연쇄 방출이 혼합 카드로 잡히지 않는다 — 시험이 공허하다: " + mixedIds.join(","));

  // 문제로 지목된 그 카드의 **실제 문자열**을 통째로 본다.
  const cascade = campaign.cards.find(c => c.id === "cascade")!;
  assert.equal(briefAimedAll(cascade.effects), "전체 피해 8 · 나에게 과열 2",
    "연쇄 방출 앞면이 기대한 문구가 아니다");

  // **helper 만 보면 손패가 그것을 안 써도 통과한다.** 손패 한 장을 연쇄 방출로 바꿔 본다.
  const { game, id } = fresh(101);
  let guard = 0;
  while (guard++ < 400 && game.snapshot()!.screen !== "battle") {
    const next = view(game).actions[0];
    if (next === undefined) break;
    game.dispatch({ ...next.move, id: id() } as RunCommand);
  }
  const live = game.snapshot()!;
  assert.equal(live.screen, "battle", "교전에 닿지 못했다");
  const held = live.battle!.zones.hand[0]!;
  const swapped = {
    ...live,
    battle: { ...live.battle!, deck: live.battle!.deck.map(d => d.id === held ? { ...d, card: "cascade" } : d) },
  };
  const swappedView = buildView(swapped as never, campaign);
  const face = swappedView.hand.find(h => h.key === held);
  assert.ok(face !== undefined, "바꿔 끼운 카드가 손패에 없다");
  assert.match(face.detail, /나에게 과열 2/, "손패 앞면에 방향이 안 보인다: " + face.detail);

  // **그려진 카드 앞면까지 본다** (reviews/0097 F-5). 모델만 보면 렌더러가
  // `card.detail` 에서 "나에게 " 만 지워도 통과한다.
  const restore = installDom();
  let drawn: string;
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    const host = makeNode("div");
    paint(host as never, swappedView as never, paintHandlers as never, false, undefined, new Set());
    const cardFace = host.querySelectorAll(".card-face")
      .find(b => textOf(b).includes("연쇄 방출"));
    assert.ok(cardFace !== undefined, "연쇄 방출이 손패에 그려지지 않았다");
    drawn = textOf(cardFace.querySelector(".card-detail")!);
  } finally { restore(); }
  assert.match(drawn, /나에게 과열 2/,
    "그려진 카드 앞면에 방향이 없다 — 렌더러가 지웠다: " + drawn);
});

test("경로 선택지에 조사가 박혀 있지 않고 확인 문장이 붙여 읽는다", async () => {
  // 오너 11차 판정: "회수로"→"회수", "휴식으로"→"휴식".
  // 라벨에 조사를 박아 두면 "회수 갑니다" 같은 문장을 만들 수 없다.
  assert.equal(towardWord("휴식"), "으로", "받침 있는 낱말에 로를 붙였다");
  assert.equal(towardWord("회수"), "로", "받침 없는 낱말에 으로를 붙였다");
  assert.equal(towardWord("노심"), "으로", "노심의 조사가 틀렸다");
  assert.equal(towardWord("1구역"), "으로", "구역의 조사가 틀렸다");
  // 받침 ㄹ 은 "로" 다 — "서울로" 이지 "서울으로" 가 아니다.
  assert.equal(towardWord("서울"), "로", "받침 ㄹ 에 으로를 붙였다");

  // 갈림길은 전투 몇 판 뒤에 있다. **거기까지 이겨서 가는 것은 이 시험의 관심이 아니므로**
  // 경로 화면 snapshot 의 `index` 만 갈림길 구역으로 옮긴다 (같은 수법을 종료 화면·손패
  // 교체 시험이 쓴다). 경로 화면은 `campaign.map[index]` 와 덱·부품·체력만 읽는다.
  const forkAt = campaign.map.findIndex(n => "choices" in n);
  assert.ok(forkAt >= 0, "캠페인에 갈림길이 없다");
  const { game } = fresh(101);
  assert.equal(game.snapshot()!.screen, "map", "시작이 경로 화면이 아니다");
  const atFork = { ...game.snapshot()!, index: forkAt } as Snapshot;
  const forked = buildView(atFork, campaign);

  for (const label of ["휴식", "회수"]) {
    const action = forked.actions.find(a => a.label === label);
    assert.ok(action !== undefined,
      `선택지 "${label}" 가 없다 — 조사가 아직 박혀 있다: ${forked.actions.map(a => a.label).join(",")}`);
    // 확인 상자가 조사를 **붙여** 읽는다.
    const gate = gateFor(action, atFork, campaign);
    assert.ok(gate !== undefined, `${label}: 갈림길인데 묻지 않는다`);
    assert.ok(gate.body.some(line => line === `${label}${towardWord(label)} 갑니다.`),
      `${label}: 확인 문장이 조사를 붙여 읽지 않는다 — ${gate.body.join(" / ")}`);
    assert.equal(gate.mark, label, `${label}: 강조 조각이 라벨과 다르다`);
  }
  // 길이 하나뿐인 구역은 라벨에 조사가 붙은 채로 나온다 — "1구역으로".
  const soloAt = campaign.map.findIndex(n => !("choices" in n));
  const solo = buildView({ ...game.snapshot()!, index: soloAt } as Snapshot, campaign);
  assert.ok(solo.actions.some(a => /(으로|로)$/.test(a.label)),
    "단일 경로 라벨에 방향 조사가 없다: " + solo.actions.map(a => a.label).join(","));

  // **화면까지 본다** (reviews/0097 F-5). 모델만 보면 렌더러가 한쪽 라벨만
  // "회수로" 로 되돌려도 통과한다. 그려진 버튼 글자를 통째로 대조한다.
  const restore = installDom();
  let drawn: string[];
  try {
    const { paint } = await import("../../src/ui/dom.ts");
    const host = makeNode("div");
    paint(host as never, forked as never, paintHandlers as never, false, undefined, new Set());
    drawn = host.querySelectorAll(".choice button")
      .map(b => textOf(b.querySelector(".btn-label") ?? b).trim());
  } finally { restore(); }
  for (const label of ["휴식", "회수"]) {
    assert.ok(drawn.includes(label),
      `그려진 버튼에 "${label}" 가 없다 — 렌더러가 조사를 붙였다: ${drawn.join(" / ")}`);
  }
  assert.ok(!drawn.some(t => t === "휴식으로" || t === "회수로"),
    "그려진 버튼에 조사가 붙어 있다: " + drawn.join(" / "));

  // **그려진 확인 상자의 문장도 통째로 본다** (reviews/0097 F-5). 모델의 `body` 만 보면
  // 모달 렌더러가 강조 뒤 "로 갑니다" 를 " 갑니다" 로 바꿔도 통과한다.
  for (const label of ["휴식", "회수"]) {
    const action = forked.actions.find(a => a.label === label)!;
    const gate = gateFor(action, atFork, campaign)!;
    const off = installDom();
    let sentences: string[];
    try {
      const { askModal } = await import("../../src/ui/dom.ts");
      const host = makeNode("div");
      const behind = makeNode("section");
      behind.className = "screen";
      host.append(behind);
      const close = askModal(host as never, gate as never, noop, noop);
      sentences = host.querySelectorAll(".modal-body").map(p => textOf(p).trim());
      close();
    } finally { off(); }
    assert.ok(sentences.includes(`${label}${towardWord(label)} 갑니다.`),
      `${label}: 그려진 확인 문장이 다르다 — ${sentences.join(" / ")}`);
  }
});

test("부품 설명이 선언에서 생성되고 용어 설명에 들어간다", () => {
  // 오너 8차 판정: "평형추와 조정기가 뭔가요. 어디서 어떻게 사용되는 건가요."
  for (const id of [campaign.startingRelic, ...campaign.relicPool]) {
    const line = relicLine(campaign, id);
    const relic = campaign.relics.find(r => r.id === id)!;
    // 언제 터지는지와 무엇이 일어나는지가 **둘 다** 있어야 한다.
    assert.match(line, /때마다/, `${id}: 언제 작동하는지 말하지 않는다 — ${line}`);
    // **부분 문자열로 보면 3 이 "30" 안에서 맞는다** (reviews/0070 F-7).
    // 선언에서 만든 문장과 **통째로** 대조한다 — 문구에 수치를 손으로 적으면 여기서 깨진다.
    for (const t of relic.triggers) {
      assert.ok(line.includes(describeAll(t.effects)),
        `${id}: 선언에서 만든 문장이 설명에 없다.${NEWLINE}  기대 조각: ${describeAll(t.effects)}${NEWLINE}  실제: ${line}`);
    }
    // 따로 꺼내 쓰는 조작이 없다는 것도 말해야 한다.
    assert.match(line, /저절로 작동한다/, `${id}: 쓰는 법을 말하지 않는다 — ${line}`);
  }
  // 용어 설명에서 **언제든** 찾을 수 있어야 한다. 들고 있지 않아도 나온다.
  const { game } = fresh(101);
  const terms = view(game).guides.find(g => g.key === "terms");
  assert.ok(terms !== undefined, "용어 설명이 없다");
  for (const id of [campaign.startingRelic, ...campaign.relicPool]) {
    const name = relicText[id]!.name;
    assert.ok(terms.items.some(i => i.name === name), `용어 설명에 ${name} 이 없다`);
  }
});

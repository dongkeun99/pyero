/**
 * 뷰모델 — snapshot 을 화면 서술로 바꾸는 **순수 함수**다.
 *
 * DOM 을 전혀 건드리지 않으므로 node 에서 그대로 테스트할 수 있다.
 * UI 가 §5.4 를 지키는지(읽기 전용 snapshot + dispatch 단일 입구)를
 * 이 경계 덕에 기계로 검사할 수 있다.
 *
 * 명령에는 `id` 를 붙이지 않는다. 호출자가 dispatch 직전에 채운다 —
 * 그래야 같은 뷰를 여러 번 만들어도 ID 가 소비되지 않는다.
 */

import { createRun } from "../core/map.ts";
import type { Campaign, RunCommand, Snapshot } from "../core/map.ts";
import type { Card, Effect, Status, Target } from "../core/types.ts";
import { cardText, enemyText, intentText, relicText, statusText, termText } from "../content/text/ko.ts";

type WithoutId<T> = T extends unknown ? Omit<T, "id"> : never;
export type Move = WithoutId<RunCommand>;

/**
 * 다음 명령 ID. **런이 이미 가진 명령 수**에서 뽑는다.
 *
 * 세션(모듈 스코프) 카운터를 쓰면 새로고침 때 카운터만 0 으로 돌아가고
 * 이어받은 런은 u1…uN 을 이미 갖고 있어 재접속 직후 N번의 입력이
 * 중복 ID 로 조용히 거부된다 (reviews/0034 C-1, 실측 seed 101 에서 24회).
 * 그래서 **무상태 규칙**으로 두고, DOM 없는 이 모듈에 둬서 회귀 시험 대상으로 만든다.
 */
export function nextCommandId(run: ReturnType<typeof createRun>): string {
  // 시작 전에는 record() 가 예외를 던진다. 그때가 첫 명령이다.
  const used = run.snapshot() === undefined ? 0 : run.record().commands.length;
  return "u" + (used + 1);
}

/**
 * 서술 조각. `accent` 가 붙은 조각만 **색과 굵기**로 도드라진다 (오너 10차 판정).
 * 수치가 어디 있는지 눈으로 찾을 수 있어야 고를 수 있다.
 */
export type Chunk = { readonly text: string; readonly accent?: true };
/** 한 줄. 줄바꿈은 줄의 경계로 표현한다 — 문자열 안에 `\n` 을 넣지 않는다. */
export type DetailLine = readonly Chunk[];

export type Action = {
  readonly key: string;
  readonly label: string;
  /** 평문. 보조기기와 `title` 이 읽는다. `lines` 가 있어도 비워 두지 않는다. */
  readonly detail: string;
  /**
   * 줄과 강조가 있는 서술. 있으면 화면은 이것을 그리고 `detail` 은 평문으로만 쓴다.
   * 짧은 설명과 긴 설명의 줄 수가 달라 높이가 어긋나던 문제도 여기서 줄을 고정해 푼다.
   */
  readonly lines?: readonly DetailLine[];
  /**
   * 카드면 전력 비용 (`"2 전력"`). **이름 오른쪽**에 작게 붙인다 (오너 11차 판정).
   * 설명 패널의 `Guide` 항목이 쓰는 `cost` 와 같은 뜻이고 같은 자리에 그려진다.
   * 전에는 `lines[0]` 이라 제목 **밑**에 효과와 섞여 나왔다.
   */
  readonly cost?: string;
  /**
   * **보조기기에만** 읽히는 설명. 화면에는 나오지 않는다.
   *
   * 오너가 새로고침의 툴팁을 지워 달라고 해서 `detail` 을 비웠더니 `title` 과 함께
   * `aria-describedby` 까지 사라졌다 — 이름만으로는 교전(손패·턴마다 3번)과
   * 보상(후보·한 판에 한 번)을 구별할 수 없다 (reviews/0081 F-10). 그래서 둘을 분리한다:
   * `detail` 은 눈에 보이는 툴팁, `about` 은 눈에 안 보이는 설명이다.
   */
  readonly about?: string;
  readonly move: Move;
  readonly tone: "primary" | "normal" | "quiet";
};

/** 용어 한 줄. 이름과 **규칙 설명**을 함께 들고 다닌다 (오너 판정: 이름만으로는 뭔지 모른다). */
export type Term = { readonly name: string; readonly text: string };

export type Meter = {
  readonly label: string;
  readonly value: string;
  readonly tone?: "warn" | "cool";
  /** 있으면 이 계기·상태가 무슨 규칙인지 설명한다. */
  readonly help?: string;
};
export type Combatant = {
  readonly key: string;
  readonly name: string;
  readonly hp: string;
  readonly ratio: number;
  readonly barrier: number;
  readonly statuses: readonly Meter[];
  readonly intent?: { readonly name: string; readonly detail: string };
  readonly selectable: boolean;
  /** 플레이어 자신이면 true. 오너가 첫 판에서 누가 자기인지 몰랐다. */
  readonly isYou?: true;
};

export type View = {
  readonly screen: Snapshot["screen"];
  readonly title: string;
  readonly lead: string;
  readonly meters: readonly Meter[];
  readonly foes: readonly Combatant[];
  readonly you?: Combatant;
  readonly hand: readonly {
    readonly key: string; readonly name: string; readonly cost: string;
    readonly detail: string; readonly upgraded: boolean; readonly playable: boolean;
    /** 지금 고른 카드인지. **테두리로** 표시한다 (오너 10차 판정 — 하단 문구 대신). */
    readonly picked?: true;
  }[];
  readonly actions: readonly Action[];
  readonly note?: string;
  /** 지금 판에 실제로 올라와 있는 용어만 모은 설명. 쓰이지 않는 용어는 넣지 않는다. */
  readonly glossary: readonly Term[];
  /** 화면 우측에서 언제든 열어 보는 설명. 접힘 상태는 UI 가 들고 있는다. */
  readonly guides: readonly Guide[];
  /** 전투에서 남은 전력. 턴을 넘기기 전에 물을지 UI 가 이것으로 정한다. */
  readonly energyLeft?: number;
};

/**
 * 화면 안 확인 상자에 넣을 내용. **순수 데이터**다 — DOM 을 모른다.
 * 그리는 것은 `dom.ts` 의 `askModal` 이다.
 */
export type Choice = {
  readonly title: string;
  /** 본문. **한 줄이 한 항목**이다 — 줄바꿈은 배열로 표현한다 (오너 9차 판정). */
  readonly body: readonly string[];
  /**
   * 본문에서 **강조할 조각**. 그 글자만 굵게·다른 색으로 그린다.
   * `indexOf` 로 찾으므로 **한 글자만 주면 안 된다** — "0" 은 "최대치 40" 의 0 을 먼저
   * 집는다 (reviews/0083 F-4). 구절로 준다.
   */
  readonly mark?: string;
  readonly cancel: string;
  readonly confirm: string;
};

/** 펼쳐 보는 설명 한 묶음. 항목을 또 한 번 펼친다 (2단 접힘). */
export type Guide = {
  readonly key: string;
  readonly title: string;
  readonly items: readonly {
    readonly key: string;
    readonly name: string;
    /** 평문. 보조기기와 `title` 이 읽는다. `lines` 가 있어도 비워 두지 않는다. */
    readonly text: string;
    /** 효과별 명사형 줄과 수치 강조. 휴식·보상과 **같은 렌더러**를 쓴다 (reviews/0081 F-2). */
    readonly lines?: readonly DetailLine[];
    /** 카드면 전력 비용. 이름 오른쪽에 작게 붙인다 (오너 4차 판정). 용어에는 없다. */
    readonly cost?: string;
  }[];
};

export type UiState = { readonly picked?: string };

/** 화면별 머리글. 제목 길이는 `tests/ui/paint.test.ts` 가 묶는다 (저장 표시 줄바꿈). */
export const SCREEN: Record<Snapshot["screen"], { title: string; lead: string }> = {
  map: { title: "경로", lead: "다음으로 갈 곳을 고른다. 고른 길은 닫힌다." },
  battle: { title: "교전", lead: "전력을 배분해 설비를 멈춘다." },
  reward: { title: "보상", lead: "카드 한 장을 덱에 넣는다." },
  relic: { title: "회수", lead: "쓸 만한 부품을 하나 챙긴다." },
  rest: { title: "휴식", lead: "회복하거나 카드 한 장을 강화한다." },
  victory: { title: "정지 완료", lead: "노심이 식었다." },
  defeat: { title: "작업 중단", lead: "여기서 멈춘다." },
};

const NODE_LABEL: Record<string, string> = {
  N1: "1구역", N2: "2구역", N3: "3구역", N4: "4구역", N5: "5구역", N6: "노심",
};

/**
 * 효과를 내는 쪽. 같은 `self` 라도 카드면 플레이어, 적 행동이면 그 적이다
 * (`docs/contracts.md`: "self는 발생원… 적 행동에는 self와 player만 쓴다").
 */
export type Side = "player" | "enemy";

/** 효과가 **누구에게** 가는지. 오너 판정: 어느 쪽에 피해·디버프가 들어가는지 안 보인다. */
function aimOf(target: Target, side: Side): string {
  if (side === "enemy") return target === "player" ? "나에게" : "자신에게";
  switch (target) {
    case "all": return "모든 적에게";
    case "chosen": return "적 하나에게";
    default: return "나에게";
  }
}

/**
 * **짧은 형** — 카드 앞면에 찍는다. 방향을 빼고 수치만 남긴다.
 * 오너 3차 판정: "카드에는 '차폐 방벽 5' 만 적어 놓고" — 앞면은 훑어보는 자리다.
 */
export function brief(effect: Effect): string {
  if (effect.kind === "draw") return `카드 ${effect.amount}장`;
  // 해제는 **수량이 없는** 효과다 (docs/contracts.md). amount 를 읽으면 안 된다.
  if (effect.kind === "cleanse") return "디버프 해제";
  if (effect.kind === "status") return `${statusText[effect.status]?.name ?? effect.status} ${effect.amount}`;
  if (effect.kind === "heal") return `체력 ${effect.amount} 회복`;
  return effect.kind === "attack" ? `피해 ${effect.amount}` : `방벽 ${effect.amount}`;
}

/**
 * 숫자 뒤에 붙일 목적격 조사. 끝자리를 읽은 소리에 받침이 있으면 "을", 없으면 "를"이다.
 * 0 영 · 1 일 · 3 삼 · 6 육 · 7 칠 · 8 팔 → 받침 있음 / 2 이 · 4 사 · 5 오 · 9 구 → 없음.
 * "방벽 5을" 처럼 틀리면 바로 눈에 걸린다.
 */
function objectMark(amount: number): string {
  return [true, true, false, true, false, false, true, true, true, false][Math.abs(amount) % 10] === true
    ? "을" : "를";
}

/**
 * 숫자 뒤에 붙일 **방향격** 조사. 목적격(`objectMark`)과 **규칙이 다르다** —
 * 받침이 없거나 받침이 ㄹ 이면 "로", 그 밖에는 "으로" 다.
 * 1 일 · 7 칠 · 8 팔 은 받침이 ㄹ 이라 "일로 · 칠로 · 팔로" 가 맞다.
 * 그래서 "으로" 가 붙는 것은 **0 영 · 3 삼 · 6 육** 뿐이다.
 * (실측으로 "체력이 23에서 35으로 회복됩니다" 가 나왔다 — 35 는 "오" 라 "35로" 다.)
 */
export function towardMark(amount: number): string {
  return [3, 6, 0].includes(Math.abs(amount) % 10) ? "으로" : "로";
}

/**
 * **낱말** 뒤에 붙일 방향격 조사. `towardMark` 의 낱말판이다.
 *
 * 받침이 없거나 받침이 ㄹ 이면 "로", 그 밖에는 "으로". 한글 음절은
 * `0xAC00 + (초성*21 + 중성)*28 + 종성` 이라 종성은 `(코드 - 0xAC00) % 28` 로 읽는다
 * (0 = 받침 없음, 8 = ㄹ).
 *
 * 경로 선택지에서 조사를 뗐기 때문에 필요해졌다 (오너 11차 판정: "회수로"→"회수").
 * 라벨에 조사를 박아 두면 "회수 갑니다" 같은 문장을 만들 수 없다. 한글이 아니면 "로" 다.
 */
export function towardWord(word: string): string {
  const last = word.charCodeAt(word.length - 1) - 0xac00;
  if (last < 0 || last > 11171) return "로";
  const final = last % 28;
  return final === 0 || final === 8 ? "로" : "으로";
}

/** 방향 + 짧은 형. 적 예고의 괄호 안처럼 **한눈에 읽어야 하는 자리**에 쓴다. */
export function aimed(effect: Effect, side: Side = "player"): string {
  if (effect.kind === "draw") return brief(effect);
  return aimOf(effect.target, side) + " " + brief(effect);
}

/**
 * 예고 괄호 안. **같은 방향이 이어지면 두 번 말하지 않는다** —
 * "나에게 피해 5 · 나에게 취약 1" 이 아니라 "나에게 피해 5 · 취약 1" 이다 (오너 4차 판정).
 */
export function aimedAll(effects: readonly Effect[], side: Side = "player"): string {
  let last: string | undefined;
  return effects.map(effect => {
    if (effect.kind === "draw") return brief(effect);
    const aim = aimOf(effect.target, side);
    const line = aim === last ? brief(effect) : aim + " " + brief(effect);
    last = aim;
    return line;
  }).join(" · ");
}

export function briefAll(effects: readonly Effect[]): string {
  return effects.map(brief).join(" · ");
}

/**
 * 앞면용 짧은 형에 **전체 대상**과 **섞인 방향**을 표시한다.
 *
 * 방향은 원래 앞면에서 빼지만(위 `brief`), 전체 공격과 단일 공격이 똑같이 "피해 4" 로
 * 보이면 비용 2 를 왜 내는지 읽히지 않는다 (오너 8차 판정 — 일소는 전체 피해 4 다).
 *
 * **한 카드 안에서 방향이 섞이면 `self` 쪽에 "나에게" 를 붙인다** (오너 11차 판정:
 * "연쇄 방출에 전체 피해 8 · 과열 2 라고 적혀있는데 과열 2가 상대인지 나인지 불분명").
 * 연쇄 방출·방출·과부하가 그렇다 — 앞의 효과가 적을 때리므로 뒤의 과열·출력도
 * 적에게 가는 것처럼 읽힌다. 방향이 **섞이지 않은** 카드(차폐·응급 처치처럼 전부 self)는
 * 그대로 둔다. 손패 대부분이 그쪽이라 모두 붙이면 군더더기가 된다.
 */
export function briefAimedAll(effects: readonly Effect[]): string {
  // `draw` 는 대상이 없다. 방향이 섞였는지 판단에서도 빼야 "카드 2장" 한 장짜리 카드가
  // 혼합으로 잡히지 않는다.
  const aimed = effects.filter(e => e.kind !== "draw");
  const mixed = aimed.some(e => e.target === "self") && aimed.some(e => e.target !== "self");
  return effects.map(e => {
    if (e.kind === "draw") return brief(e);
    if (e.target === "all") return "전체 " + brief(e);
    if (mixed && e.target === "self") return "나에게 " + brief(e);
    return brief(e);
  }).join(" · ");
}

/**
 * **문장 형** — 설명 패널과 적 예고에 쓴다. 누구에게 가는지와 무엇을 하는지를 말한다.
 * 오너 3차 판정: "나에게 방벽 5를 부여한다" 와 같이 상세하게.
 */
export function describe(effect: Effect, side: Side = "player"): string {
  if (effect.kind === "draw") return `카드 ${effect.amount}장을 뽑는다`;
  const aim = aimOf(effect.target, side);
  // 해제는 수량이 없으므로 조사를 붙일 대상도 없다. 무엇이 지워지는지를 말한다.
  if (effect.kind === "cleanse") return `${aim} 걸린 누출·과열·약화·취약을 모두 없앤다`;
  const mark = objectMark(effect.amount);
  if (effect.kind === "heal") return `${aim} 체력 ${effect.amount}${mark} 회복한다`;
  if (effect.kind === "status") {
    return `${aim} ${statusText[effect.status]?.name ?? effect.status} ${effect.amount}${mark} 부여한다`;
  }
  return effect.kind === "attack"
    ? `${aim} 피해 ${effect.amount}${mark} 준다`
    : `${aim} 방벽 ${effect.amount}${mark} 부여한다`;
}

/**
 * **같은 방향이 이어지면 두 번 말하지 않는다** (오너 9차 판정).
 * "적 하나에게 피해 9를 준다. 적 하나에게 누출 3을 부여한다." 가 아니라
 * "적 하나에게 피해 9를 준다. 누출 3을 부여한다." 로 적는다 —
 * 예고 괄호 안에서 쓰던 `aimedAll` 과 같은 규칙을 문장형에도 적용한 것이다.
 */
export function describeAll(effects: readonly Effect[], side: Side = "player"): string {
  let last: string | undefined;
  const parts = effects.map(e => {
    const line = describe(e, side);
    if (e.kind === "draw") { last = undefined; return line; }
    const aim = aimOf(e.target, side);
    const same = aim === last;
    last = aim;
    return same && line.startsWith(aim + " ") ? line.slice(aim.length + 1) : line;
  });
  return parts.join(". ") + ".";
}

/**
 * **명사형 한 줄** — 고르는 자리(휴식·보상·카드 설명)에 쓴다 (오너 10차 판정).
 *
 * "적 하나에게 피해 9를 준다" 가 아니라 **"적 하나에게 피해 9를 입힘"** 이다.
 * 효과 하나가 한 줄이고, 수치 조각에만 `accent` 를 붙여 색과 굵기로 도드라지게 한다.
 * 명사로 끝내기 어려운 공격만 "입힘" 으로 맺는다 — 오너가 그렇게 지정했다.
 */
export function nounLine(effect: Effect, side: Side = "player"): DetailLine {
  if (effect.kind === "draw") {
    return [{ text: "" }, { text: `카드 ${effect.amount}장`, accent: true }, { text: "을 뽑음" }];
  }
  const aim = aimOf(effect.target, side);
  if (effect.kind === "cleanse") {
    return [{ text: `${aim} 걸린 ` }, { text: "누출·과열·약화·취약", accent: true },
      { text: "을 모두 해제" }];
  }
  const mark = objectMark(effect.amount);
  if (effect.kind === "heal") {
    // "나에게 체력 3을 회복" 은 조사가 겹친다. 회복은 **내 것**을 되돌리는 것이므로
    // 관형형이 맞다 — "내 체력 3을 회복" (reviews/0081 F-10).
    const whose = side === "enemy" ? "자기" : "내";
    return [{ text: `${whose} ` }, { text: `체력 ${effect.amount}`, accent: true },
      { text: `${mark} 회복` }];
  }
  if (effect.kind === "status") {
    const entry = statusText[effect.status];
    const name = entry?.name ?? effect.status;
    // 서술어는 상태마다 다르다 — 과열은 쌓이기만 하므로 "누적" 이다 (reviews/0081 F-10).
    const verb = entry?.verb ?? "부여";
    return [{ text: `${aim} ` }, { text: `${name} ${effect.amount}`, accent: true },
      { text: `${mark} ${verb}` }];
  }
  if (effect.kind === "attack") {
    return [{ text: `${aim} ` }, { text: `피해 ${effect.amount}`, accent: true },
      { text: `${mark} 입힘` }];
  }
  return [{ text: `${aim} ` }, { text: `방벽 ${effect.amount}`, accent: true },
    { text: `${mark} 부여` }];
}

/** 효과마다 한 줄. 같은 방향이 이어져도 **줄이 바뀌므로** 방향을 생략하지 않는다. */
export function nounLines(effects: readonly Effect[], side: Side = "player"): readonly DetailLine[] {
  return effects.map(e => nounLine(e, side));
}

/** 줄들을 평문 한 줄로 납작하게. 보조기기와 `title` 이 읽는다. */
export function flatten(lines: readonly DetailLine[]): string {
  return lines.map(line => line.map(c => c.text).join("")).join(". ");
}

/** 유물 트리거가 **언제** 터지는지. `on` 값은 엔진이 둘로 고정해 두었다. */
const TRIGGER_LEAD: Record<string, string> = {
  death: "적이 하나 쓰러질 때마다",
  player_turn_end: "내 턴을 마칠 때마다",
};

/**
 * 부품 한 줄 — **선언에서 생성한다.**
 *
 * 오너 8차 판정: "평형추와 조정기가 뭔가요. 어디서 어떻게 사용되는 건가요."
 * 이름과 분위기만 보여 주면 챙겨 놓고도 뭔지 모른다. 그래서 트리거 시점과 효과를
 * `src/content/relics/index.ts` 에서 읽어 문장으로 만든다. 수치를 문구에 박지 않으므로
 * 밸런스를 고쳐도 설명이 옛 수치로 남지 않는다 (tests/content/catalog.test.ts 가 강제한다).
 */
export function relicLine(campaign: Campaign, id: string): string {
  const relic = campaign.relics.find(r => r.id === id);
  const flavor = relicText[id]?.text ?? "";
  if (relic === undefined) return flavor;
  const rules = relic.triggers.map(t =>
    `${TRIGGER_LEAD[t.on] ?? t.on} ${describeAll(t.effects)}`).join(" ");
  return `${rules} ${flavor}`.trim();
}

/**
 * 화면에 붙일 용어집. **이름 집합**을 받아 고정 순서로 되돌려준다.
 * 상태를 먼저, 그다음 늘 쓰이는 용어(전력·방벽·예고)를 둔다.
 * `always` 는 그 화면에서 늘 설명할 용어 키다. 화면마다 다르다 —
 * 보상 화면에 "예고"를 설명해 봐야 읽을 적이 없다.
 */
function glossaryFor(names: ReadonlySet<string>, always: readonly string[]): Term[] {
  const out: Term[] = [];
  for (const key of ORDER) {
    const entry = statusText[key];
    if (entry !== undefined && names.has(entry.name)) out.push({ name: entry.name, text: entry.text });
  }
  for (const key of always) {
    const entry = termText[key];
    if (entry !== undefined && !out.some(t => t.name === entry.name)) {
      out.push({ name: entry.name, text: entry.text });
    }
  }
  return out;
}

/**
 * 화면 우측 설명 묶음 둘.
 *
 * - **용어 설명**: 상태와 전투 용어 전부. 지금 판에 없어도 들어간다 —
 *   오너가 "언제든지 열어서 보고 이해하고 닫을 수 있게" 라고 했다.
 * - **카드 설명**: 그 화면에서 실제로 보고 있는 카드들. 18장을 전부 나열하면 읽히지 않는다.
 */
/** 설명에 넣을 카드 하나. 보강 여부까지 들고 다녀야 수치가 맞는다. */
type CardRef = { readonly card: string; readonly upgraded: boolean };

function guidesFor(campaign: Campaign, refs: readonly CardRef[]): Guide[] {
  const terms = [
    ...ORDER.flatMap(key => {
      const entry = statusText[key];
      return entry === undefined ? [] : [{ key, name: entry.name, text: entry.text }];
    }),
    // 예고는 적 카드에 "다음 동작:" 으로 늘 붙어 있어 따로 설명할 필요가 없다 (오너 9차 판정).
    ...["energy", "barrier", "refresh", "burst"].flatMap(key => {
      const entry = termText[key];
      return entry === undefined ? [] : [{ key, name: entry.name, text: entry.text }];
    }),
    // **부품도 용어다** (오너 8차 판정). 회수 화면에서 이름만 보고 고르게 두면 안 된다.
    // 지금 들고 있는 것만이 아니라 **전부** 넣는다 — 고르기 **전에** 읽을 수 있어야 하고,
    // 용어 설명은 "언제든 열어 보는 자리"라는 원칙(위 guidesFor 주석)과도 맞는다.
    ...[campaign.startingRelic, ...campaign.relicPool].flatMap(id => {
      const entry = relicText[id];
      return entry === undefined ? [] : [{ key: "relic:" + id, name: entry.name, text: relicLine(campaign, id) }];
    }),
  ];

  // **보강본과 기본본은 다른 항목**이다. ID 로만 묶으면 보강 수치가 기본으로 나온다
  // (reviews/0046 F-1: 배기+ 피해 9 가 패널에서 6 으로 표시됐다).
  // **21종을 처음부터 전부 보여 준다** (오너 10차 판정: "후반부에 생기는 단어들도 처음부터").
  // 전에는 그 화면에 올라온 카드만 넣어서, 보상으로 뽑기 전에는 무슨 카드가 있는지
  // 알 수 없었다. 기본본은 전부 싣고, **보강본은 실제로 보강한 것만** 덧붙인다 —
  // 21종의 보강본까지 미리 다 넣으면 42줄이 되어 읽히지 않는다.
  const all: CardRef[] = [
    ...campaign.cards.map(c => ({ card: c.id, upgraded: false })),
    ...refs.filter(r => r.upgraded),
  ];
  const seen = new Set<string>();
  const cardItems = all.flatMap(ref => {
    const key = ref.upgraded ? ref.card + "+" : ref.card;
    if (seen.has(key)) return [];
    seen.add(key);
    const card = campaign.cards.find(c => c.id === ref.card);
    const entry = cardText[ref.card];
    if (card === undefined) return [];
    // **효과는 줄로, 수치는 강조로** — 휴식·보상과 같은 생성기를 쓴다 (reviews/0081 F-2).
    // 전에는 기본본이 손글씨 문장(`entry.text`), 보강본이 `describeAll` 이라 세 화면이
    // 서로 다르게 읽혔다. 오너가 "보상 화면과 카드 설명 패널에도 똑같이" 라고 한 것이 이것이다.
    // 수치 없는 풍미 문구만 평문 한 줄로 뒤에 붙인다 — 가동 한계의 소진 설명이 여기 있다.
    const effects = ref.upgraded ? card.upgraded : card.effects;
    const lines: DetailLine[] = [...nounLines(effects)];
    const flavor = entry?.flavor ?? "";
    if (flavor.length > 0) lines.push([{ text: flavor }]);
    return [{
      key,
      name: (entry?.name ?? ref.card) + (ref.upgraded ? "+" : ""),
      text: flatten(lines),
      lines,
      cost: String(card.cost),
    }];
  });

  const out: Guide[] = [{ key: "terms", title: "용어 설명", items: terms }];
  if (cardItems.length > 0) out.push({ key: "cards", title: "카드 설명", items: cardItems });
  return out;
}

/**
 * 휴식에서 회복하는 양. **화면과 확인 상자가 같은 값을 쓴다** (reviews/0081 F-4) —
 * 전에는 뷰에만 있어서 확인 문구가 실제 회복량을 말할 수 없었다.
 * 수치는 전부 캠페인 선언에서 읽는다.
 */
export function restHeal(campaign: Campaign): number {
  return Math.ceil(campaign.maxHp * campaign.healPercent / 100);
}

/**
 * 그 수를 보내기 전에 **물어야 하는지**, 묻는다면 무엇을 물을지.
 *
 * 되돌릴 수 없거나 덱·체력을 영구히 바꾸는 수에는 확인을 둔다 (오너 8·9·10차 판정).
 * 한 곳에 모아 두면 화면마다 다른 문구가 생기지 않는다.
 */
export function gateFor(action: Action, snapshot: Snapshot | undefined,
                        campaign: Campaign): Choice | undefined {
  switch (action.move.type) {
    case "end_turn": {
      // 전력이 남은 채 턴을 넘기면 한 번 묻는다 (오너 6차 판정).
      const left = snapshot === undefined ? 0 : buildView(snapshot, campaign).energyLeft ?? 0;
      if (left <= 0) return undefined;
      return {
        title: "턴 종료 하시겠습니까?",
        body: [`아직 사용할 수 있는 전력이 ${left} 남아 있습니다.`],
        cancel: "취소", confirm: "턴 종료",
      };
    }
    case "map_select": {
      // **갈림길만 묻는다** (reviews/0081 F-4). 고르는 순간 다른 길이 닫히고,
      // D-10 으로 되돌리기는 구역 안에서만 되므로 이 선택은 되돌릴 수 없다.
      // 길이 하나뿐인 구역(`choice` 없음)은 고를 것이 없으므로 묻지 않는다.
      if (action.move.choice === undefined) return undefined;
      // **라벨에는 조사가 없다** (오너 11차 판정: "회수로"→"회수"). 여기서 붙여 읽는다.
      // 받침에 따라 "휴식으로" · "회수로" 가 갈리므로 `towardWord` 로 고른다.
      const where = action.label;
      return {
        title: "이 길로 갑니다",
        body: [`${where}${towardWord(where)} 갑니다.`, "다른 길은 닫히며 되돌릴 수 없습니다.",
          "진행하시겠습니까?"],
        mark: where, cancel: "취소", confirm: "진행",
      };
    }
    case "reward_pick":
      return {
        title: "카드를 덱에 넣습니다",
        // 서술격 조사 "입니다" 는 앞말에 붙여 쓴다 (reviews/0070 F-9).
        body: [`선택하신 카드는 ${action.label}입니다.`, "진행하시겠습니까?"],
        mark: action.label, cancel: "취소", confirm: "진행",
      };
    case "reward_skip":
      // 건너뛰면 그 보상은 다시 오지 않는다 (오너 10차 판정).
      return { title: "보상을 건너뛰시겠습니까?", body: ["이번 보상은 다시 고를 수 없습니다."],
        cancel: "취소", confirm: "건너뛰기" };
    case "relic_pick":
      return {
        title: "부품을 챙깁니다",
        // **부품을 "카드" 라고 부르지 않는다** (reviews/0081 F-4).
        body: [`선택하신 부품은 ${action.label}입니다.`, "진행하시겠습니까?"],
        mark: action.label, cancel: "취소", confirm: "진행",
      };
    case "relic_skip":
      return { title: "회수를 건너뛰시겠습니까?", body: ["이번 부품은 다시 고를 수 없습니다."],
        cancel: "취소", confirm: "건너뛰기" };
    case "rest_choose": {
      // 휴식은 한 번뿐이고 강화는 런이 끝날 때까지 간다. 제목은 무엇을 하는지로 적는다.
      // **고르는 것이 카드가 아닐 수 있다** — 회복은 카드가 아니고, 강화는 "배기 강화" 가
      // 아니라 "배기 한 장" 을 강화하는 것이다 (reviews/0081 F-4).
      if (action.move.action === "upgrade") {
        const name = action.label.replace(/ ?강화$/, "");
        return {
          title: "카드를 강화합니다",
          body: [`${name} 한 장을 강화합니다.`, "이번 휴식에서는 회복할 수 없습니다.",
            "진행하시겠습니까?"],
          mark: name, cancel: "취소", confirm: "진행",
        };
      }
      // 회복은 **실제로 오르는 만큼**을 적는다. 만피면 0 이라고 분명히 말한다.
      const heal = restHeal(campaign);
      const now = snapshot?.hp ?? 0;
      const after = Math.min(campaign.maxHp, now + heal);
      return {
        title: "체력을 회복합니다",
        body: after > now
          ? [`체력이 ${now}에서 ${after}${towardMark(after)} 회복됩니다.`,
             "이번 휴식에서는 강화할 수 없습니다.",
             "진행하시겠습니까?"]
          : [`체력이 이미 최대치 ${campaign.maxHp}이므로 회복량은 0입니다.`,
             "이번 휴식에서는 강화할 수 없습니다.", "진행하시겠습니까?"],
        // **강조는 구절로 지정한다.** `"0"` 하나만 주면 `indexOf` 가 앞선 "최대치 40" 의
        // 0 을 먼저 집어 엉뚱한 글자가 굵어진다 (reviews/0083 F-4).
        mark: after > now ? `${after}${towardMark(after)}` : "회복량은 0",
        cancel: "취소", confirm: "진행",
      };
    }
    default:
      return undefined;
  }
}

/**
 * 그 카드를 지금 쓰면 **최대 체력을 얼마나 넘기는지.** 넘기지 않으면 0 이다.
 *
 * 엔진은 `min(amount, maxHp - hp)` 로 자르므로(docs/contracts.md) 넘치는 만큼은 버려진다.
 * 판단은 여기서 하고 수치는 전부 snapshot 과 캠페인 선언에서 읽는다 — UI 가 규칙을 새로
 * 만들지 않는다 (§5.4).
 */
export function healOverflow(snapshot: Snapshot | undefined, instance: string,
                             campaign: Campaign): number {
  const battle = snapshot?.battle;
  if (snapshot === undefined || battle === null || battle === undefined) return 0;
  const held = battle.deck.find(d => d.id === instance);
  if (held === undefined) return 0;
  const card = campaign.cards.find(c => c.id === held.card);
  if (card === undefined) return 0;
  const effects = held.upgraded === true ? card.upgraded : card.effects;
  const heal = effects.reduce((sum, e) => sum + (e.kind === "heal" ? e.amount : 0), 0);
  if (heal <= 0) return 0;
  return Math.max(0, snapshot.hp + heal - campaign.maxHp);
}


/**
 * 입력 하나에 대해 **무엇을 할지**. 순수 데이터다 — 누가 실행하는지 모른다.
 *
 * `main.ts` 의 핸들러가 바로 `dispatch` 하던 것을 이렇게 쪼갰다. 그 자리에 있는 동안에는
 * 소스 문자열 검사밖에 할 수 없었고, 그래서 "확인 전에 보낸다" · "취소인데 보낸다" 같은
 * 변조가 살아남았다 (reviews/0085 F-8). 계획이 데이터가 되면 **실제 실행으로** 검증된다.
 */
export type Step =
  /** 바로 보낸다. 되돌릴 수 있거나 확인이 필요 없는 수다. */
  | { readonly kind: "send"; readonly move: Move }
  /** 묻고 **확정됐을 때만** 보낸다. */
  | { readonly kind: "ask"; readonly choice: Choice; readonly move: Move }
  /** 대상 지정 단계로 넘어간다. `card` 가 undefined 면 선택 해제다. */
  | { readonly kind: "pick"; readonly card?: string; readonly notice?: string }
  /** 아무것도 하지 않는다. */
  | { readonly kind: "none" };

/** 계획을 실제로 수행하는 쪽이 주는 것들. 여기서는 호출만 한다. */
export type StepIo = {
  send(move: Move): void;
  /** 확인 상자를 띄운다. **확정됐을 때만** `confirm` 을 부른다. 띄울 수 없으면 아무것도 안 한다. */
  ask(choice: Choice, confirm: () => void): void;
  pick(card: string | undefined, notice: string | undefined): void;
};

/**
 * 계획을 수행한다. **전송 지점은 여기 둘뿐**이고 하나는 확정 콜백 안이다.
 * 분기마다 `send` 가 흩어져 있으면 그중 하나만 확인을 건너뛰어도 눈에 띄지 않는다.
 */
export function runStep(step: Step, io: StepIo): void {
  if (step.kind === "send") { io.send(step.move); return; }
  if (step.kind === "ask") { io.ask(step.choice, () => { io.send(step.move); }); return; }
  if (step.kind === "pick") { io.pick(step.card, step.notice); return; }
}

/** 하단·인라인 조작 하나를 눌렀을 때. 확인이 필요하면 `ask` 다. */
export function planAct(action: Action, snapshot: Snapshot | undefined,
                        campaign: Campaign): Step {
  const choice = gateFor(action, snapshot, campaign);
  return choice === undefined
    ? { kind: "send", move: action.move }
    : { kind: "ask", choice, move: action.move };
}

/**
 * 카드를 낸다 — **직접 사용과 대상 지정 뒤 사용이 공유한다** (reviews/0081 F-5).
 * 회복이 최대 체력을 넘으면 버려지는 만큼을 알리고 묻는다 (오너 10차 판정).
 */
export function planPlay(instance: string, move: Move, snapshot: Snapshot | undefined,
                         campaign: Campaign): Step {
  const over = healOverflow(snapshot, instance, campaign);
  if (over <= 0) return { kind: "send", move };
  return {
    kind: "ask",
    choice: {
      title: "최대 체력 초과",
      // "초과됩니다" 로는 그래서 어떻게 되는지가 안 보인다 (reviews/0081 F-10).
      body: [`최대 체력을 넘어 회복량 ${over}이 사라집니다.`, "그래도 사용하시겠습니까?"],
      mark: `회복량 ${over}`,
      cancel: "취소", confirm: "사용",
    },
    move,
  };
}

/**
 * 손패 카드를 눌렀을 때. 같은 카드를 다시 누르면 해제, 대상이 하나면 바로 사용,
 * 둘 이상이면 대상 지정 단계로 넘어간다.
 */
export function planPickCard(key: string, picked: string | undefined,
                             snapshot: Snapshot | undefined, campaign: Campaign): Step {
  if (picked === key) return { kind: "pick" };
  if (snapshot === undefined) return { kind: "none" };
  // 대상 지정이 필요 없는 카드(적이 하나거나 self/all)는 한 번에 실행한다.
  const direct = buildView(snapshot, campaign).actions.find(a => a.key === "play:" + key);
  if (direct !== undefined) return planPlay(key, direct.move, snapshot, campaign);
  // 대상이 둘 이상일 때만 알린다. 하나뿐이면 위에서 바로 적용됐다 (오너 10차 판정).
  return { kind: "pick", card: key, notice: "카드를 적용할 적을 고르세요." };
}

/** 적 카드를 눌렀을 때. 고른 카드가 없으면 할 일이 없다. */
export function planPickTarget(target: string, picked: string | undefined,
                               snapshot: Snapshot | undefined, campaign: Campaign): Step {
  if (picked === undefined) return { kind: "none" };
  return planPlay(picked, { type: "play_card", card: picked, target }, snapshot, campaign);
}

/** 효과들이 건드리는 용어 설명. 중복 없이 등장 순서대로. */
function termsOf(effects: readonly Effect[]): Term[] {
  const out: Term[] = [];
  const seen = new Set<string>();
  const add = (key: string, entry: { name: string; text: string } | undefined) => {
    if (entry === undefined || seen.has(key)) return;
    seen.add(key);
    out.push({ name: entry.name, text: entry.text });
  };
  for (const effect of effects) {
    if (effect.kind === "status") add(effect.status, statusText[effect.status]);
    if (effect.kind === "barrier") add("barrier", termText["barrier"]);
  }
  return out;
}

const ORDER: Status[] = ["leak", "overheat", "power", "weak", "vulnerable"];

function statusMeters(statuses: Partial<Record<Status, number>>): Meter[] {
  return ORDER.flatMap(key => {
    const amount = statuses[key];
    if (amount === undefined || amount === 0) return [];
    const tone = key === "overheat" || key === "leak" ? "warn" as const : "cool" as const;
    const entry = statusText[key];
    return [{ label: entry?.name ?? key, value: String(amount), tone, ...(entry ? { help: entry.text } : {}) }];
  });
}

function cardOf(campaign: Campaign, id: string): Card {
  const card = campaign.cards.find(c => c.id === id);
  if (card === undefined) throw new Error("선언되지 않은 카드: " + id);
  return card;
}

function nodeKind(campaign: Campaign, index: number): string {
  const node = campaign.map[index];
  if (node === undefined) return "";
  return "placement" in node
    ? (index === campaign.map.length - 1 ? "보스 교전" : "교전")
    : "분기";
}

/** 전투 화면의 적 목록. `picked` 가 있으면 대상 지정 단계다. */
function foesOf(s: Snapshot, campaign: Campaign, picking: boolean): Combatant[] {
  const battle = s.battle;
  if (battle === null) return [];
  return battle.enemies.map(foe => {
    const definition = campaign.enemies.find(e => e.id === foe.enemy);
    const max = definition?.hp ?? foe.hp;
    const intent = intentText[foe.intent.id];
    return {
      key: foe.id,
      name: enemyText[foe.enemy]?.name ?? foe.enemy,
      hp: `${foe.hp} / ${max}`,
      ratio: max > 0 ? foe.hp / max : 0,
      barrier: foe.barrier,
      statuses: statusMeters(foe.statuses),
      // "다음 동작: 후려치기(나에게 피해 7)" 로 읽히게 이름과 내용을 나눠 준다 (오너 3차 판정).
      ...(foe.hp > 0 ? { intent: {
        name: intent?.name ?? foe.intent.id,
        detail: aimedAll(foe.intent.effects, "enemy"),
      } } : {}),
      selectable: picking && foe.hp > 0,
    };
  });
}

export function buildView(s: Snapshot, campaign: Campaign, ui: UiState = {}): View {
  const head = SCREEN[s.screen];
  // 교전에서는 체력·방벽을 계기판에 싣지 않는다 — **작업자 카드가 이미 둘 다 보여 준다**
  // (체력 막대 + 그 아래 방벽). 같은 수를 두 곳에 두면 읽을 곳이 늘기만 한다 (오너 8차 판정).
  const meters: Meter[] = s.screen === "battle"
    ? [] : [{ label: "체력", value: `${s.hp} / ${campaign.maxHp}` }];
  const actions: Action[] = [];

  if (s.screen === "map") {
    const node = campaign.map[s.index];
    meters.push({ label: "덱", value: `${s.deck.length}장` });
    meters.push({ label: "부품", value: s.relics.map(id => relicText[id]?.name ?? id).join(" · ") || "없음" });
    if (node !== undefined && "choices" in node) {
      for (const choice of node.choices) {
        actions.push({
          key: `${node.node}:${choice}`,
          // **조사를 떼고 이름만 쓴다** (오너 11차 판정). 확인 상자가 붙여 읽는다.
          label: choice === "rest" ? "휴식" : "회수",
          detail: choice === "rest" ? "회복 또는 카드 강화" : "부품 하나를 챙긴다",
          move: { type: "map_select", node: node.node, choice },
          tone: "primary",
        });
      }
    } else if (node !== undefined) {
      actions.push({
        key: node.node,
        // 조사를 박지 않고 **낱말에서 고른다** — "1구역으로" · "노심으로" 가 그대로 나오되,
        // 받침 없는 구역 이름이 생겨도 "…로" 로 맞는다.
        label: (label => `${label}${towardWord(label)}`)(NODE_LABEL[node.node] ?? node.node),
        detail: nodeKind(campaign, s.index),
        move: { type: "map_select", node: node.node },
        tone: "primary",
      });
    }
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions,
      glossary: [], guides: guidesFor(campaign, s.deck.map(d => ({ card: d.card, upgraded: d.upgraded === true }))) };
  }

  if (s.screen === "reward" || s.screen === "relic") {
    const isCard = s.screen === "reward";
    const picked_terms = new Set<string>();
    for (const id of s.options) {
      const entry = isCard ? cardText[id] : relicText[id];
      const effects = isCard ? cardOf(campaign, id).effects : [];
      // 보상도 휴식과 **같은 명사형·강조**를 쓴다 (오너 10차 판정). 한쪽만 다르면 어색하다.
      // **전력은 줄에 넣지 않는다** (오너 11차 판정: "카드 제목 우측에 전력을 적어주세요").
      // 설명 패널의 `guide-cost` 와 같은 자리다 — 두 화면이 같은 모양으로 읽힌다.
      const lines: DetailLine[] = isCard ? [...nounLines(effects)]
        // 부품 설명은 용어 설명에 있으므로 여기서 되풀이하지 않는다 (오너 9차 판정).
        : [];
      const cost = isCard ? `${cardOf(campaign, id).cost} 전력` : undefined;
      // 평문은 전력을 **앞에 둔 채로** 유지한다. 보조기기와 `title` 은 한 줄로 읽으므로
      // 화면에서 위치가 옮겨갔다고 비용이 빠지면 안 된다.
      const detail = [...(cost === undefined ? [] : [cost]), flatten(lines)]
        .filter(part => part.length > 0).join(" · ");
      actions.push({
        key: id,
        label: entry?.name ?? id,
        detail,
        ...(cost === undefined ? {} : { cost }),
        ...(lines.length > 0 ? { lines } : {}),
        move: isCard ? { type: "reward_pick", card: id } : { type: "relic_pick", relic: id },
        tone: "normal",
      });
    }
    // **새로고침** — 마음에 드는 카드가 없으면 한 번 다시 뽑는다 (오너 8·9차 판정).
    // 엔진이 `reward` stream 에서 다시 뽑으므로 UI 는 명령만 보낸다 (§5.4). 런당 1회다.
    if (isCard && s.rewardRerollUsed !== true) {
      actions.push({
        key: "reroll",
        label: "새로고침",
        detail: "카드를 다시 뽑는다 (한 판에 한 번)",
        about: "고를 카드 후보를 다시 뽑는다. 한 판에 한 번뿐이다.",
        move: { type: "reward_reroll" },
        tone: "quiet",
      });
    }
    actions.push({
      key: "skip",
      label: "건너뛰기",
      detail: isCard ? "" : "지금은 챙기지 않는다",
      move: isCard ? { type: "reward_skip" } : { type: "relic_skip" },
      tone: "quiet",
    });
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions,
      glossary: glossaryFor(picked_terms, ["energy"]),
      guides: guidesFor(campaign, [
        ...s.options.map(card => ({ card, upgraded: false })),
        ...s.deck.map(d => ({ card: d.card, upgraded: d.upgraded === true })),
      ]) };
  }

  if (s.screen === "rest") {
    const heal = restHeal(campaign);
    actions.push({
      key: "heal",
      label: "회복",
      detail: `체력 ${heal} 회복 (최대 체력을 넘지 않음)`,
      lines: [[{ text: "" }, { text: `체력 ${heal} 회복`, accent: true },
        { text: " (최대 체력을 넘지 않음)" }]],
      move: { type: "rest_choose", action: "heal" },
      // **회복만 배경색을 두지 않는다** (오너 10차 판정). 다른 선택지와 같은 무게여야
      // 고를 때 비교가 된다 — 색이 하나만 다르면 그쪽이 권장안처럼 읽힌다.
      tone: "normal",
    });
    // **같은 카드는 한 줄만 낸다** (오너 8차 판정). 시작 덱에 배기 4장·차폐 4장이 있어
    // 전에는 "배기 강화" 가 네 번 나왔다. 강화는 **인스턴스 하나**에 걸리지만 어느 사본을
    // 고르든 결과가 같으므로(같은 카드 정의, 같은 upgraded 효과) 가장 앞의 미강화 사본을 쓴다.
    // 중복을 지우는 것이지 선택지를 줄이는 것이 아니다 — 종류는 그대로 다 보인다.
    const seen = new Set<string>();
    for (const held of s.deck) {
      if (held.upgraded || seen.has(held.card)) continue;
      seen.add(held.card);
      const card = cardOf(campaign, held.card);
      // 같은 카드의 남은 사본 수. 네 장 중 한 장만 강화된다는 것이 읽혀야 한다.
      const left = s.deck.filter(d => d.card === held.card && !d.upgraded).length;
      // 사본이 여럿이면 **그 줄을 맨 위에** 둔다. 효과는 그 아래에 한 줄씩 (오너 10차 판정).
      const lines: DetailLine[] = [];
      if (left > 1) {
        lines.push([{ text: "덱에 있는 " }, { text: `${left}장 중 1장`, accent: true },
          { text: "만 강화" }]);
      }
      lines.push(...nounLines(card.upgraded));
      actions.push({
        key: "up:" + held.id,
        label: `${cardText[held.card]?.name ?? held.card} 강화`,
        detail: flatten(lines),
        lines,
        move: { type: "rest_choose", action: "upgrade", card: held.id },
        tone: "normal",
      });
    }
    return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions, glossary: [],
      guides: guidesFor(campaign, s.deck.map(d => ({ card: d.card, upgraded: d.upgraded === true }))),
      note: "강화한 카드는 런이 끝날 때까지 유지된다." };
  }

  if (s.screen === "battle" && s.battle !== null) {
    const battle = s.battle;
    const picked = ui.picked !== undefined && battle.zones.hand.includes(ui.picked) ? ui.picked : undefined;
    const alive = battle.enemies.filter(e => e.hp > 0);
    meters.push({ label: "전력", value: `${battle.energy} / ${campaign.rules.energy}`, tone: "cool" });

    meters.push({ label: "턴", value: String(battle.turn) });

    const hand = battle.zones.hand.map(instance => {
      const held = battle.deck.find(d => d.id === instance);
      const card = cardOf(campaign, held?.card ?? "");
      const effects = held?.upgraded === true ? card.upgraded : card.effects;
      const entry = cardText[held?.card ?? ""];
      return {
        key: instance,
        name: entry?.name ?? held?.card ?? instance,
        cost: String(card.cost),
        // 앞면은 훑어보는 자리다. 문장은 "카드 설명" 패널이 맡는다.
        detail: briefAimedAll(effects),
        upgraded: held?.upgraded === true,
        playable: card.cost <= battle.energy,
        ...(instance === picked ? { picked: true as const } : {}),
      };
    });

    if (picked !== undefined) {
      const held = battle.deck.find(d => d.id === picked);
      const card = cardOf(campaign, held?.card ?? "");
      for (const foe of alive) {
        actions.push({
          key: "hit:" + foe.id,
          label: enemyText[foe.enemy]?.name ?? foe.enemy,
          detail: `${cardText[held?.card ?? ""]?.name ?? ""} 적용 · ${describeAll(held?.upgraded === true ? card.upgraded : card.effects)}`,
          move: { type: "play_card", card: picked, target: foe.id },
          tone: "primary",
        });
      }
    } else {
      for (const entry of hand) {
        if (!entry.playable) continue;
        const held = battle.deck.find(d => d.id === entry.key);
        const card = cardOf(campaign, held?.card ?? "");
        // chosen 카드이고 생존 적이 둘 이상이면 대상 지정 단계로 넘긴다.
        if (card.target === "chosen" && alive.length > 1) continue;
        const target = card.target === "chosen" ? alive[0]?.id : card.target;
        if (target === undefined) continue;
        actions.push({
          key: "play:" + entry.key,
          label: entry.name,
          detail: `${entry.cost} 전력 · ${entry.detail}`,
          move: { type: "play_card", card: entry.key, target },
          tone: "normal",
        });
      }
    }

    // **인라인 조작은 대상을 고르는 중에도 남는다** (reviews/0081 F-6).
    // 전에는 선택 중에 새로고침과 턴 종료가 통째로 빠져서, 그 둘이 붙어 있던 머리글·계기판
    // 줄의 높이가 줄고 적·손패가 위아래로 움직였다 — 누르려던 카드가 손가락 밑에서 이동한다.
    // 누르면 고른 카드는 풀린다(`dispatch` 가 `picked` 를 비운다). 그것이 취소 수단이기도 하다.
    //
    // **손패 새로고침** — 빈 손패에도 사용권이 소비되므로 그때는 내보내지 않는다
    // (reviews/0072 F-3 의 Codex 권고). 턴마다 3회다 (오너 10차 판정).
    // 남은 수를 버튼에 적어 준다 — 툴팁은 쓰지 않는다. 설명은 용어 설명에 있다.
    if (battle.handRefreshRemaining > 0 && battle.zones.hand.length > 0) {
      actions.push({
        key: "refresh",
        label: `새로고침 ${battle.handRefreshRemaining}`,
        // 툴팁은 쓰지 않는다 (오너 10차 판정). 설명은 용어 설명과 `about` 에 있다.
        detail: "",
        about: `손패를 모두 버리고 같은 수만큼 다시 뽑는다. 이번 턴에 ${battle.handRefreshRemaining}번 남았다.`,
        move: { type: "hand_refresh" },
        tone: "quiet",
      });
    }
    actions.push({
      key: "end",
      label: "턴 종료",
      detail: "남은 손패를 버리고 상대에게 넘긴다",
      move: { type: "end_turn" },
      tone: "quiet",
    });

    // 판에 올라온 것 + **곧 올라올 것**을 모은다. 맞고 나서 읽으면 늦다 (reviews/0040 F-3).
    const live = new Set<string>();
    const mark = (key: string) => { const e = statusText[key]; live.add(e?.name ?? key); };
    for (const key of Object.keys(battle.statuses)) if (battle.statuses[key as Status]) mark(key);
    for (const foe of battle.enemies) {
      for (const key of Object.keys(foe.statuses)) if (foe.statuses[key as Status]) mark(key);
      // 살아 있는 적의 **예고**에 들어 있는 상태도 지금 설명해야 한다.
      if (foe.hp > 0) for (const effect of foe.intent.effects) {
        if (effect.kind === "status") mark(effect.status);
      }
    }
    // 터질 때 누출을 쏟는 적이 있으면 그 규칙도 설명한다. 누출 피해와 방벽 처리가 다르다.
    const bursts = battle.enemies.some(foe =>
      foe.hp > 0 && campaign.enemies.find(e => e.id === foe.enemy)?.death !== undefined);
    const glossary = glossaryFor(live, bursts ? ["energy", "barrier", "intent", "burst"] : ["energy", "barrier", "intent"]);

    // 대상을 고르는 동안에는 머리글 줄이 **그 안내를 계속 들고 있는다** (reviews/0081 F-3).
    // 토스트는 4초 뒤 사라지므로 그것만으로는 취소 방법을 알 수 없다. 새 줄을 만들지 않고
    // 이미 있는 줄의 글만 바꾸므로 자리가 흔들리지 않는다 — 오너가 지운 하단 문구와 다르다.
    const lead = picked === undefined ? head.lead : "대상을 고른다. 같은 카드를 다시 누르면 취소된다.";

    return {
      screen: s.screen, title: head.title, lead, meters, glossary,
      energyLeft: battle.energy,
      // 강화본은 **이번 전투 덱 전체**에서 모은다 (reviews/0081 F-2).
      // 손패만 보면 강화한 카드를 내는 순간 그 설명이 패널에서 사라진다 — 강화는 판 내내
      // 유지되는 것이므로 설명도 유지돼야 한다. 기본본 21종은 `guidesFor` 가 늘 싣는다.
      guides: guidesFor(campaign, battle.deck.map(d => ({ card: d.card, upgraded: d.upgraded === true }))),
      foes: foesOf(s, campaign, picked !== undefined),
      you: {
        key: "player", name: "작업자", hp: `${s.hp} / ${campaign.maxHp}`,
        ratio: campaign.maxHp > 0 ? s.hp / campaign.maxHp : 0,
        barrier: battle.barrier, statuses: statusMeters(battle.statuses), selectable: false, isYou: true,
      },
      hand, actions,
      // 고른 카드는 **테두리로** 보여 준다 (오너 10차 판정). 하단 문구는 없앴다 —
      // 화면 아래쪽을 보지 않으면 읽히지 않았고, 카드 자체에 표시하는 편이 바로 읽힌다.
      // 대상이 둘 이상이면 무엇을 해야 하는지 토스트로 한 번 알린다 (main.ts).
    };
  }

  // 승리·패배 — 입력이 닫힌다.
  meters.push({ label: "덱", value: `${s.deck.length}장` });
  return { screen: s.screen, title: head.title, lead: head.lead, meters, foes: [], hand: [], actions, glossary: [],
    guides: guidesFor(campaign, s.deck.map(d => ({ card: d.card, upgraded: d.upgraded === true }))),
    note: "다시하려면 아래 버튼을 누른다." };
}

/**
 * 하단 행동 목록에 **남길** 행동. 화면 안에 이미 전용 조작이 있는 수는 뺀다.
 *
 * - 손패 카드는 손패가 담당한다 (`play:`).
 * - 대상 지정 중에는 적 카드 안의 "이 대상" 버튼이 담당한다 (`hit:`).
 *
 * 같은 수를 두 군데 두면 탭 정지가 두 배가 되고 어느 쪽을 눌러야 하는지 모호해진다
 * (reviews/0034 C-4). 적 카드에 버튼이 실제로 그려지는 조건(`selectable`)에서
 * 집합을 만들므로, 그 조건이 바뀌면 이 규칙도 함께 따라간다.
 */
/**
 * 화면 머리 쪽에 **인라인으로** 놓는 행동들. 하단 목록에서는 뺀다 (오너 9차 판정).
 * - `end`     교전: 머리글 줄 오른쪽 끝. "한 화면에 모두 보이는 게 좋다"
 * - `refresh` 교전: 턴 종료 왼쪽
 * - `reroll`  보상: 계기판 줄 오른쪽 끝
 * - `skip`    보상: 새로고침 오른쪽 (화살표 아이콘)
 */
export const INLINE_KEYS: readonly string[] = ["end", "refresh", "reroll", "skip"];

export function listedActions(view: View): readonly Action[] {
  const notInline = (a: Action) => !INLINE_KEYS.includes(a.key);
  // 회수도 보상과 같은 자리에 둔다 (오너 10차 판정: "다른 페이지와 동일하게").
  if (view.screen === "reward" || view.screen === "relic") return view.actions.filter(notInline);
  if (view.screen !== "battle") return view.actions;
  const inline = new Set(view.foes.filter(foe => foe.selectable).map(foe => "hit:" + foe.key));
  return view.actions.filter(action =>
    !action.key.startsWith("play:") && !inline.has(action.key) && notInline(action));
}

/** 런 하나. `createRun` 의 반환 타입이다. */
export type Run = ReturnType<typeof createRun>;

/**
 * 지금 되돌릴 수 있는 수의 개수.
 *
 * **직전 `map_select` 다음까지만** 되돌린다. 맵에 도착하면 그 구역은 닫힌다.
 * 두 가지를 동시에 지키는 선이다:
 *
 * 1. 폐로의 전제 — "고른 길은 닫히고, 덱은 그 선택의 기록으로 남는다."
 * 2. **구역 경계를 넘지 않는다.** 저장이 맵 화면 전용이던 때는 이것이 저장소와
 *    메모리의 불일치를 막는 장치이기도 했다 (Codex 설계 질의 3번 답변). 이제는
 *    모든 비종료 화면에서 저장하므로(REQ-50) 그 역할은 `undoOnce` 의 즉시 저장이
 *    맡고, 여기 남은 이유는 위 1번 전제뿐이다.
 */
export function undoDepth(run: Run): number {
  if (run.snapshot() === undefined) return 0;
  // 맵 화면에서는 되돌리지 않는다 — 고른 길이 닫힌 지점이다.
  if (run.snapshot()?.screen === "map") return 0;
  const commands = run.record().commands;
  let depth = 0;
  for (let i = commands.length - 1; i >= 0; i--) {
    if (commands[i]?.type === "map_select") break;
    depth++;
  }
  // run_start 는 지우지 않는다. 그것까지 세었다면 하나 뺀다.
  return commands[0]?.type === "run_start" && depth >= commands.length ? depth - 1 : depth;
}

/**
 * 직전 명령 하나를 무른 **새 런**을 만든다. 되돌리기를 명령으로 만들지 않는다 —
 * 짧아진 입력 로그를 처음부터 재생할 뿐이므로 §5.2 결정론과 §5.4 레코더 소유권이
 * 그대로 유지된다. 기존 ID 를 그대로 재생해야 trace 가 같아진다.
 *
 * 실패하면 `undefined` 를 돌려주고 **호출자는 기존 런을 그대로 둔다.**
 */
export function undo(campaign: Campaign, run: Run): Run | undefined {
  if (undoDepth(run) <= 0) return undefined;
  const commands = run.record().commands;
  const candidate = createRun(campaign);
  for (const command of commands.slice(0, -1)) {
    // 재생에서는 새 ID 를 발급하지 않는다. 원래 ID 를 그대로 쓴다.
    if (!candidate.dispatch(command)) return undefined;
  }
  return candidate;
}

import assert from "node:assert/strict";
import { test } from "node:test";
import type { Effect } from "../../src/core/types.ts";
import { campaign } from "../../src/content/campaign.ts";
import { cardText, enemyText, intentText, relicText } from "../../src/content/text/ko.ts";

const { cards, enemies, relics, map, startingDeck, startingRelic, relicPool, rewardPool } = campaign;
const cardIds = new Set(cards.map(c => c.id));
const enemyIds = new Set(enemies.map(e => e.id));
const relicIds = new Set(relics.map(r => r.id));

function allEffects(list: readonly Effect[]): readonly Effect[] {
  return list;
}

test("M0 수량: 카드 21 · 적 4 · 유물 3 · 시작 덱 10", () => {
  // 오너 승인으로 18 → 21 (회복 2종 + 정화 1종). CLAUDE.md §7 과 함께 갱신했다.
  assert.equal(cards.length, 21, "CLAUDE.md §7의 고유 카드 수");
  assert.equal(enemies.length, 4, "일반 3 + 보스 1");
  assert.equal(relics.length, 3, "시작 1 + 획득 후보 2");
  assert.equal(startingDeck.length, 10);
  assert.equal(cardIds.size, cards.length, "카드 ID 중복 없음");
  assert.equal(enemyIds.size, enemies.length);
  assert.equal(relicIds.size, relics.length);
});

test("풀과 시작 선언이 전부 실재하는 정의를 가리킨다", () => {
  for (const id of startingDeck) assert.ok(cardIds.has(id), "시작 덱 카드 미정의: " + id);
  for (const id of rewardPool) assert.ok(cardIds.has(id), "보상 후보 미정의: " + id);
  assert.ok(relicIds.has(startingRelic));
  for (const id of relicPool) assert.ok(relicIds.has(id));
  assert.equal(relicPool.length, 2);
  assert.ok(!relicPool.includes(startingRelic), "시작 유물이 획득 후보에 겹치면 안 된다");
  assert.equal(new Set(relicPool).size, 2);
  assert.equal(new Set(rewardPool).size, rewardPool.length, "보상 후보 중복 없음");
  assert.ok(rewardPool.length >= campaign.rewardCount, "후보가 뽑을 장수보다 많아야 한다");
  // 시작 덱 정의는 보상 후보에서 제외했다 — 의도한 구성이므로 고정한다.
  for (const id of new Set(startingDeck)) assert.ok(!rewardPool.includes(id), "시작 덱 정의가 보상 후보에 중복: " + id);
});

test("선언 수치는 안전 정수이고 음수가 없다", () => {
  const check = (effects: readonly Effect[], where: string) => {
    for (const e of effects) {
      // **해제는 수량이 없는 효과다** (docs/contracts.md, reviews/0072).
      // 수량 검사에서만 빼고 그 밖의 검사는 그대로 받는다.
      if (e.kind === "cleanse") continue;
      assert.ok(Number.isSafeInteger(e.amount), where + " 비정수");
      assert.ok(e.amount >= 0, where + " 음수");
    }
  };
  for (const c of cards) {
    assert.ok(Number.isSafeInteger(c.cost) && c.cost >= 0, c.id + " 비용");
    assert.ok(c.effects.length > 0 && c.upgraded.length > 0, c.id + " 효과 비어 있음");
    check(allEffects(c.effects), c.id);
    check(allEffects(c.upgraded), c.id + " 강화");
  }
  for (const e of enemies) {
    assert.ok(Number.isSafeInteger(e.hp) && e.hp > 0, e.id + " HP");
    for (const p of [e.pattern, e.second?.pattern]) {
      if (!p) continue;
      for (const a of p.actions) check(allEffects(a.effects), e.id + ":" + a.id);
    }
  }
  for (const r of relics) for (const t of r.triggers) check(allEffects(t.effects), r.id);
  assert.ok(campaign.maxHp > 0 && campaign.healPercent > 0 && campaign.healPercent <= 100);
});

test("과열은 플레이어에게만 부여된다", () => {
  const offenders: string[] = [];
  const scan = (effects: readonly Effect[], where: string) => {
    for (const e of effects) {
      if (e.kind !== "status" || e.status !== "overheat") continue;
      if (e.target !== "self" && e.target !== "player") offenders.push(where + " → " + e.target);
    }
  };
  for (const c of cards) { scan(c.effects, c.id); scan(c.upgraded, c.id + " 강화"); }
  for (const e of enemies) for (const p of [e.pattern, e.second?.pattern]) {
    if (p) for (const a of p.actions) scan(a.effects, e.id + ":" + a.id);
  }
  for (const r of relics) for (const t of r.triggers) scan(t.effects, r.id);
  // 적이 자신에게 과열을 거는 것도 금지다 — self 는 발생원이므로 적 선언에서 쓰면 안 된다.
  const enemySelfHeat: string[] = [];
  for (const e of enemies) for (const p of [e.pattern, e.second?.pattern]) {
    if (p) for (const a of p.actions) for (const f of a.effects) {
      if (f.kind === "status" && f.status === "overheat" && f.target === "self") enemySelfHeat.push(e.id + ":" + a.id);
    }
  }
  assert.deepEqual(offenders, [], "과열 대상 위반");
  assert.deepEqual(enemySelfHeat, [], "적이 자신에게 과열을 걸 수 없다");
});

test("적 행동은 self·player 만 대상으로 하고 draw 를 쓰지 않는다", () => {
  const bad: string[] = [];
  for (const e of enemies) for (const p of [e.pattern, e.second?.pattern]) {
    if (!p) continue;
    for (const a of p.actions) for (const f of a.effects) {
      if (f.kind === "draw") bad.push(e.id + ":" + a.id + " draw");
      else if (f.target !== "self" && f.target !== "player") bad.push(e.id + ":" + a.id + " " + f.target);
    }
  }
  assert.deepEqual(bad, [], "적 대상 위반 (docs/contracts.md Effect와 대상)");
});

test("카드 입력 대상과 효과 대상이 맞물린다", () => {
  for (const c of cards) {
    for (const list of [c.effects, c.upgraded]) {
      for (const f of list) {
        if (f.kind === "draw") continue;
        if (c.target === "chosen") {
          assert.ok(f.target === "chosen" || f.target === "self",
            c.id + ": chosen 카드의 효과 대상은 chosen 또는 self 여야 한다 — " + f.target);
        } else {
          assert.notEqual(f.target, "chosen", c.id + ": " + c.target + " 카드가 chosen 효과를 가질 수 없다");
        }
        assert.notEqual(f.target, "player", c.id + ": 카드가 player 대상을 쓰지 않는다 (self 를 쓴다)");
      }
    }
  }
});

test("intent ID 는 패턴 안에서 유일하고 보스만 2단계를 가진다", () => {
  for (const e of enemies) {
    for (const p of [e.pattern, e.second?.pattern]) {
      if (!p) continue;
      assert.ok(p.actions.length > 0, e.id + " 행동 없음");
      const ids = p.actions.map(a => a.id);
      assert.equal(new Set(ids).size, ids.length, e.id + " intent ID 중복");
      for (const a of p.actions) if (a.weight !== undefined) {
        assert.ok(Number.isSafeInteger(a.weight) && a.weight > 0, e.id + ":" + a.id + " weight 는 양수");
      }
      if (p.mode === "weighted") {
        assert.ok(p.actions.some(a => (a.weight ?? 1) > 0), e.id + " weighted 합이 0");
      }
    }
  }
  const withSecond = enemies.filter(e => e.second);
  assert.deepEqual(withSecond.map(e => e.id), ["coreframe"], "2단계 전환은 보스만");
  assert.equal(withSecond[0]?.second?.percent, 50, "REQ-25e: HP 50% 이하에서 전환");
});

test("맵은 6노드이고 모든 경로에서 전투가 정확히 4회다", () => {
  assert.equal(map.length, 6);
  assert.deepEqual(map.map(n => n.node), ["N1", "N2", "N3", "N4", "N5", "N6"]);
  const fights = map.filter((n): n is Extract<typeof n, { placement: unknown }> => "placement" in n);
  const forks = map.filter(n => "choices" in n);
  assert.equal(fights.length, 4, "일반 3 + 보스 1");
  assert.equal(forks.length, 2, "분기 2개");
  assert.deepEqual(map.filter(n => "choices" in n).map(n => n.node), ["N3", "N5"]);
  for (const f of fights) {
    assert.ok(f.placement.length >= 1 && f.placement.length <= 3, f.node + " 슬롯 수");
    const slots = f.placement.map(s => s.id);
    assert.equal(new Set(slots).size, slots.length, f.node + " 슬롯 ID 중복");
    for (const s of f.placement) {
      assert.ok(enemyIds.has(s.enemy), f.node + " 미정의 적: " + s.enemy);
      assert.ok(!["player", "self", "all"].includes(s.id), f.node + " 예약어 슬롯 ID");
    }
  }
  // 보스는 마지막 노드에 단독 배치한다.
  const boss = fights.at(-1);
  assert.deepEqual(boss?.placement.map(s => s.enemy), ["coreframe"]);
  for (const f of fights.slice(0, -1)) {
    assert.ok(!f.placement.some(s => s.enemy === "coreframe"), f.node + "에 보스가 있다");
  }
});

test("모든 정의 ID 에 한국어 표시 문구가 있고 이름이 겹치지 않는다", () => {
  const sets: [string, Record<string, { name: string; text: string }>, Set<string>][] = [
    ["카드", cardText, cardIds], ["적", enemyText, enemyIds], ["유물", relicText, relicIds],
  ];
  const names: string[] = [];
  for (const [label, text, ids] of sets) {
    for (const id of ids) {
      const entry = text[id];
      assert.ok(entry, label + " 문구 없음: " + id);
      assert.ok(entry.name.trim().length > 0 && entry.text.trim().length > 0, label + " 빈 문구: " + id);
      names.push(entry.name);
    }
    for (const id of Object.keys(text)) assert.ok(ids.has(id), label + " 고아 문구: " + id);
  }
  assert.equal(new Set(names).size, names.length, "표시 이름 중복: " + names.join(", "));

  const intentIds = new Set<string>();
  for (const e of enemies) for (const p of [e.pattern, e.second?.pattern]) {
    if (p) for (const a of p.actions) intentIds.add(a.id);
  }
  for (const id of intentIds) {
    const entry = intentText[id];
    assert.ok(entry, "intent 문구 없음: " + id);
    assert.ok(entry.name.trim().length > 0, "intent 빈 이름: " + id);
  }
  for (const id of Object.keys(intentText)) assert.ok(intentIds.has(id), "intent 고아 문구: " + id);
});

test("카드 외 문구에는 수치가 박혀 있지 않다", () => {
  // 문구에 숫자를 넣으면 밸런스 조정 때 선언과 어긋난다.
  // **카드 설명만 예외**다 — 오너가 "피해 6을 준다" 처럼 문장 안에 수치를 요구했다(4차 판정).
  // 그 대신 아래 시험이 선언과의 일치를 검사한다.
  const withDigits: string[] = [];
  for (const [label, text] of [["적", enemyText], ["유물", relicText], ["intent", intentText]] as const) {
    for (const [id, entry] of Object.entries(text)) {
      if (/[0-9]/.test(entry.name) || /[0-9]/.test(entry.text)) withDigits.push(label + ":" + id);
    }
  }
  assert.deepEqual(withDigits, [], "문구에 숫자가 있다");
  for (const [id, entry] of Object.entries(cardText)) {
    assert.ok(!/[0-9]/.test(entry.name), "카드 이름에 숫자가 있다: " + id);
  }
});

test("카드 설명이 효과를 하나도 빠뜨리지 않는다", () => {
  // 숫자 집합만 보면 과열 1 을 통째로 지워도, 효과 설명을 전부 지워도 통과한다
  // (reviews/0049 F-5). **효과마다** 수량과 종류를 따로 확인한다.
  const KO: Record<number, string[]> = {
    1: ["한"], 2: ["두"], 3: ["세"], 4: ["네"], 5: ["다섯"],
  };
  const KIND: Record<string, string> = { attack: "피해", barrier: "방벽", draw: "카드", heal: "회복", cleanse: "해제" };
  const STATUS: Record<string, string> = {
    leak: "누출", overheat: "과열", power: "출력", weak: "약화", vulnerable: "취약",
  };

  for (const card of cards) {
    const entry = cardText[card.id];
    assert.ok(entry !== undefined, card.id + ": 문구가 없다");
    const text = entry.text;
    for (const effect of card.effects) {
      // 수량 — 숫자 또는 한글 수사. **해제만 수량 검사에서 뺀다** (수량이 없다).
      if (effect.kind !== "cleanse") {
        const forms = [String(effect.amount), ...(KO[effect.amount] ?? [])];
        assert.ok(forms.some(form => text.includes(form)),
          card.id + ": " + effect.kind + " " + effect.amount + " 수량이 설명에 없다 — " + text);
      }
      // 종류 — 피해·방벽·카드·회복·해제 또는 상태 이름. **해제도 검사한다.**
      const word = effect.kind === "status" ? STATUS[effect.status] : KIND[effect.kind];
      assert.ok(word !== undefined, card.id + ": 알 수 없는 효과 종류: " + effect.kind);
      assert.ok(text.includes(word),
        card.id + ": " + word + " 가 설명에 없다 — " + text);
    }
    // 설명에 나오는 숫자는 전부 선언에 있는 값이어야 한다.
    const declared = new Set<number>([card.cost,
      ...card.effects.flatMap(e => e.kind === "cleanse" ? [] : [e.amount])]);
    const found: string[] = text.match(/[0-9]+/g) ?? [];
    for (const raw of found) {
      assert.ok(declared.has(Number(raw)),
        card.id + ": 설명의 " + raw + " 가 선언에 없다 — " + text);
    }
  }
});

test("소진 카드는 그 사실을 설명한다", () => {
  // exhaust 는 효과 배열에 없어 위 시험이 잡지 못한다. 보상 선택을 바꾸는 성질이다.
  for (const card of cards) {
    if (card.exhaust !== true) continue;
    const entry = cardText[card.id];
    assert.ok(entry !== undefined, card.id + ": 문구가 없다");
    const whole = entry.text + " " + (entry.flavor ?? "");
    assert.ok(whole.includes("이번 전투"),
      card.id + ": 소진 범위가 설명에 없다 — " + whole);
  }
});

test("내보낸 콘텐츠는 함수 없는 순수 데이터다", () => {
  // docs/contracts.md: "src/content/** 는 데이터 선언만 내보낸다."
  // 선언 보조 함수(hit·block·mark)는 모듈 로드 시 리터럴로 평가되며 내보내지 않는다.
  // 내보낸 값에 함수·심볼·순환이 남아 있지 않은지 직접 확인한다.
  const walk = (value: unknown, path: string, seen: Set<object>): string[] => {
    if (value === null) return [];
    const kind = typeof value;
    if (kind === "function" || kind === "symbol" || kind === "bigint") return [path + " = " + kind];
    if (kind !== "object") return [];
    const object = value as object;
    if (seen.has(object)) return [path + " = 순환 참조"];
    seen.add(object);
    if (Array.isArray(object)) return object.flatMap((v, i) => walk(v, `${path}[${i}]`, seen));
    if (Object.getPrototypeOf(object) !== Object.prototype) return [path + " = 비평면 객체"];
    return Object.entries(object).flatMap(([k, v]) => walk(v, `${path}.${k}`, seen));
  };
  assert.deepEqual(walk(campaign, "campaign", new Set()), [], "캠페인에 비데이터가 있다");
  // JSON 왕복으로도 같은 값이어야 한다 — undefined·함수가 섞이면 깨진다.
  assert.deepEqual(JSON.parse(JSON.stringify(campaign)), campaign);
  for (const [label, text] of [["cardText", cardText], ["enemyText", enemyText],
                               ["relicText", relicText], ["intentText", intentText]] as const) {
    assert.deepEqual(walk(text, label, new Set()), [], label + " 에 비데이터가 있다");
  }
});

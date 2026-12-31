import type { Card, Effect, Status, Target } from "../../core/types.ts";

// 선언 보조. 임의 실행 코드가 아니라 리터럴을 짜는 순수 형태다 (docs/contracts.md 콘텐츠 선언형 제약).
const hit = (amount: number, target: Target = "chosen"): Effect => ({ kind: "attack", target, amount });
const block = (amount: number): Effect => ({ kind: "barrier", target: "self", amount });
const mark = (status: Status, amount: number, target: Target = "chosen"): Effect =>
  ({ kind: "status", target, status, amount });
const take = (amount: number): Effect => ({ kind: "draw", amount });

// 과열은 플레이어 전용이므로 self 로만 부여한다 (REQ-15).
const heat = (amount: number): Effect => mark("overheat", amount, "self");
const boost = (amount: number): Effect => mark("power", amount, "self");

// 회복과 해제는 2026-12-31 엔진 개정으로 생긴 primitive 다 (docs/contracts.md, reviews/0072).
// 해제는 **수량이 없다** — 누출·과열·약화·취약을 모두 지우고 출력과 방벽은 남긴다.
const heal = (amount: number): Effect => ({ kind: "heal", target: "self", amount });
const flush = (): Effect => ({ kind: "cleanse", target: "self" });

export const cards: Card[] = [
  // ── 공격 ─────────────────────────────────────────────
  { id: "vent", cost: 1, target: "chosen", effects: [hit(6)], upgraded: [hit(9)] },
  { id: "tap", cost: 0, target: "chosen", effects: [hit(3)], upgraded: [hit(5)] },
  { id: "purge", cost: 2, target: "chosen", effects: [hit(10), heat(1)], upgraded: [hit(14), heat(1)] },
  { id: "lance", cost: 1, target: "chosen", effects: [hit(4), mark("vulnerable", 1)], upgraded: [hit(5), mark("vulnerable", 2)] },
  { id: "breach", cost: 2, target: "chosen", effects: [hit(7), mark("leak", 2)], upgraded: [hit(9), mark("leak", 3)] },
  { id: "surge", cost: 1, target: "chosen", effects: [hit(5), boost(1)], upgraded: [hit(7), boost(2)] },
  { id: "sweep", cost: 2, target: "all", effects: [hit(4, "all")], upgraded: [hit(6, "all")] },
  { id: "cascade", cost: 3, target: "all", effects: [hit(8, "all"), heat(2)], upgraded: [hit(11, "all"), heat(2)] },

  // ── 방어 ─────────────────────────────────────────────
  { id: "shield", cost: 1, target: "self", effects: [block(5)], upgraded: [block(8)] },
  { id: "brace", cost: 2, target: "self", effects: [block(9)], upgraded: [block(13)] },
  { id: "absorb", cost: 1, target: "self", effects: [block(4), take(1)], upgraded: [block(6), take(1)] },
  { id: "damp", cost: 1, target: "all", effects: [block(3), mark("weak", 1, "all")], upgraded: [block(4), mark("weak", 2, "all")] },

  // ── 상태·유틸 ────────────────────────────────────────
  { id: "seal", cost: 1, target: "chosen", effects: [mark("leak", 3)], upgraded: [mark("leak", 5)] },
  { id: "spread", cost: 2, target: "all", effects: [mark("leak", 2, "all")], upgraded: [mark("leak", 3, "all")] },
  { id: "expose", cost: 0, target: "chosen", effects: [mark("vulnerable", 2)], upgraded: [mark("vulnerable", 3)] },
  { id: "inspect", cost: 0, target: "self", effects: [take(2)], upgraded: [take(3)] },
  { id: "calibrate", cost: 1, target: "self", effects: [boost(2)], upgraded: [boost(3)] },
  { id: "overdrive", cost: 0, target: "self", exhaust: true, effects: [boost(3), heat(2)], upgraded: [boost(4), heat(2)] },

  // ── 회복·정화 (오너 8·9차 판정) ───────────────────────
  // 회복은 전투 중에도 체력을 되돌린다. 전에는 휴식에서만 가능했다.
  { id: "patch", cost: 1, target: "self", effects: [heal(3)], upgraded: [heal(5)] },
  { id: "weld", cost: 2, target: "self", effects: [heal(6)], upgraded: [heal(9)] },
  // 전력 3 은 한 턴을 통째로 쓰는 값이다. 디버프가 쌓였을 때만 쓸 만하게 둔다.
  { id: "rinse", cost: 3, target: "self", effects: [flush()], upgraded: [flush(), take(1)] },
];

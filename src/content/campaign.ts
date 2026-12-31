import type { Campaign } from "../core/map.ts";
import { cards } from "./cards/index.ts";
import { enemies } from "./enemies/index.ts";
import { relics } from "./relics/index.ts";

// M0 캠페인. 모든 수치는 선언 리터럴이며 엔진 계약(docs/contracts.md)만 조합한다.
// 밸런스 수치는 조정 대상이다 — 최종 판정은 오너의 직접 플레이다 (CLAUDE.md §6.3).
export const campaign: Campaign = {
  contentVersion: "m0-content-v3",
  rules: { energy: 3, draw: 5, threshold: 6, cap: 99 },
  cards,
  enemies,
  relics,

  maxHp: 40,
  // 21종 중 4종만 시작 덱에 들어간다. 나머지 17종은 보상 후보다.
  startingDeck: [
    "vent", "vent", "vent", "vent",
    "shield", "shield", "shield", "shield",
    "seal", "inspect",
  ],
  startingRelic: "circuit",
  relicPool: ["ballast", "regulator"],
  rewardPool: [
    "tap", "purge", "lance", "breach", "surge", "sweep", "cascade",
    "brace", "absorb", "damp", "spread", "expose", "calibrate", "overdrive",
    // 오너 8·9차 판정으로 더한 회복·정화 (reviews/0072 엔진 개정)
    "patch", "weld", "rinse",
  ],
  rewardCount: 3,
  healPercent: 30,

  // 6노드 고정. N3·N5 두 분기에서 보상과 휴식 중 택일한다 (REQ-31).
  // **두 분기의 순서를 같게 둔다** — 회수가 먼저, 휴식이 다음이다. 전에는 N5 만 뒤집혀
  // 있어서 같은 자리의 버튼이 구역마다 다른 곳으로 갔다 (오너 8차 판정).
  // 모든 경로에서 전투는 정확히 4회(일반 3 + 보스 1)다.
  map: [
    { node: "N1", placement: [{ id: "s1", enemy: "seeper" }] },
    { node: "N2", placement: [{ id: "a1", enemy: "arcwisp" }, { id: "s1", enemy: "seeper" }] },
    { node: "N3", choices: ["reward", "rest"] },
    { node: "N4", placement: [{ id: "w1", enemy: "warden" }, { id: "a1", enemy: "arcwisp" }] },
    { node: "N5", choices: ["reward", "rest"] },
    { node: "N6", placement: [{ id: "k1", enemy: "coreframe" }] },
  ],
};

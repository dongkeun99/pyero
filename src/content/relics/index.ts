import type { Relic } from "../../core/types.ts";

// 유물 트리거의 on 은 적 개별 사망(death) 또는 플레이어 턴 종료(player_turn_end) 뿐이다.
export const relics: Relic[] = [
  // 잔류 회로 (시작) — 적이 죽을 때마다 1장. 턴 종료 ③에서 뽑은 카드는 다음 턴까지 남는다 (REQ-3).
  { id: "circuit", triggers: [
    { on: "death", effects: [{ kind: "draw", amount: 1 }] },
  ] },

  // 평형추 (획득 후보) — 턴 종료 ④에 방벽 3.
  // 방벽은 공격을 막을 때만 줄어든다(REQ-40, 2026-12-30 개정). 매 턴 쌓여 적 턴을 버티는 데 쓰인다.
  { id: "ballast", triggers: [
    { on: "player_turn_end", effects: [{ kind: "barrier", target: "self", amount: 3 }] },
  ] },

  // 조정기 (획득 후보) — 적이 죽을 때마다 출력 1. 전투 내 영구 누적이다 (REQ-15).
  { id: "regulator", triggers: [
    { on: "death", effects: [{ kind: "status", target: "self", status: "power", amount: 1 }] },
  ] },
];

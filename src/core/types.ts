import type { Streams } from "./rng.ts";

export const handRefreshLimit = 3;
export const removableStatuses = Object.freeze(["leak", "overheat", "weak", "vulnerable"] as const);
export const retainedStatuses = Object.freeze(["power"] as const);
export type Status = (typeof removableStatuses | typeof retainedStatuses)[number];
export type Target = "self" | "player" | "chosen" | "all";
export type Effect =
  | { kind: "attack" | "barrier"; target: Target; amount: number }
  | { kind: "status"; target: Target; status: Status; amount: number }
  | { kind: "heal"; target: "self"; amount: number }
  | { kind: "cleanse"; target: "self" }
  | { kind: "draw"; amount: number };
export type Card = {
  id: string; cost: number; target: "self" | "chosen" | "all";
  effects: Effect[]; upgraded: Effect[]; exhaust?: boolean;
};
export type Intent = { id: string; effects: Effect[]; weight?: number };
export type Pattern = { mode: "cycle" | "weighted" | "shuffle"; actions: Intent[] };
export type Enemy = {
  id: string; hp: number; pattern: Pattern;
  second?: { percent: number; pattern: Pattern };
  death?: "leak_burst";
};
export type Relic = {
  id: string;
  triggers: { on: "death" | "player_turn_end"; effects: Effect[] }[];
};
export type Encounter = { id: string; enemy: string }[];
export type Rules = { energy: number; draw: number; threshold: number; cap: number };
export type Catalog = {
  contentVersion: string; rules: Rules; cards: Card[]; enemies: Enemy[]; relics: Relic[];
};
export type Battle = Catalog & { placement: Encounter; playerHp: number; maxHp: number };
export type Instance = { id: string; card: string; upgraded: boolean };
export type Start = { type: "run_start"; id: string; seed: number; deck: Instance[]; relics: string[] };
export type Action = { type: "end_turn"; id: string }
  | { type: "hand_refresh"; id: string }
  | { type: "play_card"; id: string; card: string; target: string };
export type Command = Start | Action;
export type Phase = "combat_start" | "player_turn_start" | "player_action" | "player_turn_end"
  | "enemy_turn_start" | "enemy_action" | "enemy_turn_end" | "combat_end";
export type Zone = "draw" | "hand" | "discard" | "resolving" | "exhaust";
export type Actor = { hp: number; barrier: number; statuses: Partial<Record<Status, number>> };
export type Foe = Actor & {
  id: string; enemy: string; intent: Intent; cursor: number; intentBag: number[]; second: boolean;
};
export type BattleState = Actor & {
  turn: number; phase: Phase; result: "continue" | "victory" | "defeat";
  handRefreshRemaining: number; energy: number; enemies: Foe[]; deck: Instance[]; relics: string[];
  zones: Record<Zone, string[]>; streams: Streams;
};
export type Row = { turn: number; event: string; [field: string]: string | number };
export type ReadonlyView<T> = { readonly [K in keyof T]: ReadonlyView<T[K]> };

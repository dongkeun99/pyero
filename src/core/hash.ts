import type { BattleState, Foe, Actor } from "./types.ts";

// JSON data only. Array order matters, dictionary insertion order does not.
export function canonical(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string"
    || (typeof value === "number" && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + Array.from(value, canonical).join(",") + "]";
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError("Expected plain JSON data");
  }
  const fields = value as Record<string, unknown>;
  return "{" + Object.keys(fields).sort().map(key =>
    JSON.stringify(key) + ":" + canonical(fields[key])).join(",") + "}";
}

function statuses(actor: Actor) {
  const result: Actor["statuses"] = {};
  for (const key of ["leak", "power", "overheat", "weak", "vulnerable"] as const) {
    const count = actor.statuses[key];
    if (count) result[key] = count;
  }
  return result;
}

// FNV-1a 64 over UTF-8. Regression fingerprint only.
export function stateHash(state: BattleState): string {
  const { turn, phase, result, hp, energy, enemies, zones, streams } = state;
  const { draw, hand, discard, resolving, exhaust } = zones;
  const { map, combat, intent, reward, shuffle } = streams;
  const data = canonical({
    turn, phase, result, hp, energy, handRefreshRemaining: state.handRefreshRemaining,
    barrier: state.barrier, statuses: statuses(state), relics: state.relics,
    deck: state.deck.map(({ id, card, upgraded }) => ({ id, card, upgraded })),
    enemies: enemies.map(e => ({
      id: e.id, hp: e.hp, intent: e.intent, enemy: e.enemy, cursor: e.cursor, intentBag: e.intentBag, second: e.second,
      barrier: e.barrier, statuses: statuses(e),
    } satisfies Record<keyof Foe, unknown>)),
    zones: { draw, hand, discard, resolving, exhaust },
    streams: [map, combat, intent, reward, shuffle].map(({ state, draws }) => ({ state, draws })),
  } satisfies Record<keyof BattleState, unknown>);
  return fingerprint(data);
}

export function fingerprint(data: string) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(data)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

import type { BattleState } from "./engine.ts";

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

// FNV-1a 64 over UTF-8. Regression fingerprint only.
export function stateHash(state: BattleState): string {
  const { turn, phase, result, hp, energy, enemies, zones, streams, cardId } = state;
  const { draw, hand, discard, resolving, exhaust } = zones;
  const { map, combat, reward, shuffle } = streams;
  const data = canonical({
    turn, phase, result, hp, energy, cardId,
    enemies: enemies.map(({ id, hp, intent }) => ({ id, hp, intent })),
    zones: { draw, hand, discard, resolving, exhaust },
    streams: [map, combat, reward, shuffle].map(({ state, draws }) => ({ state, draws })),
  } satisfies Record<keyof BattleState, unknown>);
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(data)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

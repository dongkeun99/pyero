export const rngVersion = "mulberry32-fnv32-v3";

function stream(seed: number, name: string) {
  let state = 0x811c9dc5;
  for (const c of seed + ":" + name) state = Math.imul(state ^ c.charCodeAt(0), 0x01000193);
  return { state: state >>> 0, draws: 0 };
}

export function seedStreams(seed: number) {
  if (seed !== (seed >>> 0)) throw new RangeError("Expected uint32 seed");
  return {
    map: stream(seed, "map"),
    combat: stream(seed, "combat"),
    intent: stream(seed, "intent"),
    reward: stream(seed, "reward"),
    shuffle: stream(seed, "shuffle"),
  };
}

export type Streams = ReturnType<typeof seedStreams>;
type Stream = Streams[keyof Streams];

export function next(stream: Stream): number {
  stream.draws++;
  stream.state = (stream.state + 0x6d2b79f5) >>> 0;
  let x = stream.state;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 0x100000000;
}

export function shuffle(cards: string[], streams: Streams) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(next(streams.shuffle) * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
}

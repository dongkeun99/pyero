import { engineVersion } from "./engine.ts";
import { canonical, fingerprint } from "./hash.ts";
import { createRun, type Campaign, type RunCommand } from "./map.ts";
import { rngVersion } from "./rng.ts";

export const saveKey = "pyero:save:v1";
type Store = Pick<Storage, "getItem" | "setItem">;
type Game = ReturnType<typeof createRun>;
type Payload = {
  contentVersion: string; rngVersion: string; commands: RunCommand[];
  finalHash: string; deck: NonNullable<ReturnType<Game["snapshot"]>>["deck"];
};
type Envelope = {
  gameId: "pyero"; schemaVersion: 1; engineVersion: string; savedAt: string; payload: Payload;
};

function restore(config: Campaign, text: string) {
  const { checksum, ...data } = JSON.parse(text) as Envelope & { checksum: string };
  if (data.gameId !== "pyero" || data.schemaVersion !== 1 || data.engineVersion !== engineVersion
    || data.payload.contentVersion !== config.contentVersion || data.payload.rngVersion !== rngVersion
    || typeof data.savedAt !== "string" || checksum !== fingerprint(canonical(data))) throw new Error("Unsupported or damaged save");
  const run = createRun(config);
  for (const command of data.payload.commands) {
    if (!run.dispatch(command)) throw new Error("Invalid saved command");
  }
  const snapshot = run.snapshot();
  if (snapshot?.screen !== "map" || canonical(snapshot.deck) !== canonical(data.payload.deck)
    || run.record().finalHash !== data.payload.finalHash) throw new Error("Invalid node checkpoint");
  return run;
}

export function load(config: Campaign, storage: Store) {
  const text = storage.getItem(saveKey);
  return text === null ? undefined : restore(config, text);
}

export function save(config: Campaign, storage: Store, run: Game, savedAt: string) {
  const snapshot = run.snapshot();
  if (snapshot?.screen !== "map") throw new Error("Save only at node boundary");
  const { commands, finalHash, contentVersion } = run.record();
  const data: Envelope = { gameId: "pyero", schemaVersion: 1, engineVersion, savedAt,
    payload: { commands, finalHash, contentVersion, rngVersion, deck: snapshot.deck } };
  const text = JSON.stringify({ ...data, checksum: fingerprint(canonical(data)) });
  restore(config, text);
  const old = storage.getItem(saveKey);
  if (old !== null) {
    restore(config, old);
    storage.setItem(saveKey + ":backup", old);
  }
  storage.setItem(saveKey, text);
}

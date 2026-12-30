import { engineVersion } from "./engine.ts";
import { canonical, fingerprint } from "./hash.ts";
import { createRun, type Campaign, type RunCommand, type Snapshot } from "./map.ts";
import { rngVersion } from "./rng.ts";

export const saveKey = "pyero:save:v1";
export class SaveError extends Error {
  readonly code: "version_mismatch" | "damaged";

  constructor(code: SaveError["code"], options?: ErrorOptions) {
    super(code === "version_mismatch" ? "Unsupported save version" : "Damaged save", options);
    this.name = "SaveError";
    this.code = code;
  }
}

type Store = Pick<Storage, "getItem" | "setItem">;
type Game = ReturnType<typeof createRun>;
type Payload = {
  contentVersion: string; rngVersion: string; commands: RunCommand[];
  finalHash: string; deck: NonNullable<ReturnType<Game["snapshot"]>>["deck"];
};
type Envelope = {
  gameId: "pyero"; schemaVersion: 1; engineVersion: string; savedAt: string; payload: Payload;
};

function resumable(snapshot: Snapshot): boolean {
  switch (snapshot.screen) {
    case "map": case "reward": case "relic": case "rest": return true;
    case "battle": return snapshot.battle?.phase === "player_action";
    default: return false;
  }
}

function restore(config: Campaign, text: string) {
  const { checksum, ...data } = JSON.parse(text) as Envelope & { checksum: string };
  if (data.gameId !== "pyero" || !Number.isSafeInteger(data.schemaVersion)) throw new SaveError("damaged");
  // Future schemas may use a different payload and checksum format.
  if (data.schemaVersion !== 1) throw new SaveError("version_mismatch");
  if (typeof data.engineVersion !== "string" || typeof data.payload?.contentVersion !== "string"
    || typeof data.payload.rngVersion !== "string" || typeof data.savedAt !== "string"
    || checksum !== fingerprint(canonical(data))) throw new SaveError("damaged");
  if (data.engineVersion !== engineVersion || data.payload.contentVersion !== config.contentVersion
    || data.payload.rngVersion !== rngVersion) throw new SaveError("version_mismatch");
  const run = createRun(config);
  for (const command of data.payload.commands) {
    if (!run.dispatch(command)) throw new Error("Invalid saved command");
  }
  const snapshot = run.snapshot();
  if (!snapshot || !resumable(snapshot) || canonical(snapshot.deck) !== canonical(data.payload.deck)
    || run.record().finalHash !== data.payload.finalHash) throw new Error("Invalid run checkpoint");
  return run;
}

export function load(config: Campaign, storage: Store) {
  const text = storage.getItem(saveKey);
  if (text === null) return undefined;
  try {
    return restore(config, text);
  } catch (cause) {
    if (cause instanceof SaveError) throw cause;
    throw new SaveError("damaged", { cause });
  }
}

export function save(config: Campaign, storage: Store, run: Game, savedAt: string) {
  const snapshot = run.snapshot();
  if (!snapshot || !resumable(snapshot)) throw new Error("Run is not resumable");
  const { commands, finalHash, contentVersion } = run.record();
  const data: Envelope = { gameId: "pyero", schemaVersion: 1, engineVersion, savedAt,
    payload: { commands, finalHash, contentVersion, rngVersion, deck: snapshot.deck } };
  const text = JSON.stringify({ ...data, checksum: fingerprint(canonical(data)) });
  restore(config, text);
  const old = storage.getItem(saveKey);
  if (old !== null) storage.setItem(saveKey + ":backup", old);
  storage.setItem(saveKey, text);
}

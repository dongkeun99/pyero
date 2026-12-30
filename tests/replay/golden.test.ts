import { campaign } from "../_fixtures/campaign.ts";
import { replayRun } from "../../src/core/replay.ts";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { replay, type Replay } from "../../src/core/replay.ts";
import { battle, victory } from "../_fixtures/battle.ts";

test("replay golden — 3턴 승리, 보충 셔플과 최종 상태", () => {
  const path = new URL("../_fixtures/battle.golden.json", import.meta.url);
  const expected: Replay = JSON.parse(readFileSync(path, "utf8"));
  assert.ok(expected?.trace?.length && expected.finalHash, "Missing golden trace or hash");
  replay(battle, victory, expected);
});

test("replay golden campaign N1-N6", () => {
  const path = new URL("../_fixtures/campaign.golden.json", import.meta.url);
  const run = replayRun(campaign, JSON.parse(readFileSync(path, "utf8")));
  assert.equal(run.snapshot()?.screen, "victory");
  assert.deepEqual(run.snapshot()?.relics, ["start", "second"]);
  assert.ok(run.snapshot()?.deck[2]?.upgraded);
});

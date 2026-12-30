import { createRun, type Campaign } from "./map.ts";
import { createEngine, type Battle, type Command } from "./engine.ts";
import { canonical } from "./hash.ts";

export type Replay = ReturnType<ReturnType<typeof createEngine>["record"]>;

export function replay(battle: Battle, commands: readonly Command[], expected?: Replay): Replay {
  const engine = createEngine(battle);
  for (const [index, command] of commands.entries()) {
    if (!engine.dispatch(command)) {
      const turn = engine.snapshot()?.turn ?? 1;
      const trace = index ? engine.record().trace : [];
      // A changed shuffle may have diverged well before the rejected click.
      const where = expected && traceDifference(expected.trace, trace);
      throw new Error(`명령 거부 commands[${index}] ${where ?? `turn=${turn} trace[${trace.length}]`}`);
    }
  }
  const actual = engine.record();
  const difference = expected && firstDifference(expected, actual);
  if (difference) throw new Error(difference);
  return actual;
}

function traceDifference(expected: Replay["trace"], actual: Replay["trace"]): string | undefined {
  for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
    const left = expected[i];
    const right = actual[i];
    const where = `turn=${left?.turn ?? right?.turn} trace[${i}]`;
    if (!left || !right) return `${where} ${left ? "실제" : "기대"} 레코드 끝`;
    if (canonical(left) !== canonical(right)) {
      return `${where} 기대=${canonical(left)} 실제=${canonical(right)}`;
    }
  }
  return;
}

type RunRecord = ReturnType<ReturnType<typeof createRun>["record"]>;

export function replayRun(config: Campaign, expected: RunRecord) {
  const run = createRun(config);
  for (const [i, command] of expected.commands.entries()) {
    if (!run.dispatch(command)) {
      const trace = i ? run.record().trace : [];
      throw new Error("명령 거부 commands[" + i + "] " + (traceDifference(expected.trace, trace)
        ?? ("turn=" + (run.snapshot()?.battle?.turn ?? 0) + " trace[" + trace.length + "]")));
    }
  }
  const difference = firstDifference(expected, run.record());
  if (difference) throw new Error(difference);
  return run;
}

export function firstDifference(expected: Replay | RunRecord, actual: Replay | RunRecord): string | undefined {
  const difference = traceDifference(expected.trace, actual.trace);
  if (difference) return difference;
  const comparisons: string[] = [];
  let first: number | undefined;
  for (let i = 0; i < Math.max(expected.turns.length, actual.turns.length); i++) {
    const left = expected.turns[i];
    const right = actual.turns[i];
    const turn = left?.turn ?? right!.turn;
    const equal = left && right && left.turn === right.turn && left.hash === right.hash;
    if (!equal) first ??= turn;
    comparisons.push(`${turn}턴 ${equal ? "일치" : "불일치"}`);
  }
  if (first !== undefined || expected.finalHash !== actual.finalHash) {
    const where = first === undefined ? "최종 해시만" : `turn=${first}`;
    return `상태 단독 불일치 (${where}, trace 동일) ${comparisons.join(", ")} 최종 기대=${expected.finalHash} 실제=${actual.finalHash}`;
  }
  for (const key of ["engineVersion", "rngVersion", "contentVersion", "streams", "commands"] as const) {
    if (canonical(expected[key]) !== canonical(actual[key])) return `${key} 불일치`;
  }
  return;
}

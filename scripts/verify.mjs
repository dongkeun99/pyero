import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const arguments_ = process.argv.slice(2);
if (arguments_.length !== 2 || arguments_[0] !== "--actor" || !["claude", "codex"].includes(arguments_[1])) {
  console.error("사용법 오류: npm run verify -- --actor claude|codex");
  process.exit(2);
}

const actor = arguments_[1];
const root = resolve(import.meta.dirname, "..");
const node = process.execPath;
const steps = [
  [node, ["scripts/check-ownership.mjs", "--actor", actor, "--all"]],
  [node, ["scripts/check-ownership.mjs", "--actor", actor]],
  [node, ["node_modules/typescript/bin/tsc", "--noEmit"]],
  [node, ["--test", "tests/**/*.test.ts"]],
  [node, ["--test", "--test-name-pattern=replay golden", "tests/**/*.test.ts"]],
  [node, ["scripts/build.mjs"]],
  [node, ["scripts/smoke.mjs"]],
];

for (const [command, stepArguments] of steps) {
  const result = spawnSync(command, stepArguments, { cwd: root, stdio: "inherit" });
  if (result.error !== undefined) {
    console.error(`검증 명령 실행 실패: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

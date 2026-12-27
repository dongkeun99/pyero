import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const emptyLock = "tests/_fixtures/ownership/claude-active-empty.lock.json";
const conflictLock = "tests/_fixtures/ownership/claude-active-conflict.lock.json";
const expiredLock = "tests/_fixtures/ownership/claude-expired-conflict.lock.json";
const codexCommit = "tests/_fixtures/ownership/commit-codex.txt";
const missingAgentCommit = "tests/_fixtures/ownership/commit-missing-agent.txt";
const invalidAgentCommit = "tests/_fixtures/ownership/commit-invalid-agent.txt";

function run(...arguments_: readonly string[]) {
  const lockArguments = arguments_.includes("--test-lock-file") ? [] : ["--test-lock-file", emptyLock];
  return spawnSync(process.execPath, ["scripts/check-ownership.mjs", ...arguments_, ...lockArguments], {
    cwd: root,
    encoding: "utf8",
  });
}

test("올바른 소유자 경로는 통과한다", () => {
  const result = run("--actor", "codex", "--files", "scripts/build.mjs");
  assert.equal(result.status, 0, result.stderr);
});

test("다른 actor 소유 파일은 실패한다", () => {
  const result = run("--actor", "codex", "--files", "src/ui/main.ts");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /소유자는 claude/u);
});

test("미지정 경로는 deny 정책으로 실패한다", () => {
  const result = run("--actor", "codex", "--files", "unknown/file.txt");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /소유자가 지정되지 않은 경로/u);
});

test("상대 actor 락과 prefix 교집합이면 실패한다", () => {
  const result = run("--actor", "codex", "--files", "README.md", "--test-lock-file", conflictLock);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /상대 actor claude의 락 경로 README\.md와 교집합/u);
});

test("ignored 패턴은 검사 대상에서 제외한다", () => {
  const result = run("--actor", "codex", "--files", "dist/unknown.js,debug.log");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2개 ignored 제외/u);
});

test("actor 누락은 사용법 오류 2로 종료한다", () => {
  const result = run("--files", "scripts/build.mjs");
  assert.equal(result.status, 2);
  assert.match(result.stderr, /--actor claude\|codex가 필수/u);
});

test("--all 정책 감사는 actor와 상대 락 교집합을 검사하지 않는다", () => {
  const result = run(
    "--actor", "codex",
    "--all",
    "--test-files", "README.md",
    "--test-lock-file", conflictLock,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /전체 정책 감사/u);
});

test("만료된 상대 락은 경고하고 해제된 것으로 간주한다", () => {
  const result = run("--actor", "codex", "--files", "scripts/build.mjs", "--test-lock-file", expiredLock);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /해제된 것으로 간주/u);
});

test("커밋 모드는 Agent 트레일러 actor로 변경 파일을 검사한다", () => {
  const result = run(
    "--commit", "test-commit",
    "--test-files", "scripts/build.mjs",
    "--test-commit-message-file", codexCommit,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /커밋 트레일러 강제/u);
});

test("zero base range는 최초 커밋 검사 경로를 허용한다", () => {
  const result = run(
    "--range", "0000000000000000000000000000000000000000..root",
    "--test-files", "scripts/build.mjs",
    "--test-commit-message-file", codexCommit,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /커밋 트레일러 강제/u);
});

test("커밋 트레일러 actor와 다른 소유 파일은 실패한다", () => {
  const result = run(
    "--commit", "test-commit",
    "--test-files", "src/ui/main.ts",
    "--test-commit-message-file", codexCommit,
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /소유자는 claude/u);
});

test("Agent 트레일러가 없으면 커밋 검사가 실패한다", () => {
  const result = run(
    "--commit", "test-commit",
    "--test-files", "scripts/build.mjs",
    "--test-commit-message-file", missingAgentCommit,
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Agent: codex\|claude 트레일러가 정확히 하나/u);
});

test("Agent 트레일러 값이 이상하면 커밋 검사가 실패한다", () => {
  const result = run(
    "--range", "base..head",
    "--test-files", "scripts/build.mjs",
    "--test-commit-message-file", invalidAgentCommit,
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /robot는 codex 또는 claude여야/u);
});

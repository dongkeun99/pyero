import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const EXIT_VIOLATION = 1;
const EXIT_USAGE = 2;
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
const ZERO_SHA = /^0{40}$/u;
const LOCK_MODES = ["staged", "files", "commit", "range", "all"];

function usage(message) {
  if (message) console.error(`사용법 오류: ${message}`);
  console.error("사용법: node scripts/check-ownership.mjs [--actor claude|codex] [--all | --files a,b,c | --commit sha | --range base..head]");
  process.exit(EXIT_USAGE);
}

function parseArguments(arguments_) {
  let actor;
  let mode = "staged";
  let value;
  let testFiles;
  let testLockFile;
  let testCommitMessageFile;
  let selectedModes = 0;
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index];
    if (argument === "--actor") {
      actor = arguments_[++index];
    } else if (["--all", "--files", "--commit", "--range"].includes(argument)) {
      selectedModes += 1;
      mode = argument.slice(2);
      if (argument !== "--all") value = arguments_[++index];
    } else if (argument === "--test-files") {
      testFiles = arguments_[++index];
    } else if (argument === "--test-lock-file") {
      testLockFile = arguments_[++index];
    } else if (argument === "--test-commit-message-file") {
      testCommitMessageFile = arguments_[++index];
    } else {
      usage(`알 수 없는 인자: ${argument ?? "(없음)"}`);
    }
  }
  if (selectedModes > 1) usage("--all, --files, --commit, --range 중 하나만 지정할 수 있다.");
  if (mode !== "all" && mode !== "staged" && (typeof value !== "string" || value.length === 0)) usage(`--${mode} 값이 비어 있다.`);
  const commitMode = mode === "commit" || mode === "range";
  if (commitMode && actor !== undefined) usage(`--${mode}에서는 actor를 커밋 트레일러에서 읽는다.`);
  if (!commitMode && actor !== "claude" && actor !== "codex") usage("--actor claude|codex가 필수다.");
  if (testCommitMessageFile !== undefined && !commitMode) usage("--test-commit-message-file은 --commit/--range 테스트 전용이다.");
  return { actor, mode, value, testFiles, testLockFile, testCommitMessageFile };
}

function normalizePath(path) {
  return path.replaceAll("\\", "/").replace(/^\.\//u, "").replace(/\/+$/u, "");
}

function escapeRegularExpression(character) {
  return /[\\^$.*+?()[\]{}|]/u.test(character) ? `\\${character}` : character;
}

export function globMatches(pattern, candidate) {
  const normalizedPattern = normalizePath(pattern);
  let expression = "^";
  for (let index = 0; index < normalizedPattern.length; index += 1) {
    const character = normalizedPattern[index];
    if (character === "*" && normalizedPattern[index + 1] === "*") {
      const followsSlash = normalizedPattern[index + 2] === "/";
      expression += followsSlash ? "(?:.*/)?" : ".*";
      index += followsSlash ? 2 : 1;
    } else if (character === "*") {
      expression += "[^/]*";
    } else {
      expression += escapeRegularExpression(character ?? "");
    }
  }
  return new RegExp(`${expression}$`, "u").test(normalizePath(candidate));
}

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    console.error(`${label} 읽기 실패: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(EXIT_VIOLATION);
  }
}

function gitOutput(arguments_) {
  try {
    return execFileSync("git", arguments_, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    const detail = error instanceof Error && "stderr" in error ? String(error.stderr).trim() : String(error);
    throw new Error(`git 검사 대상 조회 실패 (${arguments_.join(" ")}): ${detail}`);
  }
}

function lines(output) {
  return output.split(/\r?\n/u).filter(Boolean);
}

function unique(values) {
  return [...new Set(values.map(normalizePath).filter(Boolean))];
}

function pathsIntersect(left, right) {
  return left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
}

function actorFromMessage(message, commit) {
  const lines_ = message.replaceAll("\r\n", "\n").split("\n");
  while (lines_.at(-1) === "") lines_.pop();
  const footer = [];
  for (let index = lines_.length - 1; index >= 0 && lines_[index] !== ""; index -= 1) footer.unshift(lines_[index]);
  const values = footer.map((line) => /^Agent:[ \t]*(\S+)[ \t]*$/iu.exec(line)?.[1]?.toLowerCase()).filter((value) => value !== undefined);
  if (values.length !== 1) throw new Error(`${commit}: Agent: codex|claude 트레일러가 정확히 하나 있어야 한다.`);
  const actor = values[0];
  if (actor !== "codex" && actor !== "claude") throw new Error(`${commit}: Agent 값 ${actor}는 codex 또는 claude여야 한다.`);
  return actor;
}

function validateLockPolicy(policy) {
  if (policy.locks?.expiryPolicy?.onExpired !== "warn-and-ignore") {
    throw new Error("소유권 정책 오류: locks.expiryPolicy.onExpired는 warn-and-ignore여야 한다.");
  }
  const appliesTo = policy.locks?.scope?.appliesTo;
  const excludedFrom = policy.locks?.scope?.excludedFrom;
  if (!Array.isArray(appliesTo) || !Array.isArray(excludedFrom)) {
    throw new Error("소유권 정책 오류: locks.scope.appliesTo와 excludedFrom은 배열이어야 한다.");
  }
  const combined = [...appliesTo, ...excludedFrom];
  if (combined.length !== LOCK_MODES.length || new Set(combined).size !== LOCK_MODES.length || !LOCK_MODES.every((mode) => combined.includes(mode))) {
    throw new Error(`소유권 정책 오류: locks.scope는 ${LOCK_MODES.join(", ")}를 중복 없이 정확히 한쪽에 선언해야 한다.`);
  }
  return { appliesTo: new Set(appliesTo), excludedFrom: new Set(excludedFrom) };
}

const options = parseArguments(process.argv.slice(2));
const root = resolve(import.meta.dirname, "..");
const policy = readJson(resolve(root, "config/ownership.json"), "소유권 정책");
if (policy.matching?.strategy !== "first-match-wins") {
  console.error("소유권 정책 오류: matching.strategy는 first-match-wins여야 한다.");
  process.exit(EXIT_VIOLATION);
}
let lockScope;
try {
  lockScope = validateLockPolicy(policy);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(EXIT_VIOLATION);
}

const violations = [];
let inspectedCount = 0;
let ignoredCount = 0;
const ownerFor = (path) => policy.rules.find((rule) => globMatches(rule.pattern, path))?.owner;

function inspect(paths, actor, enforceOwner, label = "") {
  const inspected = [];
  for (const path of unique(paths)) {
    if (policy.ignored.some((pattern) => globMatches(pattern, path))) {
      ignoredCount += 1;
      continue;
    }
    inspected.push(path);
    inspectedCount += 1;
    const owner = ownerFor(path);
    if (owner === undefined) violations.push(`${label}${path}: ${policy.unmatched.message}`);
    else if (enforceOwner && owner !== actor) violations.push(`${label}${path}: 소유자는 ${owner}이며 현재 actor ${actor}가 수정할 수 없다.`);
  }
  return inspected;
}

function inspectLock(inspected, actor, label = "") {
  const otherActor = actor === "claude" ? "codex" : "claude";
  const configuredPath = policy.locks.path.replace("{actor}", otherActor);
  const displayPath = normalizePath(options.testLockFile ?? configuredPath);
  let lock;
  try {
    lock = JSON.parse(readFileSync(resolve(root, displayPath), "utf8"));
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) violations.push(`${label}${displayPath}: 상대 락을 읽을 수 없다.`);
    return;
  }
  const expiresAt = typeof lock.expiresAt === "string" ? Date.parse(lock.expiresAt) : Number.NaN;
  if (Number.isNaN(expiresAt) || expiresAt <= Date.now()) {
    console.warn(`경고: ${otherActor} 락이 만료되었거나 만료 시각이 잘못되어 해제된 것으로 간주한다.`);
    return;
  }
  if (!Array.isArray(lock.paths)) {
    violations.push(`${label}${displayPath}: 상대 락의 paths가 배열이 아니다.`);
    return;
  }
  for (const path of inspected) {
    for (const value of lock.paths) {
      const lockedPath = normalizePath(String(value));
      if (pathsIntersect(path, lockedPath)) {
        violations.push(`${label}${path}: 상대 actor ${otherActor}의 락 경로 ${lockedPath}와 교집합이다.`);
        break;
      }
    }
  }
}

function commitFiles(commit) {
  if (options.testFiles !== undefined) return options.testFiles.split(",");
  return lines(gitOutput(["diff-tree", "--root", "--no-commit-id", "--name-only", "--diff-filter=ACMRD", "-r", "-m", commit]));
}

function commitMessage(commit) {
  if (options.testCommitMessageFile !== undefined) return readFileSync(resolve(root, options.testCommitMessageFile), "utf8");
  return gitOutput(["show", "-s", "--format=%B", commit]);
}

function commitsInRange(range) {
  if (options.testCommitMessageFile !== undefined) return [range];
  const separator = range.indexOf("..");
  if (separator <= 0 || range.indexOf("..", separator + 2) !== -1 || separator === range.length - 2) throw new Error(`잘못된 range 형식: ${range}`);
  const base = range.slice(0, separator);
  const head = range.slice(separator + 2);
  return lines(gitOutput(["rev-list", "--reverse", ZERO_SHA.test(base) || base === EMPTY_TREE ? head : range]));
}

try {
  if (options.mode === "commit" || options.mode === "range") {
    const commits = options.mode === "commit" ? [options.value] : commitsInRange(options.value);
    if (commits.length === 0) throw new Error(`${options.mode}에 검사할 커밋이 없다.`);
    for (const commit of commits) {
      const actor = actorFromMessage(commitMessage(commit), commit);
      const label = `[${commit} Agent:${actor}] `;
      const inspected = inspect(commitFiles(commit), actor, true, label);
      if (lockScope.appliesTo.has(options.mode)) inspectLock(inspected, actor, label);
      else if (!lockScope.excludedFrom.has(options.mode)) throw new Error(`${options.mode}: locks.scope에 선언되지 않은 검사 모드다.`);
    }
  } else {
    let candidates;
    if (options.testFiles !== undefined) candidates = options.testFiles.split(",");
    else if (options.mode === "files") candidates = options.value.split(",");
    else if (options.mode === "all") candidates = lines(gitOutput(["ls-files", "--cached", "--others", "--exclude-standard"]));
    else candidates = lines(gitOutput(["diff", "--cached", "--name-only", "--diff-filter=ACMRD"]));
    const inspected = inspect(candidates, options.actor, options.mode !== "all");
    if (lockScope.appliesTo.has(options.mode)) inspectLock(inspected, options.actor);
    else if (!lockScope.excludedFrom.has(options.mode)) throw new Error(`${options.mode}: locks.scope에 선언되지 않은 검사 모드다.`);
  }
} catch (error) {
  violations.push(error instanceof Error ? error.message : String(error));
}

for (const violation of violations) console.error(`위반: ${violation}`);
if (violations.length > 0) process.exit(EXIT_VIOLATION);
const label = options.mode === "all" ? "전체 정책 감사" : options.mode === "commit" || options.mode === "range" ? "커밋 트레일러 강제" : `actor ${options.actor}`;
console.log(`통과: ${inspectedCount}개 경로 검사, ${ignoredCount}개 ignored 제외 (${label}).`);

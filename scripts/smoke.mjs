import { lstat, readFile, readdir } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { cssReferences } from "./css-references.mjs";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const budgetBytes = 1024 * 1024;
const audioExtensions = new Set([".aac", ".flac", ".m4a", ".mp3", ".ogg", ".opus", ".wav"]);
const textExtensions = new Set([".css", ".html", ".js", ".json", ".map", ".svg"]);
const problems = [];

async function walk(directory) {
  const files = [];
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

function webPath(path) {
  return path.split(sep).join("/");
}

function references(content, extension) {
  const found = [];
  if (extension === ".html") {
    for (const tagMatch of content.matchAll(/<([a-z][a-z\d-]*)\b[^>]*>/giu)) {
      const tag = tagMatch[1]?.toLowerCase();
      const markup = tagMatch[0];
      for (const attributeMatch of markup.matchAll(/\b(src|href)\s*=\s*["']([^"']+)["']/giu)) {
        const attribute = attributeMatch[1]?.toLowerCase();
        if (attribute === "href" && (tag === "a" || tag === "area")) continue;
        found.push(attributeMatch[2]);
      }
    }
  } else if (extension === ".css") {
    found.push(...cssReferences(content));
  } else if (extension === ".js") {
    for (const match of content.matchAll(/(?:from\s*|import\s*)["']([^"']+)["']/gu)) found.push(match[1]);
  }
  return found.filter((value) => value !== undefined);
}

async function exactCase(path) {
  const relativePath = relative(dist, path);
  if (relativePath.startsWith("..") || resolve(path) === dist) return false;
  let current = dist;
  for (const segment of relativePath.split(sep)) {
    const names = await readdir(current);
    if (!names.includes(segment)) return false;
    current = resolve(current, segment);
  }
  return true;
}

let files;
try {
  files = await walk(dist);
} catch (error) {
  console.error(`smoke 실패: dist/를 읽을 수 없다. 먼저 빌드하라. ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

const dependencies = new Map();
let distBytes = 0;
for (const file of files) {
  distBytes += (await lstat(file)).size;
  const extension = extname(file).toLowerCase();
  if (!textExtensions.has(extension)) continue;
  const content = await readFile(file, "utf8");
  const targets = new Set();
  dependencies.set(file, targets);
  const eager = new Set(references(content, extension));
  // Validate lazy imports too, but only follow static edges for the initial budget.
  const all = new Set(eager);
  if (extension === ".js") {
    for (const match of content.matchAll(/import\s*\(\s*["']([^"']+)["']\s*\)/gu)) all.add(match[1]);
  }
  for (const reference of all) {
    if (/^(?:[a-z][a-z\d+.-]*:)?\/\//iu.test(reference)) {
      problems.push(`${webPath(relative(dist, file))}: 외부 CDN/원격 참조 ${reference}`);
      continue;
    }
    if (reference.startsWith("/")) {
      problems.push(`${webPath(relative(dist, file))}: 절대경로 참조 ${reference}`);
      continue;
    }
    if (/^(?:data:|#|mailto:|tel:)/iu.test(reference)) continue;
    const cleanReference = reference.split(/[?#]/u, 1)[0];
    if (!cleanReference) continue;
    const target = resolve(dirname(file), decodeURIComponent(cleanReference));
    try {
      const stats = await lstat(target);
      if (!stats.isFile()) problems.push(`${webPath(relative(dist, file))}: 참조 대상이 파일이 아님 ${reference}`);
      else if (!await exactCase(target)) problems.push(`${webPath(relative(dist, file))}: 경로 대소문자 불일치 ${reference}`);
      else if (eager.has(reference)) targets.add(target);
    } catch {
      problems.push(`${webPath(relative(dist, file))}: 참조 파일 없음 ${reference}`);
    }
  }
}

const entry = resolve(dist, "index.html");
if (!files.includes(entry)) problems.push("dist/index.html 없음");
const initial = new Set(files.includes(entry) ? [entry] : []);
let transferBytes = 0;
// Set iteration visits newly added targets once, including in cyclic graphs.
for (const file of initial) {
  for (const target of dependencies.get(file) ?? []) initial.add(target);
  if (!audioExtensions.has(extname(file).toLowerCase())) transferBytes += (await lstat(file)).size;
}
if (transferBytes > budgetBytes) console.warn(`경고: 음원을 제외한 전송량 ${transferBytes} bytes가 예산 ${budgetBytes} bytes를 초과한다.`);
for (const problem of problems) console.error(`위반: ${problem}`);
if (problems.length > 0) process.exit(1);
console.log(`smoke 통과: ${files.length}개 파일, 초기 전송량(음원 제외) ${transferBytes} bytes, dist 총량 ${distBytes} bytes`);

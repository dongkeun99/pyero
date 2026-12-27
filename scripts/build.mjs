import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(import.meta.dirname, "..");
const outputRoot = resolve(root, "dist");
const compiledRoot = resolve(outputRoot, ".compiled");
const entrySource = resolve(root, "src/ui/main.ts");
const templatePath = resolve(root, "index.html");
const publicRoot = resolve(root, "public");
const scriptToken = "{{PYERO_SCRIPT}}";
const stylesToken = "{{PYERO_STYLES}}";
const buildIdToken = "{{PYERO_BUILD_ID}}";
const buildId = process.env["PYERO_BUILD_ID"]?.trim() || "dev";

if (buildId.length > 128 || !/^[a-z\d._:+-]+$/iu.test(buildId)) {
  console.error("PYERO_BUILD_ID는 1~128자의 영문자, 숫자, 점, 밑줄, 콜론, 더하기, 빼기만 허용한다.");
  process.exit(1);
}

async function exists(path) {
  try {
    await readFile(path);
    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return false;
    throw error;
  }
}

async function filesBelow(directory) {
  const results = [];
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return results;
    throw error;
  }
  entries.sort((left, right) => left.name.localeCompare(right.name, "en"));
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) results.push(...await filesBelow(path));
    else if (entry.isFile()) results.push(path);
  }
  return results;
}

function webPath(path) {
  return path.split(sep).join("/");
}

function shortHash(parts) {
  const hash = createHash("sha256");
  for (const part of parts) {
    hash.update(String(Buffer.byteLength(part, "utf8")));
    hash.update(":");
    hash.update(part);
  }
  return hash.digest("hex").slice(0, 12);
}

const publicFiles = await filesBelow(publicRoot);
const reservedPublicPaths = publicFiles
  .map((path) => webPath(relative(publicRoot, path)))
  .filter((path) => path === "index.html" || path.startsWith("assets/"));
if (reservedPublicPaths.length > 0) {
  console.error(`public/ 예약 경로 충돌: ${reservedPublicPaths.join(", ")}. index.html과 assets/**는 빌드 전용이다.`);
  process.exit(1);
}

if (!await exists(entrySource) || !await exists(templatePath)) {
  const missing = [];
  if (!await exists(entrySource)) missing.push("src/ui/main.ts");
  if (!await exists(templatePath)) missing.push("index.html");
  console.error(`빌드 준비가 끝나지 않았다. Claude 소유 파일을 추가한 뒤 다시 실행하라: ${missing.join(", ")}`);
  process.exit(1);
}

const template = await readFile(templatePath, "utf8");
for (const token of [scriptToken, stylesToken, buildIdToken]) {
  if (!template.includes(token)) {
    console.error(`index.html 템플릿에 필수 토큰 ${token}이 없다. docs/contracts.md 계약을 확인하라.`);
    process.exit(1);
  }
}

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

const compiler = resolve(root, "node_modules/typescript/bin/tsc");
const compile = spawnSync(process.execPath, [compiler, "--project", resolve(root, "tsconfig.json"), "--outDir", compiledRoot], {
  cwd: root,
  encoding: "utf8",
});
if (compile.status !== 0) {
  process.stderr.write(compile.stdout);
  process.stderr.write(compile.stderr);
  process.exit(compile.status ?? 1);
}

const compiledSourceRoot = resolve(compiledRoot, "src");
const javascriptFiles = (await filesBelow(compiledSourceRoot)).filter((path) => extname(path) === ".js");
const javascriptContents = await Promise.all(javascriptFiles.map((path) => readFile(path, "utf8")));
const graphHash = shortHash(javascriptFiles.flatMap((path, index) => [webPath(relative(compiledSourceRoot, path)), javascriptContents[index] ?? ""]));
const mappedFiles = new Map();
for (const path of javascriptFiles) {
  const relativePath = webPath(relative(compiledSourceRoot, path));
  mappedFiles.set(relativePath, relativePath.replace(/\.js$/u, `.${graphHash}.js`));
}

for (let index = 0; index < javascriptFiles.length; index += 1) {
  const sourcePath = javascriptFiles[index];
  const oldRelative = webPath(relative(compiledSourceRoot, sourcePath));
  const newRelative = mappedFiles.get(oldRelative);
  let content = javascriptContents[index];
  content = content.replace(/((?:from\s*|import\s*)["']|import\s*\(\s*["'])(\.\.?\/[^"']+\.js)(["'])/gu, (match, prefix, specifier, quote) => {
    const base = new URL(specifier, `file:///assets/js/${oldRelative}`).pathname.replace(/^\/assets\/js\//u, "");
    const target = mappedFiles.get(base);
    if (target === undefined) return match;
    const fromDirectory = dirname(`/assets/js/${newRelative}`).replaceAll("\\", "/");
    let rewritten = relative(fromDirectory, `/assets/js/${target}`).replaceAll("\\", "/");
    if (!rewritten.startsWith(".")) rewritten = `./${rewritten}`;
    return `${prefix}${rewritten}${quote}`;
  });
  const destination = resolve(outputRoot, "assets/js", newRelative);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, content, "utf8");
}

const styleRoot = resolve(root, "styles");
const styleFiles = (await filesBelow(styleRoot)).filter((path) => extname(path) === ".css");
const styleParts = await Promise.all(styleFiles.map((path) => readFile(path, "utf8")));
const combinedStyles = styleParts.join("\n");
const styleName = `styles.${shortHash([combinedStyles])}.css`;
await mkdir(resolve(outputRoot, "assets"), { recursive: true });
await writeFile(resolve(outputRoot, "assets", styleName), combinedStyles, "utf8");

if (publicFiles.length > 0) await cp(publicRoot, outputRoot, { recursive: true, force: false, errorOnExist: true });

const entryRelative = webPath(relative(compiledSourceRoot, resolve(compiledRoot, "src/ui/main.js")));
const entryOutput = mappedFiles.get(entryRelative);
if (entryOutput === undefined) {
  console.error("고정 엔트리 src/ui/main.ts의 JavaScript 산출물을 찾지 못했다.");
  process.exit(1);
}
const html = template
  .replaceAll(scriptToken, `./assets/js/${entryOutput}`)
  .replaceAll(stylesToken, `./assets/${styleName}`)
  .replaceAll(buildIdToken, buildId);
const remainingToken = html.match(/\{\{PYERO_[A-Z\d_]+\}\}/u)?.[0];
if (remainingToken !== undefined) {
  console.error(`index.html 템플릿에 미치환 토큰 ${remainingToken}이 남았다.`);
  process.exit(1);
}
await writeFile(resolve(outputRoot, "index.html"), html, "utf8");
await rm(compiledRoot, { recursive: true, force: true });
console.log(`빌드 완료: dist/index.html, JS ${javascriptFiles.length}개, CSS ${styleFiles.length}개`);

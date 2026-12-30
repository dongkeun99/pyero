import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);

test("초기 전송량은 정적 참조만 한 번씩 세고 dist 총량과 별도로 예산을 검사한다", t => {
  const dir = mkdtempSync(join(tmpdir(), "pyero-smoke-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "scripts"));
  mkdirSync(join(dir, "dist"));
  for (const name of ["smoke.mjs", "css-references.mjs"]) {
    copyFileSync(new URL(`scripts/${name}`, root), join(dir, "scripts", name));
  }
  const initial = {
    "index.html": '<script src="a.js"></script><link rel="stylesheet" href="a.css">',
    "a.js": 'import "./b.js"; import("./lazy.js");',
    "b.js": 'import "./a.js";',
    "a.css": 'body { background: url(pic.png), url(pic.png?v=1), url(sound.wav); }',
    "pic.png": "abc",
  };
  const size = Object.values(initial).join("").length;
  const large = " ".repeat(1024 * 1024);
  const files = { ...initial, "lazy.js": large, "unused.js": large, "sound.wav": large };
  for (const [name, data] of Object.entries(files)) writeFileSync(join(dir, "dist", name), data);
  const run = () => spawnSync(process.execPath, ["scripts/smoke.mjs"], { cwd: dir, encoding: "utf8" });
  const before = run();
  assert.equal(before.status, 0, before.stderr);
  assert.ok(before.stdout.includes(`초기 전송량(음원 제외) ${size} bytes, dist 총량 ${size + 3 * large.length} bytes`));
  assert.doesNotMatch(before.stderr, /예산/);
  writeFileSync(join(dir, "dist", "pic.png"), large);
  const after = run();
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stderr, /예산 1048576 bytes를 초과/);
});

test("CSS 주석 안의 url()과 @import는 정적 참조가 아니다", () => {
  const source = [
    "/* url(ghost.png) */",
    "/* @import 'ghost.css'; */",
    ".real { background: url('./real.png'); }",
    ".literal { background: url('literal/*kept*/.png'); }",
    "@import './real.css';",
  ].join("\n");
  const program = [
    "import { cssReferences } from './scripts/css-references.mjs';",
    `process.stdout.write(JSON.stringify(cssReferences(${JSON.stringify(source)})));`,
  ].join("\n");
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", program], {
    cwd: root,
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '["./real.png","literal/*kept*/.png","./real.css"]');
});

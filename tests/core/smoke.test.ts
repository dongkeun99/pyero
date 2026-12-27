import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);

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

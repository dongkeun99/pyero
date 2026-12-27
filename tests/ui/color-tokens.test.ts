/**
 * 색 토큰 계약 검사.
 *
 * 범용 CSS 유효성 검사가 아니다 (의존성 0 제약에서는 불가능하다 — reviews/0005 F-6).
 * 이 프로젝트가 실제로 의존하는 좁은 계약만 본다.
 *
 *   1. 필수 색 custom property 가 라이트/다크 양쪽에 모두 정의되어 있는가
 *   2. 각 값이 유효한 16진 색인가
 *   3. 알려진 전경/배경 쌍이 WCAG 2.1 AA 일반 텍스트 기준 4.5:1 이상인가
 *
 * 2번이 있는 이유: `--rust-dim: #b9norm` 이라는 유효하지 않은 값을 썼을 때
 * 빌드·타입검사·smoke 가 전부 통과했다 (reviews/0004 S-2). CSS 는 잘못된
 * 선언을 조용히 무시하므로 어떤 기존 검사에도 걸리지 않는다.
 */

import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const CSS_PATH = new URL("../../styles/base.css", import.meta.url);

/** 양 테마에 반드시 있어야 하는 색 토큰. 치수·폰트 토큰은 대상이 아니다. */
const REQUIRED_COLOR_TOKENS = [
  "ink",
  "ink-dim",
  "ink-faint",
  "base",
  "panel",
  "panel-edge",
  "rust",
  "rust-dim",
  "warn",
  "coolant",
] as const;

/** 작은 일반 텍스트로 쓰이는 전경/배경 쌍. 4.5:1 이상이어야 한다. */
const CONTRAST_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["ink", "base"],
  ["ink", "panel"],
  ["ink-dim", "base"],
  ["ink-dim", "panel"],
  ["ink-faint", "base"],
  ["ink-faint", "panel"],
  ["rust", "base"],
  ["coolant", "base"],
  ["coolant", "panel"],
  ["warn", "base"],
];

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** 여는 중괄호 위치부터 짝이 맞는 닫는 중괄호까지의 내용을 돌려준다. */
function blockAfter(source: string, marker: string): string {
  const markerAt = source.indexOf(marker);
  assert.notEqual(markerAt, -1, `CSS 에서 ${marker} 를 찾지 못했다`);
  const open = source.indexOf("{", markerAt);
  assert.notEqual(open, -1, `${marker} 뒤에 여는 중괄호가 없다`);
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  throw new Error(`${marker} 블록의 닫는 중괄호를 찾지 못했다`);
}

function declarations(block: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/giu)) {
    const name = match[1];
    const value = match[2];
    if (name === undefined || value === undefined) continue;
    // 값 뒤에 붙은 /* ... */ 주석을 떼어낸다.
    found.set(name, value.replace(/\/\*[\s\S]*?\*\//gu, "").trim());
  }
  return found;
}

function channel(hex: string, at: number): number {
  const body = hex.slice(1);
  const wide = body.length >= 6;
  const slice = wide ? body.slice(at * 2, at * 2 + 2) : body[at]!.repeat(2);
  return Number.parseInt(slice, 16) / 255;
}

function luminance(hex: string): number {
  const linear = [0, 1, 2].map((at) => {
    const value = channel(hex, at);
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const css = readFileSync(CSS_PATH, "utf8");
const themes: ReadonlyArray<readonly [string, Map<string, string>]> = [
  ["dark", declarations(blockAfter(css, ":root {"))],
  ["light", declarations(blockAfter(css, ':root:not([data-theme="dark"])'))],
];

for (const [theme, tokens] of themes) {
  test(`${theme} 테마에 필수 색 토큰이 모두 있다`, () => {
    for (const name of REQUIRED_COLOR_TOKENS) {
      assert.ok(tokens.has(name), `${theme}: --${name} 가 정의되어 있지 않다`);
    }
  });

  test(`${theme} 테마의 색 토큰 값이 전부 유효한 16진 색이다`, () => {
    for (const name of REQUIRED_COLOR_TOKENS) {
      const value = tokens.get(name);
      assert.ok(
        value !== undefined && HEX.test(value),
        `${theme}: --${name} 의 값 ${String(value)} 이 유효한 16진 색이 아니다. ` +
          "CSS 는 잘못된 선언을 조용히 무시하므로 다른 검사로는 잡히지 않는다.",
      );
    }
  });

  test(`${theme} 테마의 텍스트 대비가 WCAG AA(4.5:1) 를 만족한다`, () => {
    for (const [foreground, background] of CONTRAST_PAIRS) {
      const fg = tokens.get(foreground)!;
      const bg = tokens.get(background)!;
      const ratio = contrast(fg, bg);
      assert.ok(
        ratio >= 4.5,
        `${theme}: --${foreground}(${fg}) on --${background}(${bg}) = ` +
          `${ratio.toFixed(2)}:1 로 4.5:1 미만이다`,
      );
    }
  });

  test(`${theme} 테마에서 흰 글자 배경은 --rust-dim 기준으로 4.5:1 이상이다`, () => {
    // .skip-link 와 .btn--primary 는 흰 글자를 쓴다. --rust 는 다크에서 3.70:1 로
    // 미달이므로 --rust-dim 을 써야 한다 (reviews/0005 F-2).
    const ratio = contrast("#ffffff", tokens.get("rust-dim")!);
    assert.ok(ratio >= 4.5, `${theme}: #fff on --rust-dim = ${ratio.toFixed(2)}:1`);
  });
}

test("흰 글자 배경에 --rust 를 직접 쓰지 않는다", () => {
  // --rust 는 텍스트 색으로는 충분하지만(다크 base 대비 5.08:1) 흰 글자의
  // 배경으로는 3.70:1 이라 미달이다. 회귀를 막는다.
  const whiteOnRust = contrast("#ffffff", themes[0]![1].get("rust")!);
  assert.ok(
    whiteOnRust < 4.5,
    "--rust 가 흰 글자에 충분해졌다면 이 테스트의 전제를 다시 검토하라",
  );
  for (const selector of [".skip-link", ".btn--primary"]) {
    const block = blockAfter(css, selector);
    assert.ok(
      !/background:\s*var\(--rust\)\s*[;/]/u.test(block),
      `${selector} 가 흰 글자 배경으로 --rust 를 쓴다. --rust-dim 을 써라.`,
    );
  }
});

export function stripCssComments(content) {
  let result = "";
  let quote;
  let index = 0;

  while (index < content.length) {
    const character = content[index];
    const next = content[index + 1];

    if (quote !== undefined) {
      result += character;
      if (character === "\\" && next !== undefined) {
        result += next;
        index += 2;
        continue;
      }
      if (character === quote) quote = undefined;
      index += 1;
      continue;
    }

    if (character === '"' || character === "'") {
      quote = character;
      result += character;
      index += 1;
      continue;
    }

    if (character === "/" && next === "*") {
      index += 2;
      while (index < content.length && !(content[index] === "*" && content[index + 1] === "/")) {
        if (content[index] === "\n" || content[index] === "\r") result += content[index];
        index += 1;
      }
      if (index < content.length) index += 2;
      continue;
    }

    result += character;
    index += 1;
  }

  return result;
}

export function cssReferences(content) {
  const uncommented = stripCssComments(content);
  const found = [];
  for (const match of uncommented.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/giu)) found.push(match[1]);
  for (const match of uncommented.matchAll(/@import\s+["']([^"']+)["']/giu)) found.push(match[1]);
  return found.filter((value) => value !== undefined);
}

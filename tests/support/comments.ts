type CommentSyntax = "c" | "yaml";

export function syntaxFor(file: string): CommentSyntax | null {
  if (/\.(ts|tsx|json|jsonc)$/.test(file)) {
    return "c";
  }
  if (/\.ya?ml$/.test(file)) {
    return "yaml";
  }
  return null;
}

const REFERENCE_DIRECTIVE = /^\/\/\/\s*<reference\b/;

type Comment = { end: number; counts: boolean };

function lineOf(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function lineEnd(source: string, index: number): number {
  const end = source.indexOf("\n", index);
  return end === -1 ? source.length : end;
}

function stepInQuote(char: string, quote: string, syntax: CommentSyntax) {
  if (char === "\\" && syntax !== "yaml") {
    return { advance: 2, quote };
  }
  const closes = char === quote || (char === "\n" && quote !== "`");
  return { advance: 1, quote: closes ? null : quote };
}

function isQuoteChar(char: string, syntax: CommentSyntax): boolean {
  return char === "'" || char === '"' || (syntax === "c" && char === "`");
}

function isYamlApostrophe(source: string, index: number, syntax: CommentSyntax): boolean {
  return syntax === "yaml" && source.charAt(index) === "'" && /\w/.test(source.charAt(index - 1));
}

function lineCommentAt(source: string, index: number, syntax: CommentSyntax): Comment | null {
  const pair = source.slice(index, index + 2);
  if (syntax === "c" && pair === "//") {
    const lineStart = source.lastIndexOf("\n", index) + 1;
    const text = source.slice(lineStart, lineEnd(source, index)).trim();
    return { end: lineEnd(source, index), counts: !REFERENCE_DIRECTIVE.test(text) };
  }
  const startsLine = index === 0 || /\s/.test(source.charAt(index - 1));
  const isYaml = syntax === "yaml" && source.charAt(index) === "#" && startsLine;
  return isYaml ? { end: lineEnd(source, index), counts: true } : null;
}

function blockCommentAt(source: string, index: number, syntax: CommentSyntax): Comment | null {
  if (syntax === "yaml" || source.slice(index, index + 2) !== "/*") {
    return null;
  }
  const end = source.indexOf("*/", index + 2);
  return { end: end === -1 ? source.length : end + 2, counts: true };
}

export function findComments(source: string, syntax: CommentSyntax): number[] {
  const found: number[] = [];
  let index = 0;
  let quote: string | null = null;
  while (index < source.length) {
    const char = source.charAt(index);
    if (quote) {
      const step = stepInQuote(char, quote, syntax);
      index += step.advance;
      quote = step.quote;
      continue;
    }
    if (char === "\\" && syntax === "c") {
      index += 2;
      continue;
    }
    if (isQuoteChar(char, syntax)) {
      quote = isYamlApostrophe(source, index, syntax) ? null : char;
      index += 1;
      continue;
    }
    const comment = lineCommentAt(source, index, syntax) ?? blockCommentAt(source, index, syntax);
    if (comment?.counts) {
      found.push(lineOf(source, index));
    }
    index = comment ? comment.end : index + 1;
  }
  return found;
}

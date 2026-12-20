import { resolveImport, type SourceSet } from "./source";

type ExportKinds = Record<string, string>;

const KINDS = "const|let|var|function|class|type|interface|enum";
const DECLARATION = new RegExp(
  `^export\\s+(?:declare\\s+)?(?:async\\s+)?(${KINDS})\\s+([A-Za-z_$][\\w$]*)`,
  "gm",
);
const LIST = /^export\s+(?:type\s+)?\{([^}]*)\}(?:\s*from\s*["']([^"']+)["'])?/gm;
const STAR = /^export\s+(?:type\s+)?\*(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*from\s*["']([^"']+)["']/gm;
const DEFAULT = /^export\s+default\b/m;

function localKind(text: string, name: string): string {
  const escaped = name.replace(/\$/g, "\\$");
  const pattern = new RegExp(
    `^(?:export\\s+)?(?:declare\\s+)?(?:async\\s+)?(${KINDS})\\s+${escaped}\\b`,
    "m",
  );
  return pattern.exec(text)?.[1] ?? "unknown";
}

function listKinds(
  match: RegExpMatchArray,
  file: string,
  context: { sources: SourceSet; trail: readonly string[] },
): ExportKinds {
  const [, body = "", specifier] = match;
  const target = specifier ? resolveImport(file, specifier, context.sources.files) : null;
  const targetKinds = target ? exportKinds(target, context.sources, context.trail) : {};
  const text = context.sources.read(file);
  const items = body
    .split(",")
    .map((item) => item.trim().replace(/^type\s+/, ""))
    .filter(Boolean);
  return Object.fromEntries(
    items.map((item) => {
      const [original = "", exported = original] = item.split(/\s+as\s+/);
      const kind = specifier ? (targetKinds[original] ?? "unknown") : localKind(text, original);
      return [exported, kind];
    }),
  );
}

function starKinds(
  match: RegExpMatchArray,
  file: string,
  context: { sources: SourceSet; trail: readonly string[] },
): ExportKinds {
  const [, alias, specifier = ""] = match;
  if (alias) {
    return { [alias]: "namespace" };
  }
  const target = resolveImport(file, specifier, context.sources.files);
  if (!target) {
    return {};
  }
  const kinds = exportKinds(target, context.sources, context.trail);
  return Object.fromEntries(Object.entries(kinds).filter(([name]) => name !== "default"));
}

export function exportKinds(
  file: string,
  sources: SourceSet,
  trail: readonly string[] = [],
): ExportKinds {
  if (trail.includes(file)) {
    return {};
  }
  const text = sources.read(file);
  const context = { sources, trail: [...trail, file] };
  const declared = [...text.matchAll(DECLARATION)].map((match) => [match[2] ?? "", match[1] ?? ""]);
  const lists = [...text.matchAll(LIST)].map((match) => listKinds(match, file, context));
  const stars = [...text.matchAll(STAR)].map((match) => starKinds(match, file, context));
  const fallback = DEFAULT.test(text) ? { default: "default" } : {};
  return Object.assign({}, ...stars, ...lists, fallback, Object.fromEntries(declared));
}

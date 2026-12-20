import { importTargets, type ImportTarget, type SourceSet } from "./source";

type Graph = ReadonlyMap<string, readonly string[]>;

type Walk = { done: Set<string>; trail: string[] };

function visit(node: string, graph: Graph, walk: Walk): string[] | null {
  const at = walk.trail.indexOf(node);
  if (at !== -1) {
    return [...walk.trail.slice(at), node];
  }
  if (walk.done.has(node)) {
    return null;
  }
  walk.trail.push(node);
  for (const next of graph.get(node) ?? []) {
    const cycle = visit(next, graph, walk);
    if (cycle) {
      return cycle;
    }
  }
  walk.trail.pop();
  walk.done.add(node);
  return null;
}

export function findCycle(graph: Graph): string[] | null {
  const walk: Walk = { done: new Set(), trail: [] };
  for (const node of graph.keys()) {
    const cycle = visit(node, graph, walk);
    if (cycle) {
      return cycle;
    }
  }
  return null;
}

export function importGraph(sources: SourceSet): Graph {
  return new Map(
    [...sources.files].map((file) => [
      file,
      importTargets(file, sources).flatMap((entry) => (entry.target ? [entry.target] : [])),
    ]),
  );
}

function layerOf(file: string): string {
  return file.split("/")[1] ?? "";
}

function violationOf(file: string, entry: ImportTarget): string | null {
  const layer = layerOf(file);
  if (!entry.specifier.startsWith(".")) {
    return layer === "react" && entry.specifier === "react"
      ? null
      : `${file}: imports package ${entry.specifier}`;
  }
  if (entry.target === null) {
    return `${file}: cannot resolve ${entry.specifier}`;
  }
  return layer === "core" && layerOf(entry.target) !== "core"
    ? `${file}: core imports ${entry.target}`
    : null;
}

export function directionViolations(file: string, sources: SourceSet): string[] {
  const layer = layerOf(file);
  if (layer !== "core" && layer !== "react") {
    return [`${file}: lives outside src/core and src/react`];
  }
  return importTargets(file, sources).flatMap((entry) => violationOf(file, entry) ?? []);
}

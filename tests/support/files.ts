import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const SKIPPED = [".git", "node_modules", "dist", "pnpm-lock.yaml"];

export function listFiles(base: string, skipped: readonly string[], prefix = ""): string[] {
  return readdirSync(join(base, prefix)).flatMap((name) => {
    const path = prefix ? `${prefix}/${name}` : name;
    if (skipped.includes(name)) {
      return [];
    }
    return statSync(join(base, path)).isDirectory() ? listFiles(base, skipped, path) : [path];
  });
}

export function handWritten(): string[] {
  return listFiles(ROOT, SKIPPED);
}

export function read(file: string): string {
  return readFileSync(join(ROOT, file), "utf8");
}

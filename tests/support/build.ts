import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { listFiles, ROOT } from "./files";

export function emitBuild(): string {
  const cache = join(ROOT, "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = mkdtempSync(join(cache, "build-"));
  execFileSync(
    join(ROOT, "node_modules", ".bin", "tsc"),
    ["-p", "tsconfig.build.json", "--outDir", out],
    {
      cwd: ROOT,
      encoding: "utf8",
    },
  );
  return out;
}

export function removeBuild(out: string): void {
  rmSync(out, { recursive: true, force: true });
}

export function gzipBytes(text: string): number {
  return gzipSync(text).length;
}

export function coreJavaScript(out: string): string {
  const core = join(out, "core");
  return listFiles(core, [])
    .filter((file) => file.endsWith(".js"))
    .map((file) => readFileSync(join(core, file), "utf8"))
    .join("\n");
}

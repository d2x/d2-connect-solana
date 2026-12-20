const FORBIDDEN_SCRIPTS = ["preinstall", "install", "postinstall", "prepare"];
const EXACT_VERSION = /^\d+\.\d+\.\d+$/;
const MINIMUM_RELEASE_AGE = 30240;

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value))
    : {};
}

function dependencyViolations(pkg: Record<string, unknown>): string[] {
  const found: string[] = [];
  if (Object.keys(recordOf(pkg["dependencies"])).length > 0) {
    found.push("dependencies must be absent or empty");
  }
  if (Object.keys(recordOf(pkg["peerDependencies"])).join() !== "react") {
    found.push("peerDependencies must hold exactly react");
  }
  if (recordOf(recordOf(pkg["peerDependenciesMeta"])["react"])["optional"] !== true) {
    found.push("react peer dependency must be optional");
  }
  for (const [name, version] of Object.entries(recordOf(pkg["devDependencies"]))) {
    if (typeof version !== "string" || !EXACT_VERSION.test(version)) {
      found.push(`devDependency ${name} must be pinned to an exact version`);
    }
  }
  return found;
}

export function packageViolations(value: unknown): string[] {
  const pkg = recordOf(value);
  const found = dependencyViolations(pkg);
  const scripts = Object.keys(recordOf(pkg["scripts"]));
  for (const name of FORBIDDEN_SCRIPTS.filter((script) => scripts.includes(script))) {
    found.push(`script ${name} is forbidden`);
  }
  if (Object.keys(recordOf(pkg["exports"])).join() !== ".,./react") {
    found.push("exports must be exactly . and ./react");
  }
  return found;
}

export function workspaceViolations(text: string): string[] {
  const age = Number(/^minimumReleaseAge:\s*(\d+)\s*$/m.exec(text)?.[1] ?? 0);
  const found: string[] = [];
  if (age < MINIMUM_RELEASE_AGE) {
    found.push(`minimumReleaseAge must be at least ${MINIMUM_RELEASE_AGE}`);
  }
  if (/minimumReleaseAgeExclude/.test(text)) {
    found.push("minimumReleaseAgeExclude is forbidden");
  }
  return found;
}

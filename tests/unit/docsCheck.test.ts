import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../../scripts/docs/check.mjs", import.meta.url));
const dirs: string[] = [];

function siteRoot() {
  const dir = mkdtempSync(join(tmpdir(), "docs-check-"));

  dirs.push(dir);
  mkdirSync(join(dir, "src", "components"), { recursive: true });
  return dir;
}

const run = (root: string) =>
  spawnSync(process.execPath, [script, `--root=${root}`], { encoding: "utf8" });

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("docs:check", () => {
  it("passes a site with no component docs directory", () => {
    const result = run(siteRoot());

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("no component docs in this site — nothing to check");
  });

  it("fails an existing component docs directory that holds nothing to check", () => {
    const root = siteRoot();

    mkdirSync(join(root, "src", "component-docs", "content", "components"), { recursive: true });
    const result = run(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("docs:check found nothing to check");
  });
});

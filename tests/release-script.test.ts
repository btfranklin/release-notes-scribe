import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

describe("release script", () => {
  it("moves the corresponding major tag for every semantic release", () => {
    const fixture = mkdtempSync(join(tmpdir(), "release-notes-scribe-release-"));
    const logPath = join(fixture, "calls.jsonl");
    const fakeExecutable = `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const tool = require("node:path").basename(process.argv[1]);
const args = process.argv.slice(2);
appendFileSync(process.env.RELEASE_TEST_LOG, JSON.stringify([tool, ...args]) + "\\n");
if (tool === "git" && args.join(" ") === "rev-parse --abbrev-ref HEAD") {
  process.stdout.write("main\\n");
}
`;

    try {
      for (const command of ["git", "npm"]) {
        const path = join(fixture, command);
        writeFileSync(path, fakeExecutable);
        chmodSync(path, 0o755);
      }

      execFileSync(
        process.execPath,
        ["scripts/release.mjs", "v7.8.9", "--skip-tests"],
        {
          cwd: root,
          env: {
            ...process.env,
            PATH: `${fixture}:${process.env.PATH ?? ""}`,
            RELEASE_TEST_LOG: logPath,
          },
          stdio: "pipe",
        }
      );

      const calls = readFileSync(logPath, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line) as string[]);

      expect(calls).toContainEqual(["git", "push", "origin", "v7.8.9"]);
      expect(calls).toContainEqual(["git", "tag", "-f", "v7"]);
      expect(calls).toContainEqual(["git", "push", "-f", "origin", "v7"]);
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
});

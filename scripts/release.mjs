import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

function run(cmd, args, options = {}) {
  execFileSync(cmd, args, { stdio: "inherit", ...options });
}

function output(cmd, args, options = {}) {
  return execFileSync(cmd, args, { encoding: "utf8", ...options }).trim();
}

function die(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
if (!args.length) {
  die("Usage: node scripts/release.mjs <tag> [--skip-tests]");
}

const tag = args[0];
const skipTests = args.includes("--skip-tests");
const unknownArgs = args.slice(1).filter((arg) => arg !== "--skip-tests");

if (unknownArgs.length) {
  die(`Unknown release option(s): ${unknownArgs.join(", ")}`);
}

if (!/^v\d+\.\d+\.\d+([+-][0-9A-Za-z.-]+)?$/.test(tag)) {
  die("Tag must match vMAJOR.MINOR.PATCH (e.g., v0.1.0). Prerelease/build ok.");
}

const version = tag.slice(1);

const pkg = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8")
);
const currentVersion = pkg?.version ?? "";

const status = output("git", ["status", "--porcelain"]);
if (status) {
  die("Working tree is not clean. Commit or stash changes before releasing.");
}

const existingTag = output("git", ["tag", "--list", tag]);
if (existingTag) {
  die(`Tag ${tag} already exists.`);
}

const branch = output("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
if (branch !== "main") {
  console.warn(`Warning: releasing from branch '${branch}', expected 'main'.`);
}

if (currentVersion !== version) {
  run("npm", ["version", "--no-git-tag-version", version]);
} else {
  console.log(`package.json already at ${version}; skipping version update.`);
}

if (!skipTests) {
  run("npm", ["test"]);
}

run("npm", ["run", "build"]);

run("git", ["add", "package.json", "package-lock.json", "dist/"]);

const postStatus = output("git", ["status", "--porcelain"]);
if (postStatus) {
  run("git", ["commit", "-m", `chore: release ${tag}`]);
} else {
  console.log("No changes to commit after version/build steps.");
}

run("git", ["tag", "-a", tag, "-m", tag]);
run("git", ["push", "origin", "HEAD"]);
run("git", ["push", "origin", tag]);

const majorMatch = /^v(\d+)\./.exec(tag);
if (!majorMatch) {
  die("Unable to derive major tag from version.");
}
const majorTag = `v${majorMatch[1]}`;
run("git", ["tag", "-f", majorTag]);
run("git", ["push", "-f", "origin", majorTag]);

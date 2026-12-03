const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const script = path.join(__dirname, "prepare-fork-release.sh");

test("releasing the fork preserves patches, rejects conflicts, and skips published tags", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "fork-release-test-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const upstream = path.join(directory, "upstream");
  const fork = path.join(directory, "fork");
  const bin = path.join(directory, "bin");
  const outputs = path.join(directory, "outputs");
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const commit = (repo, message) => {
    git(repo, "add", ".");
    git(
      repo,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.invalid",
      "commit",
      "-m",
      message,
    );
    return git(repo, "rev-parse", "HEAD");
  };
  const write = (repo, name, content) => fs.writeFileSync(path.join(repo, name), content);
  const prepare = (tag, published = "") => {
    fs.writeFileSync(outputs, "");
    const result = spawnSync("bash", [script], {
      cwd: fork,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: bin + path.delimiter + process.env.PATH,
        UPSTREAM_REPOSITORY: "pingdotgg/t3code",
        GITHUB_REPOSITORY: "CHARLIEVA/liltea-workbench",
        GITHUB_OUTPUT: outputs,
        MOCK_UPSTREAM: tag,
        MOCK_PUBLISHED: published,
      },
    });
    return { ...result, outputs: fs.readFileSync(outputs, "utf8") };
  };

  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, "gh"),
    '#!/bin/sh\ncase "$1" in api) printf "%s\\n" "$MOCK_UPSTREAM";; release) printf "%s\\n" "$MOCK_PUBLISHED";; esac\n',
    { mode: 0o700 },
  );
  git(directory, "init", "-b", "main", upstream);
  fs.mkdirSync(path.join(upstream, ".github/workflows"), { recursive: true });
  write(upstream, ".github/workflows/upstream.yml", "upstream CI\n");
  write(upstream, "cache.txt", "upstream cache\n");
  commit(upstream, "base");
  git(upstream, "tag", "v0.1.13");

  git(directory, "clone", "--no-tags", upstream, fork);
  git(fork, "config", `url.${upstream}.insteadOf`, "https://github.com/pingdotgg/t3code.git");
  write(fork, "cache.txt", "fork cache indicator\n");
  fs.unlinkSync(path.join(fork, ".github/workflows/upstream.yml"));
  write(fork, ".github/workflows/fork.yml", "fork CI\n");
  const firstBuild = commit(fork, "fork");
  const first = prepare("v0.1.13");
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.outputs, new RegExp(`commit=${firstBuild}`));

  write(upstream, ".github/workflows/upstream.yml", "changed upstream CI\n");
  write(upstream, "upstream.txt", "new upstream feature\n");
  const upstreamCommit = commit(upstream, "stable update");
  git(upstream, "tag", "v0.1.14");
  const updated = prepare("v0.1.14", "v0.1.13");
  assert.equal(updated.status, 0, updated.stderr);
  const merged = git(fork, "rev-parse", "HEAD");
  assert.equal(git(fork, "rev-parse", "HEAD^2"), upstreamCommit);
  assert.equal(fs.readFileSync(path.join(fork, "cache.txt"), "utf8"), "fork cache indicator\n");
  assert.equal(fs.readFileSync(path.join(fork, "upstream.txt"), "utf8"), "new upstream feature\n");
  assert.equal(fs.existsSync(path.join(fork, ".github/workflows/upstream.yml")), false);

  write(upstream, "cache.txt", "incompatible cache change\n");
  commit(upstream, "conflicting update");
  git(upstream, "tag", "v0.1.15");
  const conflict = prepare("v0.1.15", "v0.1.14");
  assert.equal(conflict.status, 1, conflict.stderr);
  assert.equal(conflict.outputs, "");
  assert.equal(git(fork, "rev-parse", "HEAD"), merged);
  assert.equal(git(fork, "status", "--porcelain"), "");

  const published = prepare("v0.1.14", "v0.1.14");
  assert.equal(published.status, 0, published.stderr);
  assert.equal(published.outputs, "");
  assert.equal(prepare("v0.1.13", "v0.1.14").status, 1);
  assert.equal(prepare("v0.1.16-nightly.20261203.1").status, 1);
});

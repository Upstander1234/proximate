// verifyDelegateJobs.mjs: two delegated jobs at once keep their own worktree, branch and changes.
// Runs tools/delegate/delegate.sh in a temporary git repo with a fake worker hook, so no AI or network is used.
// Run: node src/scripts/verifyDelegateJobs.mjs
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawn } from "node:child_process";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DELEGATE = readFileSync(join(ROOT, "tools/delegate/delegate.sh"), "utf8");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${name}${ok ? "" : "  " + detail}`); };

const base = mkdtempSync(join(tmpdir(), "proximate-delegate-"));
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
const runJob = (cwd, args, env) => new Promise((resolve) => {
  const p = spawn("bash", ["tools/delegate/delegate.sh", ...args], { cwd, env: { ...process.env, ...env } });
  let out = "", err = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { err += d; });
  p.on("close", (code) => resolve({ code, out, err }));
});

try {
  // A repo with one committed file and uncommitted work: a tracked edit and an untracked file.
  mkdirSync(join(base, "tools/delegate"), { recursive: true });
  mkdirSync(join(base, "briefs"), { recursive: true });
  writeFileSync(join(base, "tools/delegate/delegate.sh"), DELEGATE);
  writeFileSync(join(base, "base.txt"), "base\n");
  git(base, "init", "-q");
  git(base, "config", "user.email", "delegate-check@example.invalid");
  git(base, "config", "user.name", "Delegate Check");
  git(base, "add", "tools/delegate/delegate.sh", "base.txt");
  git(base, "commit", "-q", "-m", "base");
  writeFileSync(join(base, "base.txt"), "base\nuncommitted tracked edit\n");
  writeFileSync(join(base, "untracked.txt"), "uncommitted untracked file\n");
  writeFileSync(join(base, "briefs/a.md"), "# Job A\n\n## Checks\n- test -f job-a.txt\n");
  writeFileSync(join(base, "briefs/b.md"), "# Job B\n\n## Checks\n- test -f job-b.txt\n");
  writeFileSync(join(base, "briefs/slow.md"), "# Slow job\n");

  const hook = join(base, "fake-worker.sh");
  writeFileSync(hook, `#!/usr/bin/env bash
set -e
id="$(basename "$DELEGATE_RUN_DIR")"
git branch --show-current > "$DELEGATE_RUN_DIR/worker-branch"
case "$id" in
  a-*) printf 'job A change\\n' > job-a.txt ;;
  b-*) printf 'job B change\\n' > job-b.txt ;;
  slow-*) sleep 1; printf 'slow change\\n' > job-slow.txt ;;
  *) printf 'unknown job\\n' > job-unknown.txt ;;
esac
`);
  chmodSync(hook, 0o755);

  const env = { DELEGATE_WT: join(base, "wt-home"), DELEGATE_RUNS: join(base, "runs"), DELEGATE_WORKER_HOOK: hook };

  // Two jobs start at the same time from the same tree.
  const [a, b] = await Promise.all([
    runJob(base, ["run", "cline", "briefs/a.md"], env),
    runJob(base, ["run", "cline", "briefs/b.md"], env),
  ]);
  check("job A finishes", a.code === 0, a.err || a.out);
  check("job B finishes", b.code === 0, b.err || b.out);
  const idA = a.out.split(/\r?\n/)[0].trim();
  const idB = b.out.split(/\r?\n/)[0].trim();
  check("the two jobs have different run ids", !!idA && !!idB && idA !== idB, `${idA} / ${idB}`);
  check("the two jobs have different worktrees", readFileSync(join(base, "runs", idA, "worktree"), "utf8").trim() !== readFileSync(join(base, "runs", idB, "worktree"), "utf8").trim());
  const branchA = readFileSync(join(base, "runs", idA, "worker-branch"), "utf8").trim();
  const branchB = readFileSync(join(base, "runs", idB, "worker-branch"), "utf8").trim();
  check("job A works on its own delegate branch", branchA === `delegate/${idA}`, branchA);
  check("job B works on its own delegate branch", branchB === `delegate/${idB}`, branchB);
  check("the two jobs use different branches", branchA !== branchB);
  const branches = git(base, "branch", "--list", "delegate/*");
  check("both delegate branches exist in the repo", branches.includes(branchA) && branches.includes(branchB), branches);
  check("neither job changed the main tree while running", readFileSync(join(base, "base.txt"), "utf8") === "base\nuncommitted tracked edit\n"
    && readFileSync(join(base, "untracked.txt"), "utf8") === "uncommitted untracked file\n" && !existsSync(join(base, "job-a.txt")) && !existsSync(join(base, "job-b.txt")));

  // Apply both results: both sets of changes and the original uncommitted work survive together.
  const applyA = await runJob(base, ["apply", idA], env);
  const applyB = await runJob(base, ["apply", idB], env);
  check("job A's patch applies", applyA.code === 0, applyA.err || applyA.out);
  check("job B's patch applies", applyB.code === 0, applyB.err || applyB.out);
  check("both job changes are kept together", readFileSync(join(base, "job-a.txt"), "utf8") === "job A change\n"
    && readFileSync(join(base, "job-b.txt"), "utf8") === "job B change\n");
  check("the original uncommitted tracked edit is kept", readFileSync(join(base, "base.txt"), "utf8") === "base\nuncommitted tracked edit\n");
  check("the original untracked file is kept", readFileSync(join(base, "untracked.txt"), "utf8") === "uncommitted untracked file\n");

  // A second job in the same tree is refused while the first is active.
  const slow = runJob(base, ["run", "cline", "briefs/slow.md"], env);
  const runsDir = join(base, "runs");
  let slowId = null;
  for (let i = 0; i < 100 && !slowId; i++) {
    for (const name of readdirSync(runsDir)) if (name.startsWith("slow-") && existsSync(join(runsDir, name, "active.lock"))) slowId = name;
    if (!slowId) await new Promise((r) => setTimeout(r, 50));
  }
  check("the slow job holds its tree lock", !!slowId);
  const second = slowId ? await runJob(base, ["retry", slowId, "do not start twice"], env) : { code: 0, err: "", out: "" };
  check("a second job in the same tree is refused", second.code !== 0 && /already running a job in this tree/.test(second.err + second.out), second.err || second.out);
  const slowDone = await slow;
  check("the first job still finishes normally", slowDone.code === 0, slowDone.err || slowDone.out);
  check("the lock is released after the job", slowId && !existsSync(join(runsDir, slowId, "active.lock")));

  // Clean removes each worktree and its branch.
  const cleanA = await runJob(base, ["clean", idA], env);
  const cleanB = await runJob(base, ["clean", idB], env);
  const cleanSlow = slowId ? await runJob(base, ["clean", slowId], env) : { code: 0, err: "", out: "" };
  check("clean removes job A's worktree and branch", cleanA.code === 0, cleanA.err || cleanA.out);
  check("clean removes job B's worktree and branch", cleanB.code === 0, cleanB.err || cleanB.out);
  check("clean removes the slow job's worktree and branch", cleanSlow.code === 0, cleanSlow.err || cleanSlow.out);
  check("no job branches remain after clean", git(base, "branch", "--list", "delegate/*") === "");
} finally {
  try { rmSync(base, { recursive: true, force: true }); } catch { /* temp cleanup */ }
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

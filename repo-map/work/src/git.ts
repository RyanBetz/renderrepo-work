import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { Fault } from "./contracts.js";

export const ACCESS = {
  will: [
    "Store the canonical path you selected",
    "Read Git HEAD, branch, dirty status and a bounded status list from that path",
    "Read a bounded `git show --stat` for a submitted commit that already exists in that repository"
  ],
  willNot: [
    "Scan home directories or search for repositories",
    "Write files, run tests, or execute task text, notes or evidence as commands",
    "Fetch URLs or follow evidence references",
    "Read workspace key files as repository content",
    "Treat agent-reported check output as verified proof"
  ]
};

export type GitSnapshot = {
  repository: string;
  exists: boolean;
  directory: boolean;
  git: boolean;
  head: string | null;
  branch: string | null;
  dirty: boolean | null;
  status: string[];
  truncated: boolean;
  fingerprint: string | null;
  commit: { id: string; present: boolean; stat: string[]; truncated: boolean } | null;
};

const STATUS_BOUND = 40;
const STAT_BOUND = 40;

function git(cwd: string, args: string[]) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: 4000,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin:/opt/homebrew/bin",
      GIT_TERMINAL_PROMPT: "0",
      GIT_OPTIONAL_LOCKS: "0",
      LANG: "C"
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
}

function lines(value: string, bound: number) {
  const all = value.split("\n").map(line => line.replace(/\r$/, "")).filter(Boolean);
  return { items: all.slice(0, bound), truncated: all.length > bound };
}

export function bindRepository(input: string, workspace: string) {
  if (input.includes("\0") || !isAbsolute(input))
    throw new Fault(400, "invalid_input", "Repository path must be an absolute path with no NUL");
  if (!existsSync(input))
    throw new Fault(400, "invalid_input", "Repository path does not exist");
  let real: string;
  try { real = realpathSync(input); }
  catch { throw new Fault(400, "invalid_input", "Repository path could not be resolved"); }
  if (!statSync(real).isDirectory())
    throw new Fault(400, "invalid_input", "Repository path must be a directory");
  let homeDir = "";
  try { homeDir = realpathSync(homedir()); } catch { homeDir = homedir(); }
  if (real === "/" || real === homeDir)
    throw new Fault(400, "invalid_input", "Select a repository directory, not a home or root directory");
  if (workspace) {
    const home = existsSync(workspace) ? realpathSync(workspace) : resolve(workspace);
    if (real === home || real.startsWith(home + "/"))
      throw new Fault(400, "invalid_input", "Repository path cannot be the workspace or a directory inside it");
  }
  return real;
}

export function inspectRepository(path: string | null, commit?: string): GitSnapshot | { registered: false; access: typeof ACCESS } {
  if (!path) return { registered: false, access: ACCESS };
  const snapshot: GitSnapshot = {
    repository: path, exists: existsSync(path), directory: false, git: false,
    head: null, branch: null, dirty: null, status: [], truncated: false, fingerprint: null, commit: null
  };
  if (!snapshot.exists) return snapshot;
  try { snapshot.directory = statSync(path).isDirectory(); }
  catch { return snapshot; }
  if (!snapshot.directory) return snapshot;
  const inside = git(path, ["rev-parse", "--is-inside-work-tree"]);
  if (inside.status !== 0 || inside.stdout.trim() !== "true") return snapshot;
  snapshot.git = true;
  const head = git(path, ["rev-parse", "HEAD"]);
  if (head.status === 0) snapshot.head = head.stdout.trim();
  const branch = git(path, ["branch", "--show-current"]);
  if (branch.status === 0) snapshot.branch = branch.stdout.trim() || null;
  const status = git(path, ["status", "--porcelain"]);
  if (status.status === 0) {
    const parsed = lines(status.stdout, STATUS_BOUND);
    snapshot.status = parsed.items;
    snapshot.truncated = parsed.truncated;
    snapshot.dirty = parsed.items.length > 0;
    const diff = git(path, ["diff", "HEAD", "--no-color"]);
    const hash = createHash("sha256");
    hash.update(snapshot.head ?? "");
    hash.update("\0");
    hash.update(parsed.items.join("\n"));
    hash.update("\0");
    if (diff.status === 0) hash.update(diff.stdout.slice(0, 1_000_000));
    for (const line of parsed.items.filter(item => item.startsWith("?? ")).slice(0, 20)) {
      const relative = line.slice(3);
      if (!relative || relative.includes("\0") || relative.startsWith("/") || relative.split("/").includes("..")) continue;
      const file = join(path, relative);
      try {
        const real = realpathSync(file);
        if (real !== path && !real.startsWith(path + "/")) continue;
        if (!lstatSync(file).isFile()) continue;
        hash.update(relative);
        hash.update(readFileSync(file).subarray(0, 64_000));
      } catch { /* unreadable untracked files stay out of the fingerprint */ }
    }
    snapshot.fingerprint = hash.digest("hex");
  }
  if (commit) {
    const present = git(path, ["cat-file", "-e", commit + "^{commit}"]).status === 0;
    const shown = present ? git(path, ["show", "--stat", "--format=", "--no-color", commit]) : null;
    const parsed = shown && shown.status === 0 ? lines(shown.stdout, STAT_BOUND) : { items: [], truncated: false };
    snapshot.commit = { id: commit, present, stat: parsed.items, truncated: parsed.truncated };
  }
  return snapshot;
}

export function sameTree(left: GitSnapshot | null, right: GitSnapshot | null) {
  if (!left || !right) return left === right;
  return left.head === right.head && left.dirty === right.dirty &&
    left.fingerprint === right.fingerprint &&
    left.status.join("\n") === right.status.join("\n");
}

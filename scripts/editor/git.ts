/**
 * The little git the hosted editor needs: which branch it is on, the last commit, whether the working tree is
 * clean, and committing the one file a save changed; and, for both modes, reading files as they were at the
 * commit that is live (deployed.ts). Runs the git binary with execFile (never a shell), never pushes.
 */
import { execFile } from "node:child_process";

export interface GitAuthor {
  name: string;
  email: string;
}

export interface CommitInfo {
  hash: string;
  subject: string;
  /** ISO 8601 committer date. */
  date: string;
}

function git(root: string, args: string[], env: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      "git",
      // No hooks, no signing, no pager: the server commits unattended in a locked-down container.
      ["-C", root, "-c", "core.hooksPath=/dev/null", "-c", "commit.gpgsign=false", "-c", "core.pager=cat", ...args],
      { env: { ...process.env, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...env }, maxBuffer: 10_000_000 },
      (error, stdout, stderr) => {
        if (error) reject(new Error(`git ${args[0]} failed: ${(stderr || error.message).trim()}`));
        else resolve(stdout);
      },
    );
  });
}

/** The checked-out branch, or null when HEAD is detached. */
export async function currentBranch(root: string): Promise<string | null> {
  const name = (await git(root, ["symbolic-ref", "--short", "-q", "HEAD"]).catch(() => "")).trim();
  return name || null;
}

/** The commit HEAD points at, or null in a repository with no commits yet. */
export async function lastCommit(root: string): Promise<CommitInfo | null> {
  const out = await git(root, ["log", "-1", "--format=%h%x00%s%x00%cI"]).catch(() => "");
  if (!out.trim()) return null;
  const [hash, subject, date] = out.trim().split("\0");
  return { hash, subject, date };
}

/** Every path with uncommitted changes (staged, unstaged, or untracked and not ignored). */
export async function uncommittedFiles(root: string): Promise<string[]> {
  const out = await git(root, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
  const files: string[] = [];
  const entries = out.split("\0").filter(Boolean);
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    files.push(entry.slice(3));
    // A rename or copy is followed by its original path.
    if (entry[0] === "R" || entry[0] === "C") i++;
  }
  return files;
}

/** Commits exactly `files` (repository-relative) with `message` as `author`; returns the new commit. */
export async function commitFiles(root: string, files: string[], message: string, author: GitAuthor): Promise<CommitInfo> {
  const env = { GIT_AUTHOR_NAME: author.name, GIT_AUTHOR_EMAIL: author.email, GIT_COMMITTER_NAME: author.name, GIT_COMMITTER_EMAIL: author.email };
  await git(root, ["add", "--", ...files]);
  await git(root, ["commit", "--no-verify", "--quiet", "-m", message, "--only", "--", ...files], env);
  const commit = await lastCommit(root);
  if (!commit) throw new Error("git commit made no commit");
  return commit;
}

/** Puts `files` back to what the last commit has (index and working tree). */
export async function restoreFiles(root: string, files: string[]): Promise<void> {
  await git(root, ["restore", "--source=HEAD", "--staged", "--worktree", "--", ...files]);
}

/**
 * The full hash of `ref` when it names a commit in HEAD's history, else null. `ref` must be a plain hex hash
 * (4 to 40 characters), so nothing from outside can reach git as an option or a revision expression.
 */
export async function commitInHistory(root: string, ref: string): Promise<string | null> {
  if (!/^[0-9a-f]{4,40}$/i.test(ref)) return null;
  const full = (await git(root, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]).catch(() => "")).trim();
  if (!/^[0-9a-f]{40,64}$/.test(full)) return null;
  const inHistory = await git(root, ["merge-base", "--is-ancestor", full, "HEAD"]).then(
    () => true,
    () => false,
  );
  return inHistory ? full : null;
}

/** Files under `paths` that differ between `commit` and the working tree (tracked files; untracked ones aren't listed). */
export async function filesChangedSince(root: string, commit: string, paths: string[]): Promise<Set<string>> {
  const out = await git(root, ["diff", "--name-only", "-z", "--no-renames", commit, "--", ...paths]);
  return new Set(out.split("\0").filter(Boolean));
}

/** Every file under `paths` at `commit`. */
export async function filesAt(root: string, commit: string, paths: string[]): Promise<Set<string>> {
  const out = await git(root, ["ls-tree", "-r", "-z", "--name-only", commit, "--", ...paths]);
  return new Set(out.split("\0").filter(Boolean));
}

/** A file's text at `commit`, or null when it didn't exist there. */
export async function fileAt(root: string, commit: string, file: string): Promise<string | null> {
  return git(root, ["show", `${commit}:${file}`]).catch(() => null);
}

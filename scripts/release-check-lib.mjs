// Helpers of scripts/release-check.mjs, kept apart so their behaviour is testable
// (scripts/release-check.test.mjs) without running the release gate itself.
import { execSync } from "node:child_process";

// The repository-wide lint prints thousands of findings; the default execSync
// maxBuffer (1 MiB) turns that output into ENOBUFS and hides the real reason a
// check failed. A larger buffer only changes how much output is captured: the
// pass/fail decision still comes from the child's exit status.
export const MAX_BUFFER = 256 * 1024 * 1024;

// Generous per-command limit: the commercial E2E and the production builds take
// minutes on a developer machine. A timeout kills the child, which still fails the check.
export const DEFAULT_TIMEOUT_MS = 1_800_000;

export function createRunner(root, exec = execSync) {
  return function run(command, timeout = DEFAULT_TIMEOUT_MS) {
    return exec(command, {
      cwd: root,
      encoding: "utf8",
      timeout,
      stdio: "pipe",
      maxBuffer: MAX_BUFFER,
    });
  };
}

// As on origin/main: when git is not available the check is skipped (passes).
export function envFileNotTracked(run) {
  try {
    return run("git ls-files .env").trim() === "";
  } catch {
    return true;
  }
}

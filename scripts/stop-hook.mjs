#!/usr/bin/env node
// Stop hook (references/update.md): at the end of each Claude turn, asks
// Claude to run the update skill when commits since a model's pin changed a
// file the model draws. Checks each HEAD once, so it asks at most once per
// HEAD. FLOWCHART_HOOK=off disables it. It never fails the turn: any error
// means no ask.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { changes } from "./changes.mjs";

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

// Returns the reason to keep Claude working, or null to let it stop.
// `check` is changes.mjs's changes(); tests pass a stand-in.
export function decide({ cwd, stop_hook_active: active }, check = changes) {
  if (active || process.env.FLOWCHART_HOOK === "off" || !cwd) return null;
  let root, head, state;
  try {
    root = git(cwd, "rev-parse", "--show-toplevel");
    if (!existsSync(join(root, "flowchart"))) return null;
    head = git(root, "rev-parse", "HEAD");
    state = join(git(root, "rev-parse", "--absolute-git-dir"), "flowchart-hook");
  } catch {
    return null; // not a git repo, or no commit yet
  }
  const dir = join(root, "flowchart");
  // The HEAD last checked: nothing new to look at until it moves.
  const checked = existsSync(state) ? readFileSync(state, "utf8").trim() : "";
  if (checked === head) return null;

  const behind = [];
  let failed = false;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".workflow.json")).sort()) {
    const path = join(dir, file);
    let doc, r;
    try {
      doc = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      continue; // an unreadable model is the render check's job; it must not silence the others
    }
    try {
      r = check(path, doc);
    } catch {
      failed = true; // a git error, perhaps transient: this model is checked again next turn
      continue;
    }
    const drawn = r.citedChanged ?? [];
    if ((r.status === "behind" || r.status === "diverged") && drawn.length > 0) {
      behind.push(`flowchart/${file} (${drawn.slice(0, 5).join(", ")}${drawn.length > 5 ? ", ..." : ""})`);
    }
  }
  // With nothing to ask and a failed check, leave this HEAD unrecorded so the
  // next turn retries. Otherwise record it: an ask must never repeat each turn.
  if (behind.length === 0 && failed) return null;
  try {
    writeFileSync(state, head + "\n");
  } catch {
    return null;
  }
  if (behind.length === 0) return null;
  return (
    `Flowchart: commits since the pinned commit changed files these models draw: ${behind.join("; ")}. ` +
    "Run the flowchart update skill (/flowchart:update) now, then finish. " +
    "If the user does not want it now, finish without it; this reminder will not repeat for this commit."
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, "utf8"));
  } catch {
    process.exit(0);
  }
  try {
    const reason = decide(input);
    if (reason) process.stdout.write(JSON.stringify({ decision: "block", reason }));
  } catch {
    // never fail the user's turn over the flowchart
  }
}

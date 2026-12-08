#!/usr/bin/env node
// Lists every part of a product (docs/PLAN.md P5-1): crons, CI, routes, pages,
// CLI commands, scripts, tools, services, hooks, apps, Claude Code skills and
// playbook docs, one entry per part with its file and line. Rules per ecosystem, no AI.
// Reads tracked files only, and skips vendored and example code. Fails on an empty inventory or a stack it has no
// rules for, so a product it can't read never passes at 0 of 0.
//
//   node scripts/inventory.mjs [repo-root] [--rev=<commit>] [--json]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

// Manifests of stacks with no rules here. Any of these fails the inventory.
export const UNKNOWN_STACKS = [
  [/(^|\/)go\.mod$/, "Go"],
  [/(^|\/)Cargo\.toml$/, "Rust"],
  [/(^|\/)Gemfile$/, "Ruby"],
  [/(^|\/)pom\.xml$/, "Java (Maven)"],
  [/(^|\/)composer\.json$/, "PHP"],
  [/(^|\/)mix\.exs$/, "Elixir"],
  [/\.csproj$/, ".NET"],
  [/(^|\/)Package\.swift$/, "Swift"],
  [/(^|\/)pubspec\.yaml$/, "Dart"],
];

// npm scripts that only serve development, not the product. Build, start and
// deploy scripts stay: they are how the product is made and shipped.
export const DEV_SCRIPTS = new Set([
  "dev", "test", "lint", "format", "preview", "typecheck", "type-check", "prepare",
  "postinstall", "preinstall", "watch", "clean", "coverage", "storybook", "e2e",
]);

const CODE = /\.(sh|bash|py|mjs|cjs|js|ts|mts|cts|tsx|jsx|rb|pl)$/;
const TEST = /(^|\/)(tests?|__tests__|fixtures?)\/|\.(test|spec)\.[^/]+$|(^|\/)test_[^/]+\.py$/;
const CRON_FILE = /\.(sh|bash|ya?ml|cron)$|(^|\/)(crontab|Dockerfile)[^/]*$/;
const CRON = /(?:^|[\s"'=])(@(?:hourly|daily|weekly|monthly|yearly|reboot)|(?:[\d*][\d*/,-]*\s+){4}[\d*][\d*/,-]*)\s+[^\s#]/;
// a schedule given as a YAML or TOML value: `cron: '0 3 * * *'`, `schedule = "..."`
const CRON_VALUE = /\b(?:cron|schedule)["']?\s*[:=]\s*["']((?:[\d*][\d*/,-]*\s+){4}[\d*][\d*/,-]*)["']/;
const MAX_BYTES = 1024 * 1024;
// Code that belongs to someone else or only illustrates: never a part, never a stack.
const VENDORED = /(^|\/)(node_modules|vendor|third_party|examples?)\//;

const lineOf = (text, index) => text.slice(0, index).split("\n").length;
// `match` says what a box must cite to draw the part (references/coverage.md):
// "line" its own line, "file" any line of its file, "folder" any file in `folder`.
const entry = (kind, name, file, line, match = "line", folder) =>
  ({ id: `${kind}:${name}`, kind, name, file, line, match, ...(folder ? { folder } : {}) });

// Each rule takes (files, read) and returns entries. `read` returns the text
// of a tracked file, or "" when it is binary or too large.
export const RULES = {
  // vercel.json crons
  vercelCrons(files, read) {
    const out = [];
    for (const f of files.filter((f) => basename(f) === "vercel.json")) {
      const t = read(f);
      let crons;
      try { crons = JSON.parse(t).crons; } catch { continue; }
      for (const c of Array.isArray(crons) ? crons : []) {
        if (!c || typeof c.path !== "string") continue;
        const i = t.indexOf(`"${c.path}"`);
        out.push(entry("cron", `${c.path} (${c.schedule})`, f, i < 0 ? 1 : lineOf(t, i)));
      }
    }
    return out;
  },
  // crontab lines in scripts, compose files, workflow schedules
  cronLines(files, read) {
    const out = [];
    for (const f of files.filter((f) => (CRON_FILE.test(f) || CODE.test(f)) && !TEST.test(f))) {
      const anyLine = CRON_FILE.test(f);
      const seen = new Map(); // a second identical schedule in one file gets " #2", and so on
      read(f).split("\n").forEach((l, i) => {
        // shell comments are skipped; in code files only a line that says "cron" counts
        if (anyLine ? /^\s*#/.test(l) : !/cron/i.test(l)) return;
        // a quoted schedule value counts in config files only; in code it is usually an example in a comment
        const m = l.match(CRON) || (anyLine && l.match(CRON_VALUE));
        if (!m) return;
        const key = `${m[1].replace(/\s+/g, " ")} ${f}`;
        const n = (seen.get(key) || 0) + 1;
        seen.set(key, n);
        out.push(entry("cron", n > 1 ? `${key} #${n}` : key, f, i + 1));
      });
    }
    return out;
  },
  // GitHub Actions workflows
  ciWorkflows(files, read) {
    return files
      .filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f))
      .map((f) => {
        const t = read(f);
        const m = t.match(/^name:\s*(.+)$/m);
        return entry("ci", basename(f), f, m ? lineOf(t, m.index) : 1, "file");
      });
  },
  // Next.js app and pages routers, middleware
  nextjs(files) {
    const roots = new Set(files.filter((f) => /(^|\/)next\.config\.[cm]?[jt]s$/.test(f)).map((f) => dirname(f)));
    const out = [];
    for (const f of files) {
      if (TEST.test(f)) continue;
      const root = [...roots].find((r) => f.startsWith(r === "." ? "" : r + "/"));
      if (root === undefined) continue;
      const rel = root === "." ? f : f.slice(root.length + 1);
      const url = (p) => ("/" + p.split("/").filter((s) => !/^\(.*\)$/.test(s)).join("/")).replace(/\/index$/, "") || "/";
      let m;
      if ((m = rel.match(/^(?:src\/)?app\/(?:(.*)\/)?route\.[cm]?[jt]sx?$/))) out.push(entry("route", url(m[1] || ""), f, 1, "file"));
      else if ((m = rel.match(/^(?:src\/)?app\/(?:(.*)\/)?page\.[cm]?[jt]sx?$/))) out.push(entry("page", url(m[1] || ""), f, 1, "file"));
      else if ((m = rel.match(/^(?:src\/)?pages\/(api\/.*)\.[cm]?[jt]sx?$/))) out.push(entry("route", url(m[1]), f, 1, "file"));
      else if ((m = rel.match(/^(?:src\/)?pages\/(?!_)(.*)\.[cm]?[jt]sx?$/))) out.push(entry("page", url(m[1]), f, 1, "file"));
      else if (/^(?:src\/)?(middleware|proxy|instrumentation)\.[cm]?[jt]s$/.test(rel)) out.push(entry("middleware", f, f, 1, "file"));
    }
    return out;
  },
  // Vercel functions outside Next.js: <project>/api/**
  vercelFunctions(files) {
    const next = files.filter((f) => /(^|\/)next\.config\./.test(f)).map((f) => dirname(f));
    const pkgs = new Set(files.filter((f) => basename(f) === "package.json").map((f) => dirname(f)));
    return files
      .filter((f) => {
        const m = f.match(/^(?:(.*)\/)?api\/.+\.[cm]?[jt]s$/);
        if (!m || TEST.test(f)) return false;
        const root = m[1] || ".";
        return pkgs.has(root) && !next.includes(root);
      })
      .map((f) => entry("route", f.replace(/\.[cm]?[jt]s$/, ""), f, 1, "file"));
  },
  // Express, Hono, Flask, FastAPI style route declarations
  routeDecls(files, read) {
    const out = [];
    // `api.get("/x")` in a client is a call, not a route: only server objects, and no components
    // the path starts with "/", so Express settings reads like app.get("env") are not routes
    const js = /\b(?:app|router|hono)\.(get|post|put|patch|delete|all)\(\s*["'`](\/[^"'`]*)/g;
    const py = /@(?:app|router|bp|blueprint|api)\.(get|post|put|patch|delete|route|websocket)\(\s*["']([^"']+)/g;
    for (const f of files.filter((f) => CODE.test(f) && !TEST.test(f) && !/\.[jt]sx$/.test(f))) {
      const t = read(f);
      for (const m of t.matchAll(f.endsWith(".py") ? py : js)) {
        out.push(entry("route", `${m[1].toUpperCase()} ${m[2]} ${f}`, f, lineOf(t, m.index)));
      }
    }
    return out;
  },
  // Python CLIs: argparse subcommands, click and typer commands
  pythonCli(files, read) {
    const out = [];
    for (const f of files.filter((f) => f.endsWith(".py") && !TEST.test(f))) {
      const t = read(f);
      for (const m of t.matchAll(/add_parser\(\s*["']([\w:.-]+)["']/g)) {
        out.push(entry("cli", `${m[1]} ${f}`, f, lineOf(t, m.index)));
      }
      for (const m of t.matchAll(/@[\w.]+\.command\(\s*(?:["']([\w-]+)["'])?[^)]*\)\s*\n(?:\s*@.*\n)*\s*(?:async\s+)?def\s+(\w+)/g)) {
        out.push(entry("cli", `${m[1] || m[2].replace(/_/g, "-")} ${f}`, f, lineOf(t, m.index)));
      }
    }
    return out;
  },
  // pyproject entry points
  pyprojectScripts(files, read) {
    const out = [];
    for (const f of files.filter((f) => basename(f) === "pyproject.toml")) {
      const lines = read(f).split("\n");
      let on = false;
      lines.forEach((l, i) => {
        if (/^\s*\[/.test(l)) on = /^\s*\[(project\.scripts|tool\.poetry\.scripts)\]/.test(l);
        else if (on) {
          const m = l.match(/^\s*([\w.-]+)\s*=/);
          if (m) out.push(entry("cli", m[1], f, i + 1));
        }
      });
    }
    return out;
  },
  // package.json scripts (product ones) and bins
  npm(files, read) {
    const out = [];
    for (const f of files.filter((f) => basename(f) === "package.json" && !TEST.test(f))) {
      const t = read(f);
      let pkg;
      try { pkg = JSON.parse(t); } catch { continue; }
      const where = dirname(f);
      const at = (key, after) => {
        const start = t.indexOf(`"${after}"`);
        const i = t.indexOf(`"${key}"`, start < 0 ? 0 : start);
        return i < 0 ? 1 : lineOf(t, i);
      };
      for (const k of Object.keys(pkg.scripts || {})) {
        if (!DEV_SCRIPTS.has(k)) out.push(entry("npm-script", `${where} ${k}`, f, at(k, "scripts")));
      }
      const bin = typeof pkg.bin === "string" ? { [pkg.name]: pkg.bin } : pkg.bin || {};
      for (const k of Object.keys(bin)) out.push(entry("cli", k, f, at(k, "bin")));
    }
    return out;
  },
  // files in scripts/ and bin/ folders, and executable files anywhere
  // (outside tools/, dot-folders and build-tool wrappers)
  scriptFolders(files, read, executables) {
    const inFolder = (f) => /(^|\/)(scripts|bin)\/[^/]+$/.test(f) && (CODE.test(f) || !/\.[^/]+$/.test(basename(f)));
    const runnable = (f) => executables.has(f) && !/^tools\/|(^|\/)\.(?!github\/)[^/]+\/|(^|\/)(gradlew|mvnw)(\.bat)?$/.test(f);
    return files.filter((f) => !TEST.test(f) && (inFolder(f) || runnable(f))).map((f) => entry("script", f, f, 1, "file"));
  },
  // one entry per tool in a top-level tools/ folder
  tools(files) {
    const byTool = new Map();
    for (const f of files) {
      const m = f.match(/^tools\/([^/]+)\/(.+)$/);
      if (m && !TEST.test(f)) (byTool.get(m[1]) || byTool.set(m[1], []).get(m[1])).push(f);
    }
    return [...byTool].map(([name, fs]) => {
      const main = fs.find((f) => /\/README\.md$/i.test(f)) || fs.find((f) => CODE.test(f)) || fs[0];
      return entry("tool", name, main, 1, "folder", `tools/${name}`);
    });
  },
  // compose services, Procfile processes, Dockerfiles, Workers, systemd units
  services(files, read) {
    const out = [];
    for (const f of files) {
      const b = basename(f);
      if (/^(docker-)?compose[^/]*\.ya?ml$/.test(b)) {
        const lines = read(f).split("\n");
        let on = false, indent = -1;
        lines.forEach((l, i) => {
          if (/^services:\s*$/.test(l)) { on = true; indent = -1; return; }
          if (on && /^\S/.test(l)) on = false;
          const m = on && l.match(/^(\s+)([\w.-]+):\s*$/);
          if (m && (indent < 0 || m[1].length === indent)) { indent = m[1].length; out.push(entry("service", `${m[2]} ${f}`, f, i + 1)); }
        });
      } else if (b === "Procfile") {
        read(f).split("\n").forEach((l, i) => {
          const m = l.match(/^([\w-]+):/);
          if (m) out.push(entry("service", `${m[1]} ${f}`, f, i + 1));
        });
      } else if (/^Dockerfile/.test(b)) out.push(entry("service", f, f, 1, "file"));
      else if (b === "wrangler.toml") {
        const t = read(f);
        const m = t.match(/^name\s*=\s*"([^"]+)"/m);
        out.push(entry("service", m ? m[1] : f, f, m ? lineOf(t, m.index) : 1, "folder", dirname(f)));
      } else if (/\.(service|timer)$/.test(b)) out.push(entry(b.endsWith(".timer") ? "cron" : "service", f, f, 1, "file"));
    }
    return out;
  },
  // git hooks and Claude Code plugin hooks
  hooks(files, read) {
    const out = files
      .filter((f) => /^(\.githooks|\.husky|\.git-hooks)\/[^_][^/]*$/.test(f))
      .map((f) => entry("hook", f, f, 1, "file"));
    for (const f of files.filter((f) => f === ".pre-commit-config.yaml")) out.push(entry("hook", f, f, 1, "file"));
    for (const f of files.filter((f) => /(^|\/)hooks\/hooks\.json$/.test(f))) {
      const t = read(f);
      for (const m of t.matchAll(/"(PreToolUse|PostToolUse|Stop|SubagentStop|SessionStart|SessionEnd|UserPromptSubmit|Notification|PreCompact)"\s*:/g)) {
        out.push(entry("hook", `${m[1]} ${f}`, f, lineOf(t, m.index)));
      }
    }
    return out;
  },
  // single-page web apps: a folder with index.html and a Vite, webpack or Parcel config
  webApps(files) {
    const set = new Set(files);
    return files
      .filter((f) => basename(f) === "index.html" && !TEST.test(f))
      .filter((f) => ["vite.config.ts", "vite.config.js", "vite.config.mjs", "webpack.config.js", ".parcelrc"].some((c) => set.has(posix.join(dirname(f), c))))
      .map((f) => entry("app", `web app ${dirname(f)}`, f, 1, "folder", dirname(f)));
  },
  // Android components
  android(files, read) {
    const out = [];
    for (const f of files.filter((f) => basename(f) === "AndroidManifest.xml")) {
      const t = read(f);
      for (const m of t.matchAll(/<(activity|service|receiver|provider)\b[^>]*android:name="([^"]+)"/g)) {
        out.push(entry("app", `${m[1]} ${m[2]}`, f, lineOf(t, m.index)));
      }
    }
    return out;
  },
  // Claude Code skills, commands and agents
  claude(files) {
    return files
      .filter((f) => /(^|\/)skills\/[^/]+\/SKILL\.md$|(^|\/)(commands|agents)\/[^/]+\.md$/.test(f) && /(^|\/)(\.claude\/)?(skills|commands|agents)\//.test(f))
      .map((f) => entry("skill", f.replace(/\/SKILL\.md$/, "").replace(/\.md$/, ""), f, 1, "file"));
  },
  // playbook and runbook docs
  docs(files) {
    return files.filter((f) => /\.md$/i.test(f) && /playbook|runbook/i.test(basename(f))).map((f) => entry("doc", f, f, 1, "file"));
  },
};

// The inventory of a list of tracked files. Returns { entries, unknown, skipped },
// `skipped` being the number of vendored or example files left out.
export function inventoryOf(all, read, executables = new Set()) {
  const files = all.filter((f) => !VENDORED.test(f));
  const unknown = [...new Set(files.flatMap((f) => UNKNOWN_STACKS.filter(([re]) => re.test(f)).map(([, s]) => `${s} (${f})`)))];
  const seen = new Set();
  const entries = [];
  for (const rule of Object.values(RULES)) {
    for (const e of rule(files, read, executables)) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      entries.push(e);
    }
  }
  entries.sort((a, b) => a.kind.localeCompare(b.kind) || a.file.localeCompare(b.file) || a.line - b.line);
  return { entries, unknown, skipped: all.length - files.length };
}

const git = (root, args, opts = {}) =>
  execFileSync("git", ["-C", root, ...args], { maxBuffer: 1024 * 1024 * 1024, ...opts });
// Files a rule may read; every other file is judged by its path alone.
const READ = /\.(sh|bash|py|mjs|cjs|js|ts|mts|cts|ya?ml|toml|json|xml|cron)$|(^|\/)(Procfile|crontab|Dockerfile)[^/]*$/;

// The inventory of the working tree, or of commit `rev` when given (read from
// git objects, so no checkout is needed).
export function inventory(root, rev) {
  const text = (b) => (b.length > MAX_BYTES || b.includes(0) ? "" : b.toString("utf8"));
  if (rev) {
    // "<mode> blob <sha>\t<path>"
    const rows = git(root, ["ls-tree", "-r", "-z", "--full-tree", rev], { encoding: "utf8" })
      .split("\0").filter(Boolean)
      .map((l) => { const [meta, path] = [l.slice(0, l.indexOf("\t")), l.slice(l.indexOf("\t") + 1)]; const [mode, , sha] = meta.split(" "); return { mode, sha, path }; })
      .filter((r) => r.mode !== "160000");
    const wanted = rows.filter((r) => READ.test(r.path) && !VENDORED.test(r.path));
    const blobs = new Map();
    if (wanted.length) {
      // one cat-file process for every blob: "<sha> blob <size>\n<bytes>\n" each
      const out = git(root, ["cat-file", "--batch"], { input: wanted.map((r) => r.sha).join("\n") + "\n" });
      let at = 0;
      for (const r of wanted) {
        const nl = out.indexOf(10, at);
        const header = out.toString("utf8", at, nl);
        const size = Number(header.split(" ")[2]);
        if (!Number.isFinite(size)) throw new Error(`git cat-file: unexpected "${header}" for ${r.path}`);
        blobs.set(r.path, text(out.subarray(nl + 1, nl + 1 + size)));
        at = nl + 1 + size + 1;
      }
    }
    return inventoryOf(rows.map((r) => r.path), (f) => blobs.get(f) || "", new Set(rows.filter((r) => r.mode === "100755").map((r) => r.path)));
  }
  // "<mode> <object> <stage>\t<path>" per tracked file; 100755 is executable
  const staged = git(root, ["ls-files", "-s", "-z"], { encoding: "utf8" })
    .split("\0")
    .filter(Boolean)
    .map((l) => [l.slice(0, 6), l.slice(l.indexOf("\t") + 1)]);
  const files = [...new Set(staged.map(([, f]) => f))];
  const executables = new Set(staged.filter(([mode]) => mode === "100755").map(([, f]) => f));
  const cache = new Map();
  const read = (f) => {
    if (!cache.has(f)) {
      let t = "";
      try { t = text(readFileSync(join(root, f))); } catch {}
      cache.set(f, t);
    }
    return cache.get(f);
  };
  return inventoryOf(files, read, executables);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const root = args.find((a) => !a.startsWith("--")) || ".";
  const rev = (args.find((a) => a.startsWith("--rev=")) || "").slice(6) || undefined;
  let result;
  try {
    result = inventory(root, rev);
  } catch (e) {
    console.error(`inventory: ${root} is not a git repository (${e.message.split("\n")[0]})`);
    process.exit(2);
  }
  const { entries, unknown, skipped } = result;
  if (args.includes("--json")) console.log(JSON.stringify({ entries, unknown, skipped }, null, 2));
  else for (const e of entries) console.log(`${e.kind.padEnd(11)} ${e.name}  (${e.file}:${e.line})`);
  if (unknown.length) {
    console.error(`inventory: no rules for ${unknown.join(", ")}. Add rules to scripts/inventory.mjs before drawing this product.`);
    process.exit(1);
  }
  if (!entries.length) {
    console.error("inventory: found no parts. No rule recognised this product; add rules to scripts/inventory.mjs.");
    process.exit(1);
  }
  if (!args.includes("--json")) {
    const note = skipped ? ` (${skipped} files in vendor/, third_party/, node_modules/ or examples/ not read)` : "";
    console.error(`inventory: ${entries.length} parts${note}`);
  }
}

# Flowchart

A Claude Code plugin that draws a flowchart of how your product works, and
keeps it up to date as you change the code.

- Start from a plan (new product) or from existing code.
- Every box links to the file and line it comes from.
- After each commit, Claude updates only the boxes that changed.
- The flowchart is a file in your repo, plus an HTML page you can open in a
  browser.

![A flowchart drawn by Flowchart](docs/img/rosa.png)

## Install

You need [Claude Code](https://claude.com/claude-code) 2.1.275 or later and
Node.js 18 or later.

**1. Node.js**

| System | Command |
|---|---|
| Windows | `winget install OpenJS.NodeJS.LTS`, and also [Git for Windows](https://git-scm.com/download/win) |
| Mac | `brew install node` |
| Linux | install `nodejs` with your package manager |

**2. Archify** (draws the pages). Same command on all systems:

```sh
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
```

**3. Flowchart**, in each project you want it on. Open Claude Code in the
project and type:

```text
/plugin install flowchart --marketplace BloodyDeathRoll/flowchart
```

When it asks where to install, pick **this repository (project scope)**.

## Use

In Claude Code, inside your project:

| Type | To |
|---|---|
| `/flowchart:init` | start a flowchart from your plan (new product) |
| `/flowchart:adopt` | start a flowchart from your existing code |
| `/flowchart:update` | update it by hand (normally automatic) |

The flowchart is saved in `flowchart/`. Open `flowchart/<name>.html` in a
browser. Commit both files with your code.

After that, whenever you commit a change to code the flowchart shows, Claude
asks to update it at the end of its next reply.

**Turn it off** in a project: `/plugin`, pick flowchart, disable. Turn it on
again the same way; it catches up on what changed meanwhile.

## Examples

- [rosa](examples/rosa/rosa.workflow.json): drawn from code
- [tidy](examples/tidy/tidy.workflow.json): drawn from a [plan](examples/tidy/PLAN.md)

## More

How it works: [`references/`](references/). Plan and progress:
[`docs/PLAN.md`](docs/PLAN.md). Tested on Linux.

MIT license.

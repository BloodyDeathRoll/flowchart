# Flowchart

A Claude Code plugin that draws a flowchart of how your product works, and
keeps it up to date as you change the code.

- Start from a plan (new product) or from existing code.
- Every box links to the file and line it comes from.
- When you commit changes to code it shows, Claude offers to update the
  boxes that changed.
- The flowchart is a file in your repo, plus an HTML page you can open in a
  browser.

![Flowchart of rosa's forecast publish cycle](docs/img/rosa.png)

## Install

You need [Claude Code](https://claude.com/claude-code) 2.1.275 or later and
Node.js 18 or later.

**1. Node.js**

| System | Command |
|---|---|
| Windows | `winget install OpenJS.NodeJS.LTS` |
| Mac | `brew install node` |
| Linux | install `nodejs` with your package manager |

On Windows, also install [Git for Windows](https://git-scm.com/download/win):
Claude Code needs it to run the scripts that draw the pages.

**2. Archify** (draws the pages; tested with 3.3.5). Same command on all
systems:

```sh
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
```

**3. Flowchart**, in each project you want it on. Open Claude Code in the
project and type:

```text
/plugin install flowchart --marketplace BloodyDeathRoll/flowchart
```

When it asks how to install, pick **Install for all collaborators on this
repository**. Everyone on the project runs this once.

## Use

In Claude Code, inside your project:

| Type | To |
|---|---|
| `/flowchart:init` | start a flowchart from your plan (new product) |
| `/flowchart:adopt` | start a flowchart from your existing code |
| `/flowchart:update` | update it now (Claude also offers this after commits) |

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

How it works: [`references/`](references/). Working on the plugin:
[`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md). Plan:
[`docs/PLAN.md`](docs/PLAN.md). Tested on Linux only.

MIT license.

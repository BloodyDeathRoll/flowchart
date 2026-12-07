# Flowchart

**Flowchart draws a diagram of how your project works, and keeps it up to
date as you change the code.** It is a plugin for Claude Code.

![Flowchart of rosa's forecast publish cycle](docs/img/rosa.png)

- Claude reads your code (or your plan) and draws the diagram.
- Every box links to the line of code it comes from.
- When you commit code changes, Claude updates the diagram.

## Install (once per computer)

Requires [Claude Code](https://claude.com/claude-code) 2.1.292+,
[Node.js](https://nodejs.org) 18+ and git.

In a terminal (the same on Windows, Mac and Linux):

```sh
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart --scope user
claude plugin disable flowchart@flowchart --scope user
```

This installs Archify (it draws the diagrams) and Flowchart. Flowchart stays
off until you turn it on in a project.

## Turn it on in a project

In the project's folder:

```sh
claude plugin enable flowchart@flowchart --scope project
```

Then start Claude Code in that project:

1. Type `/flowchart:adopt` if the project already has code, or
   `/flowchart:init` if it is new and only has a plan.
2. Open `flowchart/<name>.html` in your browser to see the diagram.
3. Commit the `flowchart/` folder and `.claude/settings.json` with your code.
   Teammates who did the install above then have it on in this project too.

From now on, when you commit code that the diagram shows, Claude updates the
diagram at the end of its next reply. To update it right away, type
`/flowchart:update`.

To turn it off in that project:

```sh
claude plugin disable flowchart@flowchart --scope project
```

## More

- Examples: [rosa](examples/rosa/rosa.workflow.json) (from code),
  [tidy](examples/tidy/tidy.workflow.json) (from a plan)
- How it works: [`references/`](references/)
- Working on the plugin: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- Tested on Linux only. MIT license.

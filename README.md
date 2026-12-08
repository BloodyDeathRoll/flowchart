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
git add .claude/settings.json
git commit -m "Turn on Flowchart" .claude/settings.json
```

The commit is what turns it on everywhere: in the project folder, in every
new git worktree or Paradev workspace of the project, and for teammates who
did the install above. If git says `.claude/settings.json` is ignored, change
`.claude/` in `.gitignore` to these two lines, then run the commands again:

```text
.claude/*
!.claude/settings.json
```

Then start Claude Code in that project:

1. Type `/flowchart:adopt` if the project already has code, or
   `/flowchart:init` if it is new and only has a plan.
2. Open `flowchart/<name>.html` in your browser to see the diagram.
3. Commit the `flowchart/` folder with your code.

From now on, when you commit code that the diagram shows, Claude updates the
diagram at the end of its next reply. To update it right away, type
`/flowchart:update`.

To turn it off in that project:

```sh
claude plugin disable flowchart@flowchart --scope project
git commit -m "Turn off Flowchart" .claude/settings.json
```

A workspace created before the commit gets the change when its branch
takes in that commit (merge or rebase).

## More

- Examples: [rosa](examples/rosa/rosa.workflow.json) (from code),
  [tidy](examples/tidy/tidy.workflow.json) (from a plan)
- How it works: [`references/`](references/)
- Working on the plugin: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- Tested on Linux only. MIT license.

# Flowchart

**Flowchart draws a diagram of how your project works, and keeps it up to
date as you change the code.** It is a plugin for Claude Code.

![Flowchart of rosa's forecast publish cycle](docs/img/rosa.png)

- Claude reads your code (or your plan) and draws the diagram.
- Every box links to the line of code it comes from.
- When you commit code changes, Claude updates the diagram.

## Install

Requires Claude Code 2.1.292+, Node.js 18+ and git (Git for Windows on
Windows).

In a terminal, run these two commands (the same on Windows, Mac and Linux):

```sh
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart --scope project
```

1. The first installs Archify, which draws the diagrams. Once per computer.
2. The second turns Flowchart on for one project. Run it inside that
   project's folder, once per project.

## Use

1. Open Claude Code in your project.
2. Type one of these:
   - `/flowchart:adopt` if the project already has code.
   - `/flowchart:init` if it is new and only has a plan.
3. Open `flowchart/<name>.html` in your browser to see the diagram.
4. Commit the `flowchart/` folder with your code.

That's it. From now on, when you commit code that the diagram shows, Claude
updates the diagram at the end of its next reply. To update it right away,
type `/flowchart:update`.

To turn Flowchart off in a project, run this in the project folder
(`enable` instead of `disable` turns it back on):

```sh
claude plugin disable flowchart@flowchart --scope project
```

## More

- Examples: [rosa](examples/rosa/rosa.workflow.json) (from code),
  [tidy](examples/tidy/tidy.workflow.json) (from a plan)
- How it works: [`references/`](references/)
- Working on the plugin: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- Tested on Linux only. MIT license.

# Flowchart

**Flowchart draws a diagram of how your project works, and keeps it up to
date as you change the code.** It is a plugin for Claude Code.

![Flowchart of rosa's forecast publish cycle](docs/img/rosa.png)

- Claude reads your code (or your plan) and draws the diagram.
- Every box links to the line of code it comes from.
- When you commit code changes, Claude updates the diagram.

## Install

You need [Claude Code](https://claude.com/claude-code) 2.1.292 or newer
installed first. Then follow the steps for your system.

### Windows

Open **PowerShell** and run (Git is needed so Claude Code can run the
scripts that draw the diagram):

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

Close PowerShell, open it again, then run:

```powershell
npx.cmd -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
cd C:\path\to\your\project
claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart --scope project
```

### Mac

Open **Terminal** and run (needs [Homebrew](https://brew.sh)):

```sh
brew install node
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
cd /path/to/your/project
claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart --scope project
```

### Linux

Open a terminal and run (Ubuntu 24.04 or newer shown; on other systems,
install Node.js 18 or newer from [nodejs.org](https://nodejs.org)):

```sh
sudo apt install nodejs npm
npx -y skills@latest add https://archify.si --skill archify --agent claude-code --global --copy --yes
cd /path/to/your/project
claude plugin install flowchart --marketplace BloodyDeathRoll/flowchart --scope project
```

The last line turns Flowchart on for that one project. Repeat it in every
project you want a diagram for. Everyone working on the project follows
these steps once on their own computer.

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

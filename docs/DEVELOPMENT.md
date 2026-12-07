# Working on the plugin

Run Claude Code with your clone loaded:

```sh
claude --plugin-dir ./flowchart
```

Checks (the same ones CI runs):

```sh
claude plugin validate .
node --test scripts/*.test.mjs
scripts/check-examples.sh <path to archify skill> out
```

`check-examples.sh` renders every model in `examples/` and checks each cited
line against its pinned commit. It needs git and an Archify 3.3.5 checkout.

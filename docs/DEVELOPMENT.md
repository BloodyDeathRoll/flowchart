# Working on the plugin

From the root of your clone, run Claude Code with the plugin loaded:

```sh
claude --plugin-dir .
```

Checks (the same ones CI runs):

```sh
claude plugin validate .
node --test scripts/*.test.mjs
scripts/check-examples.sh <path to archify skill> out   # pages go to out/
```

`check-examples.sh` renders every model in `examples/` and checks each cited
line against its pinned commit. It needs git and an Archify 3.3.5 checkout.

# Security

The guard in `hooks/` is a seat belt. It reads the text of commands and stops honest mistakes. It can't stop someone who wants to get around it ([what it can and can't do](docs/why.md#what-a-hook-can-and-cant-do)). A command it should have caught is an ordinary bug: open an issue, or better, add the line to `test/guard.test.mjs`.

It is different if owlcrew itself does harm: runs something it read in a file or an issue, sends data somewhere, or lets a worker approve what only the owner may. Then open an issue that only says you found such a thing, **without the details**, and we will agree on a private way to send them.

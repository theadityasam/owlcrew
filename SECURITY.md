# Security

The guard in `hooks/` is a seat belt. It reads the text of commands and stops honest mistakes. It can't stop someone who wants to get around it ([what it can and can't do](docs/why.md#what-a-hook-can-and-cant-do)). A command it should have caught is an ordinary bug: open an issue, or better, add the line to `test/guard.test.mjs`.

Please report **in private**, through "Report a vulnerability" under the Security tab, if owlcrew itself does harm: runs something it read in a file or an issue, sends data somewhere, or lets a worker approve what only the owner may.

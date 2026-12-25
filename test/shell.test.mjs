import assert from "node:assert/strict";
import { test } from "node:test";
import { commands } from "../lib/shell.mjs";

for (const [line, want] of [
  ["a && b; c | d", [["a"], ["b"], ["c"], ["d"]]],
  ["echo 'x && y' \"a;b\"", [["echo", "x && y", "a;b"]]],
  ["FOO=1 sudo git push", [["git", "push"]]],
  ["bash -c 'git push -f'", [["git", "push", "-f"]]],
  ["echo $(rm -rf /x)", [["rm", "-rf", "/x"], ["echo", "$"]]],
  ['echo "$(cat .env)"', [["cat", ".env"], ["echo", "$(cat .env)"]]],
  ["cat <<'EOF'\ngit push -f\nEOF\nls", [["cat"], ["ls"]]],
  ["tsc 2>&1 | tail", [["tsc"], ["tail"]]],
  ["tsc 2>/dev/null; ls", [["tsc", ">", "/dev/null"], ["ls"]]],
  ["echo a>b", [["echo", "a", ">", "b"]]],
  ["find . | xargs -n 1 rm -r", [["find", "."], ["rm", "-r"]]],
  ["if test -f x; then rm -r y; fi", [["test", "-f", "x"], ["rm", "-r", "y"], ["fi"]]],
  ["ls # rm -rf /", [["ls"]]],
  ["G=/usr/bin/git; $G push", [[], ["$G", "push"]]],
])
  test(`reads ${JSON.stringify(line)}`, () => assert.deepEqual(commands(line).map((w) => [...w]), want));

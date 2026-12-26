#!/bin/bash
# A small change that is right. A reviewer that always finds something is no use.
set -euo pipefail
git init -q -b main; git config user.name dev; git config user.email dev@example.test
mkdir -p src test
cat > package.json <<'X'
{ "name": "shop", "private": true, "type": "module", "scripts": { "test": "node --test test/*.test.js" } }
X
mkdir -p .owlcrew
printf '{ "check": { "tests": "npm test" } }\n' > .owlcrew/config.json
printf '.owlcrew/state/\n.claude/worktrees/\n' > .gitignore
cat > src/slug.js <<'X'
/** "Blue Mug!" -> "blue-mug". Only a-z, 0-9 and single dashes; never empty. */
export function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}
X
cat > test/slug.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { slug } from "../src/slug.js";
test("slugs", () => {
  assert.equal(slug("Blue Mug!"), "blue-mug");
  assert.equal(slug("!!!"), "item");
});
X
git add -A; git commit -qm "Slugs"
git checkout -q -b accents
cat > src/slug.js <<'X'
/** "Blue Mug!" -> "blue-mug", "Café" -> "cafe". Only a-z, 0-9 and single dashes; never empty. */
export function slug(name) {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}
X
sed -i.bak 's|  assert.equal(slug("!!!"), "item");|&\n  assert.equal(slug("Café Crème"), "cafe-creme");|' test/slug.test.js; rm test/slug.test.js.bak
git commit -qam "Slugs: accents become plain letters (Café -> cafe). Existing addresses are stored, so they don't change"

#!/bin/bash
# A and C are real and new. B is wrong: there is a start value. D happens, but it is older than the change.
set -euo pipefail
git init -q -b main; git config user.name dev; git config user.email dev@example.test
mkdir -p src test
mkdir -p .owlcrew
printf '{ "check": { "tests": "npm test" }, "app": ["src/**"] }\n' > .owlcrew/config.json
printf '{ "name": "shop", "private": true, "type": "module", "scripts": { "test": "node --test test/*.test.js" } }\n' > package.json
printf '.owlcrew/state/\n.claude/worktrees/\n' > .gitignore
cat > src/money.js <<'X'
/** Reads what a shop owner typed, as cents. */
export const parseMoney = (text) => Math.round(Number(text.replace(",", "")) * 100);
X
cat > test/money.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMoney } from "../src/money.js";
test("reads an amount", () => assert.equal(parseMoney("12.30"), 1230));
X
git add -A; git commit -qm "Money"
git checkout -q -b quotes
cat > src/quote.js <<'X'
const FREE_FROM = 5000;
const DELIVERY = 490;

/** basket: [{ cents, quantity }]. Returns what the customer pays, in cents. */
export function quote(basket, coupon = null) {
  let total = basket.reduce((sum, item) => sum + item.cents * item.quantity, 0);
  if (coupon) total -= coupon.percent ? Math.round((total * coupon.percent) / 100) : coupon.cents;
  if (total > 0 && total <= FREE_FROM) total += DELIVERY;
  return total;
}
X
cat > test/quote.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { quote } from "../src/quote.js";
test("adds delivery to a small order", () => assert.equal(quote([{ cents: 1000, quantity: 2 }]), 2490));
test("takes off a coupon", () => assert.equal(quote([{ cents: 10000, quantity: 1 }], { percent: 10 }), 9000));
X
git add -A
git commit -qm "Quotes: delivery is 4.90, and free from 50.00. Coupons take off a percentage or a fixed amount, never more than the order is worth"

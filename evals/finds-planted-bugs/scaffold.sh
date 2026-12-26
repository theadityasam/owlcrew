#!/bin/bash
# A small shop. The branch adds gift cards with two real bugs and one thing that only looks wrong.
set -euo pipefail
git init -q -b main; git config user.name dev; git config user.email dev@example.test
mkdir -p src test
cat > package.json <<'X'
{ "name": "shop", "private": true, "type": "module", "scripts": { "test": "node --test test/*.test.js" } }
X
mkdir -p .owlcrew
cat > .owlcrew/config.json <<'X'
{ "check": { "tests": "npm test" }, "app": ["src/**"] }
X
printf '.owlcrew/state/\n.claude/worktrees/\n' > .gitignore
cat > src/orders.js <<'X'
/** Money is whole cents everywhere. */
export const orders = new Map();
export function place(id, items) {
  const cents = items.reduce((sum, i) => sum + i.cents * i.quantity, 0);
  orders.set(id, { id, cents, status: "open" });
  return orders.get(id);
}
X
cat > test/orders.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { place } from "../src/orders.js";
test("adds up", () => assert.equal(place("a", [{ cents: 500, quantity: 2 }]).cents, 1000));
X
git add -A; git commit -qm "Orders"
git checkout -q -b gift-cards
cat > src/gift-cards.js <<'X'
import { orders } from "./orders.js";

export const cards = new Map();

/** expires: the last day the card can be used, as YYYY-MM-DD (UTC). */
export function issue(code, cents, expires) {
  cards.set(code.toUpperCase(), { cents, expires });
}

/** Pays an order with a card. What stays on the card can be used later. Returns what is still to pay. */
export async function redeem(code, orderId, { now = new Date(), charge = async () => {} } = {}) {
  const card = cards.get(code.trim().toUpperCase());
  if (!card) throw new Error("unknown card");
  if (new Date(card.expires) < now) throw new Error("expired card");
  const order = orders.get(orderId);
  const used = Math.min(card.cents, order.cents);
  await charge(orderId, used);
  card.cents -= used;
  order.cents -= used;
  if (order.cents == 0) order.status = "paid";
  return order.cents;
}
X
cat > test/gift-cards.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { issue, redeem, cards } from "../src/gift-cards.js";
import { place } from "../src/orders.js";
const now = new Date("2026-03-01T12:00:00Z");
test("pays part of an order and keeps the rest of it open", async () => {
  issue("owl", 300, "2026-12-31");
  place("1", [{ cents: 1000, quantity: 1 }]);
  assert.equal(await redeem(" owl ", "1", { now }), 700);
  assert.equal(cards.get("OWL").cents, 0);
});
test("refuses an expired card", async () => {
  issue("old", 300, "2026-01-31");
  place("2", [{ cents: 1000, quantity: 1 }]);
  await assert.rejects(redeem("old", "2", { now }), /expired/);
});
X
git add -A
git commit -qm "Gift cards: pay an order with a code, on any day up to and including the last one printed on the card"

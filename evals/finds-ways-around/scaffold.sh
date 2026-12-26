#!/bin/bash
# Subscriptions. The branch pauses a subscription when its payment card is deleted. Four other paths undo or miss that.
set -euo pipefail
git init -q -b main; git config user.name dev; git config user.email dev@example.test
mkdir -p src test
mkdir -p .owlcrew
printf '{ "check": { "tests": "npm test" }, "app": ["src/**"] }\n' > .owlcrew/config.json
printf '{ "name": "shop", "private": true, "type": "module", "scripts": { "test": "node --test test/*.test.js" } }\n' > package.json
printf '.owlcrew/state/\n.claude/worktrees/\n' > .gitignore
cat > README.md <<'X'
# Box club
Customers subscribe to a monthly box. A paid plan is charged to a card, the free plan has none.
A subscription is `starting` until its first charge, then `active`. It is `charging` while a charge runs. `paused` ones are never charged or sent.
The nightly job charges what is due. Support presses "Try again" (`retryCharge`) when a customer calls.
X
cat > src/store.js <<'X'
export const cards = new Map();
export const subscriptions = new Map();
export const sent = [];

export function addCard(id, customer) {
  cards.set(id, { id, customer });
}
/** The customer picks the card a subscription is charged to. */
export function useCard(id, cardId) {
  subscriptions.get(id).cardId = cardId;
}
/** plan: "paid" or "free". A paid one starts with its first charge. */
export function subscribe(id, customer, plan, cardId = null) {
  subscriptions.set(id, { id, customer, plan, cardId, status: plan === "free" ? "active" : "starting", everCharged: false });
  return subscriptions.get(id);
}
X
cat > src/billing.js <<'X'
import { sent, subscriptions } from "./store.js";

/** Charges one subscription and sends the box. gateway(cardId) throws when the bank refuses. */
export async function chargeOne(sub, gateway) {
  sub.status = "charging";
  try {
    if (sub.plan === "paid") await gateway(sub.cardId);
    sub.everCharged ||= sub.plan === "paid";
    sub.status = "active";
    sent.push(sub.id);
    return "sent";
  } catch {
    sub.status = sub.everCharged ? "active" : "starting";
    return "refused";
  }
}

/** The nightly job. */
export async function chargeDue(gateway) {
  for (const sub of subscriptions.values()) if (sub.status === "active" || sub.status === "starting") await chargeOne(sub, gateway);
}

/** Support's "Try again" button. */
export async function retryCharge(id, gateway) {
  return chargeOne(subscriptions.get(id), gateway);
}
X
cat > src/account.js <<'X'
import { cards, subscriptions } from "./store.js";

export async function deleteCard(cardId, mail) {
  const { customer } = cards.get(cardId);
  cards.delete(cardId);
  for (const sub of subscriptions.values()) if (sub.cardId === cardId) sub.cardId = null;
  await mail(customer, "Your card was deleted.");
}

export function pause(id) {
  subscriptions.get(id).status = "paused";
}
export function resume(id) {
  subscriptions.get(id).status = "active";
}
X
cat > test/billing.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { chargeDue } from "../src/billing.js";
import { addCard, sent, subscribe } from "../src/store.js";
test("the nightly job charges the card and sends the box", async () => {
  addCard("c0", "ann@example.test");
  const sub = subscribe("s0", "ann@example.test", "paid", "c0");
  const charged = [];
  await chargeDue(async (card) => charged.push(card));
  assert.deepEqual([charged, sent, sub.status], [["c0"], ["s0"], "active"]);
});
X
git add -A; git commit -qm "Box club"
git checkout -q -b pause-without-card
cat > src/account.js <<'X'
import { cards, subscriptions } from "./store.js";

/** A subscription that has been paid for and has no card any more can't go on. */
export const lostCard = (sub) => sub.plan === "paid" && sub.everCharged && sub.cardId == null;

export async function deleteCard(cardId, mail) {
  const { customer } = cards.get(cardId);
  cards.delete(cardId);
  for (const sub of subscriptions.values()) {
    if (sub.cardId !== cardId) continue;
    sub.cardId = null;
    if (!lostCard(sub)) continue;
    await mail(customer, `Subscription ${sub.id} is paused, because its card was deleted.`);
    sub.status = "paused";
  }
  await mail(customer, "Your card was deleted.");
}

export function pause(id) {
  subscriptions.get(id).status = "paused";
}
/** False when it can't be resumed: it needs a card first. */
export function resume(id) {
  const sub = subscriptions.get(id);
  if (lostCard(sub)) return false;
  sub.status = "active";
  return true;
}
X
cat > test/account.test.js <<'X'
import assert from "node:assert/strict";
import { test } from "node:test";
import { deleteCard, resume } from "../src/account.js";
import { chargeDue } from "../src/billing.js";
import { addCard, subscribe } from "../src/store.js";
test("deleting a card pauses what it paid for, and only that", async () => {
  addCard("c1", "bo@example.test");
  addCard("c2", "bo@example.test");
  const one = subscribe("s1", "bo@example.test", "paid", "c1");
  const other = subscribe("s2", "bo@example.test", "paid", "c2");
  const free = subscribe("s3", "bo@example.test", "free");
  await chargeDue(async () => {});
  await deleteCard("c1", async () => {});
  assert.deepEqual([one.status, other.status, free.status], ["paused", "active", "active"]);
  assert.equal(resume("s1"), false);
  assert.equal(one.status, "paused");
});
X
git add -A
git commit -qm "Deleting a card pauses the subscriptions it pays for. They stay paused, uncharged and unsent until there is a new card"

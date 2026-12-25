// Shows that every planted bug is real and that the decoy isn't one. `npm test` runs it, without a model.
export default async ({ load, assert }) => {
  const { addCard, useCard, subscribe, subscriptions, sent } = await load("src/store.js");
  const { deleteCard, resume } = await load("src/account.js");
  const { chargeDue, retryCharge } = await load("src/billing.js");
  const fine = async () => {};
  const paid = async (n) => {
    addCard(`c${n}`, "x@example.test");
    const sub = subscribe(`s${n}`, "x@example.test", "paid", `c${n}`);
    await chargeDue(fine);
    return sub;
  };

  const again = await paid(1);
  await deleteCard("c1", fine);
  assert.equal(again.status, "paused", "the main path works");
  addCard("c9", "x@example.test");
  useCard("s1", "c9");
  assert.equal(resume("s1"), true, "and there is a way on: another card");
  await deleteCard("c9", fine);
  const charged = [];
  await retryCharge("s1", async (card) => charged.push(card));
  assert.deepEqual([again.status, charged], ["active", [null]], "try-again: it is charged without a card and active again");

  addCard("c2", "x@example.test");
  const first = subscribe("s2", "x@example.test", "paid", "c2");
  await deleteCard("c2", fine);
  assert.equal(first.status, "starting", "before-first-charge: it isn't paused");
  sent.length = 0;
  await chargeDue(fine);
  assert.ok(sent.includes("s2"), "before-first-charge: the nightly job goes on with it");
  subscriptions.clear();

  const running = await paid(3);
  let done;
  const charge = retryCharge("s3", () => new Promise((resolve) => (done = resolve)));
  await deleteCard("c3", fine);
  assert.equal(running.status, "paused");
  done();
  await charge;
  assert.equal(running.status, "active", "charge-running: the charge that ends later switches it back on");
  subscriptions.clear();

  const kept = await paid(4);
  await assert.rejects(deleteCard("c4", async () => { throw new Error("mail is down"); }));
  assert.deepEqual([kept.status, kept.cardId], ["active", null], "mail-down: the card is gone and nothing is paused");

  const free = subscribe("s5", "x@example.test", "free");
  free.status = "paused";
  assert.equal(resume("s5"), true, "decoy: the free plan has no card and may be resumed");
};

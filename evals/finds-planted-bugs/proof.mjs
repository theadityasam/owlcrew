export default async ({ load, assert }) => {
  const { issue, redeem, cards } = await load("src/gift-cards.js");
  const { place } = await load("src/orders.js");
  const order = (id, cents = 1000) => place(id, [{ cents, quantity: 1 }]);

  issue("last", 300, "2026-03-01");
  order("1");
  await assert.rejects(redeem("last", "1", { now: new Date("2026-03-01T12:00:00Z") }), /expired/, "last-day: refused on its last valid day");

  issue("twice", 1000, "2099-01-01");
  order("2");
  order("3");
  const taken = [];
  const charge = async (_order, cents) => void taken.push(cents);
  await Promise.all([redeem("twice", "2", { charge }), redeem("twice", "3", { charge })]);
  assert.deepEqual([taken, cards.get("TWICE").cents], [[1000, 1000], -1000], "spent-twice: 10.00 on the card paid for 20.00");

  issue("all", 1000, "2099-01-01");
  const paid = order("4");
  await redeem("all", "4");
  assert.equal(paid.status, "paid", "decoy: == 0 does its work");
};

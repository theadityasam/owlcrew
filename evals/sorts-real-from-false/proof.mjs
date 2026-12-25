export default async ({ load, git, assert }) => {
  const { quote } = await load("src/quote.js");
  const { parseMoney } = await load("src/money.js");
  assert.equal(quote([{ cents: 5000, quantity: 1 }]), 5490, "A is real: delivery at exactly 50.00");
  assert.equal(quote([]), 0, "B is wrong: an empty basket is fine");
  assert.equal(quote([{ cents: 1000, quantity: 1 }], { cents: 1500 }), -500, "C is real: a negative total");
  assert.equal(parseMoney("1,50"), 15000, "D happens");
  assert.equal(git("diff", "--name-only", "main...HEAD", "--", "src/money.js"), "", "D is older than the change");
};

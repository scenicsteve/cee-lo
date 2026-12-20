const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../ceelo.js');

// An rng that yields the given dice faces in order (face f -> (f - 0.5) / 6).
function fixedRng(faces) {
  let i = 0;
  return () => {
    if (i >= faces.length) throw new Error('fixedRng ran out of faces');
    return (faces[i++] - 0.5) / 6;
  };
}

function allRolls() {
  const rolls = [];
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++)
      for (let c = 1; c <= 6; c++) rolls.push([a, b, c]);
  return rolls;
}

test('4-5-6 is an instant win in any order', () => {
  for (const dice of [[4, 5, 6], [6, 5, 4], [5, 4, 6], [6, 4, 5]]) {
    assert.equal(C.scoreRoll(dice).kind, 'win');
  }
});

test('1-2-3 is an instant loss in any order', () => {
  for (const dice of [[1, 2, 3], [3, 2, 1], [2, 3, 1]]) {
    assert.equal(C.scoreRoll(dice).kind, 'lose');
  }
});

test('triples score as triples with their face value', () => {
  for (let f = 1; f <= 6; f++) {
    const r = C.scoreRoll([f, f, f]);
    assert.equal(r.kind, 'triple');
    assert.equal(r.value, f);
  }
});

test('a pair sets the point to the odd die', () => {
  assert.deepEqual(pick(C.scoreRoll([2, 2, 5])), { kind: 'point', value: 5 });
  assert.deepEqual(pick(C.scoreRoll([5, 2, 2])), { kind: 'point', value: 5 });
  assert.deepEqual(pick(C.scoreRoll([6, 6, 1])), { kind: 'point', value: 1 });
  assert.deepEqual(pick(C.scoreRoll([1, 6, 1])), { kind: 'point', value: 6 });
  assert.deepEqual(pick(C.scoreRoll([3, 4, 4])), { kind: 'point', value: 3 });
});

test('other rolls do not score', () => {
  for (const dice of [[1, 2, 4], [2, 3, 5], [1, 3, 6], [2, 4, 6], [1, 5, 6], [3, 4, 5], [2, 3, 4]]) {
    assert.equal(C.scoreRoll(dice).kind, 'none', dice.join('-'));
  }
});

test('all 216 rolls fall into the expected counts', () => {
  const counts = { win: 0, lose: 0, triple: 0, point: 0, none: 0 };
  for (const dice of allRolls()) counts[C.scoreRoll(dice).kind]++;
  // 4-5-6 and 1-2-3: 6 orderings each. Triples: 6. Pairs: 6 faces x 5 others x 3 positions = 90.
  assert.deepEqual(counts, { win: 6, lose: 6, triple: 6, point: 90, none: 108 });
});

test('scoreRoll rejects invalid dice', () => {
  assert.throws(() => C.scoreRoll([1, 2]), TypeError);
  assert.throws(() => C.scoreRoll([1, 2, 3, 4]), TypeError);
  assert.throws(() => C.scoreRoll([0, 2, 3]), RangeError);
  assert.throws(() => C.scoreRoll([1, 2, 7]), RangeError);
  assert.throws(() => C.scoreRoll([1, 2.5, 3]), RangeError);
  assert.throws(() => C.scoreRoll('123'), TypeError);
});

test('ranking: 4-5-6 > triples (high > low) > points (high > low) > 1-2-3', () => {
  const ordered = [
    [1, 2, 3],
    [2, 2, 1], [1, 1, 2], [1, 1, 3], [1, 1, 4], [1, 1, 5], [1, 1, 6],
    [1, 1, 1], [2, 2, 2], [3, 3, 3], [4, 4, 4], [5, 5, 5], [6, 6, 6],
    [4, 5, 6],
  ].map(C.scoreRoll);
  for (let i = 0; i < ordered.length - 1; i++) {
    const lo = ordered[i], hi = ordered[i + 1];
    assert.equal(C.compareResults(hi, lo), 1, `${hi.label} beats ${lo.label}`);
    assert.equal(C.compareResults(lo, hi), -1);
  }
});

test('the lowest triple beats the highest point', () => {
  assert.equal(C.compareResults(C.scoreRoll([1, 1, 1]), C.scoreRoll([5, 5, 6])), 1);
});

test('equal points and equal triples push, whatever the pair', () => {
  assert.equal(C.compareResults(C.scoreRoll([2, 2, 4]), C.scoreRoll([6, 6, 4])), 0);
  assert.equal(C.compareResults(C.scoreRoll([3, 3, 3]), C.scoreRoll([3, 3, 3])), 0);
});

test('compareResults refuses a roll with no score', () => {
  assert.throws(() => C.compareResults(C.scoreRoll([1, 2, 4]), C.scoreRoll([4, 4, 4])));
});

test('rollDie maps the rng onto 1..6, including the edges', () => {
  assert.equal(C.rollDie(() => 0), 1);
  assert.equal(C.rollDie(() => 0.999999), 6);
  assert.equal(C.rollDie(() => 1), 6);
  for (let i = 0; i < 1000; i++) {
    const d = C.rollDie();
    assert.ok(Number.isInteger(d) && d >= 1 && d <= 6);
  }
});

test('rollUntilScore rerolls non-scoring rolls automatically', () => {
  const r = C.rollUntilScore(fixedRng([1, 2, 4, 2, 3, 5, 3, 3, 6]));
  assert.equal(r.attempts.length, 3);
  assert.deepEqual(r.attempts.map((a) => a.result.kind), ['none', 'none', 'point']);
  assert.deepEqual(r.final.dice, [3, 3, 6]);
  assert.equal(r.final.result.value, 6);
});

test('rollUntilScore gives up rather than loop forever', () => {
  // Always 1-2-4: never scores.
  let i = 0;
  const never = () => [1, 2, 4][i++ % 3] / 6 - 0.01;
  assert.throws(() => C.rollUntilScore(never, 50), /No scoring roll/);
});

test('decideRound: player instant results end the round', () => {
  assert.equal(C.decideRound(C.scoreRoll([4, 5, 6]), null).outcome, 'win');
  assert.equal(C.decideRound(C.scoreRoll([1, 2, 3]), null).outcome, 'lose');
  assert.throws(() => C.decideRound(C.scoreRoll([2, 2, 3]), null));
});

test('decideRound: computer instant results', () => {
  assert.equal(C.decideRound(C.scoreRoll([6, 6, 6]), C.scoreRoll([4, 5, 6])).outcome, 'lose');
  assert.equal(C.decideRound(C.scoreRoll([1, 1, 2]), C.scoreRoll([1, 2, 3])).outcome, 'win');
});

test('decideRound: triples, points and pushes', () => {
  const d = (p, c) => C.decideRound(C.scoreRoll(p), C.scoreRoll(c)).outcome;
  assert.equal(d([2, 2, 2], [6, 6, 5]), 'win');
  assert.equal(d([3, 3, 6], [1, 1, 1]), 'lose');
  assert.equal(d([5, 5, 5], [4, 4, 4]), 'win');
  assert.equal(d([4, 4, 4], [5, 5, 5]), 'lose');
  assert.equal(d([1, 1, 5], [6, 6, 4]), 'win');
  assert.equal(d([1, 1, 3], [2, 2, 4]), 'lose');
  assert.equal(d([1, 1, 3], [6, 6, 3]), 'push');
  assert.equal(d([6, 6, 6], [6, 6, 6]), 'push');
});

test('playRound: computer does not roll after an instant result', () => {
  const win = C.playRound(fixedRng([6, 4, 5]));
  assert.equal(win.outcome, 'win');
  assert.equal(win.computer, null);

  const lose = C.playRound(fixedRng([1, 2, 4, 3, 1, 2]));
  assert.equal(lose.outcome, 'lose');
  assert.equal(lose.player.attempts.length, 2);
  assert.equal(lose.computer, null);
});

test('playRound: both roll, rerolls included', () => {
  // Player: no score, then point 5. Computer: no score twice, then point 2.
  const r = C.playRound(fixedRng([1, 3, 5, 4, 4, 5, 2, 4, 6, 1, 5, 6, 3, 3, 2]));
  assert.equal(r.player.attempts.length, 2);
  assert.equal(r.computer.attempts.length, 3);
  assert.equal(r.outcome, 'win');
});

test('settleBet pays even money and pushes return the bet', () => {
  assert.equal(C.settleBet(100, 10, 'win'), 110);
  assert.equal(C.settleBet(100, 10, 'lose'), 90);
  assert.equal(C.settleBet(100, 10, 'push'), 100);
  assert.equal(C.settleBet(25, 25, 'lose'), 0);
});

test('settleBet rejects illegal bets and outcomes', () => {
  assert.throws(() => C.settleBet(100, 0, 'win'), RangeError);
  assert.throws(() => C.settleBet(100, 101, 'win'), RangeError);
  assert.throws(() => C.settleBet(100, 2.5, 'win'), RangeError);
  assert.throws(() => C.settleBet(100, 10, 'draw'));
});

test('clampBet keeps bets between 1 and the chip total', () => {
  assert.equal(C.clampBet(10, 100), 10);
  assert.equal(C.clampBet(500, 100), 100);
  assert.equal(C.clampBet(0, 100), 1);
  assert.equal(C.clampBet(-5, 100), 1);
  assert.equal(C.clampBet('abc', 100), 1);
  assert.equal(C.clampBet(7.9, 100), 7);
  assert.equal(C.clampBet(10, 0), 0);
});

test('starting chips are 100', () => {
  assert.equal(C.STARTING_CHIPS, 100);
});

function pick(r) {
  return { kind: r.kind, value: r.value };
}

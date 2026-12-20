/*
 * Cee-lo scoring and round logic.
 * Pure functions with no DOM access, shared by index.html and the Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.CeeLo = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STARTING_CHIPS = 100;

  // Ranks used to compare two scoring rolls. Higher wins.
  const RANK_456 = 100; // instant win, beats everything
  const RANK_TRIPLE_BASE = 10; // triples rank 11..16, above any point
  const RANK_123 = -100; // instant loss, loses to everything

  function assertDice(dice) {
    if (!Array.isArray(dice) || dice.length !== 3) {
      throw new TypeError('A cee-lo roll is exactly three dice');
    }
    for (const d of dice) {
      if (!Number.isInteger(d) || d < 1 || d > 6) {
        throw new RangeError('Each die must be an integer from 1 to 6, got ' + d);
      }
    }
  }

  /**
   * Score three dice.
   * Returns { kind, value, rank, label } where kind is one of:
   *   'win'    4-5-6, instant win
   *   'lose'   1-2-3, instant loss
   *   'triple' three of a kind (value = the face)
   *   'point'  a pair plus a third die (value = the third die)
   *   'none'   no score: roll again
   */
  function scoreRoll(dice) {
    assertDice(dice);
    const [a, b, c] = [...dice].sort((x, y) => x - y);

    if (a === 4 && b === 5 && c === 6) {
      return { kind: 'win', value: null, rank: RANK_456, label: '4-5-6' };
    }
    if (a === 1 && b === 2 && c === 3) {
      return { kind: 'lose', value: null, rank: RANK_123, label: '1-2-3' };
    }
    if (a === b && b === c) {
      return { kind: 'triple', value: a, rank: RANK_TRIPLE_BASE + a, label: 'Triple ' + a + 's' };
    }
    if (a === b) {
      return { kind: 'point', value: c, rank: c, label: 'Point ' + c };
    }
    if (b === c) {
      return { kind: 'point', value: a, rank: a, label: 'Point ' + a };
    }
    return { kind: 'none', value: null, rank: null, label: 'No score' };
  }

  function isScoring(result) {
    return result.kind !== 'none';
  }

  /** Compare two scoring results: 1 if a wins, -1 if b wins, 0 for a push. */
  function compareResults(a, b) {
    if (!isScoring(a) || !isScoring(b)) {
      throw new Error('Cannot compare a roll with no score');
    }
    if (a.rank === b.rank) return 0;
    return a.rank > b.rank ? 1 : -1;
  }

  function rollDie(rng) {
    const r = (rng || Math.random)();
    return Math.min(6, Math.floor(r * 6) + 1);
  }

  function rollDice(rng) {
    return [rollDie(rng), rollDie(rng), rollDie(rng)];
  }

  /**
   * Roll until the dice score. Returns every attempt so the UI can show rerolls:
   * { attempts: [{ dice, result }], final: { dice, result } }
   */
  function rollUntilScore(rng, maxAttempts) {
    const limit = maxAttempts || 10000;
    const attempts = [];
    for (let i = 0; i < limit; i++) {
      const dice = rollDice(rng);
      const result = scoreRoll(dice);
      attempts.push({ dice, result });
      if (isScoring(result)) {
        return { attempts, final: attempts[attempts.length - 1] };
      }
    }
    throw new Error('No scoring roll after ' + limit + ' attempts');
  }

  /**
   * Decide a round from the player's and computer's final rolls.
   * Pass computerResult as null when the player's roll ended the round instantly.
   * Returns { outcome: 'win' | 'lose' | 'push', reason }.
   */
  function decideRound(playerResult, computerResult) {
    if (playerResult.kind === 'win') {
      return { outcome: 'win', reason: 'You rolled 4-5-6, an instant win' };
    }
    if (playerResult.kind === 'lose') {
      return { outcome: 'lose', reason: 'You rolled 1-2-3, an instant loss' };
    }
    if (!computerResult) {
      throw new Error('The computer must roll unless the player rolled 4-5-6 or 1-2-3');
    }
    if (computerResult.kind === 'win') {
      return { outcome: 'lose', reason: 'Computer rolled 4-5-6' };
    }
    if (computerResult.kind === 'lose') {
      return { outcome: 'win', reason: 'Computer rolled 1-2-3' };
    }
    const cmp = compareResults(playerResult, computerResult);
    if (cmp === 0) {
      return { outcome: 'push', reason: 'Both rolled ' + playerResult.label.toLowerCase() };
    }
    if (cmp > 0) {
      return { outcome: 'win', reason: playerResult.label + ' beats ' + computerResult.label.toLowerCase() };
    }
    return { outcome: 'lose', reason: computerResult.label + ' beats ' + playerResult.label.toLowerCase() };
  }

  /** True for 4-5-6 and 1-2-3: the round ends and the other side does not roll. */
  function endsRoundInstantly(result) {
    return result.kind === 'win' || result.kind === 'lose';
  }

  /**
   * Play a full round: the player rolls first, then the computer if needed.
   * Returns { player, computer (or null), outcome, reason }.
   */
  function playRound(rng) {
    const player = rollUntilScore(rng);
    const computer = endsRoundInstantly(player.final.result) ? null : rollUntilScore(rng);
    const decision = decideRound(player.final.result, computer ? computer.final.result : null);
    return { player, computer, outcome: decision.outcome, reason: decision.reason };
  }

  function isValidBet(bet, chips) {
    return Number.isInteger(bet) && bet >= 1 && bet <= chips;
  }

  /** Clamp any requested bet to a legal one (1..chips). Returns 0 if broke. */
  function clampBet(bet, chips) {
    if (chips < 1) return 0;
    const n = Math.floor(Number(bet));
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, chips);
  }

  /** Even-money payout. Returns the new chip total. */
  function settleBet(chips, bet, outcome) {
    if (!isValidBet(bet, chips)) {
      throw new RangeError('Bet must be a whole number from 1 to ' + chips);
    }
    if (outcome === 'win') return chips + bet;
    if (outcome === 'lose') return chips - bet;
    if (outcome === 'push') return chips;
    throw new Error('Unknown outcome: ' + outcome);
  }

  return {
    STARTING_CHIPS,
    scoreRoll,
    isScoring,
    compareResults,
    rollDie,
    rollDice,
    rollUntilScore,
    decideRound,
    endsRoundInstantly,
    playRound,
    isValidBet,
    clampBet,
    settleBet,
  };
});

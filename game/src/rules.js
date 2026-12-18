// rules.js — how a clash is resolved: suit advantage, face-card powers,
// resonance, chain bonuses and damage. Pure functions, no DOM, so the AI and
// the table share exactly one reading of the rules.
//
// A round is one clash: you commit a card, Vex commits a card, both flip.
//   * Ember burns Thorn, Thorn drinks Tide, Tide drowns Ember (+4 power).
//   * Star outshines every court, but only by +2 — wild, never overwhelming.
//   * The Monarch ignores suit disadvantage entirely.
//   * Winning with the same court as your last win adds Resonance (+2 damage).
//   * Consecutive wins build a Chain: +1 damage per link, capped at +4.
//   * Face powers on a win: Squire draws, Knight strikes +2, Oracle heals 2.
//   * Guarding halves the damage you take but deals none.

import { SUITS } from './deck.js';

export const ADVANTAGE = 4;
export const STAR_ADVANTAGE = 2;
export const MAX_CHAIN_BONUS = 4;
export const MAX_DAMAGE = 11;

/** Power bonus `card` gets against `foe` from the suit wheel alone. */
export function suitBonus(card, foe) {
  if (card.suit === foe.suit) return 0;
  if (card.suit === 'star') return STAR_ADVANTAGE;
  if (SUITS[card.suit].beats === foe.suit) return ADVANTAGE;
  return 0;
}

export function cardPower(card, foe) {
  let power = card.rank + suitBonus(card, foe);
  // The Monarch bows to no court: it cancels the foe's suit advantage.
  if (card.rank === 14) power += suitBonus(foe, card);
  return power;
}

export function advantageText(winner, loser) {
  if (winner.suit === loser.suit) return 'Same court — raw rank decides';
  if (winner.suit === 'star') return `Star outshines ${SUITS[loser.suit].name} (+${STAR_ADVANTAGE})`;
  if (SUITS[winner.suit].beats === loser.suit) {
    return `${SUITS[winner.suit].name} ${SUITS[winner.suit].verb} ${SUITS[loser.suit].name} (+${ADVANTAGE})`;
  }
  return 'Outranked despite the court wheel';
}

/**
 * Resolve one clash.
 * ctx: { chain, lastWinSuit } for the player; foeCtx likewise for Vex.
 * Returns who won ('player' | 'vex' | 'tie'), damage each side takes,
 * healing, bonus draw and a human-readable breakdown for the log/banner.
 */
export function resolveClash(playerCard, vexCard, ctx, foeCtx, playerGuarding) {
  const playerPower = cardPower(playerCard, vexCard);
  const vexPower = cardPower(vexCard, playerCard);
  const result = {
    playerPower, vexPower, winner: 'tie',
    damageToVex: 0, damageToPlayer: 0,
    healPlayer: 0, healVex: 0, drawPlayer: 0, drawVex: 0,
    notes: [],
  };

  if (playerPower === vexPower) {
    result.notes.push('Dead even — both duelists take 1');
    result.damageToPlayer = playerGuarding ? 0 : 1;
    result.damageToVex = 1;
    return result;
  }

  const playerWins = playerPower > vexPower;
  const winCard = playerWins ? playerCard : vexCard;
  const loseCard = playerWins ? vexCard : playerCard;
  const winCtx = playerWins ? ctx : foeCtx;
  result.winner = playerWins ? 'player' : 'vex';
  result.notes.push(advantageText(winCard, loseCard));

  let damage = 2 + Math.floor(Math.abs(playerPower - vexPower) / 2);
  if (winCtx.lastWinSuit === winCard.suit) {
    damage += 2;
    result.notes.push(`Resonance! Same court again (+2)`);
  }
  const chainBonus = Math.min(winCtx.chain, MAX_CHAIN_BONUS);
  if (chainBonus > 0) {
    damage += chainBonus;
    result.notes.push(`Chain x${winCtx.chain + 1} (+${chainBonus})`);
  }
  if (winCard.rank === 12) { damage += 2; result.notes.push('Knight strikes true (+2)'); }
  if (winCard.rank === 11) { result[playerWins ? 'drawPlayer' : 'drawVex'] = 1; result.notes.push('Squire scouts — draw a card'); }
  if (winCard.rank === 13) { result[playerWins ? 'healPlayer' : 'healVex'] = 2; result.notes.push('Oracle mends 2 life'); }
  if (winCard.rank === 14) result.notes.push('The Monarch bows to no court');

  damage = Math.min(damage, MAX_DAMAGE);
  if (playerWins) {
    result.damageToVex = playerGuarding ? 0 : damage;
    if (playerGuarding) result.notes.push('You guarded — no damage dealt');
  } else {
    result.damageToPlayer = playerGuarding ? Math.floor(damage / 2) : damage;
    if (playerGuarding) result.notes.push(`Guarded — damage halved to ${result.damageToPlayer}`);
  }
  return result;
}

/** Ember (mana) available in a round: starts at 3, grows to a cap of 6. */
export function emberForRound(round) {
  return Math.min(3 + Math.floor((round - 1) / 2), 6);
}

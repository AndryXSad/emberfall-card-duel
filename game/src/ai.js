// ai.js — Vex, the Ash Dealer: a readable opponent you can counter.
//
// Vex commits to a card at the start of each round and telegraphs its court
// ("Vex is gathering Ember…"), so every hand is a decision: counter the court,
// outrank it, guard, or sacrifice a cheap card and keep your Monarch.
// Higher difficulties read your hand size and life total, conserve face cards
// early, and occasionally bluff the telegraph.

import { SUITS } from './deck.js';
import { cardPower } from './rules.js';

export const DIFFICULTIES = {
  squire:  { id: 'squire',  label: 'Squire',  vexLife: 20, bluff: 0,    foresight: 0.3 },
  knight:  { id: 'knight',  label: 'Knight',  vexLife: 24, bluff: 0.12, foresight: 0.65 },
  monarch: { id: 'monarch', label: 'Monarch', vexLife: 28, bluff: 0.25, foresight: 1 },
};

/** Courts that beat `suitId` on the wheel (Star beats everything, gently). */
export function countersOf(suitId) {
  const out = ['star'];
  for (const suit of Object.values(SUITS)) if (suit.beats === suitId) out.push(suit.id);
  return out;
}

/**
 * Score a candidate card for Vex. `state` carries the round, both life totals,
 * Vex's chain and an estimate of the strongest card the player might answer with.
 */
export function scoreVexCard(card, state) {
  const { round, vexLife, playerLife, chain, difficulty } = state;
  let score = card.rank;

  // Prefer courts the player is less likely to counter hard: Star is safe.
  if (card.suit === 'star') score += 1.5;

  // Conserve the court: face cards are worth more late, or when behind.
  const behind = vexLife < playerLife - 4;
  if (card.rank >= 13 && round <= 3 && !behind) score -= 5 * difficulty.foresight;
  if (card.rank === 14 && playerLife > 10 && round <= 4) score -= 4 * difficulty.foresight;

  // Protect a chain, and press for lethal when the player is low.
  if (chain >= 2) score += card.rank * 0.25;
  if (playerLife <= 8) score += card.rank * 0.4;
  if (behind) score += card.rank * 0.2;

  // Cheap cards are efficient early while ember is scarce.
  score -= card.cost * (round <= 2 ? 1.2 : 0.4);
  return score;
}

/**
 * Choose Vex's committed card for the round from affordable cards.
 * Falls back to the cheapest card when nothing is affordable (ember debt:
 * Vex still plays, but the card's power is what it is).
 */
export function chooseVexCard(hand, ember, state, random) {
  const affordable = hand.filter((c) => c.cost <= ember);
  const pool = affordable.length ? affordable : hand.slice().sort((a, b) => a.cost - b.cost).slice(0, 1);
  let best = pool[0];
  let bestScore = -Infinity;
  for (const card of pool) {
    // A little noise keeps Vex from being a solved puzzle.
    const score = scoreVexCard(card, state) + random() * 2.2;
    if (score > bestScore) { bestScore = score; best = card; }
  }
  return best;
}

/** The court Vex shows you. Mostly honest; Monarch difficulty bluffs. */
export function telegraphSuit(committedCard, difficulty, random) {
  if (random() < difficulty.bluff) {
    const others = Object.keys(SUITS).filter((s) => s !== committedCard.suit);
    return others[Math.floor(random() * others.length)];
  }
  return committedCard.suit;
}

export function vexTaunt(event, random) {
  const lines = {
    start: ['"The ash remembers every hand."', '"Sit. The courts are watching."'],
    vexWins: ['"Ash to ash."', '"You telegraph worse than I do."', '"The wheel turns my way."'],
    playerWins: ['"Hm. The ember bites."', '"Luck, or reading me?"', '"Again. Slower this time."'],
    tie: ['"Even. How dull."', '"The courts shrug."'],
    lowLife: ['"So this is the hand I was dealt."', '"Finish it, then."'],
  };
  const pool = lines[event] || lines.start;
  return pool[Math.floor(random() * pool.length)];
}

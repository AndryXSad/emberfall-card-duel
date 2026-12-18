// deck.js — the four courts of Emberfall, their cards, costs and the seeded shuffle.
//
// Emberfall is played with one 52-card deck of four original suits ("courts"):
// Ember, Tide, Thorn and Star. Each court has ranks 2..10 plus four face cards
// (Squire, Knight, Oracle, Monarch). A card's ember cost grows with its rank, so
// the biggest cards cannot be slammed every round.

export const SUITS = {
  ember: { id: 'ember', name: 'Ember', color: '#ff6a2b', deep: '#7a1e05', beats: 'thorn',
           verb: 'burns', motto: 'Ember burns Thorn' },
  thorn: { id: 'thorn', name: 'Thorn', color: '#43e07c', deep: '#0c4a26', beats: 'tide',
           verb: 'drinks', motto: 'Thorn drinks Tide' },
  tide:  { id: 'tide',  name: 'Tide',  color: '#35b6ff', deep: '#073a5e', beats: 'ember',
           verb: 'drowns', motto: 'Tide drowns Ember' },
  star:  { id: 'star',  name: 'Star',  color: '#ffc93c', deep: '#6b4a00', beats: null,
           verb: 'outshines', motto: 'Star outshines all, gently' },
};

export const FACE_NAMES = { 11: 'Squire', 12: 'Knight', 13: 'Oracle', 14: 'Monarch' };
export const FACE_LETTERS = { 11: 'S', 12: 'K', 13: 'O', 14: 'M' };

export function rankLabel(rank) {
  return rank <= 10 ? String(rank) : FACE_LETTERS[rank];
}

export function rankName(rank) {
  return rank <= 10 ? String(rank) : FACE_NAMES[rank];
}

/** Ember cost of a card: 2-5 cost 1, 6-9 cost 2, 10-13 cost 3, the Monarch costs 4. */
export function cardCost(rank) {
  return Math.ceil((rank - 1) / 4);
}

export function makeCard(suitId, rank) {
  return {
    id: `${suitId}-${rank}`,
    suit: suitId,
    rank,
    label: rankLabel(rank),
    name: `${rankName(rank)} of ${SUITS[suitId].name}`,
    cost: cardCost(rank),
  };
}

export function buildDeck() {
  const deck = [];
  for (const suitId of Object.keys(SUITS)) {
    for (let rank = 2; rank <= 14; rank++) deck.push(makeCard(suitId, rank));
  }
  return deck;
}

/** Small deterministic PRNG so screenshot scenes and tests are reproducible. */
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function shuffle(deck, random) {
  const out = deck.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Inline SVG sigil for a court — flame, leaf, wave and star, told apart by shape. */
export function suitSigil(suitId, size = 44) {
  const c = SUITS[suitId].color;
  const paths = {
    ember: 'M50 4 C58 22 78 32 78 56 A28 28 0 1 1 22 56 C22 40 34 30 40 18 C43 28 48 32 52 34 C50 24 49 14 50 4 Z',
    thorn: 'M82 14 C50 16 24 34 20 78 C24 60 34 46 52 34 C40 52 34 68 36 86 C66 84 84 54 82 14 Z',
    tide:  'M6 38 C20 24 34 24 48 38 C62 52 76 52 94 38 L94 56 C80 70 66 70 52 56 C38 42 24 42 6 56 Z M6 66 C20 52 34 52 48 66 C62 80 76 80 94 66 L94 82 C80 94 66 94 52 82 C38 70 24 70 6 82 Z',
    star:  'M50 2 L60 38 L98 38 L67 60 L79 97 L50 74 L21 97 L33 60 L2 38 L40 38 Z',
  };
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><path d="${paths[suitId]}" fill="${c}"/></svg>`;
}

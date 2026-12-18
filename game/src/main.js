// main.js — Emberfall's state machine: title, rounds of telegraphed clashes
// against Vex, and the victory / defeat screens. Keyboard and mouse both play:
// click a card (or ←/→, 1–6) to select, Enter or the Play button to commit,
// G toggles Guard, M mutes.
//
// Screenshot scenes for the entry dossier are real renders of this same code:
//   ?shot=title | ?shot=table | ?shot=victory | ?shot=defeat  (&seed=N)

import { SUITS, buildDeck, makeCard, seededRandom, shuffle } from './deck.js';
import { emberForRound, resolveClash } from './rules.js';
import { DIFFICULTIES, chooseVexCard, telegraphSuit, vexTaunt } from './ai.js';
import { sfx, setMuted, isMuted } from './audio.js';
import * as table from './table.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const HAND_SIZE = 5;

const state = {
  phase: 'title', // title | picking | resolving | ended
  difficulty: DIFFICULTIES.knight,
  random: Math.random,
  deck: [], discard: [],
  playerHand: [], vexHand: [],
  playerLife: 24, vexLife: 24, playerMax: 24, vexMax: 24,
  round: 1, ember: 3,
  selectedId: null, guarding: false,
  vexCommitted: null, telegraph: null,
  playerCtx: { chain: 0, lastWinSuit: null },
  vexCtx: { chain: 0, lastWinSuit: null },
  stats: { damageDealt: 0, clashesWon: 0, bestChain: 0 },
};

function drawCards(hand, count) {
  const dealt = new Set();
  for (let i = 0; i < count; i++) {
    if (state.deck.length === 0) {
      state.deck = shuffle(state.discard, state.random);
      state.discard = [];
    }
    const card = state.deck.pop();
    if (!card) break;
    hand.push(card);
    dealt.add(card.id);
  }
  return dealt;
}

function sortHand(hand) {
  const order = Object.keys(SUITS);
  hand.sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || a.rank - b.rank);
}

function selectedCard() {
  return state.playerHand.find((c) => c.id === state.selectedId) || null;
}

function refresh(dealtIds = new Set()) {
  table.renderVexHand(state.vexHand.length);
  table.renderPlayerHand(state.playerHand, state.selectedId, state.ember, pickCard, dealtIds);
  table.renderLife('vex', state.vexLife, state.vexMax);
  table.renderLife('player', state.playerLife, state.playerMax);
  const sel = selectedCard();
  table.renderEmber(state.ember, emberForRound(state.round), sel ? sel.cost : 0);
  table.renderMatch(state.round, state.playerCtx.chain, state.stats.damageDealt);
  $('play-btn').disabled = state.phase !== 'picking' || !sel || sel.cost > state.ember;
  $('play-btn').textContent = sel
    ? (state.guarding ? `🛡 Guard with ${sel.label}` : `⚔ Play ${sel.name}`)
    : '⚔ Play card';
  const guardBtn = $('guard-btn');
  guardBtn.setAttribute('aria-pressed', String(state.guarding));
  guardBtn.textContent = state.guarding ? '🛡 Guard: ON (half damage)' : '🛡 Guard: off';
}

function startMatch(difficultyId) {
  state.difficulty = DIFFICULTIES[difficultyId] || DIFFICULTIES.knight;
  state.random = Math.random;
  state.deck = shuffle(buildDeck(), state.random);
  state.discard = [];
  state.playerHand = []; state.vexHand = [];
  state.playerMax = state.playerLife = 24;
  state.vexMax = state.vexLife = state.difficulty.vexLife;
  state.round = 1;
  state.selectedId = null; state.guarding = false;
  state.playerCtx = { chain: 0, lastWinSuit: null };
  state.vexCtx = { chain: 0, lastWinSuit: null };
  state.stats = { damageDealt: 0, clashesWon: 0, bestChain: 0 };
  $('log').innerHTML = '';
  table.clearClashSlots();
  drawCards(state.playerHand, HAND_SIZE);
  drawCards(state.vexHand, HAND_SIZE);
  sortHand(state.playerHand);
  $('title-screen').classList.add('hidden');
  $('end-screen').classList.add('hidden');
  table.setTaunt(vexTaunt('start', state.random));
  table.addLog(`Duel begins — first to zero life falls.`);
  beginRound(new Set(state.playerHand.map((c) => c.id)));
  sfx.deal();
}

function beginRound(dealtIds = new Set()) {
  state.phase = 'picking';
  state.ember = emberForRound(state.round);
  state.selectedId = null;
  state.guarding = false;
  state.vexCommitted = chooseVexCard(state.vexHand, state.ember, {
    round: state.round, vexLife: state.vexLife, playerLife: state.playerLife,
    chain: state.vexCtx.chain, difficulty: state.difficulty,
  }, state.random);
  state.telegraph = telegraphSuit(state.vexCommitted, state.difficulty, state.random);
  table.setTelegraph(state.telegraph);
  table.setBanner('Pick a card to answer');
  refresh(dealtIds);
}

function pickCard(card) {
  if (state.phase !== 'picking') return;
  if (state.selectedId === card.id && card.cost <= state.ember) { playSelected(); return; }
  state.selectedId = card.id;
  sfx.select();
  if (card.cost > state.ember) {
    table.setBanner(`${card.name} costs ${card.cost} ember — you have ${state.ember}`);
  } else {
    table.setBanner(`${card.name} — power ${card.rank}. Enter to play, G to guard.`);
  }
  refresh();
}

function playSelected() {
  const card = selectedCard();
  if (state.phase !== 'picking' || !card || card.cost > state.ember) return;
  state.phase = 'resolving';
  const vexCard = state.vexCommitted;
  state.playerHand = state.playerHand.filter((c) => c.id !== card.id);
  state.vexHand = state.vexHand.filter((c) => c.id !== vexCard.id);
  state.discard.push(card, vexCard);
  state.selectedId = null;
  refresh();

  table.showClashCard('player-slot', card, null, null);
  table.showClashCard('vex-slot', vexCard, null, null);
  sfx.flip();
  if (state.guarding) sfx.guard();

  const result = resolveClash(card, vexCard, state.playerCtx, state.vexCtx, state.guarding);
  setTimeout(() => revealClash(card, vexCard, result), 620);
}

function revealClash(card, vexCard, result) {
  const playerOutcome = result.winner === 'player' ? 'winner' : result.winner === 'vex' ? 'loser' : null;
  const vexOutcome = result.winner === 'vex' ? 'winner' : result.winner === 'player' ? 'loser' : null;
  table.showClashCard('player-slot', card, result.playerPower, playerOutcome);
  table.showClashCard('vex-slot', vexCard, result.vexPower, vexOutcome);

  state.vexLife -= result.damageToVex;
  state.playerLife -= result.damageToPlayer;
  state.vexLife = Math.min(state.vexMax, state.vexLife + result.healVex);
  state.playerLife = Math.min(state.playerMax, state.playerLife + result.healPlayer);
  state.stats.damageDealt += result.damageToVex;

  if (result.winner === 'player') {
    state.playerCtx = { chain: state.playerCtx.chain + 1, lastWinSuit: card.suit };
    state.vexCtx = { chain: 0, lastWinSuit: null };
    state.stats.clashesWon++;
    state.stats.bestChain = Math.max(state.stats.bestChain, state.playerCtx.chain);
    table.setBanner(`You win the clash — ${result.damageToVex} damage to Vex!`);
    table.addLog(`R${state.round}: ${card.name} beats ${vexCard.name} (−${result.damageToVex} Vex)`, 'good');
    table.floatDamage('vex-portrait', `−${result.damageToVex}`);
    table.shakePortrait('vex');
    sfx.clashWin();
    table.setTaunt(vexTaunt(state.vexLife <= 7 ? 'lowLife' : 'playerWins', state.random));
  } else if (result.winner === 'vex') {
    state.vexCtx = { chain: state.vexCtx.chain + 1, lastWinSuit: vexCard.suit };
    state.playerCtx = { chain: 0, lastWinSuit: null };
    table.setBanner(`Vex wins the clash — you take ${result.damageToPlayer}!`);
    table.addLog(`R${state.round}: ${vexCard.name} beats ${card.name} (−${result.damageToPlayer} you)`, 'bad');
    table.floatDamage('player-panel', `−${result.damageToPlayer}`);
    table.shakePortrait('player');
    sfx.clashLose();
    table.setTaunt(vexTaunt('vexWins', state.random));
  } else {
    state.playerCtx = { chain: 0, lastWinSuit: null };
    state.vexCtx = { chain: 0, lastWinSuit: null };
    table.setBanner('Dead even — both take 1.');
    table.addLog(`R${state.round}: ${card.name} ties ${vexCard.name}`, '');
    sfx.tie();
    table.setTaunt(vexTaunt('tie', state.random));
  }
  for (const note of result.notes.slice(1)) table.addLog(note);
  if (result.healPlayer) { table.floatDamage('player-panel', `+${result.healPlayer} ♥`, true); sfx.heal(); }
  if (result.healVex) table.floatDamage('vex-portrait', `+${result.healVex} ♥`, true);
  refresh();

  setTimeout(() => {
    if (state.vexLife <= 0 || state.playerLife <= 0) { endMatch(state.vexLife <= 0); return; }
    const dealt = drawCards(state.playerHand, HAND_SIZE - state.playerHand.length + result.drawPlayer);
    drawCards(state.vexHand, HAND_SIZE - state.vexHand.length + result.drawVex);
    sortHand(state.playerHand);
    state.round++;
    table.clearClashSlots();
    sfx.deal();
    beginRound(dealt);
  }, 1750);
}

function endMatch(playerWon) {
  state.phase = 'ended';
  const title = $('end-title');
  title.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
  title.classList.toggle('defeat', !playerWon);
  $('end-blurb').textContent = playerWon
    ? '"The ash settles. The courts bow to you." — Vex, defeated'
    : '"Ash to ash. Shuffle, and sit again." — Vex, undefeated';
  $('end-stats').innerHTML = `
    <div class="stat-box"><div class="stat-num">${state.round}</div><div class="stat-label">ROUNDS</div></div>
    <div class="stat-box"><div class="stat-num">${state.stats.damageDealt}</div><div class="stat-label">DAMAGE DEALT</div></div>
    <div class="stat-box"><div class="stat-num">${state.stats.clashesWon}</div><div class="stat-label">CLASHES WON</div></div>
    <div class="stat-box"><div class="stat-num">x${state.stats.bestChain + 1}</div><div class="stat-label">BEST CHAIN</div></div>`;
  $('end-screen').classList.remove('hidden');
  if (playerWon) sfx.victory(); else sfx.defeat();
  refresh();
}

// ---- input wiring ----
function wireInput() {
  $('start-btn').addEventListener('click', () => {
    const diff = document.querySelector('.diff-btn.selected')?.dataset.diff || 'knight';
    startMatch(diff);
  });
  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      sfx.select();
    });
  });
  $('play-btn').addEventListener('click', playSelected);
  $('guard-btn').addEventListener('click', () => {
    if (state.phase !== 'picking') return;
    state.guarding = !state.guarding;
    sfx.guard();
    refresh();
  });
  $('rematch-btn').addEventListener('click', () => startMatch(state.difficulty.id));
  $('title-btn').addEventListener('click', () => {
    $('end-screen').classList.add('hidden');
    $('title-screen').classList.remove('hidden');
    state.phase = 'title';
  });
  $('mute-btn').addEventListener('click', toggleMute);
  window.addEventListener('resize', table.fitStage);
  document.addEventListener('keydown', onKey);
}

function toggleMute() {
  setMuted(!isMuted());
  $('mute-btn').textContent = isMuted() ? '♪ Sound off' : '♪ Sound on';
}

function onKey(event) {
  const key = event.key.toLowerCase();
  if (key === 'm') { toggleMute(); return; }
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) {
    event.preventDefault();
    $('start-btn').click();
    return;
  }
  if (state.phase === 'ended' && key === 'r') { startMatch(state.difficulty.id); return; }
  if (state.phase !== 'picking') return;
  const hand = state.playerHand;
  const current = hand.findIndex((c) => c.id === state.selectedId);
  if (key === 'arrowright' || key === 'arrowleft') {
    event.preventDefault();
    const step = key === 'arrowright' ? 1 : -1;
    const next = hand[(current + step + hand.length) % hand.length] || hand[0];
    if (next) pickCard(next);
  } else if (/^[1-9]$/.test(key)) {
    const card = hand[Number(key) - 1];
    if (card) pickCard(card);
  } else if (key === 'enter' || key === ' ') {
    event.preventDefault();
    playSelected();
  } else if (key === 'g') {
    $('guard-btn').click();
  }
}

// ---- screenshot scenes (real renders of this code, deterministic) ----
function shotScene(name) {
  state.random = seededRandom(Number(params.get('seed') || 7));
  table.startEmberParticles(0);
  if (name === 'title') return; // title overlay is the default view

  $('title-screen').classList.add('hidden');
  state.deck = shuffle(buildDeck(), state.random);
  state.difficulty = DIFFICULTIES.knight;
  state.vexMax = 24; state.playerMax = 24;
  state.round = 6; state.ember = emberForRound(6);
  state.playerHand = [makeCard('tide', 9), makeCard('ember', 12), makeCard('thorn', 7),
                      makeCard('star', 13), makeCard('ember', 5)];
  state.vexHand = [makeCard('ember', 8), makeCard('tide', 11), makeCard('thorn', 10), makeCard('star', 6)];
  state.playerCtx = { chain: 2, lastWinSuit: 'ember' };
  state.stats = { damageDealt: 19, clashesWon: 4, bestChain: 2 };
  $('log').innerHTML = '';
  table.addLog('R4: Oracle of Star beats 9 of Tide (−5 Vex)', 'good');
  table.addLog('Resonance! Same court again (+2)');
  table.addLog('R5: Knight of Ember beats 10 of Thorn (−7 Vex)', 'good');

  if (name === 'table') {
    state.playerLife = 17; state.vexLife = 11;
    state.phase = 'picking';
    state.telegraph = 'thorn';
    table.setTelegraph('thorn');
    const mine = makeCard('ember', 14);
    const theirs = makeCard('thorn', 13);
    table.showClashCard('player-slot', mine, 18, 'winner');
    table.showClashCard('vex-slot', theirs, 13, 'loser');
    table.setBanner('Ember burns Thorn (+4) — you win the clash, 9 damage!');
    table.setTaunt('"Hm. The ember bites."');
    state.selectedId = 'ember-12';
    refresh();
  } else if (name === 'victory' || name === 'defeat') {
    const won = name === 'victory';
    state.playerLife = won ? 9 : 0;
    state.vexLife = won ? 0 : 13;
    state.round = won ? 9 : 8;
    state.stats = won
      ? { damageDealt: 31, clashesWon: 7, bestChain: 3 }
      : { damageDealt: 14, clashesWon: 3, bestChain: 1 };
    table.setTelegraph('ember');
    table.setBanner(won ? 'The Monarch ends it — Vex falls!' : 'Vex takes the final clash…');
    refresh();
    endMatch(won);
  }
}

function buildTitleFan() {
  const fan = $('title-fan');
  const showcase = [makeCard('tide', 13), makeCard('thorn', 12), makeCard('ember', 14),
                    makeCard('star', 11), makeCard('tide', 10)];
  showcase.forEach((card, i) => {
    const el = table.cardElement(card, { sigilSize: 52 });
    el.style.setProperty('--tilt', `${(i - 2) * 11}deg`);
    el.style.setProperty('--lift', `${Math.abs(i - 2) * 15}px`);
    fan.appendChild(el);
  });
}

// ---- boot ----
buildTitleFan();
wireInput();
table.fitStage();
if (params.get('shot')) {
  shotScene(params.get('shot'));
} else {
  table.startEmberParticles();
  // A dressed table behind the title screen.
  state.playerHand = [makeCard('ember', 9), makeCard('tide', 12), makeCard('star', 7),
                      makeCard('thorn', 10), makeCard('ember', 5)];
  state.vexHand = state.playerHand.slice(0, 5);
  table.setTelegraph('ember');
  refresh();
}

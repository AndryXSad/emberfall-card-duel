// table.js — rendering the table: cards, hands, life bars, ember orbs,
// the duel log and floating damage numbers. State lives in main.js;
// everything here only paints what it is given.

import { SUITS, suitSigil } from './deck.js';

const $ = (id) => document.getElementById(id);

export function cardElement(card, options = {}) {
  const el = document.createElement('div');
  el.className = 'card' + (card.rank >= 11 ? ' face' : '') + (options.className ? ' ' + options.className : '');
  el.style.setProperty('--suit', SUITS[card.suit].color);
  el.style.setProperty('--deep', SUITS[card.suit].deep);
  if (options.tilt !== undefined) el.style.setProperty('--tilt', `${options.tilt}deg`);
  el.dataset.cardId = card.id;
  el.title = `${card.name} — power ${card.rank}, cost ${card.cost} ember`;
  const costPips = '<i></i>'.repeat(card.cost);
  el.innerHTML = `
    <div class="corner"><div class="rank">${card.label}</div>${suitSigil(card.suit, 21)}</div>
    <div class="cost" title="Cost ${card.cost} ember">${costPips}</div>
    <div class="sigil">${suitSigil(card.suit, options.sigilSize || 62)}</div>
    <div class="card-name">${card.name}</div>
    <div class="corner bottom"><div class="rank">${card.label}</div>${suitSigil(card.suit, 21)}</div>`;
  return el;
}

export function cardBackElement(mini = true, tilt = 0) {
  const el = document.createElement('div');
  el.className = 'card back' + (mini ? ' mini' : '');
  el.style.setProperty('--tilt', `${tilt}deg`);
  el.innerHTML = '<div class="back-star">✦</div>';
  return el;
}

export function renderVexHand(count) {
  const hand = $('vex-hand');
  hand.innerHTML = '';
  for (let i = 0; i < count; i++) {
    hand.appendChild(cardBackElement(true, (i - (count - 1) / 2) * 4));
  }
}

export function renderPlayerHand(cards, selectedId, ember, onPick, dealtIds = new Set()) {
  const hand = $('player-hand');
  hand.innerHTML = '';
  cards.forEach((card, i) => {
    const el = cardElement(card, { tilt: (i - (cards.length - 1) / 2) * 2.2 });
    el.style.transform = `rotate(${(i - (cards.length - 1) / 2) * 2.2}deg)` + (card.id === selectedId ? ' translateY(-30px) scale(1.07)' : '');
    if (card.id === selectedId) el.classList.add('selected');
    if (card.cost > ember) el.classList.add('unaffordable');
    if (dealtIds.has(card.id)) {
      el.classList.add('dealt');
      el.style.animationDelay = `${i * 70}ms`;
    }
    el.addEventListener('click', () => onPick(card));
    hand.appendChild(el);
  });
}

export function renderLife(who, life, maxLife) {
  $(`${who}-life-fill`).style.width = `${Math.max(0, (life / maxLife) * 100)}%`;
  $(`${who}-life-num`).textContent = String(Math.max(0, life));
}

export function renderEmber(ember, maxEmber, selectedCost = 0) {
  const row = $('ember-orbs');
  row.innerHTML = '';
  for (let i = 0; i < maxEmber; i++) {
    const orb = document.createElement('span');
    orb.className = 'orb' + (i >= ember ? ' spent' : '') + (i < selectedCost ? ' cost' : '');
    row.appendChild(orb);
  }
}

export function renderMatch(round, chain, damageDealt) {
  $('round-label').textContent = `ROUND ${round}`;
  $('chain-label').textContent = chain > 0 ? `🔥 CHAIN x${chain + 1}` : 'CHAIN —';
  $('score-label').textContent = `Damage dealt ${damageDealt}`;
}

export function setTelegraph(suitId) {
  const suit = SUITS[suitId];
  $('telegraph').innerHTML =
    `Vex is gathering <b style="color:${suit.color}">${suit.name.toUpperCase()}</b>…<br>` +
    `<span style="font-size:15px">${suit.motto}</span>`;
}

export function setBanner(text) { $('clash-banner').textContent = text; }
export function setTaunt(text) { $('vex-taunt').textContent = text; }

export function addLog(text, kind = '') {
  const log = $('log');
  const line = document.createElement('div');
  if (kind) line.className = kind;
  line.textContent = text;
  log.prepend(line);
  while (log.children.length > 4) log.lastChild.remove();
}

export function showClashCard(slotId, card, power, outcome) {
  const slot = $(slotId);
  slot.querySelectorAll('.card, .power-tag').forEach((n) => n.remove());
  const el = cardElement(card, { sigilSize: 76 });
  el.classList.add('flip-in');
  if (outcome) el.classList.add(outcome);
  slot.appendChild(el);
  if (power !== null && power !== undefined) {
    const tag = document.createElement('div');
    tag.className = 'power-tag';
    tag.textContent = `POWER ${power}`;
    slot.appendChild(tag);
  }
  return el;
}

export function clearClashSlots() {
  for (const slotId of ['vex-slot', 'player-slot']) {
    $(slotId).querySelectorAll('.card, .power-tag').forEach((n) => n.remove());
  }
}

export function floatDamage(anchorId, text, heal = false) {
  const anchor = $(anchorId);
  const stage = $('stage');
  const a = anchor.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const scale = s.width / 1280;
  const el = document.createElement('div');
  el.className = 'damage-float' + (heal ? ' heal' : '');
  el.textContent = text;
  el.style.left = `${(a.left - s.left) / scale + a.width / scale / 2 - 30}px`;
  el.style.top = `${(a.top - s.top) / scale - 8}px`;
  stage.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

export function shakePortrait(who) {
  const portrait = $(who === 'vex' ? 'vex-portrait' : 'player-panel').querySelector('.portrait') || $('vex-portrait');
  portrait.classList.remove('hit');
  void portrait.offsetWidth;
  portrait.classList.add('hit');
}

export function startEmberParticles(count = 26) {
  const box = $('embers');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'ember-particle';
    const size = 2 + Math.random() * 4;
    p.style.width = p.style.height = `${size}px`;
    p.style.left = `${Math.random() * 100}%`;
    p.style.bottom = `${-10 - Math.random() * 60}px`;
    p.style.animationDuration = `${7 + Math.random() * 9}s`;
    p.style.animationDelay = `${-Math.random() * 12}s`;
    box.appendChild(p);
  }
}

export function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  $('stage').style.transform = `scale(${scale})`;
}

import { groceries, quizzes } from './games.js';
import { btn, head, idData } from './screens.js';
import { esc, prefs, t } from './ui.js';

type Game = { kind: string; index: number; message: string; cards: string[]; shown: number[]; matched: number[]; wanted: string[]; found: string[]; hidden: boolean };
let game: Game | undefined;
let timer: ReturnType<typeof setTimeout>;
const shuffle = <T>(list: T[]) => list.map(value => ({ value, order: Math.random() })).sort((a, b) => a.order - b.order).map(item => item.value);
const names: Record<string, string> = { চাল: 'Rice', ডাল: 'Lentils', ডিম: 'Eggs', দুধ: 'Milk', মাছ: 'Fish', লবণ: 'Salt', তেল: 'Oil', আলু: 'Potato' };
const word = (value: string) => t(value, names[value] || value);
export function closeGame() { game = undefined; clearTimeout(timer); }

export function gamesScreen() {
  const titles: Record<string, string> = { memory: t('বাজার মনে রাখুন', 'Grocery memory'), pairs: t('জোড়া খুঁজুন', 'Matching pairs'),
    proverb: t('প্রবাদ', 'Bangla proverbs'), song: t('গান', 'Bangla songs') };
  if (!game) return '<section class="screen games">' + head(t('খেলা', 'Games')) +
    '<div class="game-list">' + Object.entries(titles).map(([kind, title]) => btn(title, 'play', 'card game-card soft', 'game', idData(kind))).join('') + '</div></section>';
  const current = game;
  let body = '';
  if (current.kind === 'pairs') {
    body = '<div class="options">' + current.cards.map((label, index) => {
      const matched = current.matched.includes(index);
      const reveal = current.shown.includes(index) || matched;
      return '<button type="button" class="feeling ' + (matched ? 'fine' : '') + '" data-a="pair" ' + idData(String(index)) +
        ' aria-label="' + (reveal ? word(label) : t('কার্ড ', 'Card ') + (index + 1)) + '" ' +
        (matched ? 'disabled' : '') + '>' + (reveal ? word(label) : '?') + '</button>';
    }).join('') + '</div>';
  } else if (current.kind === 'memory') {
    body = current.hidden ? '<div class="options">' + current.cards.map(label =>
      btn(word(label), 'guess', 'soft', '', idData(label) + (current.found.includes(label) ? ' disabled' : ''))).join('') + '</div>' :
      '<p class="question">' + current.wanted.map(word).join(' · ') + '</p>' + btn(t('মনে রেখেছি', 'I am ready'), 'hide-list');
  } else {
    const question = quizzes[current.kind].questions[current.index];
    body = question ? '<p class="question" lang="bn">' + question[0] + '</p><div class="options" lang="bn">' +
      question[1].map(label => btn(label, 'answer', 'soft', '', idData(label))).join('') + '</div>' :
      '<p class="question">' + t('দারুণ খেলেছেন!', 'Well played!') + '</p>';
  }
  return '<section class="screen games">' + head(titles[current.kind]) + '<div class="card play">' + body +
    '<p class="message" role="status">' + esc(current.message) + '</p><div class="actions">' +
    btn(t('আবার', 'Play again'), 'play', 'soft', '', idData(current.kind)) + btn(t('সব খেলা', 'All games'), 'quit', 'soft') + '</div></div></section>';
}

export const gameActions: Record<string, (id: string) => boolean> = {
  play: kind => {
    if (kind !== 'memory' && kind !== 'pairs' && !Object.hasOwn(quizzes, kind)) return false;
    clearTimeout(timer);
    const mixed = shuffle(groceries);
    const picks = mixed.slice(0, 4);
    game = { kind, index: 0, message: '', cards: kind === 'pairs' ? shuffle([...picks, ...picks]) : shuffle(mixed.slice(0, 6)),
      shown: [], matched: [], wanted: mixed.slice(0, 3), found: [], hidden: false };
    return true;
  },
  quit: () => { closeGame(); return true; },
  'hide-list': () => { if (game) game.hidden = true; return true; },
  pair: id => {
    const index = Number(id);
    const current = game;
    if (!current || current.shown.length > 1 || current.shown.includes(index) || current.matched.includes(index)) return false;
    current.shown.push(index);
    if (current.shown.length === 2) {
      if (current.cards[current.shown[0]] === current.cards[index]) {
        current.matched.push(...current.shown);
        current.shown = [];
        current.message = current.matched.length === current.cards.length ? t('সব জোড়া পেয়েছেন!', 'All pairs found!') : t('একটি জোড়া মিলেছে।', 'Pair matched.');
      } else {
        current.message = t('আবার চেষ্টা করুন।', 'Try another pair.');
        timer = setTimeout(() => { current.shown = []; if (current === game) document.dispatchEvent(new Event('shongi:game')); }, prefs.motion ? 400 : 950);
      }
    }
    return true;
  },
  guess: id => {
    if (!game) return false;
    const right = game.wanted.includes(id);
    if (right && !game.found.includes(id)) game.found.push(id);
    game.message = game.found.length === game.wanted.length ? t('সব মনে আছে!', 'You remembered them all!') :
      right ? t('ঠিক!', 'Correct!') : t('এটা তালিকায় ছিল না।', 'That wasn’t on the list.');
    return true;
  },
  answer: id => {
    if (!game) return false;
    const right = quizzes[game.kind].questions[game.index]?.[2] === id;
    if (right) game.index++;
    game.message = right ? t('ঠিক!', 'Correct!') : t('আবার চেষ্টা করুন।', 'Try again.');
    return true;
  },
};

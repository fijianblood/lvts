// Talking to a pet: what it said, how good friends you are, buttons to tell it what to do, and a box to say it in your own
// words. The words are read here on the device (pets.ts understand()) and go nowhere else.
import { useState } from 'react';
import type { PetCard } from './engine.ts';
import { BEST_AT, FRIEND_AT, SAY_MAX, type PetWord } from './pets.ts';

const ORDERS: { word: PetWord; all?: boolean; label: string }[] = [
  { word: 'follow', label: '👣 Follow me' },
  { word: 'stay', label: '✋ Stay here' },
  { word: 'trick', label: '✨ ' },
  { word: 'cuddle', label: '❤️ Cuddle' },
  { word: 'joke', label: '😄 Tell me a joke' },
  { word: 'home', label: '🏠 Go home' },
];

export function PetTalk({ card, touch, onWord, onTell, onClose }: { card: PetCard; touch: boolean; onWord: (w: PetWord, all?: boolean) => void; onTell: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const { info, hearts, mode, friends, out } = card;
  const orders: typeof ORDERS = ORDERS.filter((o) => (o.word === 'follow' ? mode !== 'follow' : o.word === 'stay' ? mode === 'follow' : o.word === 'home' ? mode !== 'home' : true));
  if (out > 1) orders.push({ word: 'trick', all: true, label: '🎉 Everyone, do a trick' });
  const best = hearts >= BEST_AT;
  return (
    <div className="hh-shop hh-riddle hh-pet" role="dialog" aria-label={`Talking with ${info.name}`}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      <div className="hh-chores-head">
        <b>{info.emoji} {info.name} <small>{info.about}</small></b>
        <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); onClose(); }} aria-label="Say goodbye">✕</button>
      </div>
      <div className="hh-pet-hearts" aria-label={`${hearts} of ${BEST_AT} hearts`}>
        <span aria-hidden="true">{'❤️'.repeat(hearts)}{'🤍'.repeat(BEST_AT - hearts)}</span>
        <small>{best ? 'Best friends' : hearts >= FRIEND_AT ? 'Friends' : 'Getting to know you'}{friends.length > 0 && ` · also friends with ${friends.join(' and ')}`}</small>
      </div>
      <p className="hh-riddle-q" aria-live="polite">{card.line}</p>
      <form className="hh-chatform" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onTell(text); setText(''); } }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={SAY_MAX} autoFocus={!touch} placeholder={`Say something, like “follow me”`} aria-label={`Say something to ${info.name}`} autoComplete="off" enterKeyHint="send" />
        <button type="submit" className="hh-btn hh-btn-sm">Say</button>
      </form>
      <div className="hh-pet-orders">
        {orders.map((o) => <button key={o.label} type="button" className="hh-riddle-a" onClick={() => onWord(o.word, o.all)}>{o.word === 'trick' && !o.all ? `✨ ${info.trick}` : o.label}</button>)}
      </div>
    </div>
  );
}

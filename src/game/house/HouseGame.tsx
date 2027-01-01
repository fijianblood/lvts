import { type AnchorHTMLAttributes, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HouseEngine, type RunResult, type PerkPill, type TalkStart, type PetCard } from './engine.ts';
import { opening, questions, quiz, farewell, address, type Say, type Question, type Quiz } from './talk.ts';
import { PLACES, TOOLS, ITEMS, availableChores } from './chores.ts';
import type { ChoreSnapshot, Work } from './choreSystem.ts';
import { earned, me as account } from './account.ts';
import { AccountButton, AccountCard, PrizeBar } from './AccountCard.tsx';
import { LIVE, savedStation } from './radio.ts';
import { shopItems, wallet, buy, toggleWear, loadWardrobe, saveWardrobe, type Wardrobe } from './starShop.ts';
import type { Character } from './characters.ts';
import { Portrait } from './portrait.tsx';
import { CONTEST, prizeState, claimSteps } from './contest.ts';
import { promoById, promoState, promoSteps, promoTitle, promoBy, type PromoId } from './promos.ts';
import { COLLECTIBLES } from './layout.ts';
import { CHARACTERS, GROUPS, characterById, firstName, setMine, getMine, type CharacterGroup } from './characters.ts';
import {
  SKIN, HAIR, CLOTHES, SIZES, DEFAULT_LOOK, cleanName, visitorCharacter, loadMine, shareMine, checkMine, deleteMine, fetchNeighbours, fetchRiddles, fetchTower, towerCall,
  offerLive, unlocked as offerUnlocked, API, type Mine, type Sharing, type ShopSpot, type VisitorLook,
} from './neighbourhood.ts';
import { deliver as towerDeliver, lift as towerLift, cleanTower, TOWER_WHY, FLOORS_MAX, type TowerState } from './towerSite.ts';
import type { LookSpeed } from './engine.ts';
import { LEVELS, savedQuality, type Quality } from './quality.ts';
import { useSharedWorld, SHARED, SHARED_CSS, CHAT_MAX, BUILDS_CHANGED, type JoinWho } from './useSharedWorld.ts';
import { isBigPlot, loadMyBuilds, plotName, storeMyBuilds, type Build } from './buildZone.ts';
import { WorldPill, ChatFeed, ChatPanel } from './SharedWorld.tsx';
import { ROOM_FINDER_URL } from './avenue.ts';
import { DRONE_PARTS, canFit, missing as dronePartsLeft } from './droneField.ts';
import { raiwaiVehicleFor, type Side } from '../suva/raiwaiLink.ts';
import { SuvaData } from '../suva/data.ts';
import type { Menu } from './homeThings.ts';
import { countdown, countdownText } from './newYear.ts';
import { electionDays, electionText } from './election.ts';
import { sendWaiting } from './voteBox.ts';
import { PartyCard } from './PartyCard.tsx';
import { PetTalk } from './PetTalk.tsx';
import { VoteCard } from './VoteCard.tsx';
import { WholeScreen } from './WholeScreen.tsx';
import { readOutfits, saveOutfit, outfitOf, wearing, type Outfit } from './outfits.ts';

// Drive around Suva (OpenStreetMap, the Monsta Autocare car wash): only loaded when someone asks for it
const SuvaDrive = lazy(() => import('../suva/SuvaDrive.tsx'));

type Phase = 'intro' | 'playing' | 'paused' | 'won' | 'nogl';

/** A key pressed while typing in a box (the chat) isn't a game key. */
const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select');
type PauseReason = 'lock-lost' | 'poster' | 'manual';

const BEST_KEY = 'lvts_househunt_best_v1';
const MUTE_KEY = 'lvts_househunt_muted_v1';
const CHAR_KEY = 'lvts_househunt_character_v1';

/** Your own character, if you've made one on this device (registered so it can be played as 'me'). */
function bootMine(): Mine | null {
  const m = loadMine();
  setMine(m ? visitorCharacter(m.name, m.look, m.id ?? 'me', true) : null);
  return m;
}
function readChar(): string {
  bootMine();
  try { return characterById(localStorage.getItem(CHAR_KEY) ?? 'josese').id; } catch { return 'josese'; }
}

const HAIR_STYLE_LABELS: [VisitorLook['hairStyle'], string][] = [['short', 'Short'], ['afro', 'Afro'], ['bun', 'Bun'], ['ponytail', 'Ponytail'], ['long', 'Long'], ['grey', 'Thin']];
const SIZE_LABELS: Record<(typeof SIZES)[number], string> = { kid: 'Kid', teen: 'Teen', adult: 'Grown-up' };

/** What the "You" tab says about where your character is. */
function sharingText(s: Sharing, msg?: string): string {
  if (s === 'approved') return "You're in the neighbourhood ✓ Everyone exploring can see you on the street.";
  if (s === 'pending') return 'Saved ✓ Waiting for LvTS to check it. Once approved, everyone exploring the neighbourhood will see you.';
  if (s === 'offline') return "Saved on this device. The neighbourhood server can't be reached right now, so it will try again next visit.";
  return msg ? `Saved on this device. ${msg}` : API ? 'Saved on this device.' : "Saved on this device. Sharing with other visitors isn't switched on yet.";
}

/** Make or change your own character. */
function Creator({ start, onSave, onDelete, onCancel, saving }: { start: Mine | null; onSave: (name: string, look: VisitorLook) => void; onDelete: () => void; onCancel: () => void; saving: boolean }) {
  const [name, setName] = useState(start?.name ?? '');
  const [look, setLook] = useState<VisitorLook>(start?.look ?? DEFAULT_LOOK);
  const set = <K extends keyof VisitorLook>(k: K, v: VisitorLook[K]) => setLook((l) => ({ ...l, [k]: v, ...(k === 'size' && v !== 'adult' ? { beard: false } : {}) }));
  const ok = cleanName(name);
  const preview = visitorCharacter(ok ?? 'You', look, 'preview', true);
  const swatches = (list: readonly string[], k: 'skin' | 'hair' | 'shirt' | 'pants', label: string) => (
    <div className="hh-cr-row"><span className="hh-cr-label">{label}</span>
      <div className="hh-cr-swatches" role="radiogroup" aria-label={label}>
        {list.map((c) => <button key={c} type="button" role="radio" aria-checked={look[k] === c} aria-label={`${label} ${c}`} className={`hh-sw${look[k] === c ? ' on' : ''}`} style={{ background: c }} onClick={() => set(k, c)} />)}
      </div>
    </div>
  );
  return (
    <div className="hh-overlay">
      <div className="hh-card hh-card-create" role="dialog" aria-labelledby="hh-cr-title">
        <h3 className="hh-title-sm" id="hh-cr-title">{start ? 'Change your character' : 'Create your character'}</h3>
        <div className="hh-cr-top">
          <Portrait look={preview.look} size={96} />
          <div className="hh-cr-name">
            <label className="hh-cr-label" htmlFor="hh-cr-name">First name or nickname</label>
            <input id="hh-cr-name" value={name} maxLength={16} autoComplete="off" placeholder="e.g. Mere" onChange={(e) => setName(e.target.value)} />
            <small className={name && !ok ? 'hh-cr-bad' : ''}>{name && !ok ? '2 to 16 letters, no numbers or symbols.' : "Please don't use your full name."}</small>
          </div>
        </div>
        <div className="hh-cr-row"><span className="hh-cr-label">Size</span>
          <div className="hh-seg">{SIZES.map((z) => <button key={z} type="button" className={look.size === z ? 'on' : ''} onClick={() => set('size', z)}>{SIZE_LABELS[z]}</button>)}</div>
        </div>
        {swatches(SKIN, 'skin', 'Skin')}
        <div className="hh-cr-row"><span className="hh-cr-label">Hair</span>
          <div className="hh-seg hh-seg-wrap">{HAIR_STYLE_LABELS.map(([h, l]) => <button key={h} type="button" className={look.hairStyle === h ? 'on' : ''} onClick={() => set('hairStyle', h)}>{l}</button>)}</div>
        </div>
        {swatches(HAIR, 'hair', 'Hair colour')}
        {swatches(CLOTHES, 'shirt', 'Top')}
        <div className="hh-cr-row"><span className="hh-cr-label">Bottoms</span>
          <div className="hh-seg"><button type="button" className={!look.longPants ? 'on' : ''} onClick={() => set('longPants', false)}>Shorts</button><button type="button" className={look.longPants ? 'on' : ''} onClick={() => set('longPants', true)}>Long</button></div>
        </div>
        {swatches(CLOTHES, 'pants', 'Bottoms colour')}
        <div className="hh-cr-row"><span className="hh-cr-label">Extras</span>
          <div className="hh-seg">
            <button type="button" className={look.earrings ? 'on' : ''} onClick={() => set('earrings', !look.earrings)}>Earrings</button>
            {look.size === 'adult' && <button type="button" className={look.beard ? 'on' : ''} onClick={() => set('beard', !look.beard)}>Beard</button>}
          </div>
        </div>
        <p className="hh-cr-note">Once LvTS checks it, your character's name and look are shown to everyone exploring the neighbourhood, and stay there. You can change or delete it here at any time.</p>
        <div className="hh-row">
          <button type="button" className="hh-btn" disabled={!ok || saving} onClick={() => ok && onSave(ok, look)}>{saving ? 'Saving…' : 'Save my character'}</button>
          <button type="button" className="hh-btn hh-btn-ghost" onClick={onCancel}>Cancel</button>
          {start && <button type="button" className="hh-btn hh-btn-ghost hh-btn-quit" onClick={onDelete}>Delete</button>}
        </div>
      </div>
    </div>
  );
}

const BASE = import.meta.env.BASE_URL;
/** Screen Orientation lock: Android Chrome and Firefox only, and only in full screen. */
type OrientationLock = ScreenOrientation & { lock?: (o: 'landscape' | 'portrait') => Promise<void>; unlock?: () => void };

/** One line of conversation: the speaker in bold, a Qur'an or hadith reference in small grey. */
function Line({ say }: { say: Say }) {
  return <p className="hh-say"><b>{say.who}:</b> {say.text}{say.ref && <span className="hh-ref"> ({say.ref})</span>}</p>;
}

const THANKS = ['JazakAllahu khayran! May Allah reward you.', 'MashaAllah, what a helper!', 'Alhamdulillah, the house is shining!', 'May Allah bless your hands.'];
/** Someone in the family thanks you for a chore (Mum, or Grandpa if you are Mum). */
function thanks(me: Character | undefined, n: number): string {
  const who = characterById(me?.id === 'ronlyn' ? 'hussein' : 'ronlyn');
  const title = me ? address(me, who) : '';
  return `${title && title !== 'Dad' ? title.replace(/^./, (c) => c.toUpperCase()) : firstName(who)}: “${THANKS[n % THANKS.length]}”`;
}

interface Talk {
  start: TalkStart;
  /** What's on screen now: the last exchange. */
  lines: Say[];
  qs: Question[];
  asked: string[];
  quiz: Quiz | null;
  /** 'ask': your questions; 'answer': their question to you; 'bye': saying goodbye. */
  mode: 'ask' | 'answer' | 'bye';
}

function startTalk(t: TalkStart): Talk {
  return { start: t, lines: opening(t.player, t.npc, t.turn), qs: questions(t.player, t.npc, t.room, t.turn), asked: [], quiz: quiz(t.player, t.npc, t.room, t.turn), mode: 'ask' };
}
/** Ronlyn's warmer/colder readout, coldest first. */

function fmt(ms: number) {
  const t = ms / 1000;
  const m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t * 10) % 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${d}`;
}

function readBest(): number | null {
  try { const v = Number(localStorage.getItem(BEST_KEY)); return Number.isFinite(v) && v > 0 ? v : null; } catch { return null; }
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** Left thumb moves, right thumb looks; buttons for use, map, run and pause. */
/**
 * A touch point in the game's own coordinates. When the game is turned on its
 * side (rotated 90° clockwise to fake landscape), the screen's down is the
 * game's right, and the screen's left is the game's down.
 */
function localPoint(e: { clientX: number; clientY: number }, el: Element, rotated: boolean) {
  const r = el.getBoundingClientRect();
  return rotated
    ? { x: e.clientY - r.top, y: r.right - e.clientX, w: r.height }
    : { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width };
}

function TouchControls({ engine, onPause, onMap, onView, rotated, canJump, work }: { /** At a machine: its button, in place of sit and run. */ work?: string; engine: HouseEngine; onPause: () => void; onMap: () => void; onView: () => void; rotated: boolean; canJump: boolean }) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const lookPtr = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [run, setRun] = useState(false);
  const R = 48;

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const { x, y, w } = localPoint(e, e.currentTarget, rotated);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (x < w * 0.45 && !stick.current) {
      stick.current = { id: e.pointerId, x, y };
      setKnob({ x, y, ox: x, oy: y });
    } else if (!lookPtr.current) {
      lookPtr.current = { id: e.pointerId, x, y };
    }
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const { x, y } = localPoint(e, e.currentTarget, rotated);
    if (stick.current?.id === e.pointerId) {
      let dx = x - stick.current.x, dy = y - stick.current.y;
      const len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      engine.setTouchMove(dx / R, -dy / R);
      setKnob({ x: stick.current.x + dx, y: stick.current.y + dy, ox: stick.current.x, oy: stick.current.y });
    } else if (lookPtr.current?.id === e.pointerId) {
      engine.look((x - lookPtr.current.x) * 0.0055, (y - lookPtr.current.y) * 0.0055);
      lookPtr.current = { id: e.pointerId, x, y };
    }
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stick.current?.id === e.pointerId) { stick.current = null; setKnob(null); engine.setTouchMove(0, 0); }
    if (lookPtr.current?.id === e.pointerId) lookPtr.current = null;
  };

  return (
    <>
      <div className="hh-touch" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {knob && (
          <>
            <span className="hh-stick-base" style={{ left: knob.ox - R, top: knob.oy - R, width: R * 2, height: R * 2 }} />
            <span className="hh-stick-knob" style={{ left: knob.x - 22, top: knob.y - 22 }} />
          </>
        )}
        {!knob && <span className="hh-touch-hint">Left side: walk and turn · right side: look around</span>}
      </div>
      <div className={`hh-touch-buttons${canJump ? ' with-jump' : ''}${work ? ' with-work' : ''}`}>
        <button type="button" className="hh-tbtn hh-tbtn-use" onPointerDown={(e) => { e.stopPropagation(); engine.interact(); }} aria-label="Use: open or close what you are looking at">✋</button>
        {canJump && <button type="button" className="hh-tbtn hh-tbtn-jump" onPointerDown={(e) => { e.stopPropagation(); engine.jump(); }} aria-label="Jump">⬆️</button>}
        {work && <button type="button" className="hh-machine-work" onPointerDown={(e) => { e.stopPropagation(); engine.work(); }}>{work}</button>}
        {canJump && !work && <button type="button" className="hh-tbtn" onPointerDown={(e) => { e.stopPropagation(); engine.toggleSit(); }} aria-label="Sit down, or get up">🪑</button>}
        {!work && <button type="button" className={`hh-tbtn${run ? ' on' : ''}`} onPointerDown={(e) => { e.stopPropagation(); const v = !run; setRun(v); engine.setRun(v); }} aria-label="Run">🏃</button>}
        <button type="button" className="hh-tbtn" onPointerDown={(e) => { e.stopPropagation(); onMap(); }} aria-label="Map">🗺️</button>
        <button type="button" className="hh-tbtn" onPointerDown={(e) => { e.stopPropagation(); onView(); }} aria-label="Switch between first and third person">🎥</button>
        <button type="button" className="hh-tbtn" onPointerDown={(e) => { e.stopPropagation(); onPause(); }} aria-label="Pause">⏸</button>
      </div>
    </>
  );
}

/** This device's own Noqu Tower count, when the server can't be reached. */
const TOWER_LOCAL = 'noqublox-tower-local';
const WORK_LABEL: Record<'excavator' | 'backhoe' | 'dumper' | 'crane' | 'drone', string> = { drone: "🦅 Bird's eye", excavator: '⛏️ Dig', backhoe: '🪣 Scoop', dumper: '⬆️ Tip', crane: '🪝 Hook' };

/** `info`: the link to the page about the game. The game is then on a page of its own (NoqubloxPlayPage) and fills the window. */
export default function HouseGame({ info }: { info?: Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'> } = {}) {
  const solo = !!info;
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<HTMLSpanElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<HouseEngine | null>(null);
  const toastTimer = useRef<number>(0);

  const touch = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, []);
  const [phase, setPhase] = useState<Phase>('intro');
  // phones and tablets: the buttons have two layouts, upright and lying down, and come smaller when there's little height
  // (HH_CSS, "the buttons on a touch screen"). Measured on the game itself, which may be turned on its side.
  const [shape, setShape] = useState('');
  const measure = useRef<() => void>(() => {});
  useEffect(() => {
    const el = wrapRef.current, box = el?.querySelector<HTMLElement>('.hh-rotor'), pills = el?.querySelector<HTMLElement>('.hh-pills'), corner = el?.querySelector<HTMLElement>('.hh-corner');
    if (!touch || !el || !box || !pills || !corner || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      const w = box.clientWidth, h = box.clientHeight;
      setShape(`${w > h ? ' hh-lying' : ' hh-upright'}${h < 385 ? ' hh-low' : ''}${Math.min(w, h) < 600 ? ' hh-phone' : ''}`);
      // everything else starts to the right of the small buttons, which take a second column when they don't fit in one
      const icons = [...corner.children] as HTMLElement[];
      el.style.setProperty('--side', `${corner.offsetLeft + Math.max(34, ...icons.map((b) => b.offsetLeft + b.offsetWidth)) + 10}px`);
      // messages go under the pills, however many rows those take
      el.style.setProperty('--pills', `${pills.offsetTop + pills.offsetHeight}px`);
    };
    const ro = new ResizeObserver(check);
    ro.observe(box);
    ro.observe(pills);
    const mo = new MutationObserver(check);   // a button comes or goes (chat, when you're online)
    mo.observe(corner, { childList: true });
    measure.current = check;
    check();
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [touch]);
  useEffect(() => { measure.current(); }, [shape]);   // the new layout's buttons can be another size: measure them again
  // the ☰ button: put all the buttons away for a clear view, or bring them back (kept on this device)
  const [bare, setBare] = useState(() => { try { return localStorage.getItem('noqublox-buttons') === 'hidden'; } catch { return false; } });
  const toggleBare = useCallback(() => setBare((b) => { try { localStorage.setItem('noqublox-buttons', b ? 'shown' : 'hidden'); } catch { /* storage unavailable */ } return !b; }), []);
  const [acct, setAcct] = useState(false);   // the account card is open (over the start card)
  const [reason, setReason] = useState<PauseReason>('manual');
  const [count, setCount] = useState(0);
  const [golden, setGolden] = useState(false);
  const [rooms, setRooms] = useState<[number, number]>([0, 9]);
  const [toast, setToast] = useState<{ text: string; kind: 'part' | 'gold' | 'star' | 'info' } | { lines: Say[]; kind: 'talk' } | null>(null);
  const [chores, setChores] = useState<ChoreSnapshot | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [showChores, setShowChores] = useState(false);
  const thankCount = useRef(0);
  const [talk, setTalk] = useState<Talk | null>(null);
  const [charId, setCharId] = useState(readChar);
  const [mine, setMineState] = useState<Mine | null>(() => loadMine());
  const [sharing, setSharing] = useState<{ s: Sharing; msg?: string }>(() => ({ s: loadMine()?.status ?? 'local' }));
  const [creating, setCreating] = useState(false);
  /** The street you are on, once you are out in the real Suva (it is all one world: you walk or drive out of Raiwai's west end). */
  const [street, setStreet] = useState<{ street: string | null; suburb: string | null } | null>(null);
  /** The separate Drive Suva screen (the car wash, the bus bay, the map and search), and where it starts. */
  const [suva, setSuva] = useState<{ spot?: string; ride?: string; arrive?: { side: Side; speed: number } } | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'hunt' | 'explore'>('hunt');
  const [shop, setShop] = useState<ShopSpot | null>(null);
  const [wardrobe, setWardrobe] = useState<Wardrobe>(() => loadWardrobe());
  /** The site machine (or the tower crane) you're working, for its work button; and how far Noqu Tower has got. */
  /** On a computer: lock the mouse to the game (mouse look) or keep it free and drag to look; and the look speed (engine.ts, kept on this device). */
  const [picture, setPicture] = useState<Quality>(savedQuality);
  const [mouse, setMouseState] = useState<{ lock: boolean; speed: LookSpeed }>({ lock: false, speed: 'normal' });
  const setMouse = (o: { lock?: boolean; speed?: LookSpeed }) => { const e = engineRef.current; if (!e) return; e.setMouse(o); setMouseState(e.mouse); if (o.lock && e.state === 'playing') e.requestLock(); };
  const [machine, setMachine] = useState<'excavator' | 'backhoe' | 'dumper' | 'crane' | 'drone' | null>(null);
  const [tower, setTower] = useState<TowerState | null>(null);
  const [radioName, setRadioName] = useState<string | null>(() => LIVE[savedStation()]?.name ?? null);
  const [radioOpen, setRadioOpen] = useState(false);
  const changeWardrobe = (w: Wardrobe | null) => { if (!w) return; saveWardrobe(w); setWardrobe(w); engineRef.current?.setWorn(w.worn); };
  // a star shop's panel has buttons: free the mouse while it's open, and give it back after
  const shopUi = useRef(false);
  /** The hidden reward card you've just found (Digicel or Vodafone), shown until you close it. */
  const [promo, setPromo] = useState<PromoId | null>(null);
  const [tab, setTab] = useState<CharacterGroup>(() => characterById(readChar()).group);
  const [third, setThird] = useState(false);
  const [perk, setPerk] = useState<PerkPill | null>(null);
  // the Riddle Hunt and Hop & Climb (hopClimb.ts), while exploring
  const [riddle, setRiddle] = useState<{ index: number; q: string; options: string[] } | null>(null);
  const [riddles, setRiddles] = useState<[number, number]>([0, 6]);
  const [hop, setHop] = useState<{ time: number | null; best: number | null }>({ time: null, best: null });
  // the USP Room Finder kiosk at the campus (avenue.ts)
  const [kiosk, setKiosk] = useState(false);
  // the drone workbench (droneField.ts)
  const [bench, setBench] = useState(false);
  // the Noqublox Vote's card, in the polling place (VoteCard.tsx)
  const [voting, setVoting] = useState(false);
  const [parties, setParties] = useState(false);
  // home life (homeThings.ts): the stove's and Noqu Burger's menus; the clothes card at the wardrobe; what each family character wears
  const [menu, setMenu] = useState<Menu | null>(null);
  /** The pet you're talking to (pets.ts), or null. */
  const [pet, setPet] = useState<PetCard | null>(null);
  const [clothes, setClothes] = useState<Outfit | null>(null);
  const [outfits, setOutfits] = useState(readOutfits);
  // the days to Election Day (election.ts), looked at again every minute, and a ballot that couldn't be sent last time
  const [elDays, setElDays] = useState(() => electionDays(new Date()));
  useEffect(() => {
    void sendWaiting();
    const t = window.setInterval(() => setElDays(electionDays(new Date())), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // the New Year countdown (newYear.ts): looked at again every minute, so it goes down when the day changes in Fiji
  const [newYear, setNewYear] = useState(() => countdown(new Date()));
  useEffect(() => {
    const t = window.setInterval(() => setNewYear((c) => { const n = countdown(new Date()); return n?.days === c?.days && n?.year === c?.year ? c : n; }), 60_000);
    return () => window.clearInterval(t);
  }, []);
  // asleep in a bed (the screen dims till morning)
  const [asleep, setAsleep] = useState(false);
  // the Build Zone (buildZone.ts): which plot's panel is open, what's typed, and how the build is going
  const [buildPlot, setBuildPlot] = useState<number | null>(null);
  // adding to a build (furniture inside a house…): the build it goes on, and the stud you're standing on
  const [buildOn, setBuildOn] = useState<{ parent: Build; at: [number, number] } | null>(null);
  const [buildText, setBuildText] = useState('');
  const [buildBusy, setBuildBusy] = useState(false);
  const [buildMsg, setBuildMsg] = useState('');
  /** A photo of a house or shop to build from (a JPEG data URL, made small in the browser: buildPhoto.ts). */
  const [buildPic, setBuildPic] = useState<string | null>(null);
  const picInput = useRef<HTMLInputElement>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [best, setBest] = useState<number | null>(() => readBest());
  const [newBest, setNewBest] = useState(false);
  const [mapBig, setMapBig] = useState(false);
  const [full, setFull] = useState(false);
  /** The game is turned 90° on screen (where the browser can't rotate the screen itself). */
  const [rotated, setRotated] = useState(false);
  const [muted, setMuted] = useState(() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } });
  const [copied, setCopied] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const prize = prizeState();   // cheap: re-read on every render so a round that starts mid-visit shows up

  // the shared world: everyone exploring at the same time (not the hunt, which stays your own game)
  const inWorld = SHARED && mode === 'explore' && (phase === 'playing' || phase === 'paused');
  const who: JoinWho | null = !inWorld ? null
    : charId === 'me' && mine ? { kind: 'mine', look: mine.look, ...(mine.id && mine.key ? { id: mine.id, key: mine.key } : {}) }
    : { kind: 'family', id: charId === 'me' ? 'josese' : charId, ...(outfits[charId] ? { o: outfits[charId] } : {}) };
  const world = useSharedWorld(engineRef.current, who);
  const openChat = useCallback(() => {
    setChatOpen(true);
    engineRef.current?.setUiOpen(true);
    if (document.pointerLockElement) document.exitPointerLock();
  }, []);
  const closeChat = useCallback(() => {
    setChatOpen(false);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  useEffect(() => {
    const e = engineRef.current, buttons = !!shop && shopItems(shop.id).length > 0;
    if (buttons === shopUi.current) return;
    shopUi.current = buttons;
    e?.setUiOpen(buttons);
    if (buttons) { if (document.pointerLockElement) document.exitPointerLock(); }
    else if (!touch && e?.state === 'playing') e.requestLock();
  }, [shop, touch]);
  // the chat box closes when you stop exploring, pause, or lose the connection
  useEffect(() => {
    if (chatOpen && (phase !== 'playing' || world.status !== 'online')) { setChatOpen(false); engineRef.current?.setUiOpen(false); }
  }, [chatOpen, phase, world.status]);
  // T opens the chat while you're in the shared world
  useEffect(() => {
    if (phase !== 'playing' || world.status !== 'online' || chatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyT' || e.repeat || typing(e)) return;
      e.preventDefault();
      openChat();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, world.status, chatOpen, openChat]);

  const showToast = useCallback((text: string, kind: 'part' | 'gold' | 'star' | 'info') => {
    setToast({ text, kind });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'part' ? 1900 : kind === 'star' ? 3600 : kind === 'info' ? 3800 : 4200);
  }, []);
  /** Pick from the stove's or Noqu Burger's menu (or -1: close it). */
  const pickMenu = useCallback((choice: number) => {
    engineRef.current?.pickMenu(choice);
    setMenu(null);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  /** Close the clothes card, keeping what you picked (or null: as you were; 'own': your own clothes back). */
  const closeClothes = useCallback((o: Outfit | 'own' | null) => {
    const e = engineRef.current, id = e?.character.id;
    if (e && id && o) {
      const next = o === 'own' ? null : o;
      saveOutfit(id, next);
      setOutfits(readOutfits());
      e.setOutfit(next);
      showToast(next ? '👕 Looking good! Friends exploring see your new clothes too.' : '👕 Back in your own clothes.', 'info');
    }
    setClothes(null);
    e?.setUiOpen(false);
    if (!touch && e?.state === 'playing') e.requestLock();
  }, [touch, showToast]);
  useEffect(() => { if (phase !== 'playing' && pet) engineRef.current?.closePet(); }, [phase, pet]);
  const closeRiddle = useCallback(() => {
    setRiddle(null);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  const answerRiddle = useCallback((choice: number) => {
    const e = engineRef.current;
    if (!e || !riddle) return;
    const res = e.answerRiddle(riddle.index, choice);
    if (!res) { closeRiddle(); return; }
    if (res.ok) {
      const [n, t] = [riddles[0] + 1, riddles[1]];
      showToast(n >= t ? `🎉 Vinaka! You solved every riddle today! +1 ⭐ Come back tomorrow for new ones.` : `✅ Correct! It's ${res.answer.toLowerCase()}. +1 ⭐ (${n}/${t} posts today)`, 'star');
    } else showToast(`🤔 Not quite: it was ${res.answer.toLowerCase()}. This post will ask a new riddle soon.`, 'info');
    closeRiddle();
  }, [riddle, riddles, showToast, closeRiddle]);
  // 1, 2 or 3 picks an answer; Esc closes the riddle
  useEffect(() => {
    if (!riddle) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape') { ev.preventDefault(); closeRiddle(); }
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(ev.code);
      if (i >= 0) { ev.preventDefault(); answerRiddle(i); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [riddle, answerRiddle, closeRiddle]);
  // a menu: 1 to 6 picks, Esc closes; Esc closes the clothes card (as you were); both close when you stop playing
  useEffect(() => {
    if (!menu && !clothes) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Escape') { ev.preventDefault(); if (menu) pickMenu(-1); else closeClothes(null); return; }
      const i = menu ? ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(ev.code) : -1;
      if (menu && i >= 0 && i < menu.options.length) { ev.preventDefault(); pickMenu(i); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu, clothes, pickMenu, closeClothes]);
  useEffect(() => { if (phase !== 'playing') { if (menu) pickMenu(-1); if (clothes) closeClothes(null); } }, [phase, menu, clothes, pickMenu, closeClothes]);
  const closeBench = useCallback(() => { setBench(false); engineRef.current?.setUiOpen(false); }, []);
  useEffect(() => { if (bench && phase !== 'playing') closeBench(); }, [bench, phase, closeBench]);
  const closeKiosk = useCallback(() => {
    setKiosk(false);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  useEffect(() => { if (kiosk && phase !== 'playing') closeKiosk(); }, [kiosk, phase, closeKiosk]);
  const closeVote = useCallback(() => {
    setVoting(false);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  useEffect(() => {
    if (!voting) return;
    if (phase !== 'playing') { closeVote(); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); closeVote(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [voting, phase, closeVote]);
  const closeParties = useCallback(() => {
    setParties(false);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  useEffect(() => {
    if (!parties) return;
    if (phase !== 'playing') { closeParties(); return; }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); closeParties(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [parties, phase, closeParties]);
  // Build Zone: approved builds from the server (on the way in, when LvTS approves one, and every 2 minutes), plus your own waiting ones
  useEffect(() => {
    if (mode !== 'explore' || phase !== 'playing') return;
    engineRef.current?.setMyBuilds(loadMyBuilds());
    if (!API) return;
    let alive = true;
    const get = () => fetch(`${API}/builds`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!alive || !Array.isArray(d?.builds)) return;
      engineRef.current?.setBuilds(d.builds as Build[]);
      // approved ones don't need keeping here any more
      const ids = new Set((d.builds as Build[]).map((b) => b.id));
      const mineLeft = loadMyBuilds().filter((b) => !ids.has(b.id));
      storeMyBuilds(mineLeft);
    }).catch(() => { /* offline: your own builds still show */ });
    void get();
    const t = window.setInterval(get, 120_000);
    window.addEventListener(BUILDS_CHANGED, get);
    return () => { alive = false; window.clearInterval(t); window.removeEventListener(BUILDS_CHANGED, get); };
  }, [mode, phase]);
  // Noqu Tower, now and then while you explore (the shared world also sends news straight away)
  useEffect(() => {
    if (mode !== 'explore' || phase !== 'playing' || !API) return;
    const t = window.setInterval(() => { void fetchTower().then((s) => { if (s) engineRef.current?.setTower(s); }); }, 90_000);
    return () => window.clearInterval(t);
  }, [mode, phase]);
  const closeBuild = useCallback(() => {
    setBuildPlot(null);
    setBuildBusy(false);
    setBuildPic(null);
    engineRef.current?.setUiOpen(false);
    if (!touch && engineRef.current?.state === 'playing') engineRef.current.requestLock();
  }, [touch]);
  useEffect(() => { if (buildPlot !== null && phase !== 'playing') closeBuild(); }, [buildPlot, phase, closeBuild]);
  const submitBuild = useCallback(async (text: string) => {
    if (buildPlot === null || buildBusy) return;
    const prompt = text.trim();
    const pic = buildOn ? null : buildPic;
    if (prompt.length < 3 && !pic) { setBuildMsg('Type what you want to build first, or send a photo of a house or shop.'); return; }
    if (!API) { setBuildMsg('Building needs the online server, which is off in this version of the site.'); return; }
    setBuildBusy(true);
    setBuildMsg(buildOn ? 'Building… this takes about half a minute.' : pic ? 'Building it from your photo… this takes about a minute.' : 'Building… a good build takes about a minute.');
    try {
      const body = buildOn ? { prompt, plot: buildPlot, parent: buildOn.parent.id, at: buildOn.at } : { prompt, plot: buildPlot, ...(pic ? { photo: pic } : {}) };
      const res = await fetch(`${API}/builds`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.build) { setBuildMsg(data.error ?? "The builder couldn't be reached. Try again soon."); setBuildBusy(false); return; }
      const mineNow = [...loadMyBuilds().filter((b) => b.plot !== buildPlot), data.build as Build];
      storeMyBuilds(mineNow);
      engineRef.current?.setMyBuilds(mineNow);
      setBuildText('');
      closeBuild();
      showToast(buildOn ? `🧱 Added "${prompt}"! Only you can see it until LvTS checks it.` : `🧱 ${data.build.name}! Only you can see it until LvTS checks it.`, 'star');
    } catch {
      setBuildMsg("The builder couldn't be reached. Check your internet and try again.");
      setBuildBusy(false);
    }
  }, [buildPlot, buildBusy, buildOn, buildPic, closeBuild, showToast]);
  /** A photo picked (or taken) for a build: made small enough to send. */
  const pickPhoto = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setBuildMsg('Getting your photo ready…');
    try {
      const { photoForBuild } = await import('./buildPhoto.ts');
      setBuildPic(await photoForBuild(file));
      setBuildMsg('');
    } catch {
      setBuildMsg("That photo couldn't be used. Try another photo (JPEG or PNG).");
    }
  }, []);
  // a riddle closes when you stop playing
  useEffect(() => { if (riddle && phase !== 'playing') closeRiddle(); }, [riddle, phase, closeRiddle]);
  const showSay = useCallback((lines: Say[]) => {
    setToast({ lines, kind: 'talk' });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => {
    if (!stageRef.current || !timerRef.current || !promptRef.current || !mapRef.current) return;
    if (!webglAvailable()) { setPhase('nogl'); return; }
    let engine: HouseEngine;
    try {
      engine = new HouseEngine(
        stageRef.current,
        { timer: timerRef.current, prompt: promptRef.current, minimap: mapRef.current },
        {
          onPickup: ({ name, count: n, total, golden: g }) => {
            if (g) { setGolden(true); showToast('✨ Golden Chip found! Now get out the front gate to unlock your code', 'gold'); }
            else { setCount(n); showToast(`+ ${name}  ·  ${n}/${total}`, 'part'); }
          },
          onWin: (r) => {
            setResult(r);
            setPhase('won');
            const prev = readBest();
            if (prev === null || r.timeMs < prev) {
              try { localStorage.setItem(BEST_KEY, String(r.timeMs)); } catch { /* storage unavailable */ }
              setBest(r.timeMs);
              setNewBest(true);
            } else setNewBest(false);
          },
          onPause: (why) => { setReason(why); setPhase('paused'); },
          onRooms: (v, t) => setRooms([v, t]),
          onMap: (big) => setMapBig(big),
          onTalk: (t) => setTalk(t ? startTalk(t) : null),
          onSay: (lines) => showSay(lines),
          onView: (t) => setThird(t),
          onShop: (sp) => { setPromo(null); setShop((cur) => (cur?.id === sp.id ? null : sp)); },
          onPromo: (id) => { setShop(null); setPromo(id); },
          onPerk: (p) => setPerk(p),
          onRiddle: (r) => { setShop(null); setPromo(null); setRiddle(r); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onRiddles: (n, t) => setRiddles([n, t]),
          onHop: (h) => setHop(h),
          onEarn: earned,
          onBuildHere: (plot, parent, at) => { setShop(null); setPromo(null); setKiosk(false); setBuildMsg(''); setBuildOn({ parent, at }); setBuildPlot(plot); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onMachine: (k) => setMachine(k),
          onTower: (t) => setTower(t),
          onTowerWork: async (what) => {
            const r = await towerCall(what);
            if (r.status !== 0) { if (r.tower) setTower(r.tower); return { ok: r.ok, tower: r.tower, error: r.error, made: r.made }; }
            // offline (or sharing switched off): this device keeps its own count
            let cur: TowerState;
            try { cur = cleanTower(JSON.parse(localStorage.getItem(TOWER_LOCAL) ?? 'null')); } catch { cur = cleanTower(null); }
            const step = what === 'deliver' ? towerDeliver(cur) : towerLift(cur);
            if (!step.ok) return { ok: false, tower: cur, error: TOWER_WHY[step.why] };
            try { localStorage.setItem(TOWER_LOCAL, JSON.stringify(step.state)); } catch { /* fine */ }
            setTower(step.state);
            return { ok: true, tower: step.state, made: step.made };
          },
          onBuildPlot: (plot) => { setShop(null); setPromo(null); setKiosk(false); setBuildMsg(''); setBuildOn(null); setBuildPlot(plot); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onSleep: (on) => setAsleep(on),
          onParties: () => { setShop(null); setPromo(null); setParties(true); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onVote: () => { setShop(null); setPromo(null); setVoting(true); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onDroneBench: () => { setShop(null); setPromo(null); setKiosk(false); setBench(true); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          // (read from the device: this is called long after the page drew)
          onDroneBump: () => { const w = loadWardrobe(); changeWardrobe({ ...w, worn: w.worn.filter((id) => id !== 'drone-props') }); },
          onKiosk: () => { setShop(null); setPromo(null); setKiosk(true); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); },
          onChores: (c) => setChores(c),
          onWork: (w) => setWork(w),
          onChoreDone: (d) => showToast(`+${d.stars} ⭐ ${d.chore.name}: done!${d.bonus ? `\n+${d.bonus} ⭐ bonus: every chore done!` : ''}\n${thanks(engineRef.current?.character, thankCount.current++)}`, 'star'),
          onUnlock: (p) => showToast(`🔓 ${p.emoji} ${p.name} unlocked!\n${p.reward}. Find it ${p.where}.`, 'gold'),
          onHint: (t) => showToast(t, 'info'),
          // out in the real Suva (past the west end of the hand-built map): the street you are on
          onStreet: (st) => setStreet(st),
          onRadio: (name) => setRadioName(name),
          onMenu: (m) => { setMenu(m); if (m) { setShop(null); setPromo(null); engineRef.current?.setUiOpen(true); if (document.pointerLockElement) document.exitPointerLock(); } },
          onPet: (card) => {
            setPet(card);
            if (card) { setShop(null); setPromo(null); setChatOpen(false); if (document.pointerLockElement) document.exitPointerLock(); }
            const e = engineRef.current;
            e?.setUiOpen(!!card);
            if (!card && !touch && e?.state === 'playing') e.requestLock();
          },
          onClothes: () => {
            const c = engineRef.current?.character;
            if (!c) return;
            setShop(null); setPromo(null);
            setClothes(outfitOf(wearing(c.look, readOutfits()[c.id])));
            engineRef.current?.setUiOpen(true);
            if (document.pointerLockElement) document.exitPointerLock();
          },
        },
        { touch, baseUrl: BASE },
      );
    } catch {
      setPhase('nogl');
      return;
    }
    engine.setMuted(muted);
    engine.setCharacter(readChar());
    engineRef.current = engine;
    setMouseState(engine.mouse);
    // the real Suva (OpenStreetMap) all round Raiwai: loaded in the background, the world carries on without it until it arrives
    void SuvaData.open(`${BASE}osm/suva/`).then((d) => { if (engineRef.current === engine) engine.attachSuva(d); }).catch(() => { /* Raiwai still works without it */ });
    // the neighbours: everyone's approved characters, on the street across the road
    void fetchNeighbours().then((list) => { if (engineRef.current === engine) engine.setNeighbours(list); });
    // today's riddles from Loma's riddle brain (until they come, or without them, the posts use the built-in ones for today)
    void fetchRiddles().then((t) => { if (t && engineRef.current === engine) engine.setRiddles(t.day, t.riddles); });
    // how far Noqu Tower has got (the shared world sends news as it grows; offline, this device's own count)
    void fetchTower().then((t) => {
      if (engineRef.current !== engine) return;
      let got = t;
      if (!got) { try { got = cleanTower(JSON.parse(localStorage.getItem(TOWER_LOCAL) ?? 'null')); } catch { got = null; } }
      if (got) { engine.setTower(got); setTower(got); }
    });
    if (import.meta.env.DEV) (window as unknown as { __house?: unknown }).__house = engine.debug();
    return () => { engine.dispose(); engineRef.current = null; };
    // the engine is created once; `muted` is applied through its own effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touch, showToast, showSay]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* storage unavailable */ }
  }, [muted]);

  // fullscreen: real fullscreen where the browser allows it, a fixed overlay otherwise (iPhone Safari)
  const enterFull = useCallback(() => {
    setFull(true);
    const el = wrapRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    if (!el || document.fullscreenElement) return;
    try {
      if (el.requestFullscreen) void el.requestFullscreen().catch(() => { /* overlay fallback stays */ });
      else el.webkitRequestFullscreen?.();
    } catch { /* overlay fallback stays */ }
  }, []);
  const exitFull = useCallback(() => {
    setFull(false);
    setRotated(false);
    try { (screen.orientation as OrientationLock | undefined)?.unlock?.(); } catch { /* nothing locked */ }
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement && !rotatingRef.current) setFull(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  // rotate: the real thing where the browser allows it (Android Chrome and Firefox, in full screen),
  // otherwise the game itself turns on its side (iPhone, iPad, most others)
  const rotatingRef = useRef(false);
  const rotate = useCallback(async () => {
    if (rotated) { setRotated(false); return; }
    const want = window.matchMedia('(orientation: portrait)').matches ? 'landscape' : 'portrait';
    const el = wrapRef.current;
    const lock = (screen.orientation as OrientationLock | undefined)?.lock;
    if (el && lock && el.requestFullscreen) {
      rotatingRef.current = true;
      try {
        if (!document.fullscreenElement) await el.requestFullscreen();
        setFull(true);
        await lock.call(screen.orientation, want);
        rotatingRef.current = false;
        return;
      } catch {
        // the browser said no: turn the game itself instead (inside full screen if we got it, which is fine: only the inner layer turns)
      }
      rotatingRef.current = false;
    }
    setFull(true);
    setRotated(true);
  }, [rotated]);
  // turn the phone for real while the game is turned, and the game turns back
  useEffect(() => {
    if (!rotated) return;
    const mq = window.matchMedia('(orientation: portrait)');
    const start = mq.matches;
    const onChange = () => { if (mq.matches !== start) setRotated(false); };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [rotated]);

  // the start card too, once the game fills most of the screen: otherwise the dock sits over its Start button
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.intersectionRatio >= 0.7), { threshold: [0, 0.7, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // while you play, the site's dock and chat bubble step out of the way of the HUD
  useEffect(() => {
    const on = solo || full || !!suva || phase === 'playing' || phase === 'paused' || phase === 'won' || (phase === 'intro' && inView);
    document.body.classList.toggle('hh-playing', on);
    return () => document.body.classList.remove('hh-playing');
  }, [phase, full, inView, suva, solo]);

  useEffect(() => {
    if (!full && !solo) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [full, solo]);

  // has LvTS approved your character yet? (and try again if it never reached the server)
  useEffect(() => {
    const m = loadMine();
    if (!m) return;
    if (m.id && m.key) void checkMine(m).then((s) => setSharing({ s }));
    else if (API) void shareMine(m).then((r) => { setMineState(r.mine); setSharing({ s: r.sharing, msg: r.message }); });
  }, []);

  const saveMine = async (name: string, look: VisitorLook) => {
    setSaving(true);
    const next: Mine = { ...(mine ?? {}), name, look };
    setMine(visitorCharacter(name, look, next.id ?? 'me', true));
    setMineState(next);
    pick('me');
    setTab('you');
    setCreating(false);
    const r = await shareMine(next);
    setMineState(r.mine);
    setSharing({ s: r.sharing, msg: r.message });
    setSaving(false);
  };
  const removeMine = async () => {
    if (mine) await deleteMine(mine);
    setMine(null);
    setMineState(null);
    setSharing({ s: 'local' });
    setCreating(false);
    if (charId === 'me') pick('josese');
  };

  const pick = (id: string) => {
    setCharId(id);
    try { localStorage.setItem(CHAR_KEY, id); } catch { /* storage unavailable */ }
    engineRef.current?.setCharacter(id);
  };
  const play = (m: 'hunt' | 'explore' = 'hunt') => {
    const e = engineRef.current;
    if (!e) return;
    setMode(m);
    setShop(null);
    setPromo(null);
    e.setMode(m);
    e.setCharacter(charId);
    e.reset();
    setCount(0); setGolden(false); setResult(null);
    if (touch) enterFull();
    setPhase('playing');
    e.start();
  };
  const resume = () => { setConfirmQuit(false); setPhase('playing'); engineRef.current?.resume(); };
  const restart = () => {
    const e = engineRef.current;
    if (!e) return;
    e.reset();
    setCount(0); setGolden(false); setResult(null); setCopied(false); setNewBest(false);
    setPhase('playing');
    e.start();
  };
  /** The map of Suva to drive round (OpenStreetMap), starting at a spot or on McFarlane Road, in the brick car or a bus. */
  const openSuva = (spot?: string, ride?: string) => {
    if (touch) enterFull();
    setSuva({ ...(spot ? { spot } : {}), ...(ride ? { ride } : {}) });
  };
  /** You drove into the gate on the real McFarlane Road (Drive Suva): back in the hand-built Raiwai, in the brick car or the Nasese bus, still going. */
  const fromSuva = (info: { side: Side; ride: string; speed: number }) => {
    const e = engineRef.current;
    if (!e) return;
    setSuva(null);
    if (phase === 'paused' && mode === 'explore') resume();
    else play('explore');
    e.arrive(raiwaiVehicleFor(info.ride), info.side, info.speed);
  };
  const toggleMap = () => { const big = engineRef.current?.toggleMap(); setMapBig(!!big); };
  const toggleView = () => { const t = engineRef.current?.toggleView(); setThird(!!t); };
  /** Pick menu item `i` in the conversation: one of your questions, an answer to theirs, or goodbye. */
  const choose = useCallback((i: number) => {
    const t = talk;
    if (!t || t.mode === 'bye') return;
    const { player, npc } = t.start;
    if (t.mode === 'answer' && t.quiz) {
      const c = t.quiz.choices[i];
      if (c) setTalk({ ...t, lines: c.lines, mode: 'ask', quiz: null });
      return;
    }
    const left = t.qs.filter((q) => !t.asked.includes(q.id));
    if (i === left.length) {
      setTalk({ ...t, lines: farewell(player, npc), mode: 'bye' });
      window.setTimeout(() => engineRef.current?.endTalk(npc.id), 2200);
      return;
    }
    const q = left[i];
    if (!q) return;
    const asked = [...t.asked, q.id];
    // after your second question they ask you one back
    if (asked.length === 2 && t.quiz) setTalk({ ...t, asked, lines: [...q.lines, t.quiz.ask], mode: 'answer' });
    else setTalk({ ...t, asked, lines: q.lines });
  }, [talk]);
  // number keys pick from the menu (they work while the mouse is captured, unlike clicks)
  useEffect(() => {
    if (!talk || phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (!m || e.repeat || typing(e)) return;
      e.preventDefault();
      choose(Number(m[1]) - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [talk, phase, choose]);
  /** Back to the start card to pick someone else. */
  const changeCharacter = () => {
    setShop(null);
    setPromo(null);
    const e = engineRef.current;
    if (!e) return;
    e.reset();
    e.state = 'intro';
    setConfirmQuit(false);
    setCount(0); setGolden(false); setResult(null); setCopied(false); setNewBest(false);
    setPhase('intro');
  };
  /** The ✕ button: stop and ask first, so a stray tap doesn't throw a run away. */
  const askQuit = () => {
    if (phase === 'playing') engineRef.current?.pause('manual');
    setConfirmQuit(true);
  };
  // C opens and closes the chores list
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => { if (e.code === 'KeyC' && !e.repeat && !typing(e)) setShowChores((v) => !v); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);
  // X on the keyboard does the same as the ✕ button (it asks first, and frees the mouse to answer)
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && !e.repeat && !typing(e)) { toggleBare(); return; }
      if (e.code !== 'KeyX' || e.repeat || typing(e)) return;
      e.preventDefault();
      engineRef.current?.pause('manual');
      setConfirmQuit(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, toggleBare]);
  /** End the run: back to the start card, out of full screen. */
  const quit = () => {
    if (document.pointerLockElement) document.exitPointerLock();
    changeCharacter();
    if (full) exitFull();
  };
  const me = characterById(charId);
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(prize.code); setCopied(true); } catch { setCopied(false); }
  };

  const total = COLLECTIBLES.length;
  const steps = claimSteps();

  return (
    <div ref={wrapRef} className={`hh-wrap${full || solo ? ' hh-full' : ''}${solo ? ' hh-solo' : ''}${touch ? ' hh-is-touch' : ''}${rotated ? ' hh-rotated' : ''}${shape}${bare && phase === 'playing' ? ' hh-bare' : ''}`}>
      <div className="hh-rotor">
      <div ref={stageRef} className="hh-stage" style={suva ? { display: 'none' } : undefined} />

      {/* HUD */}
      <div className={`hh-hud${phase === 'playing' ? '' : ' hh-hud-dim'}`} aria-hidden={phase !== 'playing'}>
        <div className="hh-pills">
          <span className="hh-pill hh-who" title={`Playing as ${me.name}`}><Portrait look={me.look} size={20} /> <span className="hh-who-name">{firstName(me)}</span></span>
          <span className="hh-pill hh-timer" title="Time" style={mode === 'explore' ? { display: 'none' } : undefined}><span aria-hidden>⏱</span> <span ref={timerRef}>00:00.0</span></span>
          {mode === 'hunt' ? <span className="hh-pill" title="Tech parts found"><span aria-hidden>🔧</span> {count}/{total}</span> : <span className="hh-pill hh-explore-pill" title="Exploring the neighbourhood">🏘️ Exploring</span>}
          <span className="hh-pill" title="Areas explored, inside and out"><span aria-hidden>🧭</span> {rooms[0]}/{rooms[1]}</span>
          {mode === 'explore' && street && <span className="hh-pill hh-street" title="The street you are on, and the suburb (OpenStreetMap)" aria-live="polite">📍 <b>{street.street ?? 'No named road here'}</b>{street.suburb ? ` · ${street.suburb}` : ''}</span>}
          {mode === 'explore' && <span className="hh-pill" title="Riddle posts solved today (the purple ? posts along McFarlane Road; new riddles every day)">❓ {riddles[0]}/{riddles[1]}</span>}
          {mode === 'explore' && tower && <span className="hh-pill" title="Noqu Tower: floors built by everyone (the building site just past the west end of McFarlane Road)">🏗️ {tower.floors}/{FLOORS_MAX}</span>}
          {mode === 'explore' && hop.time !== null && <span className="hh-pill hh-stars" title={`Hop & Climb${hop.best !== null ? ` · best ${hop.best.toFixed(1)} s` : ''}`}>🧗 {hop.time.toFixed(1)} s</span>}
          {newYear && <span className="hh-pill hh-ny" title="New Year countdown (Fiji time): one less each new day">🎆 <span className="hh-ny-long">{countdownText(newYear)}</span><span className="hh-ny-short">{newYear.days === 0 ? 'Happy New Year!' : `${newYear.days} day${newYear.days === 1 ? '' : 's'}`}</span></span>}
          {elDays !== null && <span className="hh-pill hh-ny hh-el" title="Days to Fiji's General Election and National Referendum, Wednesday 3 February 2027 (Fiji time)">🗳️ <span className="hh-ny-long">{electionText(elDays)}</span><span className="hh-ny-short">{elDays === 0 ? 'Today!' : `${elDays} day${elDays === 1 ? '' : 's'}`}</span></span>}
          {perk && <span className={`hh-pill hh-perk hh-perk-${perk.tone}`} title={perk.title} aria-live="polite">{perk.text}</span>}
          {chores && !chores.baby && (
            <span className="hh-pill hh-stars" title={account() ? 'Your stars (kept in your account)' : 'Your stars (kept on this device; sign up on the start card to keep them everywhere)'}>
              ⭐ {chores.stars}{chores.held && <> · {ITEMS[chores.held].emoji}<span className="hh-held-name"> {ITEMS[chores.held].name}</span></>}
            </span>
          )}
          {golden && <span className="hh-pill hh-gold" title="Golden Chip">✨ Golden Chip</span>}
          {inWorld && <WorldPill status={world.status} count={world.players.length} />}
        </div>
        <div className={`hh-map${mapBig ? ' hh-map-big' : ''}`} onClick={toggleMap} role="button" aria-label={mapBig ? 'Shrink map' : 'Expand map'} tabIndex={-1}>
          <canvas ref={mapRef} />
          <span className="hh-map-tag">{mapBig ? 'Map · M to close' : 'M'}</span>
        </div>
        <div className="hh-cross" />
        {inWorld && !chatOpen && <ChatFeed lines={world.lines} />}
        <div ref={promptRef} className="hh-prompt" style={{ opacity: 0 }} />
        {toast && toast.kind === 'talk' && !talk && <div className="hh-toast hh-toast-talk">{toast.lines.map((l, i) => <Line key={i} say={l} />)}</div>}
        {toast && toast.kind !== 'talk' && <div className={`hh-toast hh-toast-${toast.kind}`}>{touch ? toast.text.replace(/press Q\b/g, 'tap the yellow button') : toast.text}</div>}
        {phase === 'playing' && work && (
          <div className="hh-work" role="status">
            <span>{work.emoji} {work.label}…</span>
            <div className="hh-work-bar"><i style={{ width: `${Math.round(work.progress * 100)}%` }} /></div>
          </div>
        )}
        {phase === 'playing' && machine && !touch && <button type="button" className="hh-machine-work" onPointerDown={(e) => { e.stopPropagation(); engineRef.current?.work(); }} aria-label={`${WORK_LABEL[machine]} (Q on a keyboard)`}>{WORK_LABEL[machine]}{!touch && <kbd>Q</kbd>}</button>}
        {phase === 'playing' && radioOpen && (
          <div className="hh-radio" role="dialog" aria-label="Radio" onPointerDown={(e) => e.stopPropagation()}>
            <div className="hh-radio-top"><b>📻 Radio</b><button type="button" onClick={() => setRadioOpen(false)} aria-label="Close the radio list">✕</button></div>
            <div className="hh-radio-list">
              <button type="button" className={radioName ? '' : 'on'} aria-pressed={!radioName} onClick={() => engineRef.current?.radioTune(-1)}>Off</button>
              <span>Fiji stations, live (uses data)</span>
              {LIVE.map((c, i) => (
                <button key={c.id} type="button" className={radioName === c.name ? 'on' : ''} aria-pressed={radioName === c.name} onClick={() => engineRef.current?.radioTune(i)}>{c.name}<small>{c.about}</small></button>
              ))}
            </div>
          </div>
        )}
        <div className="hh-corner">
          {phase === 'playing' && <button type="button" className={`hh-icon hh-menu${bare ? '' : ' on'}`} onClick={toggleBare} aria-expanded={!bare} aria-label={bare ? 'Show the buttons' : 'Hide the buttons'} title={bare ? 'Show the buttons (H)' : 'Hide the buttons (H)'}>☰</button>}
          {phase === 'playing' && <button type="button" className="hh-icon hh-quit" onClick={askQuit} aria-label="Quit the game" title="Quit the game">✕</button>}
          {phase === 'playing' && inWorld && world.status === 'online' && <button type="button" className={`hh-icon${chatOpen ? ' on' : ''}`} onClick={() => (chatOpen ? closeChat() : openChat())} aria-label={chatOpen ? 'Close the chat' : 'Chat with other players'} title="Chat (T)">💬</button>}
          {phase === 'playing' && <button type="button" className={`hh-icon${radioName ? ' on' : ''}`} onClick={() => setRadioOpen((v) => !v)} aria-expanded={radioOpen} aria-label={`Radio: ${radioName ?? 'off'}. Choose a station (R on a keyboard for the next one)`} title={`Radio: ${radioName ?? 'off'} (R)`}>📻</button>}
          {phase === 'playing' && <button type="button" className={`hh-icon${pet ? ' on' : ''}`} onClick={() => engineRef.current?.callPets()} aria-label="Talk to your pets (P on a keyboard)" title="Your pets (P)">🐶</button>}
          {phase === 'playing' && mode === 'explore' && <button type="button" className="hh-icon" onClick={() => engineRef.current?.unstick()} aria-label="Get me out: stuck in a building? Go to the nearest clear spot (with your car)" title="Stuck? Get me out">🆘</button>}
          <button type="button" className={`hh-icon${showChores ? ' on' : ''}`} onClick={() => setShowChores((v) => !v)} aria-label="Chores and rewards" title="Chores and rewards (C)">📋</button>
          {/* (on a touch screen it's one of the big buttons) */}
          {!touch && <button type="button" className="hh-icon" onClick={toggleView} aria-label={third ? 'First-person view' : 'Third-person view'} title="Switch view (V)">{third ? '👁' : '🎥'}</button>}
          {!touch && <button type="button" className={`hh-icon${mouse.lock ? ' on' : ''}`} onClick={() => setMouse({ lock: !mouse.lock })} aria-label={mouse.lock ? 'Mouse look is on: the mouse is locked to the game (Esc frees it). Turn it off to drag to look instead' : 'Mouse look is off: the mouse is free, drag in the game to look. Turn it on to lock the mouse and look by moving it'} title={mouse.lock ? 'Mouse look: on (Esc frees the mouse)' : 'Mouse look: off (drag to look)'}>🖱</button>}
          <button type="button" className="hh-icon" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Sound on' : 'Mute'}>{muted ? '🔇' : '🔊'}</button>
          {touch && <button type="button" className={`hh-icon hh-rotate${rotated ? ' on' : ''}`} onClick={() => void rotate()} aria-label={rotated ? 'Turn the game back' : 'Rotate the screen (landscape / portrait)'} title="Rotate">🔄</button>}
          {/* on its own page the game fills the window already, so only where the browser has a real full screen (not iPhone) */}
          {(!solo || document.fullscreenEnabled) && <button type="button" className="hh-icon" onClick={() => (full ? exitFull() : enterFull())} aria-label={full ? 'Exit full screen' : 'Full screen'}>{full ? '🗗' : '⛶'}</button>}
        </div>
      </div>

      {phase === 'playing' && chatOpen && <ChatPanel lines={world.lines} players={world.players} me={world.me} maxLength={CHAT_MAX} onSay={world.say} onReport={world.report} onClose={closeChat} touch={touch} />}

      {phase === 'intro' && creating && <Creator start={mine} saving={saving} onSave={(n, l) => void saveMine(n, l)} onDelete={() => void removeMine()} onCancel={() => setCreating(false)} />}

      {/* A Build Zone plot: type what to build, Claude answers with bricks (buildZone.ts) */}
      {phase === 'playing' && buildPlot !== null && !talk && (
        <div className="hh-shop hh-riddle hh-build" role="dialog" aria-label={plotName(buildPlot)}>
          <div className="hh-chores-head">
            <b>🧱 {buildOn ? `Add to ${buildOn.parent.name}` : plotName(buildPlot)}</b>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); closeBuild(); }} aria-label="Close">✕</button>
          </div>
          <p className="hh-riddle-q">{buildOn ? 'What should go right here?' : isBigPlot(buildPlot) ? 'What MASSIVE building should go here? It can be over 50 m tall. Type it, or send a photo.' : 'What should we build? Type it, or send a photo of a house or shop.'}</p>
          {!buildOn && (
            <div className="hh-build-pic">
              <input ref={picInput} type="file" accept="image/*" hidden onChange={(e) => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
              {buildPic
                ? <><img src={buildPic} alt="The photo to build" /><button type="button" disabled={buildBusy} onClick={() => setBuildPic(null)}>✕ Remove photo</button></>
                : <button type="button" disabled={buildBusy} onClick={() => picInput.current?.click()}>📷 Send a photo of a house or shop</button>}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); void submitBuild(buildText); }}>
            <input className="hh-build-in" value={buildText} maxLength={120} autoFocus disabled={buildBusy} placeholder={buildOn ? 'a bed with a pillow' : buildPic ? 'anything to add? (you can leave this empty)' : 'a bure with a coconut tree'}
              onChange={(e) => setBuildText(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') closeBuild(); }} aria-label="What to build" />
            {!buildPic && <div className="hh-build-ideas">
              {(buildOn ? ['a bed with a pillow', 'a table and two chairs', 'a wardrobe', 'a TV on a stand', 'a tanoa kava bowl'] : isBigPlot(buildPlot) ? ['a glass skyscraper', 'a giant hotel with balconies', 'a huge castle', 'a tower that steps in'] : ['a house with a big door', 'a bure with a coconut tree', 'a red fishing boat', 'a lighthouse']).map((t) => (
                <button key={t} type="button" disabled={buildBusy} onClick={() => setBuildText(t)}>{t}</button>
              ))}
            </div>}
            <button type="submit" className="hh-riddle-a" disabled={buildBusy}>{buildBusy ? 'Building…' : 'Build it! 🧱'}</button>
          </form>
          {buildMsg && <p className="hh-kiosk-note" role="status">{buildMsg}</p>}
          <p className="hh-kiosk-note">{buildOn ? 'Tip: stand where you want it, inside the house. ' : 'Houses are big enough to walk in: go inside and press E to add furniture. '}Everyone sees it after LvTS checks it. 10 builds a day.</p>
          {!buildOn && <p className="hh-kiosk-note">Photos: only a house or shop you're allowed to share (your own, or a shop seen from the street), with no people in it. LvTS sees the photo to check the build, then it's deleted.</p>}
        </div>
      )}

      {phase === 'playing' && asleep && <div className="hh-sleep" role="status"><span>💤 Sleeping…</span></div>}

      {phase === 'playing' && parties && !talk && <PartyCard onClose={closeParties} />}
      {phase === 'playing' && voting && !talk && <VoteCard onClose={closeVote} />}

      {/* The drone workbench: buy each part with stars you've earned, then fit it yourself (droneField.ts) */}
      {phase === 'playing' && bench && !talk && (
        <div className="hh-shop" role="dialog" aria-label="Build your drone">
          <div className="hh-chores-head">
            <b>🛸 Build your drone</b>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); closeBench(); }} aria-label="Close">✕</button>
          </div>
          <p className="hh-chores-note">{dronePartsLeft(wardrobe.worn).length ? <>Get each part with your stars, then fit it. You have <b>{wallet(chores?.stars ?? 0, wardrobe)} ⭐</b>.</> : <b>Every part is on. Go to the controls by the landing pad and fly it!</b>}</p>
          <ul className="hh-chore-list">
            {DRONE_PARTS.map((part) => {
              const it = shopItems('drones').find((i) => i.id === part.id)!;
              const owned = wardrobe.owned.includes(it.id), on = wardrobe.worn.includes(it.id);
              const short = !owned && wallet(chores?.stars ?? 0, wardrobe) < it.price, wait = owned && !on && !canFit(wardrobe.worn, it.id);
              return (
                <li key={it.id}>
                  <span className="hh-chore-emoji">{it.emoji}</span>
                  <span className="hh-chore-text"><b>{it.name}</b><small>{wait ? (it.id === 'drone-props' ? 'Fit the motors first. ' : 'Fit the frame first. ') : ''}{part.does}</small></span>
                  <button type="button" className="hh-star-buy" disabled={short || wait || on}
                    onPointerDown={(e) => { e.stopPropagation(); if (!on && !wait && !short) changeWardrobe(owned ? toggleWear(wardrobe, it.id) : buy(wardrobe, it.id, chores?.stars ?? 0)); }}>
                    {on ? '✓ Fitted' : owned ? '🔧 Fit it' : `${it.price} ⭐`}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* The USP Room Finder kiosk: Samuel Ganey Tubuna's 3D campus map, on his own site */}
      {phase === 'playing' && kiosk && !talk && (
        <div className="hh-shop hh-riddle" role="dialog" aria-label="USP Room Finder">
          <div className="hh-chores-head">
            <b>🗺️ USP Room Finder</b>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); closeKiosk(); }} aria-label="Close">✕</button>
          </div>
          <p className="hh-riddle-q">A 3D map of the Laucala campus: find any room and get the way there.</p>
          <p className="hh-kiosk-note">This map is <b>Samuel Ganey Tubuna's work</b> (all rights reserved). It opens on his own website; LvTS doesn't make or run it.</p>
          <p className="hh-kiosk-note">Bula! If you know Samuel, please tell him the <b>LvTS crew is looking for him</b>, kerekere 🙏 (833 1088)</p>
          <a className="hh-riddle-a" href={ROOM_FINDER_URL} target="_blank" rel="noopener noreferrer" onClick={() => closeKiosk()}>Open the USP Room Finder ↗</a>
        </div>
      )}

      {/* Home life: the stove's menu, or Noqu Burger's counter */}
      {phase === 'playing' && menu && !talk && (
        <div className="hh-shop hh-riddle" role="dialog" aria-label={menu.title}>
          <div className="hh-chores-head">
            <b>{menu.title}</b>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); pickMenu(-1); }} aria-label="Close">✕</button>
          </div>
          <p className="hh-riddle-q">{menu.note}</p>
          {menu.options.map((o, i) => (
            <button key={o.label} type="button" className="hh-riddle-a" onPointerDown={(e) => { e.stopPropagation(); pickMenu(i); }}>
              {!touch && <kbd>{i + 1}</kbd>} {o.emoji} {o.label}
            </button>
          ))}
        </div>
      )}

      {phase === 'playing' && pet && <PetTalk key={pet.index} card={pet} touch={touch} onWord={(w, all) => engineRef.current?.petWord(w, all)} onTell={(t) => engineRef.current?.petTell(t)} onClose={() => engineRef.current?.closePet()} />}

      {/* The wardrobe: change what the family character you're playing wears (outfits.ts) */}
      {phase === 'playing' && clothes && !talk && (() => {
        const c = engineRef.current?.character;
        if (!c) return null;
        const set = (k: Partial<Outfit>) => setClothes((o) => (o ? { ...o, ...k } : o));
        const row = (k: 'shirt' | 'pants', label: string) => (
          <div className="hh-cr-row"><span className="hh-cr-label">{label}</span>
            <div className="hh-cr-swatches" role="radiogroup" aria-label={label}>
              {CLOTHES.map((col) => <button key={col} type="button" role="radio" aria-checked={clothes[k] === col} aria-label={`${label} ${col}`} className={`hh-sw${clothes[k] === col ? ' on' : ''}`} style={{ background: col }} onClick={() => set({ [k]: col })} />)}
            </div>
          </div>
        );
        return (
          <div className="hh-shop hh-clothes" role="dialog" aria-label="Change your clothes">
            <div className="hh-chores-head">
              <b>👕 {firstName(c)}'s clothes</b>
              <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); closeClothes(null); }} aria-label="Close">✕</button>
            </div>
            <div className="hh-clothes-top"><Portrait look={wearing(c.look, clothes)} size={72} /><p className="hh-riddle-q">Pick a top and bottoms. It's saved on this device, and friends exploring see it too.</p></div>
            {row('shirt', 'Top')}
            <div className="hh-cr-row"><span className="hh-cr-label">Bottoms</span>
              <div className="hh-seg"><button type="button" className={!clothes.longPants ? 'on' : ''} onClick={() => set({ longPants: false })}>Shorts</button><button type="button" className={clothes.longPants ? 'on' : ''} onClick={() => set({ longPants: true })}>Long</button></div>
            </div>
            {row('pants', 'Bottoms colour')}
            <div className="hh-row">
              <button type="button" className="hh-btn" onClick={() => closeClothes(clothes)}>Wear these</button>
              {outfits[c.id] && <button type="button" className="hh-btn hh-btn-ghost" onClick={() => closeClothes('own')}>My own clothes</button>}
            </div>
          </div>
        );
      })()}

      {/* A riddle post (the Riddle Hunt): pick the answer */}
      {phase === 'playing' && riddle && !talk && (
        <div className="hh-shop hh-riddle" role="dialog" aria-label="Riddle">
          <div className="hh-chores-head">
            <b>❓ Today's riddles: {riddles[0]}/{riddles[1]} solved</b>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); closeRiddle(); }} aria-label="Close">✕</button>
          </div>
          <p className="hh-riddle-q">{riddle.q}</p>
          {riddle.options.map((o, i) => (
            <button key={o} type="button" className="hh-riddle-a" onPointerDown={(e) => { e.stopPropagation(); answerRiddle(i); }}>
              {!touch && <kbd>{i + 1}</kbd>} {o}
            </button>
          ))}
        </div>
      )}

      {/* A shop on the street: what it is, and its offers (none yet: the spots are waiting for real businesses) */}
      {phase === 'playing' && shop && !talk && (() => {
        const today = new Date(Date.now() + 12 * 3600e3).toISOString().slice(0, 10);   // Fiji date
        const offers = shop.offers.filter((o) => offerLive(o, today));
        return (
          <div className="hh-shop" role="dialog" aria-label={shop.name}>
            <div className="hh-chores-head">
              <b>🏪 {shop.name}</b>
              <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); setShop(null); }} aria-label="Close">✕</button>
            </div>
            {shop.kind === 'empty' ? (
              <p className="hh-chores-note">This spot is waiting for a real Suva business. Soon you'll be able to explore local shops here, unlock offers in the game and redeem them in real life.<br /><br />Own a local business? Message <a href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">{CONTEST.handle}</a> to be part of the LvTS neighbourhood.</p>
            ) : (
              <>
                {shop.blurb && <p className="hh-chores-note">{shop.blurb}</p>}
                {shopItems(shop.id).length > 0 && (
                  <>
                    <p className="hh-chores-note">Trade your stars here! You have <b>{wallet(chores?.stars ?? 0, wardrobe)} ⭐</b> to spend. Places you've opened stay open.</p>
                    <ul className="hh-chore-list">
                      {shopItems(shop.id).map((it) => {
                        const owned = wardrobe.owned.includes(it.id), on = wardrobe.worn.includes(it.id);
                        const short = !owned && wallet(chores?.stars ?? 0, wardrobe) < it.price;
                        return (
                          <li key={it.id}>
                            <span className="hh-chore-emoji">{it.emoji}</span>
                            <span className="hh-chore-text"><b>{it.name}</b><small>{it.for === 'car' ? 'On every car and pickup you drive' : 'You wear it'}{on ? ' · on now' : ''}</small></span>
                            <button type="button" className="hh-star-buy" disabled={short}
                              onPointerDown={(e) => { e.stopPropagation(); changeWardrobe(owned ? toggleWear(wardrobe, it.id) : buy(wardrobe, it.id, chores?.stars ?? 0)); }}>
                              {owned ? (on ? 'Take off' : 'Put on') : `${it.price} ⭐`}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                {offers.length === 0 && shop.kind !== 'mall' && shopItems(shop.id).length === 0 && <p className="hh-chores-note">No offers right now. Check back soon!</p>}
                <ul className="hh-chore-list">
                  {offers.map((o) => {
                    const open = offerUnlocked(o, { stars: chores?.stars ?? 0, golden });
                    return (
                      <li key={o.id} className={open ? 'done' : ''}>
                        <span className="hh-chore-emoji">{o.kind === 'free' ? '🎁' : '🏷️'}</span>
                        <span className="hh-chore-text"><b style={{ textDecoration: 'none' }}>{o.title}</b><small>{o.details}</small>
                          {open ? <small className="hh-offer-code">Show this at the shop: <b>{o.code}</b> · {o.terms}</small>
                            : <small>🔒 {o.unlock.type === 'stars' ? `Unlocks at ${o.unlock.stars} ⭐` : 'Unlocks when you find the Golden Chip'}</small>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        );
      })()}

      {/* The hidden reward card in Digicel or Vodafone: this round's code to screenshot, and how to claim */}
      {phase === 'playing' && promo && !talk && (() => {
        const p = promoById(promo);
        if (!p) return null;
        const st = promoState(promo);
        return (
          <div className="hh-shop hh-promo" role="dialog" aria-label={`${promoTitle(p)}: the hidden reward card`} style={{ borderColor: p.colour }}>
            <div className="hh-chores-head">
              <b>🎉 You found the hidden reward card!</b>
              <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); setPromo(null); }} aria-label="Close">✕</button>
            </div>
            <div className="hh-promo-title" style={{ color: p.colour }}>
              <img src={`${BASE}neighbourhood/logos/${p.walletLogo}`} alt={p.wallet} />
              <span>{promoTitle(p)}<small>LvTS Noqublox reward · found in the {p.shop} shop, Damodar City</small></span>
            </div>
            {/* (up here so it's in every screenshot people post) */}
            <p className="hh-promo-by">{promoBy(p)}</p>
            {st.live && st.code ? (
              <>
                <div className="hh-code-box">
                  <div className="hh-code-label">Reward code · round of {st.round}</div>
                  <div className="hh-code hh-promo-code">{st.code}</div>
                </div>
                <ol className="hh-promo-steps">{promoSteps(p).map((t) => <li key={t}>{t}</li>)}</ol>
                <a className="hh-btn hh-btn-sm hh-btn-fb" href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">Open {CONTEST.handle} →</a>
              </>
            ) : (
              <p className="hh-chores-note">No reward round is running right now{st.next ? `: the next code goes live on ${st.next}` : ''}. Follow <a href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">{CONTEST.handle}</a> to hear when it does, then come back and find the card again.</p>
            )}
          </div>
        );
      })()}

      {/* Chores and rewards: what's left to do this game, and the places stars unlock */}
      {phase === 'playing' && showChores && !talk && chores && (
        <div className="hh-chores" role="dialog" aria-label="Chores and rewards">
          <div className="hh-chores-head">
            <b>📋 Chores</b>
            <span className="hh-chores-stars">⭐ {chores.stars} saved{chores.runStars ? ` · +${chores.runStars} this game` : ''}</span>
            <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); setShowChores(false); }} aria-label="Close chores">✕</button>
          </div>
          <PrizeBar />
          {chores.baby ? (
            <p className="hh-chores-note">Aisha is too little for chores: she's the one being babysat! Pick someone else to help out.</p>
          ) : (
            <>
              <ul className="hh-chore-list">
                {availableChores(false, chores.unlocked).map((c) => {
                  const n = c.steps.filter((st) => chores.done.includes(st.id)).length;
                  const done = n === c.steps.length;
                  return (
                    <li key={c.id} className={done ? 'done' : ''}>
                      <span className="hh-chore-emoji">{done ? '✅' : c.emoji}</span>
                      <span className="hh-chore-text"><b>{c.name}{c.steps.length > 1 && !done ? ` (${n}/${c.steps.length})` : ''}</b><small>{c.where}</small></span>
                      <span className="hh-chore-stars">+{c.stars}⭐</span>
                    </li>
                  );
                })}
              </ul>
              <p className="hh-chores-note">Tools: 🧹 broom, 🪣 mop and 🧽 cloth are {TOOLS[0].where}; the 💧 watering can is {TOOLS[3].where}. Finish them all for a bonus.</p>
            </>
          )}
          <div className="hh-places">
            {PLACES.map((p) => {
              const open = chores.unlocked.includes(p.id);
              return (
                <div key={p.id} className={`hh-place${open ? ' open' : ''}`}>
                  <span className="hh-chore-emoji">{open ? p.emoji : '🔒'}</span>
                  <span className="hh-chore-text"><b>{p.name}</b><small>{open ? `Open now, ${p.where}` : `${p.stars}⭐ · ${p.reward}`}</small>
                    {!open && <span className="hh-place-bar"><i style={{ width: `${Math.min(100, (chores.stars / p.stars) * 100)}%` }} /></span>}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Conversation: what was just said, then the questions you can ask (or answers to theirs) */}
      {phase === 'playing' && talk && (() => {
        const left = talk.qs.filter((q) => !talk.asked.includes(q.id));
        const menu = talk.mode === 'answer' && talk.quiz ? talk.quiz.choices.map((c) => c.label) : talk.mode === 'ask' ? [...left.map((q) => q.label), 'Say goodbye'] : [];
        return (
          <div className="hh-talk" role="dialog" aria-label={`Talking with ${firstName(talk.start.npc)}`}>
            <div className="hh-talk-head">
              <Portrait look={talk.start.npc.look} size={26} />
              <b>{talk.start.npc.name}</b> <span className="hh-talk-role">{talk.start.npc.role}</span>
              <button type="button" className="hh-talk-x" onPointerDown={(e) => { e.stopPropagation(); engineRef.current?.endTalk(); }} aria-label="Stop talking">✕</button>
            </div>
            <div className="hh-talk-log" aria-live="polite">{talk.lines.map((l, i) => <Line key={`${talk.asked.length}-${i}`} say={l} />)}</div>
            {menu.length > 0 && (
              <>
                {talk.mode === 'answer' && <div className="hh-talk-tip">Your answer:</div>}
                <ol className="hh-talk-menu">
                  {menu.map((label, i) => (
                    <li key={label}>
                      <button type="button" onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); choose(i); }}>
                        <kbd>{i + 1}</kbd> {label}
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </div>
        );
      })()}

      {phase === 'playing' && touch && engineRef.current && (
        <TouchControls engine={engineRef.current} onPause={() => engineRef.current?.pause('manual')} onMap={toggleMap} onView={toggleView} rotated={rotated} canJump={!me.crawl} work={machine ? WORK_LABEL[machine] : undefined} />
      )}

      {/* Start card */}
      {phase === 'intro' && !creating && !suva && acct && <AccountCard onClose={() => setAcct(false)} />}
      {phase === 'intro' && !creating && !suva && !acct && (
        <div className="hh-overlay">
          <div className="hh-card">
            <div className="hh-eyebrow">LvTS · First-person 3D</div>
            <h2 className="hh-title">Noqu<span className="grad-text">blox</span></h2>
            <p className="hh-where">Raiwai · by USP · around the blocks</p>
            <p className="hh-lead">Explore the house and the yard, grab the {total} tech parts, hunt down the <strong>Golden Chip</strong> (it hides somewhere new every game), then get out through the front gate. Help with the chores to earn ⭐ stars and unlock new places.</p>
            <AccountButton onOpen={() => setAcct(true)} />
            <PrizeBar />
            <div className="hh-pick-label">Who do you want to play as?</div>
            <div className="hh-tabs" role="tablist" aria-label="Family groups">
              {GROUPS.map((g) => (
                <button key={g.id} type="button" role="tab" aria-selected={tab === g.id} className={`hh-tab${tab === g.id ? ' on' : ''}`} onClick={() => setTab(g.id)}>
                  {g.label}{g.id !== 'you' && <span className="hh-tab-n"> {CHARACTERS.filter((c) => c.group === g.id).length}</span>}
                </button>
              ))}
            </div>
            <div className="hh-pick" role="radiogroup" aria-label="Choose your character">
              {tab === 'you' && (() => {
                const c = getMine();
                return (
                  <>
                    {c && (
                      <button type="button" role="radio" aria-checked={charId === 'me'} className={`hh-pick-tile${charId === 'me' ? ' on' : ''}`} onClick={() => pick('me')}>
                        <Portrait look={c.look} size={touch ? 34 : 50} />
                        <span className="hh-pick-name">{firstName(c)}</span>
                        <span className="hh-pick-role">You</span>
                      </button>
                    )}
                    <button type="button" className="hh-pick-tile hh-pick-new" onClick={() => setCreating(true)}>
                      <span className="hh-pick-plus" aria-hidden>{c ? '✏️' : '＋'}</span>
                      <span className="hh-pick-name">{c ? 'Change' : 'Create'}</span>
                      <span className="hh-pick-role">{c ? 'your look' : 'your own'}</span>
                    </button>
                  </>
                );
              })()}
              {CHARACTERS.filter((c) => c.group === tab).map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={charId === c.id} className={`hh-pick-tile${charId === c.id ? ' on' : ''}`} onClick={() => pick(c.id)}>
                  <Portrait look={c.look} size={touch ? 34 : 50} />
                  <span className="hh-pick-name">{firstName(c)}</span>
                  <span className="hh-pick-role">{c.role}</span>
                </button>
              ))}
            </div>
            <div className="hh-pick-perk">{tab === 'you' && !mine ? 'Make your own character: it joins the neighbourhood for good once LvTS has checked it.' : tab === 'you' && charId === 'me' ? sharingText(sharing.s, sharing.msg) : <><b>{me.name}</b> · {me.perk}</>}</div>
            <div className="hh-start-row hh-btn-top">
              <button type="button" className="hh-btn" onClick={() => play('hunt')}>Start the hunt as {firstName(me)} →</button>
              <button type="button" className="hh-btn hh-btn-explore" onClick={() => play('explore')}>🏘️ Explore the neighbourhood</button>
            </div>
            {solo && <WholeScreen />}
            <div className="hh-start-row hh-suva-row">
              <button type="button" className="hh-btn hh-btn-suva" onClick={() => openSuva()}>🚗 Drive around Suva</button>
              <button type="button" className="hh-btn hh-btn-carwash" onClick={() => openSuva('monsta-autocare')}>🧽 Monsta Autocare car wash</button>
              <button type="button" className="hh-btn hh-btn-bus" onClick={() => openSuva('monsta-autocare', 'nasese')}>🚌 Drive the Nasese bus</button>
            </div>
            <p className="hh-suva-note">Suva’s streets, roads and places to stay, from OpenStreetMap. Find where to stay, then drive there. Drive a bus too, and paint it at the Monsta Autocare bus bay. The mountains on the skyline are from Terrain Tiles on AWS (SRTM data courtesy of the U.S. Geological Survey).</p>
            <ul className="hh-keys">
              {touch ? (
                <>
                  <li><b>Left thumb</b> walk</li>
                  <li><b>Right thumb</b> look</li>
                  <li><b>✋</b> open doors, talk to the family and the pets</li>
                  <li><b>🐶</b> talk to your pets: tell them to follow you, stay or do a trick</li>
                  <li><b>⬆️</b> jump over things · <b>🏃</b> run · <b>🪑</b> sit down</li>
                  <li><b>✋</b> by a brick car or the LvTS pickup to drive it (exploring) · <b>✋</b> again to get out</li>
                  <li><b>🗺️</b> map · <b>📋</b> chores · <b>🎥</b> view · <b>🔄</b> rotate · <b>✕</b> quit</li>
                  <li>At the building site: <b>⛏️ Dig</b> · <b>🪣 Scoop</b> · <b>⬆️ Tip</b> · <b>🪝 Hook</b></li>
                  {SHARED && <li><b>💬</b> chat with other players while exploring</li>}
                </>
              ) : (
                <>
                  <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk · <kbd>←</kbd><kbd>→</kbd> turn</li>
                  <li><b>Hold a mouse button and drag</b> to look (the mouse stays free for the buttons) · <b>🖱</b> locks it instead</li>
                  <li><kbd>Esc</kbd> pause (and mouse settings) · <kbd>X</kbd> quit</li>
                  <li><kbd>E</kbd> open doors, talk to the family and the pets</li>
                  <li><kbd>P</kbd> talk to your pets: tell them to follow you, stay or do a trick</li>
                  <li><kbd>Space</kbd> jump over things · <kbd>Shift</kbd> run · <kbd>Z</kbd> sit down</li>
                  <li><kbd>E</kbd> by a brick car or the LvTS pickup to drive it (exploring) · <kbd>E</kbd> again to get out</li>
                  <li><kbd>M</kbd> map · <kbd>C</kbd> chores · <kbd>V</kbd> view · <kbd>R</kbd> radio</li>
                  <li><kbd>Q</kbd> work the machines and the crane at the building site</li>
                  {SHARED && <li><kbd>T</kbd> chat with other players while exploring</li>}
                </>
              )}
            </ul>
            {prize.live
              ? <div className="hh-prize-live">🏆 A prize round is live: find the Golden Chip and escape to reveal this round’s secret code — winners are paid by {CONTEST.payout}.</div>
              : <div className="hh-prize-off">No prize round is running right now{prize.next ? ` — the next one starts ${prize.next}` : ''}. Follow <a href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">{CONTEST.handle}</a> to hear when it does.</div>}
            {best !== null && <div className="hh-best">Your best time: {fmt(best)}</div>}
          </div>
          {info && <a {...info} className="hh-info" aria-label="About Noqublox and how to play">←<span className="hh-info-long"> About Noqublox & how to play</span><span className="hh-info-short"> About</span></a>}
        </div>
      )}

      {/* Pause / poster */}
      {phase === 'paused' && !suva && confirmQuit && (
        <div className="hh-overlay">
          <div className="hh-card hh-card-sm" role="alertdialog" aria-labelledby="hh-quit-title">
            <h3 className="hh-title-sm" id="hh-quit-title">Quit this game?</h3>
            <p className="hh-lead">Your time and the parts you’ve found so far won’t be kept.</p>
            <div className="hh-row">
              <button type="button" className="hh-btn hh-btn-danger" onClick={quit}>Quit game</button>
              <button type="button" className="hh-btn hh-btn-ghost" onClick={resume}>Keep playing</button>
            </div>
          </div>
        </div>
      )}
      {phase === 'paused' && !suva && !confirmQuit && reason !== 'poster' && (
        <div className="hh-overlay">
          <div className="hh-card hh-card-sm">
            <h3 className="hh-title-sm">Paused</h3>
            <p className="hh-lead">The clock is stopped. Ready when you are.</p>
            {!touch && (
              <div className="hh-mouse">
                <div><span>Mouse</span>
                  <button type="button" className={!mouse.lock ? 'on' : ''} onClick={() => setMouse({ lock: false })}>Free: drag to look</button>
                  <button type="button" className={mouse.lock ? 'on' : ''} onClick={() => setMouse({ lock: true })}>Mouse look (locked)</button>
                </div>
                <div><span>Look speed</span>
                  {(['slow', 'normal', 'fast'] as const).map((v) => <button key={v} type="button" className={mouse.speed === v ? 'on' : ''} onClick={() => setMouse({ speed: v })}>{v[0].toUpperCase() + v.slice(1)}</button>)}
                </div>
              </div>
            )}
            <div className="hh-mouse">
              <div><span>Picture</span>
                {(['auto', 'high', 'medium', 'low'] as const).map((q) => <button key={q} type="button" className={picture === q ? 'on' : ''} aria-pressed={picture === q} onClick={() => { engineRef.current?.setPicture(q); setPicture(q); }}>{q === 'auto' ? 'Auto' : LEVELS[q].label}</button>)}
              </div>
            </div>
            <div className="hh-row">
              <button type="button" className="hh-btn" onClick={resume}>Resume</button>
              <button type="button" className="hh-btn hh-btn-ghost" onClick={restart}>Restart</button>
              <button type="button" className="hh-btn hh-btn-ghost" onClick={changeCharacter}>Change character</button>
              <button type="button" className="hh-btn hh-btn-ghost hh-btn-quit" onClick={quit}>✕ Quit game</button>
            </div>
          </div>
        </div>
      )}
      {phase === 'paused' && !suva && reason === 'poster' && (
        <div className="hh-overlay">
          <div className="hh-card hh-card-poster">
            <div className="hh-row hh-poster-head">
              <h3 className="hh-title-sm">How a database index works</h3>
              <button type="button" className="hh-btn hh-btn-sm" onClick={resume}>Back to the hunt →</button>
            </div>
            <iframe className="hh-poster-frame" src={`${BASE}house-hunt/db-index.html`} title="Isometric figure: how a database index works" loading="lazy" />
            <p className="hh-poster-note">Searching every room for a part is a <b>full scan</b>. Your minimap is an <b>index</b>: it tells you where to look. The clock was paused while you read.</p>
          </div>
        </div>
      )}

      {/* Win card */}
      {phase === 'won' && result && (
        <div className="hh-overlay">
          <div className="hh-card hh-card-win" id="house-hunt-victory">
            <div className="hh-eyebrow">You made it out!</div>
            <h2 className="hh-title">{fmt(result.timeMs)}</h2>
            <div className="hh-stats">
              <span>🔧 {result.items}/{result.total} parts</span>
              <span>🧭 {result.rooms}/{result.totalRooms} areas</span>
              <span>{result.golden ? '✨ Golden Chip' : '— no Golden Chip'}</span>
              {result.stars > 0 && <span>⭐ +{result.stars} from chores</span>}
            </div>
            {newBest && <div className="hh-best hh-best-new">New personal best!</div>}
            {!newBest && best !== null && <div className="hh-best">Your best: {fmt(best)}</div>}

            {result.golden ? (
              <div className="hh-code-box">
                <div className="hh-code-label">{prize.live ? `Secret code · round of ${prize.round}` : 'Demo code — no prize round is running right now'}</div>
                <div className="hh-code">{prize.code}</div>
                <div className="hh-row">
                  <button type="button" className="hh-btn hh-btn-sm hh-btn-ghost" onClick={copyCode}>{copied ? 'Copied ✓' : 'Copy code'}</button>
                  {prize.live && <a className="hh-btn hh-btn-sm hh-btn-fb" href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">Open {CONTEST.handle} →</a>}
                </div>
                {prize.live ? (
                  <>
                    <ol className="hh-steps">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
                    <p className="hh-safety">We never ask for your M-PAiSA PIN or a payment to release a prize. Only trust messages from the official {CONTEST.pageName} page.</p>
                  </>
                ) : (
                  <p className="hh-safety">{prize.next ? `The next prize round starts ${prize.next}. ` : ''}Follow <a href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer">{CONTEST.handle}</a> to hear when codes go live.</p>
                )}
              </div>
            ) : (
              <p className="hh-lead">No Golden Chip this time. It hides in a different spot every game — corners, high places, behind things. Look up as well as around.</p>
            )}
            <div className="hh-row">
              <button type="button" className="hh-btn" onClick={restart}>Play again</button>
              <button type="button" className="hh-btn hh-btn-ghost" onClick={changeCharacter}>Change character</button>
              {full && <button type="button" className="hh-btn hh-btn-ghost" onClick={exitFull}>Exit full screen</button>}
            </div>
          </div>
        </div>
      )}

      {suva && (
        <Suspense fallback={<div className="hh-overlay"><div className="hh-card hh-card-sm"><h3 className="hh-title-sm">Opening Suva…</h3></div></div>}>
          <SuvaDrive {...(suva.spot ? { spot: suva.spot } : {})} {...(suva.ride ? { ride: suva.ride } : {})} {...(suva.arrive ? { arrive: suva.arrive } : {})} touch={touch} onClose={() => setSuva(null)} onRaiwai={fromSuva} />
        </Suspense>
      )}

      {phase === 'nogl' && (
        <div className="hh-overlay">
          <div className="hh-card hh-card-sm">
            <h3 className="hh-title-sm">3D isn’t available here</h3>
            <p className="hh-lead">This browser or device has WebGL turned off, which Noqublox needs. Try an up-to-date Chrome, Safari or Firefox, or turn on hardware acceleration in your browser settings.</p>
          </div>
        </div>
      )}

      </div>
      <style>{HH_CSS + SHARED_CSS}</style>
    </div>
  );
}

const HH_CSS = `
body.hh-playing .dock, body.hh-playing .lvts-chat-bubble { opacity: 0 !important; pointer-events: none !important; transform: translateY(24px) scale(0.9) !important; transition: opacity .25s, transform .25s; }
.hh-wrap { position: relative; width: 100%; aspect-ratio: 16 / 9; min-height: 420px; max-height: 80vh; border-radius: 18px; overflow: hidden; background: #cfe9f7; box-shadow: 0 20px 60px rgba(15,23,42,0.18); font-family: 'Space Grotesk', sans-serif; color: #0f172a; user-select: none; -webkit-user-select: none; }
.hh-wrap.hh-is-touch { aspect-ratio: 9 / 14; max-height: 82vh; min-height: 520px; }
@media (orientation: landscape) { .hh-wrap.hh-is-touch { aspect-ratio: 16 / 9; } }
.hh-wrap.hh-full { position: fixed; inset: 0; z-index: 1000; width: 100vw; height: 100vh; height: 100dvh; max-height: none; min-height: 0; aspect-ratio: auto; border-radius: 0; }
.hh-solo-h1 { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
/* the way back to the page about the game, on the start card's screen */
.hh-info { position: absolute; top: 12px; left: 12px; z-index: 3; padding: 9px 14px; border-radius: 999px; background: rgba(255,255,255,0.95); color: #1e3a8a; font-size: 0.85rem; font-weight: 700; text-decoration: none; box-shadow: 0 4px 14px rgba(15,23,42,0.25); }
.hh-info:hover { background: #fff; text-decoration: underline; }
.hh-info-short { display: none; }
/* its own page has room: a wider start card, so everything on it is in sight */
.hh-solo .hh-card:has(> .hh-pick) { max-width: 680px; }
.hh-solo .hh-card > .hh-start-row { max-width: 100% !important; }
.hh-stage { position: absolute; inset: 0; }
.hh-rotor { position: absolute; inset: 0; }
/* turned on its side: the game is as wide as the screen is tall, rotated a quarter turn clockwise */
.hh-wrap.hh-rotated .hh-rotor { inset: auto; top: 0; left: 0; width: 100vh; width: 100dvh; height: 100vw; transform-origin: top left; transform: translateX(100vw) rotate(90deg); }
.hh-rotate.on { background: #2563eb; }
/* on its own page the game runs to the edges of the screen; its buttons keep clear of the camera and the home bar */
.hh-solo { --st: env(safe-area-inset-top, 0px); --sr: env(safe-area-inset-right, 0px); --sb: env(safe-area-inset-bottom, 0px); --sl: env(safe-area-inset-left, 0px); }
.hh-solo.hh-rotated { --st: env(safe-area-inset-right, 0px); --sr: env(safe-area-inset-bottom, 0px); --sb: env(safe-area-inset-left, 0px); --sl: env(safe-area-inset-top, 0px); }
.hh-solo .hh-hud, .hh-solo .sv-root { inset: var(--st) var(--sr) var(--sb) var(--sl); }
.hh-solo .hh-touch-buttons { margin: 0 var(--sr) var(--sb) 0; }
.hh-solo .hh-touch-hint { margin: 0 0 var(--sb) var(--sl); }
.hh-solo .hh-overlay { padding: calc(16px + var(--st)) calc(16px + var(--sr)) calc(16px + var(--sb)) calc(16px + var(--sl)); }
.hh-solo .hh-info { margin: var(--st) 0 0 var(--sl); }
.hh-whole { margin: 0 0 1rem; }
.hh-btn-whole { width: 100%; background: #0f172a; }
.hh-whole-steps { margin-top: 8px; padding: 10px 14px; border-radius: 12px; background: #f1f5f9; color: #334155; font-size: 0.86rem; line-height: 1.5; text-align: left; }
.hh-whole-steps ol { margin: 6px 0 0; padding-left: 1.2rem; list-style: decimal; }
.hh-whole-steps li { margin-bottom: 4px; }
.hh-whole-steps button { border: 1px solid #94a3b8; border-radius: 999px; background: #fff; padding: 3px 10px; font: 600 0.8rem 'Space Grotesk', sans-serif; color: #1e40af; }
.hh-hud { position: absolute; inset: 0; pointer-events: none; transition: opacity .3s; }
.hh-hud-dim { opacity: 0.35; }
.hh-pills { position: absolute; top: 12px; left: 12px; display: flex; flex-wrap: wrap; gap: 6px; max-width: calc(100% - 210px); }
.hh-street { background: rgba(13,107,58,0.9); }
.hh-street b { font-weight: 800; }
.hh-pill { background: rgba(15,23,42,0.78); color: #f8fafc; padding: 6px 11px; border-radius: 999px; font-size: 0.82rem; font-weight: 600; box-shadow: 0 4px 14px rgba(15,23,42,0.18); white-space: nowrap; }
.hh-timer { font-family: 'JetBrains Mono', monospace; }
.hh-gold { background: linear-gradient(135deg,#f59e0b,#fbbf24); color: #422006; }
.hh-perk { transition: background .3s; }
.hh-perk-sense-0 { background: rgba(37,99,235,0.88); }
.hh-perk-sense-1 { background: rgba(217,119,6,0.9); }
.hh-perk-sense-2 { background: rgba(234,88,12,0.92); }
.hh-perk-sense-3 { background: #dc2626; animation: hh-throb 0.9s ease-in-out infinite; }
.hh-perk-hint { background: rgba(124,58,237,0.9); }
@keyframes hh-throb { 50% { transform: scale(1.08); } }
.hh-map { position: absolute; top: 12px; right: 12px; width: 168px; height: 168px; border-radius: 16px; overflow: hidden; border: 2px solid rgba(255,255,255,0.75); box-shadow: 0 8px 24px rgba(15,23,42,0.3); background: #0b1222; pointer-events: auto; cursor: pointer; transition: all .25s cubic-bezier(.22,1,.36,1); }
.hh-map canvas { width: 100%; height: 100%; display: block; }
.hh-map-big { top: 50%; right: 50%; transform: translate(50%, -50%); width: min(70vh, 86%); height: min(70vh, 86%); }
.hh-map-tag { position: absolute; bottom: 6px; right: 8px; font-size: 0.65rem; font-weight: 700; color: rgba(248,250,252,0.85); background: rgba(15,23,42,0.6); padding: 2px 6px; border-radius: 6px; }
.hh-cross { position: absolute; top: 50%; left: 50%; width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; background: rgba(255,255,255,0.9); box-shadow: 0 0 0 2px rgba(15,23,42,0.35); }
.hh-prompt { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); background: rgba(15,23,42,0.82); color: #fff; padding: 8px 16px; border-radius: 12px; font-weight: 600; font-size: 0.9rem; transition: opacity .15s; white-space: nowrap; max-width: 92%; overflow: hidden; text-overflow: ellipsis; }
.hh-btn-top { margin: 0 0 1rem; width: 100%; max-width: 340px; position: sticky; bottom: 0; z-index: 2; box-shadow: 0 -12px 14px #fff, 0 8px 20px rgba(37,99,235,0.3); }  /* stays in view however tall the picker gets */
.hh-toast { position: absolute; top: 58px; left: 50%; transform: translateX(-50%); background: linear-gradient(135deg,#2563eb,#7c3aed); color: #fff; padding: 9px 16px; border-radius: 12px; font-weight: 700; font-size: 0.9rem; box-shadow: 0 10px 30px rgba(37,99,235,0.35); animation: hh-pop .35s cubic-bezier(.34,1.56,.64,1); white-space: nowrap; max-width: 92%; overflow: hidden; text-overflow: ellipsis; }
.hh-toast-gold { background: linear-gradient(135deg,#f59e0b,#fbbf24); color: #422006; white-space: pre-line; text-align: center; max-width: min(460px, 92%); }
.hh-toast-star { background: linear-gradient(135deg,#15803d,#22c55e); white-space: pre-line; text-align: center; max-width: min(460px, 92%); }
.hh-toast-info { background: rgba(15,23,42,0.92); white-space: normal; text-align: center; max-width: min(440px, 92%); font-weight: 600; }
.hh-stars { background: linear-gradient(135deg,#15803d,#22c55e); }
.hh-work { position: absolute; left: 50%; bottom: 72px; transform: translateX(-50%); background: rgba(15,23,42,0.88); color: #fff; padding: 8px 14px 9px; border-radius: 12px; font-weight: 700; font-size: 0.85rem; min-width: 230px; text-align: center; pointer-events: none; }
.hh-work-bar { height: 8px; background: rgba(255,255,255,0.2); border-radius: 99px; margin-top: 6px; overflow: hidden; }
.hh-work-bar i { display: block; height: 100%; background: linear-gradient(90deg,#22c55e,#a3e635); border-radius: 99px; }
.hh-icon.on { background: #15803d; }
.hh-radio { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(280px, 84%); max-height: 82%; display: flex; flex-direction: column; background: rgba(15,23,42,0.94); color: #fff; border-radius: 14px; pointer-events: auto; z-index: 6; box-shadow: 0 12px 34px rgba(0,0,0,0.4); }
.hh-radio-top { display: flex; justify-content: space-between; align-items: center; padding: 6px 6px 6px 14px; }
.hh-radio-top button { width: 40px; height: 40px; border: none; background: none; color: #fff; font-size: 1rem; cursor: pointer; }
.hh-radio-list { overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; padding: 0 10px 10px; display: flex; flex-direction: column; gap: 4px; }
.hh-radio-list span { font-size: 0.75rem; color: #cbd5e1; padding: 8px 4px 2px; }
.hh-radio-list button { flex: none; display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 40px; padding: 6px 12px; border: none; border-radius: 9px; background: rgba(255,255,255,0.1); color: #fff; font: inherit; font-size: 0.9rem; font-weight: 700; text-align: left; cursor: pointer; }
.hh-radio-list button.on { background: #15803d; }
.hh-radio-list small { font-weight: 500; color: #e2e8f0; }
.hh-chores { position: absolute; top: 56px; left: 12px; width: min(370px, 62%); max-height: calc(100% - 130px); overflow-y: auto; background: #fff; color: #0f172a; border-radius: 16px; border: 2px solid #bbf7d0; box-shadow: 0 16px 40px rgba(15,23,42,0.3); padding: 10px 12px; z-index: 4; pointer-events: auto; font-size: 0.82rem; }
.hh-is-touch .hh-chores { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; max-height: 62%; }
.hh-chores-head { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.hh-chores-stars { color: #15803d; font-weight: 700; font-size: 0.78rem; }
.hh-chore-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.hh-chore-list li, .hh-place { display: flex; align-items: center; gap: 8px; padding: 5px 6px; border-radius: 10px; background: #f8fafc; }
.hh-chore-list li.done { background: #f0fdf4; color: #64748b; }
.hh-chore-list li.done b { text-decoration: line-through; }
.hh-chore-emoji { font-size: 1.1rem; width: 1.5rem; text-align: center; flex: none; }
.hh-chore-text { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
.hh-chore-text small { color: #64748b; font-size: 0.7rem; }
.hh-star-buy { flex: none; border: 0; border-radius: 999px; padding: 6px 10px; font: inherit; font-size: 0.75rem; font-weight: 700; color: #fff; background: linear-gradient(135deg,#f59e0b,#ea580c); cursor: pointer; }
.hh-star-buy:disabled { background: #cbd5e1; cursor: default; }
.hh-chore-stars { font-weight: 700; color: #15803d; font-size: 0.75rem; flex: none; }
.hh-chores-note { margin: 8px 2px; color: #475569; font-size: 0.74rem; line-height: 1.4; }
.hh-places { display: grid; gap: 4px; border-top: 1px solid #e2e8f0; padding-top: 8px; }
.hh-place.open { background: #fefce8; }
.hh-place-bar { display: block; height: 6px; background: #e2e8f0; border-radius: 99px; margin-top: 4px; overflow: hidden; }
.hh-place-bar i { display: block; height: 100%; background: linear-gradient(90deg,#f59e0b,#fbbf24); }
.hh-toast-talk { background: #fff; color: #0f172a; border: 2px solid #c7d2fe; white-space: normal; text-align: left; max-width: min(460px, 92%); font-weight: 600; }
.hh-say { margin: 0 0 5px; line-height: 1.42; font-weight: 500; }
.hh-say b { color: #1d4ed8; font-weight: 700; }
.hh-ref { color: #64748b; font-weight: 500; font-size: 0.8em; white-space: nowrap; }
.hh-talk { position: absolute; left: 50%; bottom: 64px; transform: translateX(-50%); width: min(580px, 92%); max-height: 64%; overflow-y: auto; background: #fff; color: #0f172a; border: 2px solid #c7d2fe; border-radius: 16px; padding: 10px 12px; box-shadow: 0 16px 40px rgba(15,23,42,0.35); z-index: 4; pointer-events: auto; font-size: 0.88rem; animation: hh-pop .3s cubic-bezier(.34,1.56,.64,1); }
.hh-is-touch .hh-talk { left: 12px; right: 12px; bottom: 12px; width: auto; transform: none; max-height: 60%; font-size: 0.84rem; }
.hh-talk-head { display: flex; align-items: center; gap: 7px; font-size: 0.8rem; margin-bottom: 7px; }
.hh-talk-head svg { border-radius: 7px; }
.hh-talk-role { color: #94a3b8; font-weight: 600; }
.hh-talk-x { margin-left: auto; border: none; background: #f1f5f9; border-radius: 8px; width: 30px; height: 30px; cursor: pointer; font-weight: 700; color: #475569; }
.hh-talk-tip { font-size: 0.72rem; font-weight: 700; color: #7c3aed; text-transform: uppercase; letter-spacing: 0.06em; margin-top: 6px; }
.hh-talk-menu { list-style: none; margin: 8px 0 0; padding: 8px 0 0; border-top: 1px solid #e2e8f0; display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.hh-talk-menu button { width: 100%; height: 100%; text-align: left; display: flex; gap: 7px; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 6px 8px; font: 600 0.8rem 'Space Grotesk', sans-serif; color: #0f172a; cursor: pointer; touch-action: manipulation; }
.hh-talk-menu button:hover { border-color: #93c5fd; background: #eff6ff; }
.hh-talk-menu kbd { flex: none; min-width: 20px; height: 20px; border-radius: 6px; background: #1d4ed8; color: #fff; font: 700 0.72rem 'JetBrains Mono', monospace; display: inline-flex; align-items: center; justify-content: center; }
.hh-is-touch .hh-talk-menu kbd { display: none; }
.hh-who { display: inline-flex; align-items: center; gap: 6px; padding-left: 4px; }
.hh-who svg { border-radius: 6px; }
.hh-pick-label { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #64748b; margin-bottom: 0.45rem; }
.hh-pick { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; margin: 0 auto 0.5rem; max-width: 480px; }
.hh-tabs { display: inline-flex; gap: 4px; padding: 3px; margin: 0 auto 0.55rem; background: #f1f5f9; border-radius: 999px; max-width: 100%; overflow-x: auto; }
.hh-tab { border: none; background: transparent; padding: 5px 11px; border-radius: 999px; font-family: 'Space Grotesk', sans-serif; font-size: 0.76rem; font-weight: 700; color: #475569; cursor: pointer; white-space: nowrap; }
.hh-tab.on { background: #fff; color: #1d4ed8; box-shadow: 0 2px 8px rgba(15,23,42,0.12); }
.hh-tab-n { font-weight: 600; color: #94a3b8; margin-left: 2px; }
.hh-pick-tile { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 2px 7px; border: 2px solid #e2e8f0; border-radius: 12px; background: #fff; cursor: pointer; font-family: 'Space Grotesk', sans-serif; transition: border-color .15s, transform .15s; }
.hh-pick-tile:hover { transform: translateY(-2px); }
.hh-pick-tile.on { border-color: #2563eb; box-shadow: 0 6px 16px rgba(37,99,235,0.18); }
.hh-pick-name { font-size: 0.8rem; font-weight: 700; color: #0f172a; }
.hh-pick-role { font-size: 0.64rem; color: #64748b; line-height: 1.1; }
.hh-start-row { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; max-width: 520px !important; }
.hh-start-row .hh-btn { flex: 1 1 200px; }
.hh-btn.hh-btn-explore { background: linear-gradient(135deg,#0ea5e9,#22c55e); box-shadow: 0 8px 20px rgba(14,165,233,0.3); }
.hh-suva-row { margin: 0 0 0.4rem; gap: 8px; flex-wrap: wrap; }
.hh-btn.hh-btn-suva { background: linear-gradient(135deg,#0d6b3a,#16a34a); box-shadow: 0 8px 20px rgba(13,107,58,0.3); }
.hh-btn.hh-btn-carwash { background: linear-gradient(135deg,#1b86e0,#7c3aed); box-shadow: 0 8px 20px rgba(27,134,224,0.3); }
.hh-btn.hh-btn-bus { background: linear-gradient(135deg,#1f8f3f,#2ba84a); box-shadow: 0 8px 20px rgba(43,168,74,0.3); }
.hh-suva-note { margin: 0 0 1rem; font-size: 0.78rem; color: #64748b; }
.hh-explore-pill { background: linear-gradient(135deg,#0ea5e9,#22c55e); }
.hh-acct-btn { display: block; width: 100%; margin: 0 0 0.8rem; padding: 9px 12px; border: 1px solid #bfdbfe; border-radius: 12px; background: #eff6ff; color: #1e3a8a; font: 500 0.86rem 'Space Grotesk', sans-serif; cursor: pointer; }
.hh-prize { margin: 0 0 0.8rem; padding: 9px 12px; border: 1px solid #fde68a; border-radius: 12px; background: #fffbeb; text-align: left; color: #78350f; }
.hh-prize-top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 10px; font-size: 0.84rem; }
.hh-prize-bar { height: 12px; margin: 6px 0 5px; border-radius: 99px; background: #fde68a; overflow: hidden; }
.hh-prize-bar i { display: block; height: 100%; min-width: 4px; border-radius: 99px; background: linear-gradient(90deg,#ea580c,#f59e0b); transition: width .6s; }
.hh-prize small { display: block; font-size: 0.75rem; line-height: 1.4; }
.hh-acct { position: relative; }
.hh-acct .hh-title-sm:focus { outline: none; }
.hh-acct-x { position: absolute; top: 8px; right: 10px; width: 36px; height: 36px; border: 0; background: none; color: #64748b; font-size: 1rem; cursor: pointer; }
.hh-acct-field { display: block; text-align: left; font-size: 0.8rem; font-weight: 700; color: #334155; margin-bottom: 0.6rem; }
.hh-acct-field input { display: block; width: 100%; margin-top: 4px; border: 2px solid #e2e8f0; border-radius: 10px; padding: 9px 10px; font: 600 1rem 'Space Grotesk', sans-serif; color: #0f172a; }
.hh-acct-field input:focus { outline: none; border-color: #2563eb; }
.hh-acct-tick { display: flex; gap: 8px; align-items: flex-start; text-align: left; font-size: 0.84rem; line-height: 1.4; color: #334155; margin-bottom: 0.6rem; }
.hh-acct-tick input { flex: none; width: 20px; height: 20px; margin: 0; }
.hh-acct-small { text-align: left; font-size: 0.76rem; line-height: 1.5; color: #64748b; margin-bottom: 0.7rem; }
.hh-acct-small button { border: 0; background: none; padding: 6px 0; font: inherit; color: #1d4ed8; text-decoration: underline; cursor: pointer; }
.hh-acct-code { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center; margin-bottom: 0.8rem; padding: 10px; border: 2px dashed #f59e0b; border-radius: 12px; background: #fffbeb; }
.hh-acct-code b { font: 700 1.05rem 'JetBrains Mono', monospace; color: #78350f; user-select: all; overflow-wrap: anywhere; }
.hh-acct-gap { margin: 0.6rem 0; }
.hh-acct-msg { margin-top: 0.8rem; padding: 8px 10px; border-radius: 10px; background: #fef2f2; color: #b91c1c; font-size: 0.84rem; }
.hh-pick-new { border-style: dashed; }
.hh-pick-plus { width: 50px; height: 50px; display: inline-flex; align-items: center; justify-content: center; font-size: 1.6rem; border-radius: 12px; background: #eef2ff; color: #4f46e5; }
.hh-is-touch .hh-pick-plus { width: 34px; height: 34px; font-size: 1.2rem; }
.hh-card-create { max-width: 460px; text-align: left; padding: 1.1rem 1.2rem; }
.hh-card-create .hh-title-sm { text-align: center; }
.hh-cr-top { display: flex; gap: 12px; align-items: center; margin: 0.4rem 0 0.6rem; }
.hh-cr-top svg { border-radius: 18px; flex: none; }
.hh-cr-name { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.hh-cr-name input { border: 2px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; font: 600 1rem 'Space Grotesk', sans-serif; color: #0f172a; width: 100%; }
.hh-cr-name input:focus { outline: none; border-color: #2563eb; }
.hh-cr-name small { color: #64748b; font-size: 0.72rem; }
.hh-cr-name small.hh-cr-bad { color: #b91c1c; }
.hh-cr-row { display: flex; align-items: center; gap: 8px; margin: 6px 0; }
.hh-cr-label { font-size: 0.72rem; font-weight: 700; color: #475569; width: 92px; flex: none; }
.hh-cr-name .hh-cr-label { width: auto; }
.hh-cr-swatches { display: flex; flex-wrap: wrap; gap: 5px; }
.hh-sw { width: 24px; height: 24px; border-radius: 7px; border: 2px solid rgba(15,23,42,0.15); cursor: pointer; padding: 0; }
.hh-sw.on { outline: 3px solid #2563eb; outline-offset: 1px; }
.hh-seg { display: inline-flex; gap: 4px; flex-wrap: wrap; }
.hh-seg button { border: 2px solid #e2e8f0; background: #fff; border-radius: 9px; padding: 4px 9px; font: 700 0.76rem 'Space Grotesk', sans-serif; color: #334155; cursor: pointer; }
.hh-seg button.on { border-color: #2563eb; background: #eff6ff; color: #1d4ed8; }
.hh-cr-note { font-size: 0.72rem; color: #64748b; line-height: 1.45; margin: 8px 0 10px; }
.hh-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.hh-riddle-q { font-size: 0.95rem; font-weight: 700; margin: 6px 2px 8px; line-height: 1.35; }
.hh-riddle-a { display: flex; align-items: center; gap: 8px; width: 100%; margin-top: 6px; padding: 10px 12px; border: 2px solid #c4b5fd; border-radius: 12px; background: #f5f3ff; color: #3b0764; font: 700 0.9rem system-ui, sans-serif; text-align: left; cursor: pointer; }
.hh-riddle-a:hover { background: #ede9fe; }
.hh-pet small { font-weight: 600; color: #64748b; font-size: 0.76rem; }
.hh-pet-hearts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 0.86rem; margin-bottom: 4px; }
.hh-pet .hh-riddle-q { min-height: 2.6em; margin: 4px 0 8px; }
.hh-pet-orders { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 8px; }
.hh-pet-orders .hh-riddle-a { margin-top: 0; padding: 9px 10px; font-size: 0.84rem; }
.hh-is-touch .hh-pet .hh-riddle-q { min-height: 0; margin: 2px 0 5px; font-size: 0.9rem; }
.hh-is-touch .hh-pet .hh-chores-head, .hh-is-touch .hh-pet .hh-pet-hearts { margin-bottom: 2px; }
.hh-is-touch .hh-pet-orders { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 5px; margin-top: 5px; }
.hh-is-touch .hh-pet-orders .hh-riddle-a { padding: 8px 9px; font-size: 0.8rem; }
.hh-riddle-a kbd { font-size: 0.75rem; }
.hh-riddle { border-color: #a78bfa; }
.hh-ny { background: #13254a; color: #fde68a; }
.hh-ny-short { display: none; }
.hh-el { background: #2b2154; }
.hh-vote { max-height: calc(100% - 24px); overflow-y: auto; }
.hh-vote-on { background: #ddd6fe; border-color: #6d28d9; }
.hh-vote-on:hover { background: #ddd6fe; }
.hh-vote-tick { margin-left: auto; }
.hh-parties { list-style: none; margin: 8px 0 0; padding: 0; }
.hh-parties li { display: flex; flex-direction: column; padding: 7px 0; border-top: 1px solid rgba(63, 74, 90, 0.2); font-size: 0.88rem; line-height: 1.35; }
.hh-vote-go { display: block; width: 100%; margin-top: 10px; padding: 12px; border: 0; border-radius: 12px; background: #4c3a8c; color: #fff; font: 700 0.95rem system-ui, sans-serif; cursor: pointer; }
.hh-vote-go:disabled { opacity: 0.45; cursor: default; }
.hh-vote-real { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(76, 58, 140, 0.25); font-size: 0.8rem; line-height: 1.4; }
.hh-vote-real p { margin: 4px 0; }
.hh-vote-real a { color: #4c1d95; font-weight: 700; text-decoration: underline; }
.hh-vote-res { margin: 8px 0; font-size: 0.85rem; }
.hh-vote-res div { position: relative; display: flex; justify-content: space-between; gap: 8px; margin-top: 4px; padding: 5px 8px; border-radius: 8px; overflow: hidden; background: #f5f3ff; }
.hh-vote-res span { position: relative; z-index: 1; }
.hh-vote-res i { position: absolute; inset: 0 auto 0 0; background: #c4b5fd; }
.hh-clothes { border-color: #fbbf24; width: min(420px, 86%); }
.hh-clothes-top { display: flex; align-items: center; gap: 10px; }
.hh-clothes-top svg { flex: none; border-radius: 12px; background: #fef3c7; }
.hh-clothes .hh-cr-label { min-width: 84px; font-weight: 700; }
.hh-build-in { width: 100%; box-sizing: border-box; padding: 9px 11px; border-radius: 10px; border: 1.5px solid #c4b5fd; font: inherit; font-size: 16px; margin-bottom: 8px; }
.hh-build-ideas { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.hh-build-ideas button { font: inherit; font-size: 0.78rem; padding: 4px 9px; border-radius: 999px; border: 1px solid #ddd6fe; background: #f5f3ff; color: #4c1d95; cursor: pointer; }
.hh-build button[type=submit] { width: 100%; }
.hh-build-pic { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.hh-build-pic img { width: 72px; height: 54px; object-fit: cover; border-radius: 8px; border: 1.5px solid #c4b5fd; }
.hh-build-pic button { font: inherit; font-size: 0.82rem; font-weight: 700; padding: 7px 11px; border-radius: 10px; border: 1.5px dashed #a78bfa; background: #f5f3ff; color: #4c1d95; cursor: pointer; }
.hh-sleep { position: absolute; inset: 0; z-index: 6; display: flex; align-items: center; justify-content: center; background: rgba(5,8,20,0.92); color: #e0e7ff; font-size: 1.6rem; font-weight: 800; animation: hh-sleep 2.6s ease-in-out; pointer-events: none; }
@keyframes hh-sleep { 0% { opacity: 0; } 20% { opacity: 1; } 80% { opacity: 1; } 100% { opacity: 0; } }
.hh-kiosk-note { font-size: 0.82rem; line-height: 1.4; margin: 0 2px 8px; opacity: 0.9; }
a.hh-riddle-a { justify-content: center; text-decoration: none; }
.hh-shop { position: absolute; top: 56px; left: 12px; width: min(380px, 70%); max-height: calc(100% - 130px); overflow-y: auto; background: #fff; color: #0f172a; border-radius: 16px; border: 2px solid #bae6fd; box-shadow: 0 16px 40px rgba(15,23,42,0.3); padding: 10px 12px; z-index: 4; pointer-events: auto; font-size: 0.82rem; }
.hh-is-touch .hh-shop { top: auto; left: 12px; right: 12px; bottom: 12px; width: auto; }
.hh-promo { width: min(400px, 76%); border-width: 3px; }
.hh-promo-title { display: flex; align-items: center; gap: 10px; margin: 6px 2px 4px; font-weight: 800; font-size: 1.15rem; line-height: 1.15; }
.hh-promo-title img { height: 40px; width: auto; max-width: 110px; object-fit: contain; border-radius: 6px; }
.hh-promo-title small { display: block; font-weight: 600; font-size: 0.7rem; color: #64748b; margin-top: 2px; }
.hh-promo-code { font-size: clamp(1.8rem, 7vw, 2.3rem); letter-spacing: 0.14em; margin-bottom: 0; }
.hh-promo-by { margin: 0 2px 6px; font-size: 0.7rem; font-weight: 700; color: #475569; }
.hh-promo-steps { margin: 6px 0 10px 1.1rem; padding: 0; color: #334155; font-size: 0.76rem; line-height: 1.45; }
.hh-promo-steps li { margin-bottom: 3px; }
.hh-offer-code { color: #15803d !important; }
.hh-pick-perk { font-size: 0.78rem; color: #475569; line-height: 1.45; margin-bottom: 0.9rem; min-height: 2.3em; }
@keyframes hh-pop { from { transform: translate(-50%, -8px) scale(.9); opacity: 0; } to { transform: translate(-50%, 0) scale(1); opacity: 1; } }
.hh-corner { position: absolute; bottom: 12px; right: 12px; display: flex; gap: 6px; pointer-events: auto; z-index: 3; }  /* above the phone's look/walk layer */
.hh-icon { width: 36px; height: 36px; border-radius: 10px; border: none; background: rgba(15,23,42,0.7); color: #fff; font-size: 1rem; cursor: pointer; }
.hh-quit { order: 9; background: rgba(220,38,38,0.88); font-weight: 700; }
.hh-is-touch .hh-quit { order: -1; }
.hh-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(15,23,42,0.5); overflow-y: auto; }
.hh-card { background: #fff; border-radius: 18px; padding: 1.5rem 1.6rem; max-width: 520px; width: 100%; box-shadow: 0 24px 60px rgba(15,23,42,0.35); text-align: center; max-height: 100%; overflow-y: auto; }
.hh-card-sm { max-width: 380px; }
.hh-card-win { max-width: 480px; padding: 1.1rem 1.3rem; }
.hh-card-win .hh-title { font-size: clamp(1.5rem, 3.4vw, 2rem); margin-bottom: 0.35rem; }
.hh-card-poster { max-width: 760px; padding: 1rem; }
.hh-eyebrow { font-size: 0.7rem; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: #7c3aed; margin-bottom: 0.4rem; }
.hh-title { font-family: 'Syne', sans-serif; font-weight: 800; font-size: clamp(1.7rem, 4vw, 2.4rem); line-height: 1.05; margin-bottom: 0.6rem; }
.hh-where { color: #64748b; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; margin: -0.3rem 0 0.8rem; }
.hh-title-sm { font-family: 'Syne', sans-serif; font-weight: 800; font-size: 1.2rem; margin-bottom: 0.4rem; }
.hh-lead { color: #475569; font-size: 0.92rem; line-height: 1.6; margin-bottom: 0.9rem; }
.hh-keys { list-style: none; display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px 12px; text-align: left; font-size: 0.8rem; color: #334155; margin: 0 auto 1rem; max-width: 420px; }
.hh-keys kbd { display: inline-block; min-width: 1.5em; padding: 1px 5px; margin-right: 3px; border: 1px solid #cbd5e1; border-bottom-width: 2px; border-radius: 5px; background: #f8fafc; font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; text-align: center; }
.hh-prize-live { background: linear-gradient(135deg,rgba(22,163,74,0.12),rgba(8,145,178,0.1)); border: 1px solid rgba(22,163,74,0.35); color: #166534; border-radius: 10px; padding: 0.6rem 0.8rem; font-size: 0.82rem; line-height: 1.5; margin-bottom: 1rem; }
.hh-prize-off { background: #f8fafc; border: 1px solid #e2e8f0; color: #64748b; border-radius: 10px; padding: 0.6rem 0.8rem; font-size: 0.8rem; line-height: 1.5; margin-bottom: 1rem; }
.hh-prize-off a, .hh-safety a { color: #2563eb; font-weight: 700; }
.hh-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.4rem; background: linear-gradient(135deg,#2563eb,#7c3aed); color: #fff; border: none; padding: 0.75rem 1.4rem; border-radius: 11px; font-family: 'Space Grotesk', sans-serif; font-weight: 700; font-size: 0.95rem; cursor: pointer; text-decoration: none; box-shadow: 0 8px 20px rgba(37,99,235,0.3); }
.hh-btn:hover { filter: brightness(1.08); }
.hh-btn-ghost { background: #fff; color: #334155; border: 1px solid #e2e8f0; box-shadow: none; }
.hh-btn-danger { background: #dc2626; box-shadow: 0 8px 20px rgba(220,38,38,0.3); }
.hh-btn-quit { color: #b91c1c; }
.hh-btn-sm { padding: 0.45rem 0.9rem; font-size: 0.82rem; }
.hh-btn-fb { background: #1877f2; box-shadow: 0 6px 16px rgba(24,119,242,0.3); }
.hh-row { display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; }
.hh-best { margin-top: 0.7rem; font-size: 0.8rem; color: #64748b; font-family: 'JetBrains Mono', monospace; }
.hh-best-new { color: #16a34a; font-weight: 700; }
.hh-stats { display: flex; gap: 0.5rem 1rem; justify-content: center; flex-wrap: wrap; font-size: 0.85rem; color: #334155; font-weight: 600; }
.hh-code-box { margin: 0.7rem 0; background: linear-gradient(135deg,#fffbeb,#fef3c7); border: 1px solid #fcd34d; border-radius: 14px; padding: 0.9rem 1rem; }
.hh-code-label { font-size: 0.72rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #92400e; margin-bottom: 0.3rem; }
.hh-code { font-family: 'JetBrains Mono', monospace; font-size: clamp(1.4rem, 5vw, 1.8rem); font-weight: 700; letter-spacing: 0.06em; color: #422006; margin-bottom: 0.45rem; user-select: all; -webkit-user-select: all; word-break: break-all; }
.hh-steps { text-align: left; font-size: 0.78rem; color: #475569; line-height: 1.45; margin: 0.6rem 0 0.2rem 1.1rem; }
.hh-safety { font-size: 0.74rem; color: #78716c; line-height: 1.5; margin-top: 0.5rem; }
.hh-poster-head { justify-content: space-between; align-items: center; margin-bottom: 0.6rem; }
.hh-poster-frame { width: 100%; height: min(58vh, 520px); border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; }
.hh-poster-note { font-size: 0.8rem; color: #475569; margin-top: 0.6rem; text-align: left; line-height: 1.5; }
.hh-touch { position: absolute; inset: 0; touch-action: none; }
.hh-touch-hint { position: absolute; bottom: 20px; left: 12px; max-width: calc(100% - 150px); font-size: 0.72rem; line-height: 1.35; color: rgba(15,23,42,0.8); background: rgba(255,255,255,0.8); padding: 5px 9px; border-radius: 8px; pointer-events: none; }
.hh-stick-base { position: absolute; border-radius: 50%; background: rgba(15,23,42,0.18); border: 2px solid rgba(255,255,255,0.6); pointer-events: none; }
.hh-stick-knob { position: absolute; width: 44px; height: 44px; border-radius: 50%; background: rgba(37,99,235,0.85); border: 2px solid #fff; box-shadow: 0 4px 12px rgba(15,23,42,0.3); pointer-events: none; }
.hh-touch-buttons { position: absolute; right: 12px; bottom: 16px; display: grid; grid-template-columns: repeat(2, 52px); gap: 8px; z-index: 2; }
.hh-touch-buttons .hh-tbtn:last-child:nth-child(odd) { grid-column: span 2; width: 112px; }
.hh-machine-work { position: absolute; right: 14px; bottom: 132px; z-index: 6; display: flex; align-items: center; gap: 8px; padding: 12px 18px; border-radius: 16px; border: 2px solid #fff; background: #f59e0b; color: #1f2937; font: 800 1.05rem system-ui, sans-serif; box-shadow: 0 6px 18px rgba(0,0,0,0.3); cursor: pointer; touch-action: none; }
.hh-mouse { display: grid; gap: 8px; margin: 4px 0 14px; }
.hh-mouse > div { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; justify-content: center; }
.hh-mouse span { font-weight: 700; font-size: 0.85rem; color: #475569; min-width: 86px; text-align: right; }
.hh-mouse button { font: inherit; font-size: 0.85rem; font-weight: 700; padding: 6px 12px; border-radius: 999px; border: 1.5px solid #cbd5e1; background: #fff; color: #334155; cursor: pointer; }
.hh-mouse button.on { background: #2563eb; border-color: #2563eb; color: #fff; }
.hh-machine-work kbd { font-size: 0.75rem; background: rgba(255,255,255,0.7); border-radius: 6px; padding: 1px 6px; }
.hh-tbtn { width: 52px; height: 52px; border-radius: 16px; border: 2px solid rgba(255,255,255,0.7); background: rgba(15,23,42,0.6); font-size: 1.35rem; color: #fff; touch-action: none; }
.hh-tbtn.on { background: rgba(37,99,235,0.85); }
.hh-tbtn-use { grid-column: span 2; width: 112px; background: linear-gradient(135deg,#2563eb,#7c3aed); }
.hh-touch-buttons.with-jump .hh-tbtn-use { grid-column: auto; width: 52px; }
.hh-tbtn-jump { background: linear-gradient(135deg,#16a34a,#0891b2); }
@media (max-width: 640px) {
  .hh-map { width: 120px; height: 120px; }
  .hh-pills { max-width: calc(100% - 150px); }
  .hh-pill { font-size: 0.74rem; padding: 5px 9px; }
  .hh-card { padding: 1.1rem 1rem; }
  .hh-is-touch .hh-lead { font-size: 0.84rem; margin-bottom: 0.7rem; }
  .hh-is-touch .hh-title { font-size: 1.6rem; }
  .hh-keys { grid-template-columns: 1fr 1fr; font-size: 0.74rem; }
  .hh-pick { grid-template-columns: repeat(5, minmax(0, 1fr)); max-width: 360px; gap: 4px; }
  .hh-pick-tile { padding: 4px 0 5px; border-radius: 10px; }
  .hh-pick-name { font-size: 0.68rem; }
  .hh-pick-role { font-size: 0.56rem; }
  .hh-tab { padding: 5px 8px; font-size: 0.7rem; }
  .hh-who-name { display: none; }
  .hh-ny-long { display: none; }
  .hh-ny-short { display: inline; }
  .hh-cr-label { width: 70px; }
  .hh-sw { width: 22px; height: 22px; }
  .hh-held-name { display: none; }
  .hh-talk-menu { grid-template-columns: 1fr; }
}
/* the way back sits above the card on an upright phone, and beside a shorter card on one lying down */
@media (max-width: 760px) { .hh-solo .hh-overlay:has(> .hh-info) { padding-top: calc(58px + var(--st)); } }
@media (max-height: 520px) {
  .hh-info-long { display: none; }
  .hh-info-short { display: inline; }
  .hh-solo .hh-overlay:has(> .hh-info) { padding: 8px calc(100px + var(--sr)) 8px calc(100px + var(--sl)); }
  .hh-solo .hh-card:has(> .hh-pick) { max-width: 720px; padding: 0.7rem 1rem; }
  .hh-solo .hh-card:has(> .hh-pick) > :is(.hh-eyebrow, .hh-where, .hh-lead, .hh-pick-label) { display: none; }
  .hh-solo .hh-card:has(> .hh-pick) > .hh-title { font-size: 1.3rem; margin-bottom: 0.35rem; }
  .hh-solo .hh-card > .hh-pick-perk { min-height: 0; margin-bottom: 0.5rem; }
}
/* the buttons keep to the sides, never out in the middle. With a mouse: one column down the right edge, under the map (a second
   one beside it in a short window). On a touch screen: the small ones down the left edge, the map and the big ones down the right,
   and messages at the top between them. ☰ (hh-menu) puts them all away. Nothing shares a spot at any size. */
.hh-corner { --ic: 36px; top: 192px; bottom: 12px; display: grid; grid-auto-flow: column; grid-template-rows: repeat(auto-fill, var(--ic)); grid-auto-columns: var(--ic); gap: 6px; direction: rtl; pointer-events: none; }
.hh-icon { width: var(--ic); height: var(--ic); padding: 0; pointer-events: auto; }
.hh-menu { order: -2; font-weight: 700; }
.hh-menu.on { background: rgba(37,99,235,0.88); }
.hh-is-touch { --map: 162px; --tb: 52px; --tg: 8px; --side: 58px; }
.hh-is-touch.hh-phone { --map: 120px; }
.hh-is-touch.hh-phone.hh-lying { --map: 104px; }
.hh-is-touch.hh-low { --map: 88px; --tb: 44px; --tg: 5px; }
.hh-is-touch .hh-map:not(.hh-map-big) { width: var(--map); height: var(--map); }
.hh-is-touch .hh-corner { top: 12px; right: auto; left: 12px; direction: ltr; }
.hh-is-touch.hh-phone .hh-corner { --ic: 34px; gap: 4px; }
.hh-is-touch.hh-low .hh-corner { --ic: 32px; gap: 3px; bottom: 6px; top: 6px; }
.hh-is-touch .hh-pills { left: var(--side); max-width: calc(100% - var(--side) - var(--map) - 20px); }
.hh-is-touch.hh-phone .hh-explore-pill, .hh-is-touch.hh-phone .hh-who-name, .hh-is-touch.hh-phone .hh-ny-long { display: none; }
.hh-is-touch.hh-phone .hh-ny-short { display: inline; }
.hh-is-touch.hh-phone .hh-pills { gap: 4px; }
.hh-is-touch.hh-phone .hh-pill { font-size: 0.72rem; padding: 4px 8px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.hh-is-touch .hh-touch-buttons { bottom: 12px; grid-template-columns: repeat(2, var(--tb)); gap: var(--tg); }
.hh-is-touch .hh-tbtn, .hh-is-touch .hh-touch-buttons.with-jump .hh-tbtn-use { width: var(--tb); height: var(--tb); }
.hh-is-touch .hh-touch-buttons .hh-tbtn:last-child:nth-child(odd), .hh-is-touch .hh-touch-buttons.with-work .hh-tbtn:last-child, .hh-is-touch .hh-touch-buttons:not(.with-jump) .hh-tbtn-use { grid-column: span 2; width: 100%; }
.hh-is-touch .hh-machine-work { position: static; grid-column: span 2; justify-content: center; width: 100%; height: var(--tb); padding: 0; font-size: 1rem; }
.hh-is-touch :is(.hh-prompt, .hh-toast, .hh-work) { left: var(--side); right: auto; bottom: auto; transform: none; animation: none; box-sizing: border-box; max-width: min(420px, calc(100% - var(--side) - 136px)); }
.hh-is-touch .hh-prompt { top: calc(max(var(--pills, 90px), 40px) + 8px); white-space: normal; font-size: 0.8rem; line-height: 1.35; }
.hh-is-touch :is(.hh-toast, .hh-work) { top: calc(max(var(--pills, 90px), 40px) + 70px); font-size: 0.82rem; }
.hh-is-touch .hh-work { min-width: 0; width: 230px; }
.hh-is-touch .hh-feed { left: var(--side); max-width: 380px; width: calc(100% - var(--side) - 136px); }
.hh-is-touch .hh-touch-hint { left: var(--side); max-width: calc(100% - var(--side) - 136px); }
/* the compass and the words of the salah: a narrow panel at the left, so the figure praying in the middle is always in full view;
   upright, where there's no room beside it, along the bottom under the figure */
.hh-qibla { position: absolute; left: 14px; top: 62px; box-sizing: border-box; width: min(300px, calc(50% - 150px)); flex-direction: column; align-items: flex-start !important; gap: 8px; padding: 10px 14px; font: 600 13px/1.4 system-ui, sans-serif; }
.hh-is-touch .hh-qibla { left: calc(var(--side) + var(--sl, 0px)); padding: 8px 10px; gap: 6px; font-size: 12px; line-height: 1.3; }
.hh-is-touch.hh-lying .hh-qibla { top: calc(max(var(--pills, 90px), 40px) + var(--st, 0px) + 50px); width: min(250px, calc(50% - var(--side) - var(--sl, 0px) - 72px)); }
.hh-is-touch.hh-low .hh-qibla { font-size: 11px; line-height: 1.25; padding: 6px 8px; }
.hh-is-touch.hh-upright .hh-qibla { flex-direction: row; align-items: center !important; top: calc(max(var(--pills, 90px), 40px) + var(--st, 0px) + 58px); width: calc(100% - var(--side) - 12px); }
/* while it shows, a message goes below it, not behind it */
.hh-is-touch:has(.hh-qibla:not([style*="display: none"])) .hh-toast { top: auto; bottom: calc(62px + var(--sb, 0px)); max-width: calc(50% - var(--side)); }
.hh-is-touch.hh-lying:has(.hh-qibla:not([style*="display: none"])) .hh-toast { max-width: min(250px, calc(50% - var(--side) - var(--sl, 0px) - 72px)); }
/* upright, the big buttons would be over your head as you prostrate: only ✋ and ⏸ stay, side by side at the bottom */
.hh-is-touch.hh-upright:has(.hh-qibla:not([style*="display: none"])) .hh-tbtn:not(.hh-tbtn-use, :last-child) { display: none; }
.hh-is-touch.hh-upright:has(.hh-qibla:not([style*="display: none"])) .hh-touch-buttons .hh-tbtn { grid-column: auto !important; width: var(--tb) !important; }
/* ☰ pressed: only itself, the hand, the jump and a machine's own button are left */
.hh-bare .hh-icon:not(.hh-menu), .hh-bare .hh-pills, .hh-bare .hh-map:not(.hh-map-big), .hh-bare .hh-touch-hint, .hh-bare .hh-tbtn:not(.hh-tbtn-use, .hh-tbtn-jump) { display: none; }
.hh-bare:not(.hh-is-touch) .hh-corner { top: 12px; }
@media (prefers-reduced-motion: reduce) { .hh-toast { animation: none; } .hh-map { transition: none; } .hh-perk-sense-3 { animation: none; } }
`;

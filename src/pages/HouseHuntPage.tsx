import { Gamepad2, Play, Trophy, ShieldCheck, Map as MapIcon, Database, BookOpen } from 'lucide-react';
import { pageLink } from '../links';
import { useScrollFade } from '../hooks/useScrollFade';
import { CONTEST, prizeState, claimSteps } from '../game/house/contest';

const BASE = import.meta.env.BASE_URL;

/** A key on the keyboard, drawn like one. */
function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd style={{ display: 'inline-block', minWidth: '1.5em', padding: '0 0.4em', margin: '0 0.1em', border: '1px solid #cbd5e1', borderBottomWidth: 2, borderRadius: 6, background: '#f8fafc', color: '#0f172a', fontSize: '0.78rem', fontWeight: 700, lineHeight: 1.6, textAlign: 'center', fontFamily: 'inherit' }}>{children}</kbd>;
}

export default function HouseHuntPage({ onNav }: { onNav: (p: string) => void }) {
  const heroRef = useScrollFade();
  const prize = prizeState();
  // The tab title for this page is set by App.tsx from src/data/routes.ts.
  const card: React.CSSProperties = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '1.3rem 1.4rem' };
  const h3: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#0f172a', fontSize: '1rem', marginBottom: '0.6rem' };
  const p: React.CSSProperties = { color: '#475569', fontSize: '0.88rem', lineHeight: 1.7 };
  const sub: React.CSSProperties = { fontWeight: 700, color: '#0f172a', fontSize: '0.9rem', marginBottom: '0.4rem' };
  const list: React.CSSProperties = { ...p, paddingLeft: '1.1rem', display: 'grid', gap: '0.35rem' };

  return (
    <section style={{ padding: '120px 1.5rem 110px', position: 'relative', overflow: 'hidden' }}>
      <div className="orb" style={{ width: 420, height: 420, background: 'rgba(245,158,11,0.10)', top: '-8%', right: '-6%' }} />
      <div ref={heroRef} className="fade-in" style={{ maxWidth: 820, margin: '0 auto 2rem', textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#d97706', marginBottom: '0.75rem' }}>
          <Gamepad2 size={14} /> Interactive 3D Experience
        </div>
        <h1 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(2rem,5vw,3.2rem)', color: '#0f172a', lineHeight: 1.1, marginBottom: '1rem' }}>
          LvTS Noqu<span className="grad-text">blox</span>
        </h1>
        <p style={{ color: '#475569', fontSize: '1rem', fontWeight: 600, lineHeight: 1.75, marginBottom: '0.9rem' }}>
          <em>Noqu</em> means “my” in iTaukei, so Noqublox is <em>my blox</em>: play in Raiwai, by USP and around the blocks.
        </p>
        <p style={{ color: '#64748b', fontSize: '1rem', lineHeight: 1.75, marginBottom: '0.9rem' }}>
          Take a first-person 3D walk-through of a Suva family home! Explore the house, discover the different rooms, find hidden technology parts and interact with the home environment.
        </p>
        <p style={{ color: '#64748b', fontSize: '1rem', lineHeight: 1.75, marginBottom: '1.1rem' }}>
          Step inside, explore the family’s home, uncover its technology secrets and connect with the family along the way. Every corner has something to discover!
        </p>
        <p style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: 'clamp(1rem,2.4vw,1.2rem)', color: '#0f172a', lineHeight: 1.4 }}>
          Explore. Discover. Connect. <span className="grad-text">Experience Suva family life.</span>
        </p>
      </div>

      <div style={{ maxWidth: 820, margin: '0 auto 2rem', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: '1.3rem 1.4rem' }}>
        <h2 style={{ fontFamily: "'Syne',sans-serif", fontWeight: 800, fontSize: '1.25rem', color: '#0f172a', marginBottom: '0.7rem' }}>
          What is Noqu<span className="grad-text">blox</span>?
        </h2>
        <ul style={{ color: '#475569', fontSize: '0.92rem', lineHeight: 1.7, paddingLeft: '1.2rem', display: 'grid', gap: '0.45rem' }}>
          <li><strong style={{ color: '#0f172a' }}>A virtual universe of Fiji, made by LvTS.</strong> Visit places here in Fiji, built in 3D. Right now that’s Raiwai, by USP and around the blocks: the family home, McFarlane Road and its shops, Garden City, Damodar City, the temple, the masjid and the USP campus.</li>
          <li><strong style={{ color: '#0f172a' }}>Explore together.</strong> Everyone exploring at the same time is in one shared world, up to 40 players: you see each other walking around and can chat (press T on a computer, or 💬 on a phone). Chat is filtered for rude words and personal details, and anyone can be reported to LvTS. The hunt for the Golden Chip stays a game you play on your own.</li>
          <li><strong style={{ color: '#0f172a' }}>Make your own character.</strong> Once LvTS approves it, it stays in the world for everyone who explores, with your name over your head.</li>
          <li><strong style={{ color: '#0f172a' }}>Plays in your web browser.</strong> Nothing to install, on a computer or a phone.</li>
          <li><strong style={{ color: '#0f172a' }}>Where it’s heading:</strong> a place to program, share and play your own 3D games with other players, and visit more of Fiji. Making your own games isn’t built yet.</li>
        </ul>
      </div>

      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <a {...pageLink('house-play', onNav)} className="nq-play" aria-label="Play Noqublox full screen">
          <img src={`${BASE}noqublox-play.webp`} width={1280} height={720} alt="" />
          <span className="nq-play-btn"><Play size={22} fill="currentColor" aria-hidden /> Play Noqublox</span>
          <span className="nq-play-note">Opens on its own page and fills your screen. Free, nothing to install.</span>
        </a>
      </div>

      <div style={{ maxWidth: 1100, margin: '2.5rem auto 0', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(280px,100%),1fr))', gap: '1rem' }}>
        <div style={{ ...card, gridColumn: '1 / -1' }}>
          <div style={h3}><MapIcon size={18} color="#2563eb" /> How to play</div>
          <p style={{ ...p, marginBottom: '0.8rem' }}>
            Make your own character on the <b>You</b> tab, or pick who you play as: anyone at home (Grandpa Hussein, Josese the developer, Mum Ronlyn, Zane, Mahala or baby Aisha), one of the aunties and uncles, or one of the cousins. Each one moves differently and has a perk. Choose <b>Start the hunt</b> for the timed Golden Chip hunt, or <b>Explore the neighbourhood</b>: you arrive at the front gate like a visitor, with the family inside the house watching TV and round the dining table, and the neighbours' characters on the veranda.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))', gap: '1rem 1.6rem' }}>
            <div>
              <div style={sub}>💻 On a laptop or computer (Windows, Mac or Linux)</div>
              <ul style={list}>
                <li><b>Look around:</b> hold the left or right mouse button in the game and drag (on a touchpad, press and drag). The mouse stays free, so you can click the buttons on the screen any time.</li>
                <li><b>Prefer the mouse locked</b> to the game, like a shooter game? Click <b>🖱</b>. <Kbd>Esc</Kbd> frees it again; click the game to lock it back.</li>
                <li><Kbd>W</Kbd><Kbd>A</Kbd><Kbd>S</Kbd><Kbd>D</Kbd> to walk, or <Kbd>↑</Kbd><Kbd>↓</Kbd> to walk and <Kbd>←</Kbd><Kbd>→</Kbd> to turn smoothly as you go, <Kbd>Shift</Kbd> to run, <Kbd>Space</Kbd> to jump, <Kbd>Z</Kbd> to sit down or get up.</li>
                <li><Kbd>E</Kbd> (or <Kbd>Enter</Kbd>) to open doors, gates, windows, cupboards and the fridge, flick a light switch, change the TV channel, cook, talk to the family (then <Kbd>1</Kbd>–<Kbd>7</Kbd> to pick), do a chore, get in or out of a car, answer a riddle, build on a plot, or work the tower crane.</li>
                <li><Kbd>Q</Kbd> to dig, scoop, tip or hook at the building site. <Kbd>M</Kbd> big map, <Kbd>V</Kbd> first or third person, <Kbd>C</Kbd> chores, <Kbd>T</Kbd> chat, <Kbd>R</Kbd> next radio station.</li>
                <li><Kbd>Esc</Kbd> pauses: that's also where you pick <b>free or locked mouse</b> and the <b>look speed</b> (slow, normal, fast). <Kbd>X</Kbd> quits.</li>
              </ul>
            </div>
            <div>
              <div style={sub}>📱 On a phone or tablet</div>
              <ul style={list}>
                <li>Drag the <b>left side</b> to walk: push it sideways to turn as you go. Drag the <b>right side</b> to look around.</li>
                <li><b>✋</b> to open things, talk (then tap a question), do a chore, drive or build. <b>⬆️</b> jump, <b>🏃</b> run, <b>🪑</b> sit, <b>🗺️</b> map, <b>⏸</b> pause.</li>
                <li>At the building site a big button shows what to do: <b>⛏️ Dig</b>, <b>🪣 Scoop</b>, <b>⬆️ Tip</b> or <b>🪝 Hook</b>.</li>
                <li><b>🔄</b> switches between landscape and portrait.</li>
              </ul>
              <div style={{ ...sub, marginTop: '0.9rem' }}>🔘 The buttons on the screen</div>
              <ul style={list}>
                <li><b>☰</b> hides all the buttons for a clear view, and brings them back (<Kbd>H</Kbd> on a computer).</li>
                <li><b>✕</b> quit · <b>💬</b> chat with other players · <b>📻</b> radio: Fiji stations live, or our own tunes, while you walk, drive or build (live radio uses data) · <b>🆘</b> get me out, if you're stuck in a building (your car comes too)</li>
                <li><b>📋</b> chores and rewards · <b>🎥</b>/<b>👁</b> third or first person · <b>🖱</b> mouse look on or off (computers) · <b>🔊</b> sound · <b>⏸</b> pause, where <b>Picture</b> is set: Auto keeps the game smooth, or pick High, Medium or Low · <b>⛶</b> full screen</li>
                <li>The top bar shows who you're playing as, the parts found 🔧 (hunt) or your stars ⭐ (exploring), the areas you've explored 🧭, today's riddles ❓, the Noqu Tower floors 🏗️, the days to Election Day 🗳️ and how many players are here 🌐.</li>
              </ul>
            </div>
            <div>
              <div style={sub}>🌴 Things to do when you explore</div>
              <ul style={list}>
                <li><b>Pets:</b> Loma the bird waits on her perch by the driveway, and Bingo, Snowy and Kitty live behind the house. Talk to them, tell them “follow me” and explore together. Spend time with them and they become your friends, and friends with each other. What you type to a pet stays on your device.</li>
                <li><b>Riddle Hunt:</b> six purple “?” posts along McFarlane Road with new riddles every day. Each post gives one star a day.</li>
                <li><b>Build plots:</b> six behind the house and 24 out in Suva. Type what to build, or send a photo of a house or shop. LvTS checks every build before others see it.</li>
                <li><b>The Noqublox Vote:</b> it's election season in Fiji. Walk into the polling place just past the front gate, press <Kbd>E</Kbd> and fill in two ballots about what LvTS builds next. One vote each, in secret, until 6 pm on Wednesday 3 February 2027. It's a game vote: for the real General Election and National Referendum, go to the Fijian Elections Office, <a href="https://www.feo.org.fj" target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', fontWeight: 700 }}>feo.org.fj</a>.</li>
                <li><b>Raiwai and Suva are one:</b> walk or drive out of Raiwai on any side, over the grass or by the road, and swim across the lagoon at Raiwai Beach. The real streets carry on all round.</li>
                <li><b>Noqu Tower:</b> the building site just past the end of McFarlane Road. Fill the dump truck with the excavator or the backhoe loader, tip it at the tower, then lift the pallets up with the tower crane. Everyone builds the same tower, up to 50 floors.</li>
                <li><b>Places of worship:</b> in the Methodist Church, press <Kbd>E</Kbd> by a pew to sit and pray with your head bowed. In the Raiwai Jame Masjid, stand on a row of the red carpet (the rows face the real Qibla, so they cross the hall at an angle) and press <Kbd>E</Kbd> to line up for salah: turn with <Kbd>A</Kbd> <Kbd>D</Kbd> (or the stick) until the compass points to the Kaaba in Makkah (281.9°, west-north-west), and your character prays two rakʿahs, like Fajr. Muslims pray five times a day. In the Howell Road Hindu Temple, Brahma, the creator, sits on his lotus in the shrine. While you pray, the camera stands back so you can see your character.</li>
                <li><b>Home life:</b> switch the lights on and off, light the candles, open the fridge, the pantry, the cupboards and the wardrobe, change the TV channel, turn the fan off, open the laptop and boil the kettle. Cook chicken curry, butter chicken, lamb curry or bean curry on the stove (a star for each dish the first time), then eat it at the dining table. At the wardrobe in the main bedroom, change what your family character wears: friends exploring see it too.</li>
                <li><b>Noqu Burger:</b> order a burger, chips, a cold drink or an ice cream at the counter and eat it at the table.</li>
                <li><b>Day and night:</b> 15 minutes of day, then 5 minutes of night. Sleep in a bed at home to skip the night.</li>
                <li><b>Drive</b> the brick cars, the LvTS pickup and the Nasese bus, do chores for stars, talk to the family, and chat with other players.</li>
              </ul>
            </div>
          </div>
          <p style={{ ...p, marginTop: '0.8rem' }}>
            The minimap only shows what you have actually seen, and leaves a trail of where you have been. Ask the family about the Golden Chip: they have seen where it is. Turning too fast or too slow? Press <Kbd>Esc</Kbd> and change the look speed.
          </p>
        </div>
        <div style={card}>
          <div style={h3}><Trophy size={18} color="#d97706" /> Prize rounds</div>
          <ol style={{ ...p, paddingLeft: '1.1rem' }}>
            <li>Find the Golden Chip and get out through the front gate at the bottom of the driveway. The win screen shows the secret code for the current round.</li>
            {claimSteps().map((s) => <li key={s}>{s}</li>)}
            <li>One prize per person per round. The code changes every round.</li>
          </ol>
          {!prize.live && <p style={{ ...p, marginTop: '0.5rem', color: '#64748b' }}>No round is running right now{prize.next ? ` — the next starts ${prize.next}` : ''}. Follow <a href={CONTEST.facebookUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', fontWeight: 700 }}>{CONTEST.handle}</a> to hear first.</p>}
        </div>
        <div style={card}>
          <div style={h3}><ShieldCheck size={18} color="#16a34a" /> Stay safe</div>
          <p style={p}>
            We only contact winners from the official {CONTEST.pageName} Facebook page. We will never ask for your M-PAiSA PIN, a password, or a payment to release a prize. If someone in the comments offers to “help you claim”, it isn’t us.
          </p>
        </div>
        <div style={card}>
          <div style={h3}><BookOpen size={18} color="#6d4aff" /> For little ones: Noqu Vuli</div>
          <p style={p}>
            Younger brothers and sisters can play and learn ABC, numbers, animals, shapes and colours in English
            and iTaukei. <a {...pageLink('kids', onNav)} style={{ color: '#6d4aff', fontWeight: 700 }}>Open Noqu Vuli →</a>
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: '1rem auto 0', ...card }}>
        <div style={h3}><Database size={18} color="#7c3aed" /> Bonus: the poster on the dining-room wall</div>
        <p style={{ ...p, marginBottom: '0.8rem' }}>
          Walk up to the poster in the house to read it in the game, or try it here. It shows how a database index finds a row in a few reads where a full scan has to open every page.
        </p>
        <iframe src={`${BASE}house-hunt/db-index.html`} title="Isometric figure: how a database index works" loading="lazy" style={{ width: '100%', height: 560, border: '1px solid #e2e8f0', borderRadius: 12 }} />
      </div>
    </section>
  );
}

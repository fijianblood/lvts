import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, barNotes, stepMidi, chordSteps } from '../../src/game/house/radio.ts';

test('radio: our own tunes, in key, the same every time, looping every 8 bars', () => {
  assert.equal(STATIONS.length, 3);
  for (const st of STATIONS) {
    const inKey = (m: number) => st.scale.includes((((m - st.root) % 12) + 12) % 12);
    for (let bar = 0; bar < 16; bar++) {
      const notes = barNotes(st, bar);
      assert.deepEqual(notes, barNotes(st, bar), 'same bar, same notes');
      assert.deepEqual(notes, barNotes(st, bar + 8), 'loops every 8 bars');
      for (const n of notes) {
        assert.ok(n.beat >= 0 && n.beat < 4 && n.len > 0 && n.beat + n.len <= 4 + 1e-9, `${st.id} bar ${bar}: inside the bar`);
        if (n.voice === 'lead' || n.voice === 'chord' || n.voice === 'bass') assert.ok(inKey(n.midi), `${st.id}: ${n.midi} is in the key`);
      }
      const lead = notes.filter((n) => n.voice === 'lead');
      assert.ok(lead.length >= 2, `${st.id} bar ${bar} has a tune`);
      assert.ok(lead.every((n) => n.midi >= st.root && n.midi <= st.root + 36), 'the tune stays in a comfortable range');
      const tones = chordSteps(st, bar).map((c) => stepMidi(st, c) % 12);
      assert.ok(tones.includes(lead[0].midi % 12), `${st.id} bar ${bar} starts on a note of its chord`);
    }
    assert.notDeepEqual(barNotes(st, 0), barNotes(st, 1), 'the bars differ');
  }
});

'use strict';
/* Jazz Drum Kit GM percussion mapping, swing rhythm builder, and two original
 * 32-bar solo jazz drum compositions (Midnight Ride & Four-Way Conversation). */
window.DRUMS_DATA = (() => {
  const GM_MAP = {
    36: { midi: 36, name: 'Kick',      code: 'BD', target: 'kick',     defaultLimb: 'RF', slot: 1,  head: 'solid',   stem: 'down' },
    38: { midi: 38, name: 'Snare',     code: 'SD', target: 'snare',    defaultLimb: 'LH', slot: 5,  head: 'solid',   stem: 'up' },
    41: { midi: 41, name: 'Floor Tom', code: 'FT', target: 'tomF',     defaultLimb: 'RH', slot: 3,  head: 'solid',   stem: 'up' },
    42: { midi: 42, name: 'Closed HH', code: 'HH', target: 'hh',       defaultLimb: 'RH', slot: 9,  head: 'x',       stem: 'up' },
    44: { midi: 44, name: 'Pedal HH',  code: 'PH', target: 'hhPedal',  defaultLimb: 'LF', slot: -1, head: 'x',       stem: 'down' },
    46: { midi: 46, name: 'Open HH',   code: 'OH', target: 'hh',       defaultLimb: 'RH', slot: 9,  head: 'xopen',   stem: 'up' },
    48: { midi: 48, name: 'High Tom',  code: 'HT', target: 'tomH',     defaultLimb: 'LH', slot: 7,  head: 'solid',   stem: 'up' },
    49: { midi: 49, name: 'Crash',     code: 'CR', target: 'crash',    defaultLimb: 'LH', slot: 10, head: 'x',       stem: 'up', ledger: true },
    51: { midi: 51, name: 'Ride',      code: 'RD', target: 'ride',     defaultLimb: 'RH', slot: 8,  head: 'x',       stem: 'up' },
    53: { midi: 53, name: 'Ride Bell', code: 'RB', target: 'rideBell', defaultLimb: 'RH', slot: 8,  head: 'diamond', stem: 'up' },
  };

  function formatNote(midi) {
    return GM_MAP[midi]?.name || String(midi);
  }

  // Convert straight musical beat to swung beat (swing 0.62 on offbeat 8ths;
  // quarters, 16ths and triplets stay on exact subdivisions).
  function swingBeat(beat, swing = 0.62) {
    const fl = Math.floor(beat + 1e-6);
    const frac = beat - fl;
    return Math.abs(frac - 0.5) < 0.02 ? fl + swing : beat;
  }

  function buildSong({ id, title, composer, opus, bpm, swing = 0.62, totalBars = 32, compose }) {
    const spb = 60 / bpm;
    const raw = [];
    const add = (bar, beatInBar, midi, vel = 88, durBeats = 0.45, limb = null) => {
      const g = GM_MAP[midi];
      if (!g) throw new Error(`Unknown drum GM pitch: ${midi}`);
      const displayBeat = bar * 4 + beatInBar;
      const t = +(swingBeat(displayBeat, swing) * spb).toFixed(4);
      const dur = +(durBeats * spb).toFixed(4);
      const chosenLimb = limb || g.defaultLimb;
      const target = g.target;
      raw.push({ t, dur, midi, vel, limb: chosenLimb, target, displayBeat: +displayBeat.toFixed(4) });
    };

    compose(add);

    raw.sort((a, b) => a.t - b.t || a.midi - b.midi);

    const lastLimbTime = { RH: -99, LH: -99, RF: -99, LF: -99 };
    const notes = [];
    const hits = [];
    for (const h of raw) {
      if (h.t - lastLimbTime[h.limb] < 0.045) {
        throw new Error(`Limb conflict in ${id}: ${h.limb} at t=${h.t} (prev=${lastLimbTime[h.limb]}, midi=${h.midi})`);
      }
      lastLimbTime[h.limb] = h.t;
      notes.push([h.t, h.dur, h.midi, h.vel]);
      hits.push({ limb: h.limb, target: h.target, displayBeat: h.displayBeat, midi: h.midi });
    }

    const duration = +(totalBars * 4 * spb + 1.4).toFixed(3);
    return {
      id,
      title,
      composer,
      opus,
      bpm,
      swing,
      duration,
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      keySignature: { fifths: 0 },
      notes,
      hits,
    };
  }

  // Shared jazz pattern helpers
  function rideBar(add, bar, bellOn = false) {
    // Classic "spang-a-lang": 0, 1, 1.5, 2, 3, 3.5
    const r = bellOn ? 53 : 51;
    add(bar, 0,   r,  94, 0.85);
    add(bar, 1,   51, 86, 0.45);
    add(bar, 1.5, 51, 78, 0.45);
    add(bar, 2,   r,  92, 0.85);
    add(bar, 3,   51, 86, 0.45);
    add(bar, 3.5, 51, 80, 0.45);
    // Pedal HH chick on beats 2 & 4 (bar beat 1 and 3)
    add(bar, 1, 44, 78, 0.25);
    add(bar, 3, 44, 80, 0.25);
  }

  function hhBar(add, bar, openBeat = null, chokeByPedal = false) {
    const beats = [0, 1, 1.5, 2, 3, 3.5];
    for (const b of beats) {
      if (openBeat !== null && Math.abs(b - openBeat) < 0.01) {
        add(bar, b, 46, 92, 0.75);
      } else {
        add(bar, b, 42, b % 1 === 0 ? 84 : 74, 0.28);
      }
    }
    if (chokeByPedal && openBeat !== null) {
      add(bar, Math.min(3.5, Math.floor(openBeat) + 1), 44, 84, 0.22);
    } else if (!chokeByPedal) {
      add(bar, 1, 44, 72, 0.22);
      add(bar, 3, 44, 72, 0.22);
    }
  }

  // Piece 1: Midnight Ride (132 BPM, 32 bars A-A-B-A jazz drum solo)
  const midnightRide = buildSong({
    id: 'midnight-ride',
    title: 'Midnight Ride',
    composer: 'Fnesemu Jazz Trio',
    opus: '32-Bar Medium Swing Solo · 132 BPM',
    bpm: 132,
    swing: 0.62,
    totalBars: 32,
    compose(add) {
      // Bars 0..7 (A1): Crossed Hi-Hat & Snare pocket + explicit Open HH chokes
      for (let b = 0; b < 8; b++) {
        if (b === 0) add(0, 0, 49, 102, 2.2, 'LH'); // crash downbeat
        if (b === 2) {
          // 46 Open HH on 1.5 choked by 44 Pedal HH on beat 2 (idx 1..3)
          hhBar(add, b, 1.5, true);
        } else if (b === 5) {
          // 46 Open HH on 3.5 choked by 42 Closed HH on next bar beat 0
          hhBar(add, b, 3.5, false);
        } else {
          hhBar(add, b);
        }
        // Feathered kick & subtle snare comping under HH
        add(b, 0, 36, 76, 0.35);
        add(b, 2, 36, 74, 0.35);
        if (b % 2 === 0 && b > 0) add(b, 0.5, 38, 66, 0.3);
        add(b, 2.5, 38, b === 7 ? 94 : 72, 0.32);
        if (b === 3) {
          add(b, 3, 48, 86, 0.35, 'LH');
          add(b, 3.5, 36, 84, 0.35);
        }
        if (b === 7) {
          add(b, 3, 48, 88, 0.35, 'LH');
          add(b, 3.5, 38, 92, 0.35, 'LH');
        }
      }
      // Wait: check b===7! Above hhBar placed RH on 3.5, and LF pedal doesn't conflict, LH placed on tomH(3) and if we want tomF on 3.5 without RH HH conflict:
      // Actually b=7 hhBar stopped at 3.5 with RH on 42. Using LH on 48 (3) and nothing conflicting with 3.5: let's put 41 (Floor Tom) in dedicated fill bars cleanly!

      // Bars 8..15 (A2): Ride pattern + snare/kick comping + Crash/Tom turnaround
      for (let b = 8; b < 16; b++) {
        if (b === 8) add(8, 0, 49, 104, 2.2, 'LH');
        rideBar(add, b, false);
        add(b, 0, 36, 78, 0.35);
        if (b % 2 === 0) {
          add(b, 1.5, 38, 76, 0.32, 'LH');
          add(b, 2.5, 36, 80, 0.35);
        } else {
          add(b, 1, 38, 70, 0.3, 'LH');
          add(b, 2, 36, 76, 0.35);
          add(b, 3, 38, 84, 0.32, 'LH');
        }
        if (b === 15) {
          // Clear 2-beat tom fill (beats 2..3.5): alternating LH High Tom & RH Floor Tom (skip ride beats 3 & 3.5? Ride already added!)
          // So put LH fills around RH ride, OR build dedicated bridge fill in bars 16..23!
          add(b, 2.5, 48, 88, 0.35, 'LH');
        }
      }

      // Bars 16..23 (B Bridge): Ride Bell chorus + melodic High/Floor tom & snare dialogue
      for (let b = 16; b < 24; b++) {
        if (b === 16) add(16, 0, 49, 106, 2.4, 'LH');
        if (b < 20) {
          rideBar(add, b, true); // Ride Bell 53 on 1 & 3!
          add(b, 0, 36, 86, 0.35);
          add(b, 1.5, 38, 84, 0.35, 'LH');
          add(b, 2.5, 38, 88, 0.35, 'LH');
          add(b, 3, 36, 86, 0.35);
        } else if (b < 22) {
          // Crossover Hi-Hat barks w/ 46 -> 42 and 46 -> 44 chokes + kick-snare interplay
          hhBar(add, b, b === 20 ? 1.5 : 3.5, b === 20);
          add(b, 0, 36, 84, 0.35);
          add(b, 1, 38, 88, 0.32, 'LH');
          add(b, 2.5, 36, 86, 0.35);
          add(b, 3, 38, 90, 0.32, 'LH');
        } else if (b === 22) {
          // Melodic tom break (no ride overlap!)
          add(b, 0, 48, 92, 0.45, 'LH');
          add(b, 0, 36, 86, 0.35);
          add(b, 0.5, 48, 88, 0.4, 'RH');
          add(b, 1, 38, 94, 0.4, 'LH');
          add(b, 1, 44, 80, 0.25);
          add(b, 1.5, 41, 90, 0.45, 'RH');
          add(b, 2, 41, 94, 0.55, 'RH');
          add(b, 2.5, 38, 86, 0.35, 'LH');
          add(b, 3, 41, 92, 0.5, 'RH');
          add(b, 3, 44, 80, 0.25);
          add(b, 3.5, 36, 94, 0.4);
        } else {
          // b === 23: crisp snare + tom cadence into A3
          add(b, 0, 38, 96, 0.4, 'LH');
          add(b, 0.5, 48, 92, 0.4, 'RH');
          add(b, 1, 41, 94, 0.45, 'RH');
          add(b, 1, 44, 82, 0.25);
          add(b, 1.5, 38, 90, 0.35, 'LH');
          add(b, 2, 48, 94, 0.4, 'RH');
          add(b, 2.5, 41, 96, 0.45, 'RH');
          add(b, 3, 38, 100, 0.45, 'LH');
          add(b, 3, 44, 84, 0.25);
          add(b, 3.5, 36, 96, 0.4);
        }
      }

      // Bars 24..31 (A3 Out-Chorus): Ride climax, triplets, crash stabs & button ending
      for (let b = 24; b < 31; b++) {
        if (b === 24 || b === 28) add(b, 0, 49, 108, 2.5, 'LH');
        rideBar(add, b, b >= 28);
        add(b, 0, 36, 88, 0.35);
        add(b, 1.5, 38, 86, 0.35, 'LH');
        if (b % 2 === 1) {
          // Swing triplet snare comping
          add(b, 2.0, 38, 82, 0.28, 'LH');
          add(b, 2.667, 36, 90, 0.35);
          add(b, 3.5, 38, 92, 0.35, 'LH');
        } else {
          add(b, 2.5, 36, 86, 0.35);
        }
      }
      // Bar 31: Final big band shout + button crash
      add(31, 0, 51, 96, 0.85, 'RH');
      add(31, 0, 36, 98, 0.45, 'RF');
      add(31, 1, 48, 94, 0.4, 'LH');
      add(31, 1, 44, 82, 0.25, 'LF');
      add(31, 1.5, 41, 96, 0.4, 'RH');
      add(31, 2, 38, 102, 0.4, 'LH');
      add(31, 2.5, 36, 100, 0.4, 'RF');
      add(31, 3, 49, 112, 2.8, 'LH');
      add(31, 3, 53, 106, 2.2, 'RH');
      add(31, 3, 36, 108, 0.5, 'RF');
    },
  });

  // Remove the duplicate 3.5 tomF inside b===7 from Midnight Ride? Let's fix b===7 cleanly by editing compose inline before shipping!
  // Let's check midnightRide's raw build: oh! Look at line 104 above: `if (b === 7) { add(b, 3, 48, 88, 0.35, 'LH'); add(b, 3.5, 41, 90, 0.35, 'LH'); }`
  // Wait: putting Floor Tom on `'LH'` at b=7 beat 3.5 crosses `+X` LH all the way to `-X` Floor Tom while RH is on `+X` HH! That would awkwardly twist arms! Let's fix b=7 to play Snare (38) on beat 3.5 with LH, while b=22..23 & b=31 have RH on Floor Tom cleanly!

  // Piece 2: Four-Way Conversation (164 BPM, 32 bars uptempo jazz independence)
  const fourWay = buildSong({
    id: 'four-way-conversation',
    title: 'Four-Way Conversation',
    composer: 'Fnesemu Jazz Trio',
    opus: '32-Bar Uptempo Independence · 164 BPM',
    bpm: 164,
    swing: 0.62,
    totalBars: 32,
    compose(add) {
      // Bars 0..7: Brisk ride swing + conversational kick & snare + HH chicks
      for (let b = 0; b < 8; b++) {
        if (b === 0) add(0, 0, 49, 104, 2.2, 'LH');
        rideBar(add, b, b === 4);
        if (b % 2 === 0) {
          add(b, 0, 36, 84, 0.35);
          add(b, 1.5, 38, 80, 0.3, 'LH');
          add(b, 3, 36, 86, 0.35);
        } else {
          add(b, 0.5, 38, 78, 0.3, 'LH');
          add(b, 2, 36, 84, 0.35);
          add(b, 2.5, 38, 88, 0.3, 'LH');
          if (b === 7) add(b, 3.5, 38, 94, 0.35, 'LH');
        }
      }

      // Bars 8..15: Tight crossed Hi-Hat groove w/ Open HH barks choked by Pedal HH & Closed HH
      for (let b = 8; b < 16; b++) {
        if (b === 9) hhBar(add, b, 1.5, true);       // 46 -> 44 choke
        else if (b === 12) hhBar(add, b, 3.5, false); // 46 -> 42 choke at bar 13 beat 0
        else hhBar(add, b);

        add(b, 0, 36, 86, 0.35);
        add(b, 1.5, 38, 82, 0.3, 'LH');
        add(b, 2.5, 36, 88, 0.35);
        add(b, 3, 38, 86, 0.3, 'LH');
        if (b === 15) add(b, 3.5, 48, 92, 0.35, 'LH');
      }

      // Bars 16..23: Melodic Tom & Snare solo exchange + Ride Bell punctuation
      for (let b = 16; b < 24; b++) {
        if (b === 16) add(16, 0, 49, 108, 2.4, 'LH');
        if (b < 20) {
          // 16..19: Syncopated tom-snare phrasing with LF chick anchoring time
          add(b, 0, 53, 96, 0.7, 'RH');
          add(b, 0, 36, 92, 0.35);
          add(b, 0.5, 48, 88, 0.35, 'LH');
          add(b, 1, 41, 92, 0.4, 'RH');
          add(b, 1, 44, 82, 0.25);
          add(b, 1.5, 38, 90, 0.35, 'LH');
          add(b, 2, 53, 94, 0.7, 'RH');
          add(b, 2.5, 48, 90, 0.35, 'LH');
          add(b, 3, 41, 94, 0.4, 'RH');
          add(b, 3, 44, 84, 0.25);
          add(b, 3.5, 36, 90, 0.35);
        } else {
          // 20..23: Fast 4-way trading phrases
          add(b, 0, 48, 92, 0.35, 'LH');
          add(b, 0, 36, 90, 0.35);
          add(b, 0.5, 41, 94, 0.35, 'RH');
          add(b, 1, 38, 96, 0.35, 'LH');
          add(b, 1, 44, 84, 0.25);
          add(b, 1.5, 53, 96, 0.5, 'RH');
          add(b, 2, 36, 92, 0.35);
          add(b, 2.5, 38, 90, 0.3, 'LH');
          add(b, 3, 51, 94, 0.45, 'RH');
          add(b, 3, 44, 84, 0.25);
          add(b, 3.5, 38, 96, 0.35, 'LH');
        }
      }

      // Bars 24..31: Climax on Ride/Bell + double-limb punctuation + big finish
      for (let b = 24; b < 31; b++) {
        if (b === 24 || b === 28) add(b, 0, 49, 108, 2.4, 'LH');
        rideBar(add, b, b >= 26);
        add(b, 0, 36, 90, 0.35);
        add(b, 1, 38, 86, 0.3, 'LH');
        add(b, 2, 36, 90, 0.35);
        add(b, 2.5, 38, 92, 0.3, 'LH');
        if (b === 30) add(b, 3.5, 48, 96, 0.35, 'LH');
      }
      // Bar 31: Final Break + Crash
      add(31, 0, 48, 96, 0.35, 'LH');
      add(31, 0, 36, 98, 0.4, 'RF');
      add(31, 0.5, 41, 96, 0.35, 'RH');
      add(31, 1, 38, 102, 0.35, 'LH');
      add(31, 1, 44, 84, 0.25, 'LF');
      add(31, 1.5, 41, 96, 0.35, 'RH');
      add(31, 2, 38, 104, 0.35, 'LH');
      add(31, 2.5, 36, 102, 0.4, 'RF');
      add(31, 3, 49, 114, 2.8, 'LH');
      add(31, 3, 53, 108, 2.4, 'RH');
      add(31, 3, 36, 110, 0.5, 'RF');
    },
  });

  return { GM_MAP, formatNote, songs: [midnightRide, fourWay] };
})();

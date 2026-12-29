# Notes for agents

How to run, test and add things is in [README.md](README.md); design decisions are in [docs/](docs/). This file holds what is easy to get wrong here: the tools for writing music, the faults the models have had before, and where recordings come from.

## Working here

- The site is plain JavaScript in `dist/`, with no build step. `dist/repertoire.js`, `dist/sample-catalog.js`, `dist/loudness.js` and the packed hand and pose data are generated: change the generator or its input, then run it (README, *Regenerating data*).
- Tests need **Node 24**. On an older Node some precomputed hand data is reported as stale although nothing changed. `CHROME=…` selects an installed Chromium for the browser tests.
- `npm test` rewrites some tracked reports in `docs/verification/`. Leave them out of a commit that has nothing to do with them.
- Do not loosen a limit in a test to make a change pass. If a new kind of piece really needs another limit, say so in the pull request.
- Passing tests do not show that something looks or sounds right. Look at pictures from close up; if nobody has listened to a piece, say that.

## Tools for writing music

| Tool | Use here |
|---|---|
| [Impro-Visor](https://sourceforge.net/projects/impro-visor/) 10.2 (GPL 2) | **Used** for the solos of the fast jazz and fusion pieces. `IMPROVISOR=/path/to/improvisor1020 node tools/band/improvise.cjs [solo …]`; needs a JDK 17+ and Xvfb. `TAKES` sets how many takes it chooses from |
| ABC notation, read by `tools/world/` | **Used** for the tunes of the world collection: `node tools/world/build.cjs [id …]` |
| [LilyPond](https://lilypond.org/) | **Used** to make MIDI from the Mutopia sources in `data/mutopia-sources/` |
| MMA (Musical MIDI Accompaniment) (`apt install mma`) | Makes bass, drums and chords from a chord chart. Tried, not used: its parts ignore the reach and the limbs of our players. Good for hearing changes or finding a groove |
| `abcmidi`, `fluidsynth` (apt) | ABC to MIDI, and MIDI to audio. Not used by the repository |

Jazz and fusion rhythm sections are written in code, in `dist/instruments/jazz-songs.js` (`quick`) and `fusion-songs.js` (`band`, `pocket`, `improvise`). They have to be deterministic: no `Math.random`.

- **Impro-Visor**: its grammars contain phrases copied from recorded solos. `tools/band/ImproSolo.java` drops every rule that spells out notes and keeps only contours; keep it that way. Load its preferences before anything else, or it waits for a dialog that nobody can see. Run it again after changing the harmony or the form of a tune.
- **Avoid dull pieces.** Each instrument needs slow, medium and fast music (`tests/variety-test.cjs`). Vary groove, metre and key, not only tempo; give a piece a form (head, solos, trades or a break, head, ending) instead of a loop.
- **Check the arrangement**: no comping note a semitone from a held melody note; no two notes at once on a wind instrument or in the bass; places for a wind player to breathe; everything in the range of the instrument and of its recordings.
- **Chord symbols** over the score come from the song's `chords`, in concert pitch. They have to cover the whole piece, intro, breaks and coda included, and name what the band plays there.
- **Check that it can be played**: wide jumps in a fast bass line make the hand fly. The motion tests catch that; the notes are what to change.
- Only public-domain, compatibly licensed or original music. Record every source in `THIRD-PARTY-NOTICES.md`.

## Faults the models have had

Look for these after any change to a player or an instrument, on every instrument that shares the code, from close up, from several sides and while moving.

**Hands and fingers**
- Fingers bent backwards at the knuckle, crossed, spread like a fan, or one finger folded alone. A free finger keeps a slight natural curl.
- Thumb growing from the back of the hand, too long, or its root moving. It sits on the palm side.
- Gaps, twists or thin bridges between palm, thumb, fingers, wrist and cuff. A hand is one closed mesh (`hand-mesh.js`).
- Fingers too thin or pointed, or hands of a different size on each instrument. Use the common hand.
- A left hand drawn as a right hand. Drawing mirrors the X axis, so check handedness as drawn (`handedness`), not in planning coordinates.
- Fingertips floating over the string, key, hole or button, or sinking into it; the finger on another key than the one that moves.
- Hands jumping between notes. They travel at the speed of an arm, start early, and keep a chord shape while it lasts instead of lifting for every note.

**Body**
- Arms that start beside or in front of the body instead of at the shoulder of the coat, most often in a second technique (pizzicato, for example) or on another body scale. Check both.
- Bones that stretch to reach a target. Lengths are fixed: move the hand, the body or the instrument.
- Wrists folded too far, elbows twisted inwards or passing through the body.
- Neck not in the middle of the collar, skin showing behind it, a line across the throat, necklaces or straps that float.
- Proportions: arms too long, women drawn with a man's build, heads too large.

**Instruments**
- Instrument passing through the thigh, chest, chin or shoulder; players, seats and stands of an ensemble overlapping.
- Bows: with flat strings the hair touches several at once. The bridge is arched and the bow has an angle for each string; the hair must not cut through a string during a change either. On the erhu it runs between the two strings.
- Strings that miss the nut, bridge or peg; wrong string order; a cello endpin off the axis of the body.
- Winds: solid bells, a mouthpiece that misses the lips, keys that do not move with the fingers.
- Drums and mallets: stick not held between thumb and finger, beater that misses the head or bar, limbs crossing through each other.
- Real sizes. Look up the instrument, and do not apply a scale twice.

**Picture, camera, page**
- Two renderers share one WebGL context: bind the program again on every `begin()`, or the other instrument turns black. Test going to another instrument and back.
- Camera behind the piano lid, a stand or another player; an ensemble camera that stops changing. Check a tall phone screen too.
- Flicker where surfaces overlap; speckles from culling a mesh that is not closed.
- No fitting or searching while playing. Precompute it, reuse buffers, and release voices when they end; long playback once began to crackle.

**Which test covers what**

| Area | Tests |
|---|---|
| Hand shape, skin | `hand-mesh`, `piano-hand`, `guitar-skin`, `violin-left-hand` |
| Speed, thumbs, lips, player cameras | `players-motion`, `continuity`, `guitar-continuity` |
| Left and right | `handedness` |
| Fingers through each other | `collision`, `guitar-finger-clearance` |
| Bows, shoulders | `bow-strings`, `bow-hold`, `string-player-proportions` |
| Ensembles, world collection | `ensemble`, `fusion`, `world` |
| Accordion bass, string heads | `accordion-buttons`, `string-heads` |

A fault that no test would have caught gets a test together with its fix.

**Known remainders**: violin and viola overlap the left shoulder by about 2 cm; the left index knuckle of the violinist still rises in places; drum pedals and the harp pedestal overlap shoes and hem by under 2 cm; very wide keyboard chords leave a few notes without a finger.

## Where recordings come from

No recording is stored in the repository. The page fetches them at playback from jsDelivr, with `raw.githubusercontent.com` as a mirror, always at a pinned commit. The list with commits is `SOURCES` in `tools/build-sample-catalog.py`; licences and credits are in `THIRD-PARTY-NOTICES.md`.

| Repository on GitHub | Instruments | Licence |
|---|---|---|
| `smpldsnds/sfzinstruments-splendid-grand-piano` | piano | public domain |
| `sfzinstruments/SalamanderGrandPiano` | piano key and pedal noises | CC BY 3.0 |
| `sgossner/VSCO-2-CE` | violin, viola, bowed bass, orchestral winds and brass, piccolo | CC0 |
| `smpldsnds/sgossner-vcsl` | harp, marimba, timpani, harpsichord, organ, recorder, mandolin, kora, vibraphone and more | CC0 |
| `sfzinstruments/karoryfer-bigcat.cello` | cello | CC0 |
| `sfzinstruments/dsmolken.double-bass` | plucked double bass | CC0 |
| `sfzinstruments/MTG.SoloSax` | alto saxophone | CC BY 3.0 / 4.0 |
| `sfzinstruments/virtuosity_drums` | drum kit | CC0 |
| `sfzinstruments/karoryfer.growlybass`, `karoryfer.swagbass` | electric bass, slap | CC0 |
| `sfzinstruments/jlearman.jRhodes3d` | electric piano | CC BY 4.0 |
| `sfzinstruments/jlearman.SteelDrum`, `aliexpress-erhu` | steelpan, erhu | Unlicense, CC0 |
| `freepats/spanish-classical-guitar`, `electric-guitar-FSBS-clean`, `ukulele1`, `button-accordion-HN`, `bagpipe`, `world-percussion` | as named | CC0 |
| `gleitz/midi-js-soundfonts` (FluidR3) | koto, sitar, banjo, shamisen, shakuhachi and others with no better free source | CC BY 3.0 |

To add one, look first at the [sfzinstruments](https://github.com/sfzinstruments) and [freepats](https://github.com/freepats) organisations and the two Versilian libraries, then fall back to FluidR3.

- Accept CC0, public domain or CC BY, and check the licence in the repository itself. No non-commercial or no-derivatives recordings.
- Add it to `SOURCES` with a full commit id, run `python3 tools/build-sample-catalog.py`, then `npm run loudness`, and add the credit to `THIRD-PARTY-NOTICES.md`.
- Note names in sample libraries can be an octave off. The builder measures the pitch: read what it drops.
- Every note needs a recording within 5 semitones, and a synthesized voice for `?samples=off`, `file:` pages and the standalone HTML.
- `npm run test:browser -- sample-bank-browser` plays the real files. It needs the network and is not part of CI.

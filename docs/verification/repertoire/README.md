# Alhambra fingering and fast violin repertoire

`Recuerdos de la Alhambra` retains every original note, onset, duration and
velocity. Source voice roles now assign accompaniment to p and rotate the
melody through a–m–i, including tuplets. The opening E stays on string 2 /
fret 5 / finger 4, followed by the second-string third- and first-fret melody.

The first 54 bars now use jointly planned chord regions from the licensed
score. A repeated pluck no longer lifts the fretting finger or moves the
wrist. Higher stops lift only when a lower or open string needs to sound.
See [chord-shape and notation verification](../string-notation-grips/README.md)
for the current implementation, before/after measurements and screenshots.

The right-hand carriage is also fitted for thumb attacks on strings 2–6;
Alhambra's high inner voice can use the thumb on string 2. The former
bass-only thumb fit missed that string by about 7 mm. The updated fit checks
the thumb and the three plucking fingers without altering finger lengths.

The violin has four pieces, including the complete **Bach Partita No. 3,
Preludio, BWV 1006**: 1,635 notes, quarter = 120, about 3:27 including the
tail. The source's meter and key and all note pitches/velocities are retained.
Our separate-stroke realization alternates 1,629 strokes; MIDI does not encode
the engraved slurs. This adaptation is described in the source notes.

Both pieces ship offline hand trajectories. The violin uses the existing B
fingers and anatomical left grip; resting fingers and the elbow are fitted
against the fingerboard/body. Repertoire changes introduce no runtime fitter.

Sources, attribution, licences, interpretation details and regeneration steps:
[data/repertoire-sources/README.md](../../../repertoire-sources/README.md).

Checks:

- [Music regression](music.json): all six guitar note hashes, unchanged plans
  for the other five guitar pieces, opening TAB/left-hand fingering, every
  accompaniment attack, complete a–m–i sequence, source hints, shared chord regions,
  source MIDI equality, score tempo, bow changes and playable violin strings.
- [Guitar hand](guitar-hand.json), [rendered skin](guitar-skin.json),
  [finger clearance](guitar-clearance.json), [continuity](guitar-continuity.json).
- [Violin hand](violin-hand.json): exact contacts, fixed bones, anatomical
  chirality, continuous wrist/elbow, and actual rendered skin versus wood.
- [Browser playback](browser.json): both pieces produce synthesized audio,
  transport advances, seeking works and WebGL/JavaScript errors are absent.
  Audio waveform output is measured; this is not a human listening review.
- [Audio lifecycle](audio.json): retired voices disconnect and history stays
  bounded. [Local integration](integration.json) exercises all song selections;
  external sibling-repository byte comparison is omitted because those repos
  are not checked out in this workspace.

![Alhambra hands](guitar.png)
![Bach Preludio hands](violin.png)

```sh
node tests/repertoire-test.cjs
node tests/guitar-hand-test.cjs
node tests/guitar-skin-test.cjs
node tests/guitar-finger-clearance-test.cjs
node tests/guitar-continuity-test.cjs
node tests/violin-left-hand-test.cjs
NODE_PATH=/path/to/playwright/node_modules node tests/repertoire-browser-test.cjs
python tools/pack-v8.py
```

# Piano audio

Recorded stereo grand piano (replaced oscillator synthesis in v8). Onset, pitch, velocity, note count, and fingering are unchanged from the motion side.

## Recordings

- **Splendid Grand Piano** (Steinway, public domain via AKAI): 110 recordings cover all 88 keys in 4 velocity layers (pp/mp/mf/ff), smoothly blended. Upstream notes: `audio-licenses/SPLENDID-README.md`.
- Key-release and pedal noises: **Salamander Grand Piano v3** (CC BY 3.0). See `audio-licenses/`.
- **Not bundled.** Like every other instrument, the page fetches the recordings at run time from the publishers' repositories, pinned to a commit: the M4A of the Splendid compressed edition and the Salamander FLAC noises (only `pedalD1`, `pedalU1/2` and `rel*`). `tools/build-sample-catalog.py` measures each zone on its lossless/OGG source and writes `audio-manifest.json` / `dist/audio-manifest.js`. It records the onset (for M4A, a correction to the onset measured after decoding, since AAC adds encoder priming), a level gain (peak .55 for notes and .28 for noises over the playable part), and a playable length cap (12 s for notes). Decoded buffers are trimmed to that length to save memory. If an M4A does not decode, the same take is fetched as OGG.

## Engine

Damper sustain/decay, re-pedaling, partial pedaling, and mid-note presses follow MIDI CC64. Computed string resonance + room reverb; quiet mechanical noises. Polyphony capped at 128; DynamicsCompressor tames peaks (~6 ms look-ahead compensated on the visual side).

Audio and 3D start together once the zones for the first 3 seconds are decoded. Each note's louder layer is loaded first and the blend layer a little later. The rest of the piece keeps loading in first-use order while it plays. A note whose blend layer has not arrived plays its loaded layer alone, at equal power. A note with no layer decoded, or any note when recordings are off (offline, `?samples=off`, the standalone file), plays a plain synthesized piano tone under the same damper envelope. Pedal noises are scheduled a moment ahead like notes; one whose recording has not arrived is silent.

## Playback load

Use the AudioContext's `playback` latency hint: this is a scheduled recital,
so the device can use a larger buffer than it would for a live keyboard.
Visuals still follow the measured output clock. Pausing suspends the context.
Both render loops are capped at 30 fps; selecting a string instrument disables
the underlying piano render loop. The audio scheduler runs independently of
drawing and continues while the page is hidden.

Score staff relationships and sounding spans are cached per piece. Each frame
lays out the visible beams and rest gaps instead of rebuilding the full piece.
Face-preserving mesh reductions are documented in
`docs/verification/geometry-budget/README.md`.
These changes reduce sustained CPU/GPU load; short offline waveform tests alone
cannot establish whether a particular device is free of audio underruns.

The integrated string engines retire finished notes from their collections and
disconnect the full per-note graph, including filters, shapers and LFO gains.
Guitar and violin debug attack histories are capped at 512. Before these host
fixes, violin retained notes until stop, cello retained notes and pitch entries
for the engine lifetime, and both attack histories grew without a bound.
`audio-lifecycle-patches.json` pins the original and patched module hashes so
integration checks still detect unexpected source drift. Run
`node tests/string-audio-test.cjs` for natural-end and early-stop resource checks.

## Verification

`node tests/audio-test.cjs`: pitch/layer boundaries for 88 keys × 127 velocities, samples for all 30,639 notes across 18 pieces, dampers, re-pedaling, repeats, stopping. `python tools/render-audio-preview.py` renders a 22 s preview (needs numpy/scipy/ffmpeg).

`node tests/audio-browser-test.cjs` checks actual Web Audio gain waveforms in Chromium
(requires Playwright and its Chromium; set `CHROME` to use a system Chromium).
It covers repeated strikes and the 128-voice limit at 0.5×, 1× and 2× speed,
including the fallback for browsers without `cancelAndHoldAtTime`.

`node tests/playback-soak-test.cjs` runs 190 seconds of real-time playback in Chromium,
checking live voices, sample cache, debug history, and suspension on pause.
It starts its own local server. Set `CHROME` for a system Chromium and
`SOAK_SECONDS` (75–300) to change the duration. This checks resource bounds,
not audible glitch freedom; software rendering and device load affect results.

When retiring a voice, preserve its current decay before scheduling the 40 ms
fade. `cancelScheduledValues` alone removes the endpoint of an ongoing ramp,
undoing the decay before the fade and causing a loud discontinuity. Use
`cancelAndHoldAtTime`, or replace the truncated ramp endpoint in the fallback.

# Other instruments: recorded samples fetched at playback

Every instrument except the solo piano used to be oscillator synthesis. It now
plays real recordings that are **not bundled**. `dist/sample-catalog.js` lists
zones in the publishers' repositories, pinned to a commit
(see `THIRD-PARTY-NOTICES.md`), and `dist/sample-bank.js` fetches them while
the page runs.

- **Catalog.** `tools/build-sample-catalog.py` picks zones per instrument, downloads
  each one once, and measures it: the onset, the root pitch (fractional YIN,
  with the octave decided per collection because naming conventions differ),
  and the body RMS. It drops zones whose measured pitch disagrees with the
  label. It orders dynamic layers by measured loudness and sets one gain per
  instrument, so the loudest layer lands at the same level as the recorded
  piano. The drum kit shares one gain, which keeps the overhead balance.
  Gaps in the horn and tenor-trombone sustains are filled from the same
  player's mute/vibrato takes, level-matched. It needs network access,
  numpy and soundfile:
  `python tools/build-sample-catalog.py --cache <dir>`.
- **Loading.** Pressing play prepares only the zones the piece needs, in
  first-use order. It fetches at most 4 at a time per AudioContext, retries on
  the mirror, and decodes each zone once. Only the newest request counts:
  zones queued for a piece that was left are skipped, and late downloads for
  it are dropped. A short or malformed response is retried on the mirror. Sustained WAV zones use an HTTP
  Range covering onset + 3.6 s (pizzicato bass: 2.4 s), and the RIFF/data
  sizes are patched before decoding. The note display shows progress; pressing
  play again cancels. After 20 s, playback starts with whatever has loaded.
- **Playback.** The layer is chosen by velocity. Inside a layer, the level
  rises from the layer below's recorded level (`lv`, at most 9 dB away), so a
  harder note is never quieter. The pitch comes from the nearest measured root; a sparse
  layer borrows a neighbouring layer's closer zone. Sustained notes longer
  than the fetched window loop a sustain window with 120 ms equal-power
  crossfades. Plucked and struck voices ring naturally and are damped at the
  note's end; harp, marimba and timpani are left to ring. The kick and snare
  stack the overhead pair with the close mic. Closed and pedal hi-hat strokes
  choke an open hat. The trombone glissando ramps `playbackRate`. Ensembles
  keep the per-part stage pan and the compressed bus.
- **Fallback.** The scheduler never waits on the network: a note whose zone
  is not decoded plays the existing synthesized voice. The bank is off with
  `?samples=off`, on `file:` pages, and in the standalone HTML
  (`window.SAMPLE_BANK_DISABLED`), so those stay fully offline.
- **Verification.** `node tests/sample-bank-test.cjs` covers several things without
  any network: pinned, mirrored sources; nothing bundled; every note of every
  piece maps to a recording within 5 semitones; deduplicated Range loading and
  mirror fallback; decode-once; graph cleanup; looping, choke, glissando and
  pan; and the offline switches. It also checks that a note stopped before it
  starts stays silent, that stale downloads are dropped, and that a truncated
  response falls back to the mirror. `tests/sample-bank-browser-test.cjs` needs
  Chromium and the network, so it is not in CI. It renders every kind from
  the live CDN and checks that loading works, that the result is audible,
  does not clip and is in pitch. It then plays violin, viola and the jazz
  quartet in the page.

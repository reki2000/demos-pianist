# pianist

Live demo: https://reki2000.github.io/demos-pianist/

![The fusion band in the cinematic view](docs/screenshots/cinematic.png)

A WebGL 3D recital in the browser: 18 solo instruments and 6 ensembles, 97 pieces, with recorded instrument sounds, a scrolling score and several concert cameras. It is plain HTML and JavaScript in `dist/`, with no build step and no runtime dependencies.

## What you can play

All pieces play complete; repeats are mostly not taken.

### Solo instruments

| Instrument | Pieces | Repertoire |
|---|---|---|
| Piano | 18 | Chopin, Beethoven, Debussy, Mozart, Bach, Satie, Schumann, Liszt, Joplin, two traditional arrangements |
| Violin | 4 | Bach (*Air*, *Preludio* from Partita No. 3), Monti (*Csárdás*), Massenet (*Méditation*) |
| Viola | 3 | Fauré (*Après un rêve*), Mozart (“Kegelstatt” Trio), Rameau (*Les Sauvages*) |
| Cello | 4 | Bach (*Prelude*, *Gigue*, *Menuets I & II*), Saint-Saëns (*The Swan*) |
| Double Bass | 3 | Eccles (Sonata in G minor), Bach (*Gigue*) |
| Guitar | 7 | Albéniz, Tárrega, Granados |
| Harp | 4 | Bach (*Prelude in C*), Satie (*Gnossienne No. 1*), Debussy (*Arabesque No. 1*), Chopin (*Aeolian Harp* étude) |
| Flute | 4 | Fauré (*Pavane*), Mozart (*Andante* K. 315), Bach (*Bourrée anglaise*), Quantz (*Capriccio*) |
| Oboe | 3 | Handel (*Larghetto*), Rameau (*Tambourin*), Devienne (*Rondeau*) |
| Clarinet | 3 | Mozart (Clarinet Quintet), Cavallini (*Caprice No. 8*) |
| Bassoon | 3 | Mozart (Bassoon Concerto K. 191), Bizet (*Carmen*, Entr'acte to Act II) |
| Saxophone | 3 | Mussorgsky (*The Old Castle*), Joplin (*Solace*), Gershwin (*Rialto Ripples*) |
| Trumpet | 4 | Bach/Gounod (*Ave Maria*), Tchaikovsky (*Neapolitan Dance*), Bach (Brandenburg No. 2), R. B. Hall |
| French Horn | 3 | F. Strauss (*Nocturno*), Mozart (Horn Concertos) |
| Trombone | 3 | Saint-Saëns (*Romance*), Bach (*Courante*), Sousa (*The Washington Post*) |
| Tuba | 3 | Mussorgsky (*Bydło*), Bach (*Bourrées*), Grieg (*In the Hall of the Mountain King*) |
| Marimba | 4 | Brahms (*Lullaby*), Bach, Mussorgsky (*Ballet of the Unhatched Chicks*) |
| Jazz Drums | 3 | Original trio pieces |

### Ensembles

| Ensemble | Players | Pieces |
|---|---|---|
| String Quartet | 4 | Mozart (*Eine kleine Nachtmusik*), Dvořák (“American” Quartet, *Lento* and *Finale*) |
| Wind Quintet | 5 | Fauré (*Pavane*), Grieg (*Anitra's Dance*), Bach (*The Art of Fugue*, Contrapunctus IX) |
| Brass Quintet | 5 | Beethoven (*Equale No. 1*), Pezel (*Sonata No. 24*), Sousa (*The Stars and Stripes Forever*) |
| Jazz Quartet | 4 | *Blue Lantern*, *After the Last Train*, *Snow on the Platform* (original) |
| Fusion Band | 5: standing synth/keyboards, electric guitar, electric bass, drums, sax | *Harbor Glass*, *Copper Evening* (original), Bach (*Bourrée in E minor*) |
| Decet | 10 | Grieg (*Åse's Death*), Pachelbel (*Canon in D*), Bach (*Brandenburg No. 2*) |

The chooser also offers short programs that move between instruments.

## Run locally

```bash
npm start                                   # http://127.0.0.1:8000/  (PORT changes it)
python3 -m http.server 8000 --directory dist # the same without Node
```

Recordings are fetched from their publishers' repositories when you press play. Offline, add `?samples=off` to use the synthesized voices. `?instrument=…&song=…` links to a piece; a link or reload does not start playback by itself, choosing a piece in the chooser does.

## Controls

- **Header**: the instrument and piece buttons open the chooser (search, favourites, mood and length filters, programs); the venue menu.
- **Stage**: camera buttons (Cinematic, Hands, Pianist/player, Pedal or detail, Stage, Free; ensembles have Cinematic, Follow lead, Stage, Free and a button per player), mixer for ensembles, fullscreen. In the free camera, drag to rotate, two fingers to pan and pinch, wheel to zoom.
- **Score**: click to seek; it can be hidden, and ensembles can switch to the full score.
- **Transport**: previous, restart, play/pause, next, seek, continue with the next piece, speed, volume.

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` `→` | Back or forward 5 seconds |
| `↑` `↓` | Volume |
| `0` | Restart |
| `N` `P` | Next or previous piece |
| `1`–`6` | Cameras |
| `S` | Show or hide the score |
| `I` | Instruments and pieces |
| `F` | Fullscreen |

## Architecture

```
dist/index.html      loads the core scripts: kin, gl, venue, room, loudness, pedal, score,
                     audio, sample catalogue and bank, hands, figure, face, cameras,
                     host, loader, repertoire, adapters, shell, ui
  loader.js          per-instrument script groups, fetched when first chosen
  host.js            one audio context, clock, transport, camera, settings, frame loop
  app.js             piano engine
  instruments/shell.js  engine for everything else, through instruments/adapters.js
  ui.js              chooser, buttons, keyboard, URL, window.multiShell
  gl.js              renderer        venue.js  stages        room.js  reverb
  loudness.js        level matching  instruments/face.js, figure.js, hand-mesh.js  performers; string-heads.js  scrolls, pegs, tuners
```

- `tools/`: builders and data generators.
- `data/`: their inputs (MIDI, LilyPond sources, sample lists, templates).
- `tests/`: Node and browser tests; `docs/`: notes and verification records.
- `build/`: output of `npm run pack` (not tracked).

## Adding a piece or an instrument

**A piece**

1. Add the note data: piano pieces go through `tools/add-songs.cjs` (MIDI in `data/`); the full movements of the other instruments are built by `tools/repertoire-full.cjs` from `data/repertoire-sources/`; other songs live in `dist/instruments/*-songs.js`.
2. Add a row (mood, shared work) to the editorial table in `tools/repertoire-catalog.cjs`, then run `npm run catalog`.
3. Violin, guitar, cello and piano play precomputed motion: run the matching `tools/precompute-*.cjs` (below). Without it the tests report missing or stale data.
4. Record the source and licence in `THIRD-PARTY-NOTICES.md` and run `npm test`. Some tests pin piece counts and note hashes; update them deliberately.

**An instrument**

1. Write its songs and model in `dist/instruments/`, following the closest existing one.
2. Add an adapter in `instruments/adapters.js`, a script group in `loader.js`, and its row in the `INSTRUMENTS` list of `repertoire.js`; add its global name to `tools/repertoire-catalog.cjs`.
3. Add camera shots (`cinematic-camera.js`, 12 per instrument), a sample kind (`tools/build-sample-catalog.py`) if it has recordings, and measure its level with `npm run loudness`.

## Regenerating data

| Command | Output |
|---|---|
| `npm run catalog` | `dist/repertoire.js` |
| `npm run loudness` | `dist/loudness.js` (needs Chromium) |
| `python3 tools/build-sample-catalog.py` | sample catalogue and piano manifest (downloads into `data/audio-source/sample-cache/`) |
| `node tools/add-songs.cjs` | piano pieces in `dist/songs.js` |
| `node tools/precompute-piano-hands.cjs` | piano hand tracks |
| `node tools/repertoire-full.cjs` | full movements in the `*-songs.js` files |
| `node tools/build-repertoire.cjs` | Alhambra fingering references and the Bach violin Preludio |
| `node tools/precompute-guitar-plans.cjs`, `precompute-alhambra-grips.cjs`, `precompute-guitar-hands.cjs`, `refine-guitar-clearance.cjs` | guitar plans and hand frames |
| `node tools/precompute-violin-hand.cjs`, `precompute-violin-orientation.cjs`, `refine-repertoire-violin.cjs` | violin hand frames |
| `node tools/precompute-cello-poses.cjs && node tools/pack-cello-poses.cjs` | cello pose cache |
| `node tools/pack-data.cjs` | repacks the data files losslessly; safe to repeat |

The scripts can be run from any directory. The Python tools other than `pack-v8.py` need NumPy, and depending on the tool SciPy, soundfile or Pillow. See `data/repertoire-sources/README.md` for the order in which the string builders depend on each other.

Generated data is stored packed, about 7.9 MiB instead of 42 MiB: `tools/json-pack.cjs` writes columns of scaled integers in base64 VLQ with the decoder inline, and `tools/pack-cello-poses.cjs` stores the cello's 315 pose channels at 30 Hz in 10 µm steps (finer for the thumb).

## Tests

Requires Node 24 (and Python 3 for packing).

```bash
npm ci
npm test                      # every Node test, in parallel; reports go to docs/verification/
npx playwright install chromium
npm run test:browser          # browser tests, up to four at a time (several play in real time)
npm run test:browser -- app-browser url-selection camera-gestures   # what CI runs
npm run test:browser -- sample-bank-browser                        # needs the network
npm run pack                  # build/piano-recital.html (offline, synthesized voices) and .zip
```

`CHROME=/path/to/chrome` selects another browser for the browser tests. `SCREENSHOTS=1` also renews their pictures in `docs/verification/`. CI (`.github/workflows/pages.yml`) runs the tests on pull requests and pushes to `main`, and deploys from `main`.

## Sources and licences

Sources and licences of the music and recordings are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). In short:

- Piano MIDI performances © Bernd Krüger, piano-midi.de, CC BY-NC-SA (non-commercial use only).
- Other scores: Mutopia Project editions and other sources under public-domain or CC BY-SA terms; note data derived from a CC BY-SA source keeps that licence.
- Recordings: CC0, CC BY 3.0 / 4.0 and public-domain libraries. None is stored in this repository; the page fetches them at playback.
- Jazz and fusion originals are written for this project.

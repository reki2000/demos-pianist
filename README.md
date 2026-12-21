# pianist

Live demo: https://reki2000.github.io/demos-pianist/

![Cinematic view](docs/screenshots/cinematic.png)

A WebGL 3D recital featuring 16 solo instruments and 4 chamber ensembles with synchronized recorded audio, live scrolling score, and multi-angle concert cameras.

## What You Can Play

### Solo Instruments

| Instrument | Pieces | Repertoire |
|---|---|---|
| **Piano** | 18 | Chopin (*Heroic Polonaise*, *Raindrop Prelude*, *Revolutionary Étude*, *Fantaisie-Impromptu*, *Prelude in E minor*), Beethoven (*Für Elise*, *Moonlight Sonata I*), Debussy (*Clair de Lune*, *Golliwogg's Cakewalk*), Mozart (*Rondo alla Turca*), Bach (*WTC Prelude No. 1*), Satie (*Gymnopédie No. 1*), Schumann (*Träumerei*), Liszt (*Liebestraum No. 3*), Joplin (*The Entertainer*, *Maple Leaf Rag*), Traditional (*When the Saints Go Marching In*, *Amazing Grace*) |
| **Guitar** | 6 | Albéniz (*Asturias*, *Granada*, *Sevilla*), Tárrega (*Recuerdos de la Alhambra*, *Capricho Árabe*), Granados (*Andaluza*) |
| **Violin** | 4 | Bach (*Air on the G String*, *Preludio from Partita No. 3*), Monti (*Csárdás*), Massenet (*Méditation from Thaïs*) |
| **Viola** | 2 | Telemann (*Viola Concerto in G*), Bach (*Suite No. 1 — Prelude*) |
| **Cello** | 4 | Bach (*Suite No. 1 — Prelude, Gigue, Menuets I & II*), Saint-Saëns (*The Swan*) |
| **Flute** | 3 | Bach (*Badinerie*), Gluck (*Dance of the Blessed Spirits*), Debussy (*Syrinx*) |
| **Oboe** | 3 | Marcello (*Oboe Concerto — Adagio*), Bach (*Sinfonia / Arioso*), Mozart (*Oboe Quartet in F*) |
| **Clarinet** | 2 | Mozart (*Clarinet Concerto — Adagio*, *Clarinet Quintet — Allegro*) |
| **Bassoon** | 2 | Mozart (*Bassoon Concerto in B♭ major* K. 191), Vivaldi (*Bassoon Concerto in E minor* RV 484) |
| **Trumpet** | 2 | Clarke (*Prince of Denmark's March*), Haydn (*Trumpet Concerto — Finale*) |
| **French Horn** | 2 | Mozart (*Horn Concerto No. 3 — Romanze* K. 447, *Horn Concerto No. 4 — Rondo* K. 495) |
| **Trombone** | 2 | Guilmant (*Morceau Symphonique* Op. 88), Mozart (*Tuba Mirum* from *Requiem* K. 626) |
| **Tuba** | 2 | Mussorgsky (*Pictures at an Exhibition — Bydło*), Berlioz (*Symphonie Fantastique — Dies Irae*) |
| **Harp** | 2 | Bach (*Prelude in C Major*), Debussy (*Arabesque No. 1*) |
| **Double Bass** | 2 | Saint-Saëns (*The Elephant*), Beethoven (*Symphony No. 9 — Bass Theme*) |
| **Percussion** | 2 | Bach (*Invention No. 4* — Marimba), Beethoven (*Symphonic Timpani Fanfare* — 4 Copper Timpani) |

### Ensembles

| Ensemble | Performers | Repertoire |
|---|---|---|
| **String Quartet** | 4 players (Violin I, Violin II, Viola, Cello) | Mozart (*Eine kleine Nachtmusik*), Pachelbel (*Canon in D*) |
| **Woodwind Quintet** | 5 players (Flute, Oboe, Clarinet, Horn, Bassoon) | Danzi (*Wind Quintet* Op. 56 No. 1), Reicha (*Wind Quintet* Op. 88 No. 2) |
| **Brass Quintet** | 5 players (Trumpet I, Trumpet II, Horn, Trombone, Tuba) | Ewald (*Brass Quintet* Op. 5), Mouret (*Rondeau*) |
| **All-Star Decet** | 10 players (Flute, Oboe, Guitar, Piano, 4 Violins, 2 Cellos) | Pachelbel (*Canon in D — Grand Decet*), Bach (*Brandenburg Concertino in G*) |

## Controls

- **Instrument bar (top)**: Switch between any of the 16 solo instruments and 4 ensembles (selection is saved in the URL).
- **Transport**: Play/pause (`Space`), restart, seek bar, playback speed, and volume.
- **Live Score**: Scrolls in sync with playback; collapses into an accordion bar for ensembles.
- **Camera**: Cinematic (12 concert shots per mode), Hands, Portrait, Detail/Pedal, Wide, Free (drag to rotate, scroll/pinch to zoom), and Fullscreen.

## Run Locally

```bash
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000` in your browser. All instruments, the piano included, fetch their recordings (CC0 / CC BY, see the notices) from the publishers' repositories when you press play. Offline, add `?samples=off` to use the synthesized voices. See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for MIDI and audio sample attributions.

## Generated Motion Data

Piano hand tracks (`dist/songs.js`), violin and guitar hand frames, guitar fingering plans and the cello pose cache are computed offline and shipped as data. They are stored packed, about 7.9 MiB in all instead of 42 MiB:

- `json-pack.cjs` stores the JSON files as columns of scaled integers in base64 VLQ. The decoder is inline in each file, and the data reads back bit-identical to the old JSON. The generators (`precompute-*.cjs`, `refine-*.cjs`, `build-repertoire.cjs`, `add-songs.cjs`) write this form.
- `pack-cello-poses.cjs` re-encodes the cello cache (315 pose channels at 30 Hz) per channel in 10 µm steps (finer for the thumb, whose bend is sensitive to rounding). The cello is the largest because its left hand is solved offline and stored as a full pose for every frame. The other instruments store keyframes or note-level data and fit the rest live.
- `node pack-data.cjs` repacks every one of these files, and is safe to run again.

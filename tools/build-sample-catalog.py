"""Build the external recorded-instrument catalog (dist/sample-catalog.js).

No recording is bundled: the page fetches the zones listed here from the
original publishers' repositories (jsDelivr, pinned to a commit, with
raw.githubusercontent.com as a mirror of the same commit). This script picks
the zones, downloads each once, measures onset, root pitch and level, and
writes the compact runtime catalog plus a provenance record.

Needs network access, numpy and soundfile (libsndfile with FLAC/Vorbis).
  python tools/build-sample-catalog.py [--cache DIR]
"""
from pathlib import Path
import argparse, io, json, re, struct, sys, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf

root = Path(__file__).resolve().parent.parent
ap = argparse.ArgumentParser()
ap.add_argument('--cache', default=str(root / 'data' / 'audio-source' / 'sample-cache'))
args = ap.parse_args()
cache = Path(args.cache); cache.mkdir(parents=True, exist_ok=True)

SOURCES = {
  'vsco': dict(repo='sgossner/VSCO-2-CE', sha='440300901dfe9275fd84e0b7763af1f8443ae62e', name='Versilian Studios Chamber Orchestra 2 Community Edition',
               license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://versilian-studios.com/vsco-community/'),
  'vcsl': dict(repo='smpldsnds/sgossner-vcsl', sha='62296c0b7916f273b623513c74b140aa7b9696ee', pages='https://smpldsnds.github.io/sgossner-vcsl/', name='Versilian Community Sample Library (compressed edition)',
               license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://versilian-studios.com/vcsl/'),
  'guitar': dict(repo='freepats/spanish-classical-guitar', sha='6f4eb1b092acc88f5448cea1a0001bd07b971af8', name='FreePats Spanish Classical Guitar',
                 license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/Guitar/acoustic-guitar.html'),
  'sax': dict(repo='sfzinstruments/MTG.SoloSax', sha='b494d256549b3d088fdec176ce82867f8a1f58b2', name='MTG Solo Saxophones (alto) — recordings by MTG, SFZ mapping by kinwie',
              license='CC BY 3.0 (recordings, MTG) / CC BY 4.0 (SFZ edition, kinwie)', licenseUrl='https://creativecommons.org/licenses/by/4.0/', home='https://github.com/sfzinstruments/MTG.SoloSax'),
  'drums': dict(repo='sfzinstruments/virtuosity_drums', sha='9f04cf9a734527edfbb0a4eee1f674e45bbf71bc', name='Virtuosity Drums (Versilian Studios & Karoryfer Samples)',
                license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://github.com/sfzinstruments/virtuosity_drums'),
  'cello': dict(repo='sfzinstruments/karoryfer-bigcat.cello', sha='6fd75fbfc1dbb3109bf26220ba1adea46188a18b', name='Karoryfer x bigcat Cello',
                license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://shop.karoryfer.com/pages/free-karoryfer-x-bigcat-cello'),
  'dbass': dict(repo='sfzinstruments/dsmolken.double-bass', sha='c2985eb647109d2a8f30a70071e3e163339d7396', name="D. Smolken's Double Bass",
                license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://github.com/sfzinstruments/dsmolken.double-bass'),
  # Piano (solo and ensemble): Splendid Grand, compressed edition (M4A served, OGG of the same take analysed),
  # and Salamander key-release / pedal noises.
  'splendid': dict(repo='smpldsnds/sfzinstruments-splendid-grand-piano', sha='009793ebf849aee57f9a213aeaf8f2d1e2178f4f', name='Splendid Grand Piano (compressed edition)',
                   license='Public domain (recordings released by AKAI)', licenseUrl='https://github.com/sfzinstruments/SplendidGrandPiano', home='https://github.com/sfzinstruments/SplendidGrandPiano'),
  'salamander': dict(repo='sfzinstruments/SalamanderGrandPiano', sha='3382bf9496bba2486f5ab0de55a264d1dfc38404', name='Salamander Grand Piano v3 (Alexander Holm) — key and pedal noises',
                     license='CC BY 3.0', licenseUrl='https://creativecommons.org/licenses/by/3.0/', home='https://github.com/sfzinstruments/SalamanderGrandPiano'),
  # Fusion band: electric guitar, electric bass, Rhodes electric piano.
  'eguitar': dict(repo='freepats/electric-guitar-FSBS-clean', sha='192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91', name='FreePats Electric Guitar FSBS (clean)',
                  license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/ElectricGuitar/clean-electric-guitar.html'),
  'swag': dict(repo='sfzinstruments/karoryfer.swagbass', sha='9d10fcae71af1975988ddecd5af1c95d372c7355', name='Karoryfer Swagbass',
               license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://github.com/sfzinstruments/karoryfer.swagbass'),
  'growly': dict(repo='sfzinstruments/karoryfer.growlybass', sha='4f483268fc66b5a6d5781d421c0d11b8d08d3fc6', name='Karoryfer Growlybass (electric bass)',
                 license='Royalty-free for commercial and non-commercial use (LICENSE: CC0 1.0)', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://github.com/sfzinstruments/karoryfer.growlybass'),
  'rhodes': dict(repo='sfzinstruments/jlearman.jRhodes3d', sha='4508215a0ec6613a2af19d6f4dc7b329e0e7bba0', name="jRhodes3d — Jeff Learman's 1977 Rhodes Mark I",
                 license='CC BY 4.0', licenseUrl='https://creativecommons.org/licenses/by/4.0/', home='https://github.com/sfzinstruments/jlearman.jRhodes3d'),
  # Instruments of the world.
  'fluid': dict(repo='gleitz/midi-js-soundfonts', sha='044fab8e1456bfafc5776e86dfd6bb8697149aef', name='FluidR3 GM (Frank Wen), rendered note by note by Benjamin Gleitzman',
                license='CC BY 3.0', licenseUrl='https://creativecommons.org/licenses/by/3.0/us/', home='https://github.com/gleitz/midi-js-soundfonts'),
  'erhu': dict(repo='sfzinstruments/aliexpress-erhu', sha='6615047b2fd06126877483e97b8bb4af9d00b080', name='AliExpress Erhu (sfzinstruments)',
               license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://github.com/sfzinstruments/aliexpress-erhu'),
  'steelpan': dict(repo='sfzinstruments/jlearman.SteelDrum', sha='dc15a36ad69a43b0d240fcbd0cc78fbc61b2b47e', name="Jeff Learman's Steel Drum",
                   license='Unlicense (public domain)', licenseUrl='https://unlicense.org/', home='https://github.com/sfzinstruments/jlearman.SteelDrum'),
  'bagpipe': dict(repo='freepats/bagpipe', sha='496f2f6e82f226d650e270c0f0ad5febbebec249', name='FreePats Bagpipe',
                  license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/Ethnic/bagpipe.html'),
  'ukulele': dict(repo='freepats/ukulele1', sha='86d345f6f7b79a106ace98eca0da19b087786dba', name='FreePats Ukulele',
                  license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/'),
  'accordion': dict(repo='freepats/button-accordion-HN', sha='d70d16456fd99305d1c24c612b205ab38846eb0f', name='FreePats Button Accordion HN',
                    license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/'),
  'worldperc': dict(repo='freepats/world-percussion', sha='e54eb2912a0d6d4444ab205d52f778e27da0fc96', name='FreePats World Percussion',
                    license='CC0 1.0', licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/', home='https://freepats.zenvoid.org/Percussion/world-percussion.html'),
}
for s in SOURCES.values():
  s['urls'] = [f"https://cdn.jsdelivr.net/gh/{s['repo']}@{s['sha']}/", f"https://raw.githubusercontent.com/{s['repo']}/{s['sha']}/"]

NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def note_midi(name):
  m = re.fullmatch(r'([A-Ga-g])([#b]?)(-?\d)', name)
  if not m: raise ValueError(name)
  return 12 * (int(m.group(3)) + 1) + NOTE[m.group(1).upper()] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)

def get(url, rng=None):
  import time, urllib.error
  urls = [url]
  for s in SOURCES.values():
    if url.startswith(s['urls'][0]): urls += [u + url[len(s['urls'][0]):] for u in s['urls'][1:]]
  for attempt in range(6):
    try: return _get(urls[attempt % len(urls)], rng)
    except urllib.error.HTTPError as e:
      if e.code == 404 or attempt == 5: raise
      time.sleep(1 + attempt)

def _get(url, rng=None):
  req = urllib.request.Request(url, headers={'User-Agent': 'sample-catalog-builder'} | ({'Range': f'bytes=0-{rng - 1}'} if rng else {}))
  with urllib.request.urlopen(req, timeout=120) as r: return r.read()

trees = {}
def tree(key):
  if key not in trees:
    s = SOURCES[key]
    p = cache / f"tree-{s['repo'].replace('/', '_')}-{s['sha'][:10]}.json"
    if not p.exists(): p.write_bytes(get(f"https://api.github.com/repos/{s['repo']}/git/trees/{s['sha']}?recursive=1"))
    trees[key] = {x['path']: x.get('size', 0) for x in json.loads(p.read_text())['tree'] if x['type'] == 'blob'}
  return trees[key]

def ckey(key):  # cache entries are per pinned commit: a version bump never reuses old files
  return key + '-' + SOURCES[key]['sha'][:10]

def text(key, path):
  p = cache / (ckey(key) + '__' + re.sub(r'[^\w.-]', '_', path))
  if not p.exists(): p.write_bytes(get(SOURCES[key]['urls'][1] + urllib.parse.quote(path)))
  return p.read_text(errors='replace')

# Sustained WAV zones are fetched only up to this many seconds after the onset
# (HTTP Range); longer notes loop a crossfaded sustain window at run time.
SUSTAIN_SECONDS = 3.6
DECAY_SECONDS = 2.4  # plucked WAV zones (bass pizzicato) ring out well inside this

def wav_header(b):
  """Return (data_offset, channels, rate, bits) of a RIFF/WAVE prefix."""
  assert b[:4] == b'RIFF' and b[8:12] == b'WAVE'
  i, fmt = 12, None
  while i + 8 <= len(b):
    cid, size = b[i:i + 4], struct.unpack('<I', b[i + 4:i + 8])[0]
    if cid == b'fmt ':
      fmt = struct.unpack('<HHIIHH', b[i + 8:i + 24])
      tag = fmt[0] if fmt[0] != 0xFFFE else struct.unpack('<H', b[i + 32:i + 34])[0]
    if cid == b'data': return i + 8, fmt[1], fmt[2], fmt[5] * (1 if tag == 1 else -1), size
    i += 8 + size + (size & 1)
  raise ValueError('no data chunk')

def fetch(key, path, limit_seconds=None):
  """Download (or read cached) bytes, honouring the sustain Range limit for WAV."""
  p = cache / ckey(key) / path
  p.parent.mkdir(parents=True, exist_ok=True)
  url = SOURCES[key]['urls'][0] + urllib.parse.quote(path)
  if not p.exists():
    p.write_bytes(get(url) if not (limit_seconds and path.endswith('.wav')) else get(url, 16384))
  b = p.read_bytes()
  rng = 0
  if limit_seconds and path.endswith('.wav'):
    off, ch, rate, bits, _ = wav_header(b)
    want = off + int((limit_seconds + 1.5) * rate) * ch * abs(bits) // 8  # generous: onset is trimmed later
    full = tree(key)[path]
    rng = want if want < full else 0
    if len(b) < min(want, full):
      b = get(url, rng or None); p.write_bytes(b)
  return b, rng

def decode(b, path):
  if path.endswith('.wav'):
    off, ch, rate, bits, size = wav_header(b)
    isfloat = bits < 0; bits = abs(bits)
    n = (min(len(b), off + size) - off) // (ch * bits // 8)
    raw = b[off:off + n * ch * bits // 8]
    if bits == 16: x = np.frombuffer(raw, '<i2').astype(np.float32) / 32768
    elif bits == 24:
      a = np.frombuffer(raw, np.uint8).reshape(-1, 3).astype(np.int32)
      x = ((a[:, 0] | (a[:, 1] << 8) | (a[:, 2] << 16)) << 8 >> 8).astype(np.float32) / 8388608
    elif bits == 32 and isfloat: x = np.frombuffer(raw, '<f4').astype(np.float32)
    elif bits == 32: x = np.frombuffer(raw, '<i4').astype(np.float32) / 2147483648
    else: raise ValueError(bits)
    return x.reshape(-1, ch).mean(axis=1), rate
  x, rate = sf.read(io.BytesIO(b), dtype='float32', always_2d=True)
  return x.mean(axis=1), rate

def yin_d(seg, tau):
  d = np.mean((seg[:-tau] - seg[tau:]) ** 2) if tau < len(seg) else 1
  return d / (np.mean(seg[:-tau] ** 2) + np.mean(seg[tau:] ** 2) + 1e-12)

def measure_pitch(x, rate, onset, nominal):
  """Refine a nominal MIDI pitch: choose the octave, then the fractional period (YIN, parabolic)."""
  a = onset + int(.12 * rate); seg = x[a:a + int(.5 * rate)]
  if len(seg) < rate * .15: seg = x[onset:onset + int(.5 * rate)]
  seg = seg - seg.mean()
  best = None
  for octave in (12, 0, -12):
    m = nominal + octave
    t0 = rate / (440 * 2 ** ((m - 69) / 12))
    lo, hi = int(t0 * 2 ** (-.75 / 12)) - 2, int(t0 * 2 ** (.75 / 12)) + 3
    if lo < 2 or hi >= len(seg) // 2: continue
    taus = np.arange(lo, hi)
    ds = np.array([yin_d(seg, int(t)) for t in taus])
    i = int(np.argmin(ds)); tau = float(taus[i])
    if 0 < i < len(ds) - 1:
      den = ds[i - 1] - 2 * ds[i] + ds[i + 1]
      if den > 0: tau += .5 * (ds[i - 1] - ds[i + 1]) / den
    cand = (float(ds[i]), 69 + 12 * np.log2(rate / tau / 440))
    if cand[0] < .18: return cand[1], cand[0]
    if best is None or cand[0] < best[0]: best = cand
  return best[1], best[0]

def analyse(key, path, nominal=None, sustain=False, pitched=True):
  try: return _analyse(key, path, nominal, sustain, pitched)
  except Exception as e: raise RuntimeError(f'{key}:{path}: {e}') from e

def _analyse(key, path, nominal, sustain, pitched):
  limit = SUSTAIN_SECONDS if sustain else DECAY_SECONDS if key in ('dbass', 'growly') else None
  b, rng = fetch(key, path, limit)
  x, rate = decode(b, path)
  env = np.sqrt(np.convolve(x * x, np.ones(64) / 64, mode='same'))
  peak = float(env.max()) + 1e-12
  on = int(np.flatnonzero(env > peak * (.01 if sustain else .05))[0])
  # back off to where the envelope first leaves the noise floor
  floor = peak * .002
  while on > 0 and env[on] > floor and on > np.flatnonzero(env > floor)[0]: on -= 1
  onset = max(0, on - int(.002 * rate))
  body = x[onset + int(.03 * rate): onset + int(.45 * rate)]
  rms = float(np.sqrt(np.mean(body ** 2))) + 1e-9
  seconds = len(x) / rate
  if rng:  # fetch exactly onset + SUSTAIN_SECONDS of PCM at run time
    off, ch, _, bits, _ = wav_header(b)
    frames = int(np.ceil((onset / rate + limit) * rate))
    rng = min(rng, off + frames * ch * abs(bits) // 8); seconds = min(seconds, frames / rate)
  r = dict(path=path, onset=round(onset / rate, 4), seconds=round(seconds, 3), rate=rate, rmsDb=round(20 * np.log10(rms), 2),
           peakDb=round(20 * np.log10(float(np.abs(x).max()) + 1e-9), 2), bytes=rng or tree(key)[path], ranged=bool(rng))
  if pitched and nominal is not None:
    m, d = measure_pitch(x, rate, onset, nominal)
    r.update(measured=round(float(m), 3), yin=round(float(d), 3), nominal=nominal)
  return r

# ---------------------------------------------------------------------------
# Zone selection. Each entry: (path, nominal MIDI or None, layer tag, extra)
# ---------------------------------------------------------------------------
def pick(key, folder, rx, keep=None):
  out = []
  for p in sorted(tree(key)):
    if not p.startswith(folder + '/') or '/' in p[len(folder) + 1:]: continue
    m = re.fullmatch(rx, p[len(folder) + 1:])
    if m and (keep is None or keep(m)): out.append((p, m))
  return out

def sfz_regions(key, path):
  s = re.sub(r'//[^\n]*', '', text(key, path)); out = []; group = {}
  for kind, body in re.findall(r'<(\w+)>([^<]*)', s):
    d = dict(re.findall(r'(\w+)=([^\s=]+(?:\s(?![\w$]+=)[^\s=]+)*)', body))
    if kind in ('group', 'global', 'master'): group = d
    elif kind == 'region': out.append(group | d)
  return out

KINDS = {}
def vsco(kind, folder, rx, mode, fill=None, **opt):
  zones = [(p, note_midi(m.group('n')), m.group('v'), None) for p, m in pick('vsco', folder, rx)]
  # fill: another articulation of the same player, used only where a layer has a gap
  fills = [(p, note_midi(m.group('n')), 'fill', dict(fill=True)) for p, m in pick('vsco', *fill)] if fill else []
  KINDS[kind] = dict(src='vsco', mode=mode, zones=zones + fills, **opt)

S = 'sustain'
vsco('violin', 'Strings/Solo Violin/Arco Vib', r'LLVln_ArcoVib_(?P<n>[A-G]#?\d)_(?P<v>[pf])\.wav', S, rel=.2)
vsco('viola', 'Strings/Viola Section/susvib', r'ViolaEns_susvib_(?P<n>[A-G]#?\d)_(?P<v>v\d)_1\.wav', S, rel=.2)
vsco('bass', 'Strings/Solo Contrabass/SusVib', r'BKCtbss_SusVib_(?P<n>[A-G]#?\d)_(?P<v>v\d)_rr1\.wav', S, rel=.22)
vsco('flute', 'Woodwinds/Flute/susvib', r'LDFlute_susvib_(?P<n>[A-G]#?\d)_(?P<v>v\d)_1\.wav', S, rel=.14)
vsco('oboe', 'Woodwinds/Oboe/Vib', r'Oboe_Vib_(?P<n>[A-G]#?\d)_(?P<v>v\d)_Main\.wav', S, rel=.12)
vsco('clarinet', 'Woodwinds/Clarinet/susLong', r'DCClar_susLong_(?P<n>[A-G]#?\d)_(?P<v>v[13])_rr1_sum\.wav', S, rel=.12)
vsco('bassoon', 'Woodwinds/Bassoon/sus', r'PSBassoon_(?P<n>[A-G]#?\d)_(?P<v>v\d)_1\.wav', S, rel=.12)
vsco('horn', 'Brass/F Horn/sus', r'MOHorn_sus_(?P<n>[A-G]#?\d)_(?P<v>v[13])_1\.wav', S, rel=.16,
     fill=('Brass/F Horn/mute', r'MOHorn_mute_(?P<n>[A-G]#?\d)_v1_1\.wav'))  # open sustains skip C4-D5
vsco('trumpet', 'Brass/Trumpet/sus', r'Sum_SHTrumpet_sus_(?P<n>[A-G]#?\d)_(?P<v>v\d)_rr1\.wav', S, rel=.12)
vsco('trombone', 'Brass/Tenor Trombone/sus', r'tenortbn_sus_(?P<n>[A-G]#?\d)_(?P<v>v\d)_1\.wav', S, rel=.14,
     fill=('Brass/Tenor Trombone/vib', r'tenortbn_vib_(?P<n>[A-G]#?\d)_v1_1\.wav'))  # sustains skip F3-C4
vsco('tuba', 'Brass/Tuba/sus', r'Tuba3_sus_(?P<n>[A-G]#?\d)_(?P<v>v[13])_rr1_Mid\.wav', S, rel=.16)

KINDS['cello'] = dict(src='cello', mode=S, rel=.22, zones=[(p, note_midi(m.group('n')), m.group('v'), None)
  for p, m in pick('cello', 'Samples/sus', r'(?P<n>[A-G]b?\d)_(?P<v>mp|mf|f)_d\.wav')])
KINDS['basspizz'] = dict(src='dbass', mode='decay', rel=.12, damp=.14, zones=[(p, note_midi(m.group('n')), m.group('v'), dict(rr=' ab'.index(m.group('rr'))))
  for p, m in pick('dbass', 'pizz', r'pizz_(?P<n>[a-g]#?\d)_(?P<v>[pmf])(?P<rr>a)\.wav')])
KINDS['guitar'] = dict(src='guitar', mode='decay', rel=.25, damp=.35, layers=1, zones=[(p, note_midi(m.group('n')), 'mf', None)
  for p, m in pick('guitar', 'samples', r'(?P<n>[A-G]#?\d)\.flac')])

sax = []
for dyn in 'pf':
  for line in text('sax', f'MTG Solo Saxophones/Data/alt_{dyn}_rr1.txt').splitlines():
    d = dict(re.findall(r'(\w+)=(\S+)', line))
    if 'key' in d:
      sax.append(('MTG Solo Saxophones/Samples/' + d['sample'].replace('$EXT', 'flac'), int(d['key']), dyn, dict(tune=float(d.get('tune', 0)), vol=float(d.get('volume', 0)))))
KINDS['saxophone'] = dict(src='sax', mode=S, rel=.1, zones=sax)

def vcsl(kind, sfz, folder, mode, **opt):
  zones = []
  for r in sfz_regions('vcsl', sfz):
    if 'sample' not in r or 'Releases' in r['sample'] or int(r.get('seq_position', 1)) != 1: continue
    p = folder + '/' + r['sample'].split('/', 1)[1].rsplit('.', 1)[0]
    if p + '.m4a' not in tree('vcsl') or p + '.ogg' not in tree('vcsl'): continue
    v = r.get('hivel') or r.get('xfout_hivel') or '127'
    zones.append((p + '.ogg', int(r['pitch_keycenter']), v, dict(tune=float(r.get('tune', 0)), m4a=p + '.m4a')))
  KINDS[kind] = dict(src='vcsl', mode=mode, zones=zones, **opt)
vcsl('harp', 'Chordophones/Composite Chordophones/Concert Harp.sfz', 'Chordophones/Composite Chordophones/Concert Harp', 'decay', rel=.4, damp=.6)
vcsl('marimba', 'Idiophones/Struck Idiophones/Marimba.sfz', 'Idiophones/Struck Idiophones/Marimba', 'decay', rel=.3, damp=1, trusted=True)
vcsl('timpani', 'Membranophones/Struck Membranophones/Timpani 1 - Hit.sfz', 'Membranophones/Struck Membranophones/Timpani 1', 'decay', rel=.6, damp=1, trusted=True)

# Fusion band. Electric guitar: the bridge-pickup set, first round robin, soft and hard strokes.
KINDS['eguitar'] = dict(src='eguitar', mode='decay', rel=.2, damp=.4, zones=[(p, note_midi(m.group('n')), 'p' if m.group('soft') else 'f', None)
  for p, m in pick('eguitar', 'samples/bridge', r'(?P<n>[A-G]#?\d)_s\d_(?P<soft>soft_)?01\.flac') if note_midi(m.group('n')) >= 40])
# Electric bass: the library names notes an octave above sounding pitch (its "e2" is the open E, MIDI 28).
KINDS['ebass'] = dict(src='growly', mode='decay', rel=.1, damp=.2, zones=[(p, note_midi(m.group('n')) - 12, m.group('v'), None)
  for p, m in pick('growly', 'sustain', r'(?P<n>[a-g]b?\d)_(?P<v>p|f|ff)_rr1\.wav')])
# Slap bass: the thumb's thump on muted strings, alone for dead notes and under every slapped and popped note.
KINDS['bassthump'] = dict(src='swag', mode='oneshot', rel=.08, pitched=False, trim=-11, zones=[(p, None, 'f', dict(rr=int(m.group('r'))))
  for p, m in pick('swag', 'noises', r'noise_mutedslap_rr(?P<r>[1-5])\.wav')])
# Rhodes: three of the five velocity layers, mono set.
KINDS['epiano'] = dict(src='rhodes', mode='decay', rel=.3, damp=.5, zones=[(p, int(m.group('m')), 'v' + m.group('v'), None)
  for p, m in pick('rhodes', 'jRhodes3d-mono', r'A_(?P<m>\d{3})__[A-G]s?\d_(?P<v>[234])\.flac') if 36 <= int(m.group('m')) <= 91])

# Jazz kit: one kind per General-MIDI note the drum engine plays. Overhead
# pair for every piece, plus the close kick / snare mic stacked underneath.
D = 'Samples'
def kit(midi, oh, layers, rr=(1,), close=None, trim=0):
  zones = []
  for v in layers:
    for r in rr:
      p = f'{D}/oh/{oh[0]}/oh_{oh[0]}_{oh[1]}_vl{v}' + (f'_rr{r}' if oh[2] else '') + '.flac'
      if p not in tree('drums'): continue
      stack = None
      if close:
        c = f'{D}/{close[0]}/{close[1]}/{close[0]}_{close[1]}_{close[2]}_vl{v}' + (f'_rr{r}' if close[3] else '') + '.flac'
        stack = c if c in tree('drums') else None
      zones.append((p, None, f'vl{v:02d}', dict(rr=r, stack=stack, stackGainDb=close[4] if close else 0)))
  KINDS[f'drums:{midi}'] = dict(src='drums', mode='oneshot', rel=.08, zones=zones, pitched=False, choke=midi in (42, 44, 46), trim=trim)
kit(38, ('snare', 'center', False), (8, 16, 24, 32), close=('snaremic', 'snare', 'center', False, -6))
kit(36, ('kick', 'snoff', True), (2, 3, 4), (1, 2), close=('kickmic', 'kick', 'snoff', True, -3))
kit(48, ('htom', 'center', False), (5, 9, 13))
kit(41, ('ltom', 'center', False), (5, 9, 13))
# trims: a jazz mix lifts the time-keeping cymbals over the overhead balance
kit(42, ('hh', 'closed', True), (2, 3, 4), (1, 2), trim=3)
kit(44, ('hh', 'pedal', True), (2, 3), (1,), trim=6)
kit(46, ('hh', 'open', True), (2, 3, 4), (1,))
kit(51, ('ride', 'ride', True), (1, 2, 3), (1, 2), trim=4)
kit(53, ('ride', 'bell', True), (2, 3), (1,), trim=2)
kit(49, ('crash', 'crash', True), (2, 3), (1,))

# Instruments of the world. Real recordings of the instrument where a free library has one;
# otherwise the closest relative (see WORLD_VOICES in dist/instruments/world.js for what borrows what).
EDGE, REED, ZITHER, IDIO = 'Aerophones/Edge-blown Aerophones/', 'Aerophones/Free Aerophones/', 'Chordophones/Zithers/', 'Idiophones/'
vcsl('recorder', EDGE + 'Baroque Alto Recorder - SusVib.sfz', EDGE + 'Baroque Alto Recorder', S, rel=.12)
vcsl('tinwhistle', EDGE + 'Baroque Soprano Recorder - Sustain.sfz', EDGE + 'Baroque Soprano Recorder', S, rel=.10)
vcsl('quena', EDGE + 'Baroque Tenor Recorder - SusVib.sfz', EDGE + 'Baroque Tenor Recorder', S, rel=.12)
vcsl('organ', EDGE + 'Pipe Organ - Loud.sfz', EDGE + 'Pipe Organ', S, rel=.45, trusted=True)
vcsl('organpedal', EDGE + 'Pipe Organ - Loud Pedal.sfz', EDGE + 'Pipe Organ', S, rel=.45, trusted=True)
vcsl('harmonica', REED + 'Harmonica-Hohner-Super64 - Vib.sfz', REED + 'Harmonica-Hohner-Super64', S, rel=.10)
vcsl('harpsichord', ZITHER + 'Harpsichord, French.sfz', ZITHER + 'Harpsichord, French', 'decay', rel=.12, damp=.12, trusted=True)
vcsl('guzheng', ZITHER + 'Dan Tranh - Normal.sfz', ZITHER + 'Dan Tranh', 'decay', rel=.5, damp=1.2)
vcsl('mandolin', 'Chordophones/Composite Chordophones/Strumstick.sfz', 'Chordophones/Composite Chordophones/Strumstick', 'decay', rel=.2, damp=.35)
vcsl('kora', 'Chordophones/Composite Chordophones/Folk Harp.sfz', 'Chordophones/Composite Chordophones/Folk Harp', 'decay', rel=.4, damp=.9)
vcsl('kalimba', IDIO + 'Plucked Idiophones/Kalimba, Tanzania.sfz', IDIO + 'Plucked Idiophones/Kalimba, Tanzania', 'decay', rel=.3, damp=1)
vcsl('balafon', IDIO + 'Struck Idiophones/Balafon - Traditional Mallet.sfz', IDIO + 'Struck Idiophones/Balafon', 'decay', rel=.3, damp=1, trusted=True)
vcsl('vibraphone', IDIO + 'Struck Idiophones/Vibraphone - Soft Mallets.sfz', IDIO + 'Struck Idiophones/Vibraphone', 'decay', rel=.4, damp=.6, trusted=True)
vsco('piccolo', 'Woodwinds/Piccolo/Sus', r'piccolo_(?P<n>[A-G]#?\d)_(?P<v>sustain)1\.wav', S, rel=.10)

def fluid(kind, name, low, high, mode, step=3, **opt):
  FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']; zones = []
  for m in range(low, high + 1, step):
    p = f'FluidR3_GM/{name}-mp3/{FLAT[m % 12]}{m // 12 - 1}.mp3'
    if p in tree('fluid'): zones.append((p, m, 'mf', dict(m4a=p)))
  KINDS[kind] = dict(src='fluid', mode=mode, zones=zones, trusted=True, **opt)
fluid('koto', 'koto', 45, 84, 'decay', rel=.4, damp=.9)
fluid('sitar', 'sitar', 36, 78, 'decay', rel=.3, damp=.7)
fluid('banjo', 'banjo', 47, 83, 'decay', rel=.15, damp=.3)
fluid('shamisen', 'shamisen', 47, 80, 'decay', rel=.15, damp=.3)
fluid('dulcimer', 'dulcimer', 47, 86, 'decay', rel=.4, damp=.9)
fluid('celesta', 'celesta', 60, 108, 'decay', rel=.4, damp=.7)
fluid('steelguitar', 'acoustic_guitar_steel', 40, 79, 'decay', rel=.2, damp=.4)
fluid('shakuhachi', 'shakuhachi', 59, 92, S, rel=.14)
fluid('panflute', 'pan_flute', 65, 98, S, rel=.12)
fluid('duduk', 'english_horn', 56, 83, S, rel=.12)
fluid('accordionbass', 'accordion', 33, 63, S, rel=.08)
fluid('taiko', 'taiko_drum', 36, 60, 'decay', step=4, rel=.3, damp=1)

KINDS['erhu'] = dict(src='erhu', mode=S, rel=.14, zones=[(p, note_midi(m.group('n')[0].upper() + m.group('n')[1:]) - 12, 'mf', None)
  for p, m in pick('erhu', 'Samples/sus', r'erhu_(?P<n>[a-g]b?\d)_sus_rr1\.wav') if m.group('n') in ('d5', 'e5', 'gb5', 'a5', 'c6', 'eb6', 'gb6', 'a6')])
KINDS['ukulele'] = dict(src='ukulele', mode='decay', rel=.15, damp=.25, zones=[(p, note_midi(m.group('n')), 'mf', None) for p, m in pick('ukulele', 'samples', r'(?P<n>[A-G]#?\d)\.flac')])
KINDS['accordion'] = dict(src='accordion', mode=S, rel=.08, zones=[(p, note_midi(m.group('n')), 'mf', None) for p, m in sorted((x, re.fullmatch(r'Button Accordion HN (?P<n>[A-G]#?\d)\.flac', x)) for x in tree('accordion') if re.fullmatch(r'Button Accordion HN (?P<n>[A-G]#?\d)\.flac', x))])
KINDS['bagpipe'] = dict(src='bagpipe', mode=S, rel=.03, tol=.7, zones=[(p, note_midi(m.group('n')), 'mf', None) for p, m in pick('bagpipe', 'samples/small', r'(?P<n>[A-G]#?\d)_\d+\.flac')])
KINDS['bagpipedrone'] = dict(src='bagpipe', mode=S, rel=.3, trim=-9, zones=[(p, note_midi(m.group('n')), 'mf', None) for p, m in pick('bagpipe', 'samples/small', r'drone_(?P<n>[A-G]#?\d)_\d+\.flac')])
KINDS['steelpan'] = dict(src='steelpan', mode='decay', trusted=True, rel=.25, damp=.5, zones=[(p, int(m.group('m')), 'v' + m.group('v'), None)
  for p, m in pick('steelpan', 'flac', r'SteelDrum_(?P<m>\d{3})_+[A-G]b?\d_(?P<v>[24])\.flac') if int(m.group('m')) % 2 == 0])
KINDS['didgeridoo'] = dict(src='vcsl', mode=S, rel=.12, trusted=True, zones=[('Aerophones/Lip Aerophones/Didgeridoo/' + n + '.ogg', 37, 'mf', dict(m4a='Aerophones/Lip Aerophones/Didgeridoo/' + n + '.m4a')) for n in ('Didgeridoo1_Sus2_Main', 'Didgeridoo1_Sus3_Main', 'Didgeridoo1_Sus8_Main')])

# Hand drums and the small taiko: one kind per struck note, like the drum kit.
def strokes(kind, src, folder, rx, trim=0):
  KINDS[kind] = dict(src=src, mode='oneshot', rel=.1, pitched=False, trim=trim, zones=[(p, None, 'f', dict(rr=i + 1, m4a=p[:-4] + '.m4a')) for i, (p, m) in enumerate(pick(src, folder, rx))])
DRUM = 'Membranophones/Struck Membranophones/'
strokes('djembe:36', 'worldperc', 'samples/Darbuka', r'doom_01_0[1-4]\.flac', trim=2)
strokes('djembe:41', 'worldperc', 'samples/Conga', r'v3_0[12]_0[12]\.flac', trim=1)
strokes('djembe:48', 'worldperc', 'samples/HighConga', r'v3_0[12]_0[12]\.flac')
strokes('djembe:50', 'worldperc', 'samples/Darbuka', r'tak_02_0[1-4]\.flac')
strokes('taiko:38', 'vcsl', IDIO + 'Struck Idiophones/Claves', r'.*\.ogg', trim=-12)
strokes('taiko:50', 'vcsl', DRUM + 'Snare Drum, Rope Tension/Hi', r'.*\.ogg', trim=-2)
strokes('taiko:53', 'vcsl', DRUM + 'Bongos', r'.*[Hh]i.*\.ogg', trim=-2)

# ---------------------------------------------------------------------------
def run():
  jobs = []
  for kind, k in KINDS.items():
    sustain = k['mode'] == S
    for z in k['zones']:
      jobs.append((kind, k['src'], z[0], z[1], sustain, k.get('pitched', True) and not k.get('trusted')))
      if z[3] and z[3].get('stack'): jobs.append((kind, k['src'], z[3]['stack'], None, False, False))
  with ThreadPoolExecutor(max_workers=8) as pool:
    res = list(pool.map(lambda j: analyse(j[1], j[2], j[3], j[4], j[5]), jobs))
  return {(j[1], j[2]): r for j, r in zip(jobs, res)}

LOSSY = ('vcsl', 'fluid')  # served compressed: the onset is measured in the browser
meas = run()
# Kit gain: the loudest stacked peak of any piece's top layer reaches KIT_PEAK
# after the runtime level (0.42) and the solo master (0.7 * 0.75).
KIT_PEAK = 0.5
def _stack_peak(k, z):
  p = 10 ** (meas[(k['src'], z[0])]['peakDb'] / 20)
  if z[3] and z[3].get('stack'): p += 10 ** ((meas[(k['src'], z[3]['stack'])]['peakDb'] + z[3]['stackGainDb']) / 20)
  return p
kit_peak = max(_stack_peak(k, z) for kind, k in KINDS.items() if kind.startswith('drums:') for z in k['zones'])
KIT_GAIN_DB = round(20 * np.log10(KIT_PEAK / (0.42 * 0.7 * 0.75 * kit_peak)), 2)
VEL_SPLITS = {1: [127], 2: [84, 127], 3: [64, 96, 127], 4: [48, 72, 100, 127]}
catalog = {'version': 1, 'sustainSeconds': SUSTAIN_SECONDS, 'sources': {}, 'kinds': {}}
provenance = {'sources': SOURCES, 'kinds': {}}
problems = []
TARGET_DB = -17.0  # loudest layer's median body RMS after the kind gain
for kind, k in KINDS.items():
  rows = []
  offs = [round(meas[(k['src'], z[0])]['measured'] - z[1]) for z in k['zones'] if z[1] is not None and 'measured' in meas[(k['src'], z[0])]]
  mode = max(set(offs), key=offs.count) if offs else 0
  for path, nominal, tag, extra in k['zones']:
    m = meas[(k['src'], path)]; extra = extra or {}
    root_pitch = nominal
    if nominal is not None:
      if 'measured' in m:
        root_pitch = m['measured']
        if m['yin'] > .3 or abs(root_pitch - nominal - mode) > k.get('tol', .5):
          problems.append((kind, path, m)); continue
      else:
        root_pitch = nominal - extra.get('tune', 0) / 100
    rows.append(dict(tag=tag, root=root_pitch, m=m, extra=extra))
  if not rows: problems.append((kind, 'no zones', None)); continue
  fills = [r for r in rows if r['tag'] == 'fill']; rows = [r for r in rows if r['tag'] != 'fill']
  # Order layer tags by loudness (median RMS), then split the velocity range.
  tags = sorted({r['tag'] for r in rows}, key=lambda t: np.median([r['m']['rmsDb'] for r in rows if r['tag'] == t]))
  if kind.startswith('drums:') and len(tags) > 1: tags = sorted(tags)
  if len(tags) > 4: tags = tags[-4:]
  loud = np.median([r['m']['rmsDb'] + r['extra'].get('vol', 0) for r in rows if r['tag'] == tags[-1]])
  gain_db = TARGET_DB - loud + (k.get('trim', 0))
  if kind.startswith('drums:'):
    # One gain for the whole kit keeps the recorded balance between pieces. Drums
    # are transients, so the kit is set by its loudest peak (overhead + close mic
    # summed) rather than by body RMS: KIT_PEAK at full velocity and volume 0.7.
    gain_db = KIT_GAIN_DB + k.get('trim', 0)
  layers, lv = [], []
  for t in tags:
    zs = []
    members = [r for r in rows if r['tag'] == t]
    level = np.median([r['m']['rmsDb'] for r in members])
    lv.append(round(float(np.median([r['m']['rmsDb'] + r['extra'].get('vol', 0) for r in members]) - loud), 2))
    for f in fills:  # a gap of more than 4 semitones: borrow the fill, level-matched to this layer
      if min(abs(f['root'] - r['root']) for r in members) > 2:
        lower = [r['root'] for r in members if r['root'] < f['root']]; upper = [r['root'] for r in members if r['root'] > f['root']]
        if lower and upper and min(upper) - max(lower) > 4:
          members.append(dict(f, extra=dict(f['extra'], vol=round(level - f['m']['rmsDb'], 2))))
    for r in sorted(members, key=lambda r: (r['root'] or 0, r['extra'].get('rr', 1))):
      m = r['m']; z = {'p': r['m']['path'] if k['src'] not in LOSSY else r['extra']['m4a'], 's': m['onset'], 'l': m['seconds']}
      if k['src'] in LOSSY: z['o'] = m['path']
      if r['root'] is not None: z['r'] = round(float(r['root']), 3)
      if m['ranged']: z['b'] = m['bytes']
      g = r['extra'].get('vol', 0)
      if g: z['g'] = g
      if r['extra'].get('rr', 1) != 1: z['rr'] = r['extra']['rr']
      if r['extra'].get('stack'):
        sm = meas[(k['src'], r['extra']['stack'])]
        z['x'] = [{'p': sm['path'], 's': sm['onset'], 'g': r['extra']['stackGainDb']}]
      zs.append(z)
    layers.append(zs)
  splits = VEL_SPLITS[len(layers)]
  entry = {'src': k['src'], 'mode': k['mode'], 'rel': k['rel'], 'gain': round(gain_db, 2), 'vel': splits, 'lv': lv, 'layers': layers}
  for opt in ('damp', 'choke'):
    if k.get(opt): entry[opt] = k[opt]
  catalog['kinds'][kind] = entry
  def prov(r):
    d = dict(r['m'], tag=r['tag'], root=r['root'])
    if k['src'] in LOSSY: d['runtimePath'] = r['extra']['m4a']  # measured on the OGG, served as the M4A of the same take
    if r['extra'].get('stack'): d['stack'] = dict(meas[(k['src'], r['extra']['stack'])], gainDb=r['extra']['stackGainDb'])
    if r['tag'] == 'fill': d['fill'] = 'used only where a layer has a gap of more than 4 semitones, level-matched'
    return d
  provenance['kinds'][kind] = [prov(r) for r in rows + fills]
# ---------------------------------------------------------------- piano
# The piano engine (dist/audio.js) keeps its own layer mixing, damper and
# pedal model; this writes its manifest with external, pinned zones. Each
# zone gets the trim and level prepare-audio.py used to bake into MP3s:
# onset (2 ms RMS above 1.8 % of the first second's maximum, minus 1.5 ms),
# a length cap, and a peak target over the capped part.
def piano_zone(key, path, cap, target):
  b = fetch(key, path)[0]
  x, rate = sf.read(io.BytesIO(b), dtype='float32', always_2d=True)
  power = np.mean(x * x, axis=1); w = max(1, int(rate * .002))
  rms = np.sqrt(np.convolve(power, np.ones(w) / w, mode='same'))
  ref = float(np.max(rms[:min(len(rms), rate)])); hit = np.flatnonzero(rms > max(ref * .018, 1e-7))
  first = max(0, int(hit[0]) - int(rate * .0015)) if len(hit) else 0
  peak = float(np.max(np.abs(x[first:first + int(rate * cap)])))
  # Runtime onset of a lossy (M4A) zone: SampleBank.measuredOnset (channel 0,
  # 5 % of the first 1.2 s peak, minus 3 ms) plus this correction, measured on the OGG.
  c0 = np.abs(x[:int(rate * 1.2), 0]); idx = np.flatnonzero(c0 > c0.max() * .05)
  m5 = max(0, idx[0] / rate - .003) if len(idx) else 0
  return dict(onset=first / rate, gain=target / peak, seconds=len(x) / rate - first / rate, m5=m5, bytes=len(b))

layers_src = json.loads((root / 'data/audio-source/layers.json').read_text())
downloads = json.loads((root / 'data/audio-source/downloads.json').read_text())
PEDAL_NOISES = ('pedalD1', 'pedalU1', 'pedalU2', 'rel1', 'rel25', 'rel49', 'rel73')  # pedalD2 (0.8 MB) adds little
piano = {'version': 2, 'name': 'Splendid Grand Piano · Steinway', 'recordedVelocityLayers': 4, 'layers': [], 'assets': {},
         'mechanical': {'pedalDown': [], 'pedalUp': [], 'keyRelease': []}}
def asset_id(source): return re.sub(r'[^\w-]', '_', Path(source).stem.replace(' ', '_'))
jobs = []
for layer in layers_src:
  for smp in layer['samples']: jobs.append(('splendid', smp['source'], 12, .55))
for d in downloads:
  if d['file'].endswith('.flac') and Path(d['file']).stem in PEDAL_NOISES:
    jobs.append(('salamander', d['source'], .48 if Path(d['file']).stem.startswith('rel') else .72, .28))
with ThreadPoolExecutor(8) as pool: res = list(pool.map(lambda j: piano_zone(j[0], j[1], j[2], j[3]), jobs))
ptree = {k: tree(k) for k in ('splendid', 'salamander')}
for (key, source, cap, target), m in zip(jobs, res):
  aid = asset_id(source)
  if key == 'splendid':
    served = source[:-4] + '.m4a'
    a = {'id': aid, 'src': key, 'p': served, 'o': source, 'd': round(m['onset'] - m['m5'], 4), 'bytes': ptree[key][served]}
  else:
    a = {'id': aid, 'src': key, 'p': source, 's': round(m['onset'], 4), 'bytes': ptree[key][source]}
  a.update(gain=round(m['gain'], 4), cap=cap, duration=round(min(cap, m['seconds']), 3))
  piano['assets'][aid] = a
for layer in layers_src:
  piano['layers'].append({'id': layer['id'], 'center': layer['center'], 'samples': [{'root': smp['pitch'], 'id': asset_id(smp['source'])} for smp in layer['samples']]})
for aid in piano['assets']:
  if aid.startswith('pedalD'): piano['mechanical']['pedalDown'].append(aid)
  elif aid.startswith('pedalU'): piano['mechanical']['pedalUp'].append(aid)
  elif aid.startswith('rel'): piano['mechanical']['keyRelease'].append(aid)
piano['mechanical']['keyRelease'].sort(key=lambda a: int(a[3:]))
(root / 'dist/audio-manifest.js').write_text('/* Generated by tools/build-sample-catalog.py: piano zones fetched at run time (nothing bundled). */\n'
  'window.PIANO_AUDIO_MANIFEST=' + json.dumps(piano, separators=(',', ':')) + ';\n')
(root / 'data/audio-manifest.json').write_text(json.dumps(piano, indent=2) + '\n')

used = {e['src'] for e in catalog['kinds'].values()} | {'splendid', 'salamander'}
for key in sorted(used):
  s = SOURCES[key]
  catalog['sources'][key] = {'name': s['name'], 'license': s['license'], 'licenseUrl': s['licenseUrl'], 'home': s['home'], 'urls': s['urls']}

(root / 'dist/sample-catalog.js').write_text('/* Generated by tools/build-sample-catalog.py: recorded zones fetched at run time from their publishers (nothing bundled). */\n'
  'window.SAMPLE_CATALOG=' + json.dumps(catalog, separators=(',', ':')) + ';\n')
(root / 'data/audio-source/sample-catalog.json').write_text(json.dumps(provenance, indent=1) + '\n')
summary = {k: dict(layers=len(e['layers']), zones=sum(map(len, e['layers'])), gain=e['gain'],
                   kb=sum(z.get('b') or meas[(e['src'], z.get('o', z['p']))]['bytes'] for L in e['layers'] for z in L) // 1024) for k, e in catalog['kinds'].items()}
print(json.dumps(summary, indent=0))
for p in problems: print('REJECTED', p[0], p[1], p[2] and {x: p[2].get(x) for x in ('nominal', 'measured', 'yin')}, file=sys.stderr)

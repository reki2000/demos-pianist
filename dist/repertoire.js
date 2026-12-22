'use strict';
/* What the chooser knows before an instrument is loaded (window.Repertoire).
 *
 * INSTRUMENTS: order, family, label and number of players.
 * PIECES: [title, composer, seconds, mood, work?, note?] per instrument and song id. `work`
 *   links the same composition on different instruments; note 'excerpt' marks a
 *   shortened version. tools/repertoire-catalog.cjs --check compares this with the songs.
 * PROGRAMS: short concerts across instruments. */
window.Repertoire = (() => {
  const FAMILIES = [['keyboard', 'Keys'], ['strings', 'Strings'], ['woodwinds', 'Woodwinds'], ['brass', 'Brass'], ['percussion', 'Percussion'], ['ensemble', 'Ensembles']];
  const INSTRUMENTS = [
    ['piano', 'Piano', 'keyboard'], ['violin', 'Violin', 'strings'], ['viola', 'Viola', 'strings'], ['cello', 'Cello', 'strings'], ['bass', 'Double Bass', 'strings'], ['guitar', 'Guitar', 'strings'], ['harp', 'Harp', 'strings'],
    ['flute', 'Flute', 'woodwinds'], ['oboe', 'Oboe', 'woodwinds'], ['clarinet', 'Clarinet', 'woodwinds'], ['bassoon', 'Bassoon', 'woodwinds'], ['saxophone', 'Saxophone', 'woodwinds'],
    ['trumpet', 'Trumpet', 'brass'], ['horn', 'Horn', 'brass'], ['trombone', 'Trombone', 'brass'], ['tuba', 'Tuba', 'brass'],
    ['percussion', 'Marimba', 'percussion'], ['drums', 'Jazz Drums', 'percussion'],
    ['quartet', 'String Quartet', 'ensemble', 4], ['windquintet', 'Wind Quintet', 'ensemble', 5], ['brassquintet', 'Brass Quintet', 'ensemble', 5], ['jazzquartet', 'Jazz Quartet', 'ensemble', 4], ['fusion', 'Fusion Band', 'ensemble', 5], ['ensemble', 'Decet', 'ensemble', 10],
  ].map(([id, label, family, players = 1]) => ({ id, label, family, players }));
  const PIECES = /*PIECES*/{
    piano: {
      "hero": ["Heroic Polonaise","Chopin",354,"dramatic"],
      "elise": ["Für Elise","Beethoven",168,"lyrical"],
      "moon": ["Moonlight Sonata · I","Beethoven",364,"calm"],
      "clair": ["Clair de Lune","Debussy",250,"calm"],
      "turkish": ["Rondo alla Turca","Mozart",192,"lively"],
      "prelude": ["Well-Tempered Clavier · Prelude No. 1","Bach",117,"calm","bwv846"],
      "rain": ["Raindrop Prelude","Chopin",272,"lyrical"],
      "revolution": ["Revolutionary Étude","Chopin",141,"dramatic"],
      "fantasy": ["Fantaisie-Impromptu","Chopin",272,"dramatic"],
      "lament": ["Prelude in E minor","Chopin",101,"calm"],
      "entertainer": ["The Entertainer","Joplin",242,"lively","entertainer"],
      "maple": ["Maple Leaf Rag","Joplin",199,"lively","maple"],
      "saints": ["When the Saints Go Marching In","Traditional",93,"lively"],
      "grace": ["Amazing Grace","Traditional",134,"calm"],
      "gymnopedie": ["Gymnopédie No. 1","Satie",205,"calm"],
      "traumerei": ["Träumerei","Schumann",130,"lyrical"],
      "liebestraum": ["Liebestraum No. 3","Liszt",247,"lyrical"],
      "cakewalk": ["Golliwogg's Cakewalk","Debussy",145,"lively"],
    },
    guitar: {
      "asturias": ["Asturias (Leyenda)","Albéniz",334,"dramatic"],
      "recuerdos": ["Recuerdos de la Alhambra","Tárrega",142,"calm"],
      "granada": ["Granada (Serenata)","Albéniz",242,"lyrical"],
      "sevilla": ["Sevilla (Sevillanas)","Albéniz",268,"lively"],
      "capricho": ["Capricho Árabe","Tárrega",187,"lyrical"],
      "andaluza": ["Danza Española No.5 “Andaluza”","Granados",240,"dramatic"],
      "lagrima": ["Lágrima","Tárrega",112,"calm"],
    },
    violin: {
      "air": ["Air (from Orchestral Suite No. 3)","Johann Sebastian Bach",77,"calm"],
      "czardas": ["Csárdás","Vittorio Monti",277,"dramatic"],
      "meditation": ["Méditation (from Thaïs)","Jules Massenet",231,"lyrical"],
      "bach-preludio": ["Preludio (Partita No. 3)","Johann Sebastian Bach",208,"lively"],
    },
    cello: {
      "prelude": ["Prelude","Johann Sebastian Bach",101,"calm","bwv1007"],
      "swan": ["Le Cygne (The Swan), from Le Carnaval des animaux (No. 13)","Camille Saint-Saëns",160,"lyrical"],
      "gigue": ["Gigue","Johann Sebastian Bach",68,"lively"],
      "menuet": ["Menuets I & II","Johann Sebastian Bach",166,"lively","bwv1007-menuets"],
    },
    viola: {
      "faure-apres-un-reve": ["Après un rêve","Gabriel Fauré",149,"calm"],
      "kegelstatt-menuetto": ["“Kegelstatt” Trio — Menuetto","Wolfgang Amadeus Mozart",216,"lyrical"],
      "rameau-sauvages": ["Les Sauvages","Jean-Philippe Rameau",93,"lively"],
    },
    flute: {
      "bach-partita-bourree": ["Partita in A minor — Bourrée anglaise","Johann Sebastian Bach",96,"lively"],
      "faure-pavane": ["Pavane","Gabriel Fauré",154,"calm","pavane"],
      "quantz-capriccio": ["Capriccio in D","Johann Joachim Quantz",94,"lively"],
      "mozart-andante-k315": ["Andante in C for Flute and Orchestra","Wolfgang Amadeus Mozart",256,"lyrical"],
    },
    oboe: {
      "handel-larghetto": ["Sonata in F — Larghetto","George Frideric Handel",111,"calm"],
      "devienne-rondeau": ["Oboe Sonata in F — Rondeau","François Devienne",170,"lively"],
      "rameau-tambourin": ["Tambourin","Jean-Philippe Rameau",86,"lively"],
    },
    clarinet: {
      "mozart-clarinet-larghetto": ["Clarinet Quintet — Larghetto","Wolfgang Amadeus Mozart",306,"calm"],
      "mozart-clarinet-quintet": ["Clarinet Quintet — Allegro","Wolfgang Amadeus Mozart",359,"lyrical"],
      "cavallini-caprice": ["Caprice No. 8","Ernesto Cavallini",74,"dramatic"],
    },
    trumpet: {
      "brandenburg-allegro-assai": ["Brandenburg Concerto No. 2 — Allegro assai","Johann Sebastian Bach",155,"lively"],
      "tenth-regiment": ["Tenth Regiment March","R. B. Hall",105,"lively"],
      "bach-gounod-ave-maria": ["Ave Maria","Bach / Gounod",149,"calm"],
      "neapolitan-dance": ["Neapolitan Dance (Swan Lake)","Pyotr Ilyich Tchaikovsky",74,"lively"],
    },
    bassoon: {
      "mozart-bassoon-andante": ["Bassoon Concerto in B-flat — Andante ma adagio","Wolfgang Amadeus Mozart",208,"calm"],
      "mozart-bassoon-rondo": ["Bassoon Concerto in B-flat — Rondo","Wolfgang Amadeus Mozart",226,"lively"],
      "carmen-entracte": ["Carmen — Entr’acte to Act II","Georges Bizet",104,"lively"],
    },
    horn: {
      "mozart-horn-romanze": ["Horn Concerto No. 3 — Romanze","Wolfgang Amadeus Mozart",241,"lyrical"],
      "mozart-horn-rondo": ["Horn Concerto No. 4 — Rondo","Wolfgang Amadeus Mozart",214,"lively"],
      "strauss-nocturno": ["Nocturno","Franz Strauss",336,"calm"],
    },
    trombone: {
      "saint-saens-romance": ["Romance","Camille Saint-Saëns",290,"calm"],
      "bach-courante-1007": ["Cello Suite No. 1 — Courante","Johann Sebastian Bach",87,"lively"],
      "washington-post": ["The Washington Post","John Philip Sousa",150,"lively"],
    },
    tuba: {
      "mussorgsky-bydlo": ["Pictures at an Exhibition — Bydło","Modest Mussorgsky",155,"calm"],
      "bach-bourrees-tuba": ["Cello Suite No. 3 — Bourrées I & II","Johann Sebastian Bach",96,"lively","bwv1009-bourrees"],
      "mountain-king": ["In the Hall of the Mountain King","Edvard Grieg",139,"dramatic"],
    },
    saxophone: {
      "old-castle": ["Pictures at an Exhibition — The Old Castle","Modest Mussorgsky",229,"calm"],
      "joplin-solace": ["Solace","Scott Joplin",270,"lyrical"],
      "rialto-ripples": ["Rialto Ripples","George Gershwin & Will Donaldson",130,"lively"],
    },
    harp: {
      "harp-prelude": ["Prelude in C Major","Johann Sebastian Bach",117,"calm","bwv846"],
      "harp-arabesque": ["Arabesque No. 1","Claude Debussy",177,"lyrical"],
      "harp-gnossienne": ["Gnossienne No. 1","Erik Satie",247,"calm"],
      "harp-aeolian": ["Étude “Aeolian Harp”","Frédéric Chopin",115,"dramatic"],
    },
    bass: {
      "eccles-largo": ["Sonata in G minor — Largo","Henry Eccles",87,"calm"],
      "eccles-courante": ["Sonata in G minor — Courante","Henry Eccles",63,"lively"],
      "bass-bach-gigue": ["Cello Suite No. 3 — Gigue","Johann Sebastian Bach",123,"lively"],
    },
    percussion: {
      "marimba-invention": ["Invention No. 4 (Marimba)","Johann Sebastian Bach",68,"lively"],
      "marimba-bach-prelude3": ["Cello Suite No. 3 — Prelude","Johann Sebastian Bach",198,"dramatic"],
      "brahms-lullaby": ["Lullaby","Johannes Brahms",104,"calm"],
      "unhatched-chicks": ["Ballet of the Unhatched Chicks","Modest Mussorgsky",74,"lively"],
    },
    drums: {
      "midnight-ride": ["Midnight Ride","Fnesemu Jazz Trio",147,"lively"],
      "four-way-conversation": ["Four-Way Conversation","Fnesemu Jazz Trio",142,"dramatic"],
      "low-tide": ["Low Tide","Fnesemu Jazz Trio",156,"calm"],
    },
    quartet: {
      "eine-kleine": ["Eine kleine Nachtmusik","Wolfgang Amadeus Mozart",321,"lively"],
      "dvorak-american-lento": ["“American” Quartet — Lento","Antonín Dvořák",302,"calm"],
      "dvorak-american-finale": ["“American” Quartet — Finale","Antonín Dvořák",303,"lively"],
    },
    windquintet: {
      "winds-pavane": ["Pavane","Gabriel Fauré",140,"calm","pavane"],
      "anitras-dance": ["Anitra’s Dance","Edvard Grieg",105,"lyrical"],
      "art-of-fugue-9": ["The Art of Fugue — Contrapunctus IX","Johann Sebastian Bach",157,"lively"],
    },
    brassquintet: {
      "beethoven-equale": ["Equale No. 1","Ludwig van Beethoven",121,"calm"],
      "pezel-sonata": ["Sonata No. 24","Johann Christoph Pezel",85,"lyrical"],
      "stars-and-stripes": ["The Stars and Stripes Forever","John Philip Sousa",213,"lively"],
    },
    jazzquartet: {
      "blue-lantern": ["Blue Lantern","Fnesemu Jazz Quartet",241,"lyrical"],
      "after-the-last-train": ["After the Last Train","Fnesemu Jazz Quartet",267,"lively"],
      "snow-on-the-platform": ["Snow on the Platform","Fnesemu Jazz Quartet",264,"calm"],
    },
    fusion: {
      "harbor-glass": ["Harbor Glass","Fnesemu Fusion Band",254,"lively"],
      "copper-evening": ["Copper Evening","Fnesemu Fusion Band",236,"lyrical"],
      "bourree-bwv996": ["Bourrée in E minor","Johann Sebastian Bach",242,"lively","bwv996-bourree"],
    },
    ensemble: {
      "decet-canon": ["Canon in D — Grand Decet","Johann Pachelbel",200,"calm","canon"],
      "ases-death": ["Åse’s Death","Edvard Grieg",217,"calm"],
      "decet-brandenburg": ["Brandenburg Concerto No. 2 — Allegro","Johann Sebastian Bach",284,"lively"],
    },
  }/*END*/;
  const PROGRAMS = [
    { name: 'Bach, five ways', note: 'Harp, cello, violin, marimba, decet', items: ['harp:harp-prelude', 'cello:prelude', 'violin:bach-preludio', 'percussion:marimba-invention', 'ensemble:decet-brandenburg'] },
    { name: 'Late set', note: 'Ragtime to swing', items: ['piano:entertainer', 'saxophone:rialto-ripples', 'drums:midnight-ride', 'jazzquartet:blue-lantern', 'jazzquartet:after-the-last-train'] },
    { name: 'Quiet evening', note: 'Slow and lyrical', items: ['piano:clair', 'cello:swan', 'oboe:handel-larghetto', 'clarinet:mozart-clarinet-larghetto', 'violin:meditation', 'harp:harp-gnossienne'] },
    { name: 'Virtuosos', note: 'Fast hands', items: ['piano:fantasy', 'violin:czardas', 'guitar:asturias', 'clarinet:cavallini-caprice', 'piano:hero'] },
    { name: 'Dances and marches', note: 'Fast and rhythmic', items: ['oboe:rameau-tambourin', 'viola:rameau-sauvages', 'trumpet:neapolitan-dance', 'windquintet:anitras-dance', 'tuba:mountain-king', 'brassquintet:stars-and-stripes'] },
    { name: 'From one to ten', note: 'Solo, quartet, quintets, decet', items: ['guitar:recuerdos', 'quartet:eine-kleine', 'windquintet:art-of-fugue-9', 'brassquintet:pezel-sonata', 'ensemble:decet-canon'] },
  ];
  const label = id => INSTRUMENTS.find(i => i.id === id)?.label || id;
  const pieces = id => Object.entries(PIECES[id] || {}).map(([song, [title, composer, seconds, mood, work, note]]) => ({ instrument: id, id: song, title, composer, seconds, mood, work, note }));
  const all = () => INSTRUMENTS.flatMap(i => pieces(i.id));
  const get = (instrument, song) => pieces(instrument).find(p => p.id === song);
  const versions = p => (p?.work ? all().filter(q => q.work === p.work && !(q.instrument === p.instrument && q.id === p.id)) : []);
  return { FAMILIES, INSTRUMENTS, PIECES, PROGRAMS, label, pieces, all, get, versions, MOODS: ['calm', 'lyrical', 'lively', 'dramatic'] };
})();

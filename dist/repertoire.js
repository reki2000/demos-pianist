'use strict';
/* What the chooser knows before an instrument is loaded (window.Repertoire).
 *
 * INSTRUMENTS: order, family, label and number of players.
 * PIECES: [title, composer, seconds, mood, work?, note?] per instrument and song id. `work`
 *   links the same composition on different instruments; note 'excerpt' marks a
 *   shortened version. tools/repertoire-catalog.cjs --check compares this with the songs.
 * PROGRAMS: short concerts across instruments. */
window.Repertoire = (() => {
  const FAMILIES = [['keyboard', 'Keys'], ['strings', 'Strings'], ['plucked', 'Plucked'], ['woodwinds', 'Woodwinds'], ['brass', 'Brass'], ['percussion', 'Percussion'], ['ensemble', 'Ensembles']];
  const INSTRUMENTS = [
    ['piano', 'Piano', 'keyboard'], ['violin', 'Violin', 'strings'], ['viola', 'Viola', 'strings'], ['cello', 'Cello', 'strings'], ['bass', 'Double Bass', 'strings'], ['guitar', 'Guitar', 'strings'], ['harp', 'Harp', 'strings'],
    ['harpsichord', 'Harpsichord', 'keyboard'], ['organ', 'Organ', 'keyboard'], ['celesta', 'Celesta', 'keyboard'], ['accordion', 'Accordion', 'keyboard'],
    ['gamba', 'Viola da Gamba', 'strings'], ['erhu', 'Erhu', 'strings'], ['morinkhuur', 'Morin Khuur', 'strings'],
    ['mandolin', 'Mandolin', 'plucked'], ['ukulele', 'Ukulele', 'plucked'], ['banjo', 'Banjo', 'plucked'], ['lute', 'Lute', 'plucked'], ['oud', 'Oud', 'plucked'], ['sitar', 'Sitar', 'plucked'], ['shamisen', 'Shamisen', 'plucked'], ['pipa', 'Pipa', 'plucked'], ['balalaika', 'Balalaika', 'plucked'],
    ['koto', 'Koto', 'plucked'], ['guzheng', 'Guzheng', 'plucked'], ['gayageum', 'Gayageum', 'plucked'], ['kora', 'Kora', 'plucked'],
    ['flute', 'Flute', 'woodwinds'], ['oboe', 'Oboe', 'woodwinds'], ['clarinet', 'Clarinet', 'woodwinds'], ['bassoon', 'Bassoon', 'woodwinds'], ['saxophone', 'Saxophone', 'woodwinds'],
    ['piccolo', 'Piccolo', 'woodwinds'], ['recorder', 'Recorder', 'woodwinds'], ['tinwhistle', 'Tin Whistle', 'woodwinds'], ['shakuhachi', 'Shakuhachi', 'woodwinds'], ['bansuri', 'Bansuri', 'woodwinds'], ['dizi', 'Dizi', 'woodwinds'], ['panflute', 'Panpipes', 'woodwinds'], ['duduk', 'Duduk', 'woodwinds'], ['bagpipe', 'Bagpipes', 'woodwinds'], ['harmonica', 'Harmonica', 'woodwinds'],
    ['trumpet', 'Trumpet', 'brass'], ['horn', 'Horn', 'brass'], ['trombone', 'Trombone', 'brass'], ['tuba', 'Tuba', 'brass'], ['alphorn', 'Alphorn', 'brass'], ['didgeridoo', 'Didgeridoo', 'brass'],
    ['percussion', 'Marimba', 'percussion'], ['drums', 'Jazz Drums', 'percussion'],
    ['vibraphone', 'Vibraphone', 'percussion'], ['steelpan', 'Steelpan', 'percussion'], ['balafon', 'Balafon', 'percussion'], ['kalimba', 'Kalimba', 'percussion'], ['dulcimer', 'Hammered Dulcimer', 'percussion'], ['taiko', 'Taiko', 'percussion'], ['djembe', 'Djembe', 'percussion'], ['tabla', 'Tabla', 'percussion'],
    ['quartet', 'String Quartet', 'ensemble', 4], ['windquintet', 'Wind Quintet', 'ensemble', 5], ['brassquintet', 'Brass Quintet', 'ensemble', 5], ['jazzquartet', 'Jazz Quartet', 'ensemble', 4], ['fusion', 'Fusion Band', 'ensemble', 5], ['ensemble', 'Decet', 'ensemble', 10],
    ['pianotrio', 'Piano Trio', 'ensemble', 3], ['baroque', 'Baroque Ensemble', 'ensemble', 4], ['dixieland', 'Dixieland Band', 'ensemble', 6], ['tango', 'Tango Quintet', 'ensemble', 5], ['klezmer', 'Klezmer Band', 'ensemble', 5], ['bluegrass', 'Bluegrass Band', 'ensemble', 5],
    ['celtic', 'Irish Session', 'ensemble', 4], ['andean', 'Andean Group', 'ensemble', 4], ['sankyoku', 'Sankyoku Trio', 'ensemble', 3], ['silkbamboo', 'Silk and Bamboo', 'ensemble', 4], ['hindustani', 'Hindustani Ensemble', 'ensemble', 4], ['westafrican', 'West African Ensemble', 'ensemble', 4],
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
      "saints": ["When the Saints Go Marching In","Traditional",93,"lively","saints"],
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
      "dash-for-the-door": ["Dash for the Door","Fnesemu Jazz Quartet",190,"lively"],
      "salt-on-the-rim": ["Salt on the Rim","Fnesemu Jazz Quartet",205,"lively"],
      "night-shift": ["Night Shift at the Foundry","Fnesemu Jazz Quartet",194,"lively"],
      "carousel-no-brakes": ["Carousel with No Brakes","Fnesemu Jazz Quartet",166,"lively"],
      "blackout-on-sixth": ["Blackout on Sixth","Fnesemu Jazz Quartet",168,"dramatic"],
    },
    fusion: {
      "harbor-glass": ["Harbor Glass","Fnesemu Fusion Band",254,"lively"],
      "copper-evening": ["Copper Evening","Fnesemu Fusion Band",236,"lyrical"],
      "bourree-bwv996": ["Bourrée in E minor","Johann Sebastian Bach",242,"lively","bwv996-bourree"],
      "redline": ["Redline","Fnesemu Fusion Band",186,"dramatic"],
      "paper-kites": ["Paper Kites at Noon","Fnesemu Fusion Band",211,"lively"],
      "odd-socks": ["Odd Socks","Fnesemu Fusion Band",202,"lively"],
      "last-bus": ["Last Bus, First Light","Fnesemu Fusion Band",186,"dramatic"],
      "turbine": ["Turbine","Fnesemu Fusion Band",201,"lively"],
    },
    ensemble: {
      "decet-canon": ["Canon in D — Grand Decet","Johann Pachelbel",200,"calm","canon"],
      "ases-death": ["Åse’s Death","Edvard Grieg",217,"calm"],
      "decet-brandenburg": ["Brandenburg Concerto No. 2 — Allegro","Johann Sebastian Bach",284,"lively"],
    },
    mandolin: {
      "gervasio": ["Sonata per camera (Gimo 144) — Allegro","Giovanni Battista Gervasio",163,"lively"],
      "giuliano": ["Sonata in E — Largo","Giuseppe Giuliano",139,"calm"],
      "santa-lucia": ["Santa Lucia","Teodoro Cottrau",118,"lyrical","santalucia"],
    },
    ukulele: {
      "pokarekare": ["Pōkarekare Ana","Traditional (Aotearoa New Zealand)",156,"lyrical"],
      "susanna": ["Oh! Susanna","Stephen Foster",88,"lively","susanna"],
      "porch": ["Porch Swing Rag","Fnesemu Recital",93,"lively"],
    },
    banjo: {
      "cripple-creek": ["Cripple Creek","Traditional (Appalachia)",83,"lively","cripplecreek"],
      "old-folks": ["Old Folks at Home","Stephen Foster",117,"lyrical"],
      "devils-dream": ["The Devil’s Dream","Traditional (Ireland and New England)",117,"lively"],
    },
    lute: {
      "milan-pavana": ["Pavana II","Luis de Milán",133,"calm"],
      "bwv999": ["Prelude in D minor, BWV 999","Johann Sebastian Bach",82,"dramatic","bwv999"],
      "greensleeves": ["Greensleeves","Traditional (England)",80,"lyrical","greensleeves"],
    },
    oud: {
      "courtyard": ["Courtyard at Dusk (Taqsim and Dance in Hijaz)","Fnesemu Recital",118,"lyrical"],
      "samai": ["Samai of the Blue Tiles","Fnesemu Recital",86,"calm"],
      "longa": ["Longa for a Fast Horse","Fnesemu Recital",94,"lively"],
    },
    sitar: {
      "yaman": ["Raga Yaman — Alap and Jor","Traditional raga",176,"calm"],
      "bhairavi": ["Raga Bhairavi — Gat in Teental","Traditional raga",95,"lively"],
      "boat-dhun": ["Boatman’s Dhun","Fnesemu Recital",107,"lyrical"],
    },
    shamisen: {
      "sedo-no-danbatake": ["Sedo no Danbatake","Traditional (Japan)",180,"lyrical"],
      "nihonbashi": ["O-Edo Nihonbashi","Traditional (Japan)",121,"calm"],
      "snow-hands": ["Snow on Both Hands","Fnesemu Recital",90,"dramatic"],
    },
    pipa: {
      "kangding": ["Kangding Love Song","Traditional (Sichuan)",101,"lyrical","kangding"],
      "horsemen": ["Horsemen at the River Pass","Fnesemu Recital",82,"dramatic"],
      "moon-boats": ["Moonlit Boats","Fnesemu Recital",109,"calm"],
    },
    balalaika: {
      "korobeiniki": ["Korobeiniki","Traditional (Russia)",127,"lively","korobeiniki"],
      "samovar": ["Samovar Waltz","Fnesemu Recital",102,"lyrical"],
      "troika": ["Three Horses, One Sleigh","Fnesemu Recital",78,"lively"],
    },
    koto: {
      "kurokami": ["Kurokami (Black Hair)","Traditional (Japan)",177,"calm","kurokami"],
      "echigo-jishi": ["Echigo-jishi","Traditional (Japan)",119,"lively","echigo"],
      "frost-bridge": ["Frost on the Bridge","Fnesemu Recital",113,"dramatic"],
    },
    guzheng: {
      "nine-bridges": ["Snow on Nine Bridges","Fnesemu Recital",163,"lyrical"],
      "lantern-river": ["Lanterns on the River","Fnesemu Recital",111,"calm"],
      "spring-storm": ["Spring Storm","Fnesemu Recital",82,"lively"],
    },
    gayageum: {
      "arirang": ["Arirang","Traditional (Korea)",122,"lyrical","arirang"],
      "sanjo": ["Little Sanjo","Fnesemu Recital",116,"dramatic"],
      "crane-field": ["Cranes in the Rice Field","Fnesemu Recital",74,"calm"],
    },
    kora: {
      "river-morning": ["Morning on the Gambia River","Fnesemu Recital",142,"lyrical"],
      "wedding-road": ["The Wedding Road","Fnesemu Recital",99,"lively"],
      "praise": ["Praise for a Quiet Man","Fnesemu Recital",119,"calm"],
    },
    gamba: {
      "faronell": ["Faronell’s Division on a Ground (La Folia)","Michel Farinel",211,"dramatic"],
      "simon": ["Old Simon the King","Anonymous (England)",132,"lively"],
      "kuhnel": ["Sonata No. 6 — Slow movement","August Kühnel",95,"calm"],
    },
    erhu: {
      "moon-spring": ["Lamp by the Second Bridge","Fnesemu Recital",176,"calm"],
      "grassland": ["Horses Let Loose","Fnesemu Recital",93,"lively"],
      "kangding-erhu": ["Kangding Love Song","Traditional (Sichuan)",111,"lyrical","kangding"],
    },
    morinkhuur: {
      "long-song": ["Song of the Wide Sky","Fnesemu Recital",149,"calm"],
      "canter": ["The Brown Horse Canters","Fnesemu Recital",89,"lively"],
      "largo": ["Largo, from the New World Symphony","Antonín Dvořák",150,"lyrical"],
    },
    harpsichord: {
      "tendres-plaintes": ["Les Tendres Plaintes","Jean-Philippe Rameau",182,"calm"],
      "scythes": ["La Marche des Scythes","Joseph-Nicolas-Pancrace Royer",178,"dramatic"],
      "k491": ["Sonata in D major, K. 491","Domenico Scarlatti",147,"lively"],
    },
    organ: {
      "bwv565": ["Toccata and Fugue in D minor, BWV 565","Johann Sebastian Bach",479,"dramatic","bwv565"],
      "widor-adagio": ["Adagio, from Symphony No. 5","Charles-Marie Widor",152,"calm"],
      "gigout-toccata": ["Toccata in B minor","Eugène Gigout",190,"lively"],
    },
    celesta: {
      "old-french": ["Old French Song","Pyotr Ilyich Tchaikovsky",120,"lyrical"],
      "shchedryk": ["Shchedryk (Carol of the Bells)","Mykola Leontovych",108,"lively"],
      "gymnopedie-2": ["Gymnopédie No. 2","Erik Satie",165,"calm"],
    },
    accordion: {
      "bethena": ["Bethena","Scott Joplin",265,"lyrical"],
      "thunder": ["Thunder and Lightning","Johann Strauss II",155,"lively"],
      "sa-taille": ["Sa taille","Erik Satie",63,"calm"],
    },
    piccolo: {
      "quantz-variations": ["Minuetto with Variations","Johann Joachim Quantz",253,"calm"],
      "fife-set": ["Yankee Doodle and The Girl I Left Behind Me","Traditional (fife tunes)",170,"lively"],
      "water-of-tyne": ["The Water of Tyne","Traditional (Northumbria)",163,"lyrical"],
    },
    recorder: {
      "marcello-ciaccona": ["Ciaccona in F","Benedetto Marcello",203,"dramatic"],
      "hwv369-larghetto": ["Sonata in F, HWV 369 — Larghetto","George Frideric Handel",107,"calm"],
      "hwv365-allegro": ["Sonata in C, HWV 365 — Allegro","George Frideric Handel",92,"lively"],
    },
    tinwhistle: {
      "swallows-tail": ["The Swallow’s Tail and The Star of Munster","Traditional (Ireland)",159,"lively"],
      "eileen-aroon": ["Eileen Aroon","Traditional (Ireland)",141,"lyrical"],
      "carolans-concerto": ["O’Carolan’s Concerto","Turlough O’Carolan",150,"lively"],
    },
    shakuhachi: {
      "kappore": ["Kappore","Traditional (Japan)",164,"lively"],
      "toryanse": ["Tōryanse","Traditional (Japan)",114,"lyrical"],
      "mist": ["Mountain in Mist","Fnesemu Recital",134,"calm"],
    },
    bansuri: {
      "bhupali": ["Raga Bhupali — Alap","Traditional raga",162,"calm"],
      "cowherd": ["The Cowherd’s Noon","Fnesemu Recital",135,"lively"],
      "river-lullaby": ["Lullaby for the Ferry","Fnesemu Recital",88,"lyrical"],
    },
    dizi: {
      "molihua-dizi": ["Mo Li Hua (Jasmine Flower)","Traditional (Jiangsu)",135,"lyrical","molihua"],
      "partridge": ["Partridges in the Bamboo","Fnesemu Recital",78,"lively"],
      "autumn-pavilion": ["Autumn at the Pavilion","Fnesemu Recital",130,"calm"],
    },
    panflute: {
      "condor": ["El Cóndor Pasa","Daniel Alomía Robles",188,"lyrical","condor"],
      "salt-road": ["Carnival on the Salt Road","Fnesemu Recital",79,"lively"],
      "londonderry": ["Londonderry Air","Traditional (Ireland)",148,"calm","londonderry"],
    },
    duduk: {
      "apricot": ["Under the Apricot Tree","Fnesemu Recital",127,"calm"],
      "round-dance": ["Round Dance at the Threshing Floor","Fnesemu Recital",111,"lively"],
      "letter-home": ["A Letter Home","Fnesemu Recital",86,"lyrical"],
    },
    bagpipe: {
      "amazing-grace": ["Amazing Grace","John Newton / Traditional",147,"lyrical","amazinggrace"],
      "highland-laddie": ["New Highland Laddie","Traditional (Scotland and Northumbria)",100,"lively"],
      "garryowen": ["Garryowen","Traditional (Ireland)",105,"lively"],
    },
    harmonica: {
      "red-river": ["Red River Valley","Traditional (North America)",148,"lyrical","redriver"],
      "susanna-harp": ["Oh! Susanna","Stephen Foster",73,"lively","susanna"],
      "freight": ["Night Freight Blues","Fnesemu Recital",168,"dramatic"],
    },
    didgeridoo: {
      "red-dust": ["Red Dust Walking","Fnesemu Recital",113,"lively"],
      "night-ground": ["Night Ground","Fnesemu Recital",171,"calm"],
      "kangaroo": ["Three Jumps and a Rest","Fnesemu Recital",70,"lively"],
    },
    alphorn: {
      "evening-ranz": ["Evening Call to the Herd","Fnesemu Recital",171,"calm"],
      "cheese-dance": ["Dance for the First Cheese","Fnesemu Recital",72,"lively"],
      "two-valleys": ["Echo Between Two Valleys","Fnesemu Recital",108,"lyrical"],
    },
    vibraphone: {
      "gymnopedie-3": ["Gymnopédie No. 3","Erik Satie",145,"calm"],
      "easy-winners": ["The Easy Winners","Scott Joplin",219,"lively"],
      "blue-hour": ["The Blue Hour, Four Mallets","Fnesemu Recital",109,"lyrical"],
    },
    steelpan: {
      "harbour-calypso": ["Harbour Calypso","Fnesemu Recital",89,"lively"],
      "santa-lucia-pan": ["Santa Lucia","Teodoro Cottrau",113,"lyrical","santalucia"],
      "pineapple-rag": ["Pineapple Rag","Scott Joplin",224,"lively","pineapple"],
    },
    balafon: {
      "market": ["Market Day","Fnesemu Recital",82,"lively"],
      "rain-counting": ["Counting the First Rain","Fnesemu Recital",88,"calm"],
      "masks": ["Dance of the Tall Masks","Fnesemu Recital",83,"dramatic"],
    },
    kalimba: {
      "canon": ["Canon, for Thumbs","Johann Pachelbel",131,"lyrical","canon"],
      "scarborough": ["Scarborough Fair","Traditional (England)",101,"calm"],
      "tin-roof": ["Rain on a Tin Roof","Fnesemu Recital",72,"lively"],
    },
    dulcimer: {
      "soldiers-joy": ["Soldier’s Joy","Traditional (Britain and America)",82,"lively","soldiersjoy"],
      "planxty-irwin": ["Planxty Irwin","Turlough O’Carolan",109,"lyrical","irwin"],
      "attic-window": ["Attic Window, Winter","Fnesemu Recital",110,"calm"],
    },
    taiko: {
      "festival-float": ["Festival Float","Fnesemu Recital",102,"lively"],
      "slow-tide": ["Slow Tide","Fnesemu Recital",211,"calm"],
      "four-winds": ["Four Winds","Fnesemu Recital",85,"dramatic"],
    },
    djembe: {
      "harvest": ["Harvest Call","Fnesemu Recital",102,"lively"],
      "moon-circle": ["Moon Circle","Fnesemu Recital",103,"dramatic"],
      "old-path": ["The Old Path","Fnesemu Recital",94,"calm"],
    },
    tabla: {
      "teental-kayda": ["Teental — Theka, Kayda and Tihai","Traditional forms",123,"lively"],
      "rupak": ["Rupak in Moonlight","Fnesemu Recital",155,"calm"],
      "keherwa": ["Keherwa for a Fast Train","Fnesemu Recital",84,"dramatic"],
    },
    pianotrio: {
      "gassenhauer-1": ["Trio in B-flat, Op. 11 — Allegro con brio","Ludwig van Beethoven",402,"dramatic"],
      "gassenhauer-3": ["Trio in B-flat, Op. 11 — Theme and Variations","Ludwig van Beethoven",355,"lively"],
      "songs-my-mother": ["Songs My Mother Taught Me","Antonín Dvořák",118,"calm"],
    },
    baroque: {
      "village-1": ["Premier Balet de Village — I","Joseph Bodin de Boismortier",153,"lively"],
      "village-3": ["Premier Balet de Village — III","Joseph Bodin de Boismortier",94,"lively"],
      "larghetto": ["Sonata in C, HWV 365 — Larghetto","George Frideric Handel",120,"calm"],
    },
    dixieland: {
      "saints": ["When the Saints Go Marching In","Traditional (New Orleans)",135,"lively","saints"],
      "pineapple": ["Pineapple Rag","Scott Joplin",204,"lively","pineapple"],
      "levee-moon": ["Levee Moon","Fnesemu Recital",205,"calm"],
    },
    tango: {
      "corner-lamp": ["Corner Lamp","Fnesemu Recital",128,"dramatic"],
      "river-milonga": ["Milonga of the Tin Houses","Fnesemu Recital",82,"lively"],
      "vals-balcony": ["Vals for an Empty Balcony","Fnesemu Recital",82,"lyrical"],
    },
    klezmer: {
      "hava-nagila": ["Hava Nagila","Traditional (Hasidic nigun)",133,"lively"],
      "grandmothers-waltz": ["Grandmother’s Kitchen Waltz","Fnesemu Recital",109,"lyrical"],
      "broken-chair": ["Freylekhs for a Broken Chair","Fnesemu Recital",75,"lively"],
    },
    bluegrass: {
      "soldiers-joy-band": ["Soldier’s Joy","Traditional (Britain and America)",147,"lively","soldiersjoy"],
      "red-river-band": ["Red River Valley","Traditional (North America)",135,"lyrical","redriver"],
      "gravel-road": ["Gravel Road Breakdown","Fnesemu Recital",77,"lively"],
    },
    celtic: {
      "reels": ["The Swallow’s Tail and The Star of Munster","Traditional (Ireland)",190,"lively"],
      "planxty": ["Planxty Irwin","Turlough O’Carolan",199,"calm","irwin"],
      "banish-misfortune": ["Banish Misfortune","Traditional (Ireland)",103,"lively"],
    },
    andean: {
      "condor-band": ["El Cóndor Pasa","Daniel Alomía Robles",134,"lyrical","condor"],
      "potato-market": ["Potato Market Huayno","Fnesemu Recital",79,"lively"],
      "cold-lake": ["Song for a Cold Lake","Fnesemu Recital",97,"calm"],
    },
    sankyoku: {
      "kurokami-trio": ["Kurokami (Black Hair)","Traditional (Japan)",184,"calm","kurokami"],
      "echigo-trio": ["Echigo-jishi","Traditional (Japan)",114,"lively","echigo"],
      "sakura": ["Sakura","Traditional (Japan)",179,"lyrical"],
    },
    silkbamboo: {
      "molihua-ensemble": ["Mo Li Hua (Jasmine Flower)","Traditional (Jiangsu)",128,"lyrical","molihua"],
      "teahouse": ["Second Pot of Tea","Fnesemu Recital",85,"lively"],
      "rain-canal": ["Rain on the Canal","Fnesemu Recital",119,"calm"],
    },
    hindustani: {
      "yaman-gat": ["Raga Yaman — Alap and Gat","Traditional raga",135,"lyrical"],
      "monsoon": ["First Monsoon Cloud","Fnesemu Recital",111,"lively"],
      "last-lamp": ["Last Lamp of the Evening","Traditional raga (Bhairavi)",137,"calm"],
    },
    westafrican: {
      "homecoming": ["The Day Everyone Came Home","Fnesemu Recital",97,"lively"],
      "cradle": ["Cradle Under the Mango Tree","Fnesemu Recital",78,"calm"],
      "long-shadow": ["Long Shadow Dance","Fnesemu Recital",62,"dramatic"],
    },
  }/*END*/;
  const PROGRAMS = [
    { name: 'Bach, five ways', note: 'Harp, cello, violin, marimba, decet', items: ['harp:harp-prelude', 'cello:prelude', 'violin:bach-preludio', 'percussion:marimba-invention', 'ensemble:decet-brandenburg'] },
    { name: 'Late set', note: 'Ragtime to swing', items: ['piano:entertainer', 'saxophone:rialto-ripples', 'drums:midnight-ride', 'jazzquartet:blue-lantern', 'jazzquartet:after-the-last-train'] },
    { name: 'Fast set', note: 'Jazz and fusion at full tilt', items: ['jazzquartet:dash-for-the-door', 'fusion:redline', 'jazzquartet:salt-on-the-rim', 'fusion:odd-socks', 'jazzquartet:blackout-on-sixth', 'fusion:turbine'] },
    { name: 'Quiet evening', note: 'Slow and lyrical', items: ['piano:clair', 'cello:swan', 'oboe:handel-larghetto', 'clarinet:mozart-clarinet-larghetto', 'violin:meditation', 'harp:harp-gnossienne'] },
    { name: 'Virtuosos', note: 'Fast hands', items: ['piano:fantasy', 'violin:czardas', 'guitar:asturias', 'clarinet:cavallini-caprice', 'piano:hero'] },
    { name: 'Dances and marches', note: 'Fast and rhythmic', items: ['oboe:rameau-tambourin', 'viola:rameau-sauvages', 'trumpet:neapolitan-dance', 'windquintet:anitras-dance', 'tuba:mountain-king', 'brassquintet:stars-and-stripes'] },
    { name: 'From one to ten', note: 'Solo, quartet, quintets, decet', items: ['guitar:recuerdos', 'quartet:eine-kleine', 'windquintet:art-of-fugue-9', 'brassquintet:pezel-sonata', 'ensemble:decet-canon'] },
    { name: 'Around the world', note: 'Ten countries, ten players', items: ['oud:samai', 'kora:river-morning', 'sitar:yaman', 'pipa:kangding', 'shamisen:nihonbashi', 'gayageum:arirang', 'morinkhuur:canter', 'balalaika:korobeiniki', 'bagpipe:highland-laddie', 'steelpan:harbour-calypso'] },
    { name: 'East Asian evening', note: 'Silk strings and bamboo', items: ['koto:kurokami', 'shakuhachi:mist', 'erhu:moon-spring', 'guzheng:lantern-river', 'silkbamboo:molihua-ensemble', 'sankyoku:echigo-trio', 'taiko:festival-float'] },
    { name: 'Village dance', note: 'Bands to dance to', items: ['celtic:reels', 'klezmer:hava-nagila', 'bluegrass:soldiers-joy-band', 'andean:potato-market', 'tango:river-milonga', 'dixieland:saints'] },
    { name: 'Before the piano', note: 'Lute, viol, harpsichord, organ', items: ['lute:milan-pavana', 'gamba:faronell', 'recorder:marcello-ciaccona', 'harpsichord:tendres-plaintes', 'baroque:village-1', 'organ:bwv565'] },
  ];
  const label = id => INSTRUMENTS.find(i => i.id === id)?.label || id;
  const pieces = id => Object.entries(PIECES[id] || {}).map(([song, [title, composer, seconds, mood, work, note]]) => ({ instrument: id, id: song, title, composer, seconds, mood, work, note }));
  const all = () => INSTRUMENTS.flatMap(i => pieces(i.id));
  const get = (instrument, song) => pieces(instrument).find(p => p.id === song);
  const versions = p => (p?.work ? all().filter(q => q.work === p.work && !(q.instrument === p.instrument && q.id === p.id)) : []);
  return { FAMILIES, INSTRUMENTS, PIECES, PROGRAMS, label, pieces, all, get, versions, MOODS: ['calm', 'lyrical', 'lively', 'dramatic'] };
})();

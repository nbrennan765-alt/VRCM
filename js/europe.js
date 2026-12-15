// ============================================================
// europe.js — the 4 new countries (0.5): 8 leagues × 20 clubs.
// All FICTIONAL: made-up club names (a city + a word), original badges drawn by teams.js,
// made-up league and cup names. No real club names, crests or league branding.
//
// Each club: [id, name, short, main colour, second colour, away colour, strength, shape, badge symbol, extras]
//   shape: 's' = shield, 'r' = round · extras: stripes (striped kit), venue (stadium size), ground, city
// ============================================================

const S = 's', R = 'r';
const ST = { stripes: true };

// ---------- SPAIN ----------
const ESP1 = [   // Primera Liga
  ['mwhi', 'Madrid White CF', 'MWH', '#ffffff', '#1e1b4b', '#312e81', 91, S, 'crown', { venue: 'elite', ground: 'Estadio Blanco' }],
  ['bcnu', 'Barcelona United', 'BCU', '#a50044', '#1d4ed8', '#facc15', 90, R, 'sunburst', { ...ST, venue: 'elite', ground: 'Estadi del Mar' }],
  ['matl', 'Madrid Atlas', 'MAT', '#cb3524', '#ffffff', '#1e3a8a', 86, S, 'bolt', ST],
  ['vilt', 'Villarreal Town', 'VIL', '#facc15', '#1e3a8a', '#1e3a8a', 82, R, 'gem'],
  ['bilb', 'Bilbao United', 'BIL', '#dc2626', '#ffffff', '#111827', 81, S, 'anchor', ST],
  ['sseb', 'San Sebastián FC', 'SSB', '#1d4ed8', '#ffffff', '#f97316', 81, S, 'wave', { ...ST, city: 'San Sebastián' }],
  ['sevc', 'Seville City', 'SEV', '#ffffff', '#dc2626', '#dc2626', 80, S, 'compass'],
  ['sevg', 'Seville Green', 'SVG', '#15803d', '#ffffff', '#facc15', 79, R, 'leaf', ST],
  ['vlnc', 'Valencia City', 'VAL', '#ffffff', '#111111', '#f97316', 78, S, 'castle'],
  ['giro', 'Girona Town', 'GIR', '#dc2626', '#ffffff', '#1e3a8a', 77, S, 'key', ST],
  ['vigo', 'Vigo Atlantic', 'VIG', '#7dd3fc', '#ffffff', '#1e3a8a', 74, R, 'ship'],
  ['pamp', 'Pamplona Red', 'PAM', '#b91c1c', '#1e3a8a', '#ffffff', 73, S, 'chevrons'],
  ['mall', 'Mallorca Island', 'MAL', '#dc2626', '#111111', '#ffffff', 72, R, 'sunburst'],
  ['geta', 'Getafe Blue', 'GET', '#1d4ed8', '#ffffff', '#dc2626', 72, S, 'arrows'],
  ['vall', 'Vallecas FC', 'VLC', '#ffffff', '#dc2626', '#111111', 71, S, 'bolt'],
  ['bcnb', 'Barcelona Blue', 'BCB', '#1d4ed8', '#ffffff', '#facc15', 71, R, 'wing', ST],
  ['vito', 'Vitoria Blue', 'VIT', '#1e40af', '#ffffff', '#f97316', 70, S, 'mountain', ST],
  ['lpal', 'Canary Islands FC', 'CAN', '#facc15', '#1d4ed8', '#1d4ed8', 70, R, 'star'],
  ['lega', 'Leganés Town', 'LEG', '#1d4ed8', '#ffffff', '#16a34a', 69, S, 'horseshoe', ST],
  ['vlld', 'Valladolid Purple', 'VLD', '#ffffff', '#6d28d9', '#6d28d9', 68, S, 'laurel', ST],
];
const ESP2 = [   // Segunda Liga
  ['coru', 'Coruña Blue', 'COR', '#1d4ed8', '#ffffff', '#111827', 70, S, 'tower', ST],
  ['vlev', 'Valencia East', 'VLE', '#9f1239', '#1d4ed8', '#ffffff', 69, S, 'wave', ST],
  ['ovie', 'Oviedo Blue', 'OVI', '#1d4ed8', '#ffffff', '#facc15', 69, S, 'key'],
  ['gijo', 'Gijón Stripes', 'GIJ', '#dc2626', '#ffffff', '#1e3a8a', 69, S, 'wave', ST],
  ['gran', 'Granada Red', 'GRA', '#dc2626', '#ffffff', '#1e3a8a', 69, S, 'castle'],
  ['elch', 'Elche Green', 'ELC', '#ffffff', '#16a34a', '#16a34a', 68, R, 'tree'],
  ['zara', 'Zaragoza City', 'ZAR', '#ffffff', '#1d4ed8', '#111827', 68, S, 'gem'],
  ['mala', 'Málaga Coast', 'MLG', '#60a5fa', '#ffffff', '#111827', 68, R, 'sunburst', ST],
  ['cadi', 'Cádiz Yellow', 'CAD', '#facc15', '#1d4ed8', '#1d4ed8', 68, R, 'ship'],
  ['alme', 'Almería Red', 'ALM', '#dc2626', '#ffffff', '#111827', 68, S, 'arrows', ST],
  ['sant', 'Santander Green', 'SAN', '#15803d', '#ffffff', '#111827', 67, R, 'anchor'],
  ['tene', 'Tenerife Island', 'TEN', '#ffffff', '#1d4ed8', '#1d4ed8', 66, R, 'mountain'],
  ['hues', 'Huesca Town', 'HUE', '#1e3a8a', '#9f1239', '#f8fafc', 65, S, 'mountain', ST],
  ['eibr', 'Eibar Town', 'EIB', '#1e3a8a', '#9f1239', '#facc15', 65, R, 'gear', ST],
  ['cast', 'Castellón Black', 'CAS', '#ffffff', '#111111', '#facc15', 65, S, 'chevrons', ST],
  ['cord', 'Córdoba Green', 'CRD', '#16a34a', '#ffffff', '#111827', 64, S, 'leaf', ST],
  ['burg', 'Burgos Black', 'BRG', '#ffffff', '#111111', '#dc2626', 64, S, 'castle'],
  ['alba', 'Albacete Town', 'ALB', '#ffffff', '#111111', '#dc2626', 64, R, 'horseshoe'],
  ['murc', 'Murcia City', 'MUR', '#dc2626', '#ffffff', '#1e3a8a', 64, S, 'sunburst'],
  ['mira', 'Miranda Red', 'MIR', '#dc2626', '#111111', '#ffffff', 63, R, 'bridge'],
];

// ---------- GERMANY ----------
const GER1 = [   // Erste Liga
  ['munr', 'Munich Red', 'MUN', '#dc2626', '#ffffff', '#1e3a8a', 91, R, 'mountain', { venue: 'elite', ground: 'Munich Arena' }],
  ['dory', 'Dortmund Yellow', 'DOR', '#facc15', '#111111', '#111111', 86, R, 'bolt', { venue: 'elite', ground: 'Ruhr Arena' }],
  ['leve', 'Leverkusen FC', 'LEV', '#dc2626', '#111111', '#ffffff', 86, S, 'compass'],
  ['leip', 'Leipzig City', 'LEP', '#ffffff', '#dc2626', '#1e3a8a', 83, R, 'gem'],
  ['fran', 'Frankfurt FC', 'FRA', '#111111', '#dc2626', '#ffffff', 80, S, 'bridge'],
  ['stut', 'Stuttgart Swabia', 'STU', '#ffffff', '#dc2626', '#dc2626', 80, S, 'horseshoe'],
  ['frei', 'Freiburg Forest', 'FRE', '#dc2626', '#111111', '#ffffff', 77, R, 'tree'],
  ['wolf', 'Wolfsburg Green', 'WOB', '#16a34a', '#ffffff', '#1e3a8a', 76, S, 'castle'],
  ['glad', 'Gladbach Green', 'GLA', '#ffffff', '#15803d', '#111111', 76, S, 'leaf'],
  ['bere', 'Berlin East', 'BEE', '#dc2626', '#ffffff', '#facc15', 74, S, 'gear'],
  ['hoff', 'Sinsheim FC', 'SIN', '#1d4ed8', '#ffffff', '#111111', 74, S, 'chevrons'],
  ['brem', 'Bremen River', 'BRM', '#16a34a', '#ffffff', '#f97316', 74, S, 'key'],
  ['main', 'Mainz FC', 'MAI', '#dc2626', '#ffffff', '#111111', 73, R, 'flame'],
  ['augs', 'Augsburg City', 'AUG', '#ffffff', '#dc2626', '#16a34a', 72, R, 'laurel'],
  ['hamn', 'Hamburg North', 'HHN', '#ffffff', '#1e3a8a', '#dc2626', 72, S, 'wave'],
  ['koln', 'Cologne City', 'KOL', '#ffffff', '#dc2626', '#dc2626', 72, S, 'tower'],
  ['heid', 'Heidenheim Town', 'HEI', '#dc2626', '#1e3a8a', '#ffffff', 71, S, 'arrows'],
  ['boch', 'Bochum Blue', 'BOC', '#1d4ed8', '#ffffff', '#facc15', 70, R, 'torch'],
  ['hamh', 'Hamburg Harbour', 'HHB', '#78350f', '#ffffff', '#111111', 70, R, 'ship'],
  ['kiel', 'Kiel Coast', 'KIE', '#1d4ed8', '#ffffff', '#dc2626', 69, R, 'anchor'],
];
const GER2 = [   // Zweite Liga
  ['gels', 'Gelsenkirchen Blue', 'GEL', '#1d4ed8', '#ffffff', '#ffffff', 72, R, 'crown'],
  ['berb', 'Berlin Blue', 'BEB', '#1d4ed8', '#ffffff', '#ffffff', 71, S, 'star', ST],
  ['hann', 'Hannover Red', 'HAN', '#dc2626', '#16a34a', '#111111', 69, R, 'leaf'],
  ['dues', 'Düsseldorf Rhine', 'DUS', '#dc2626', '#ffffff', '#111111', 69, S, 'wave'],
  ['nurn', 'Nuremberg Red', 'NUR', '#9f1239', '#111111', '#ffffff', 68, S, 'castle'],
  ['kais', 'Kaiserslautern Red', 'KAI', '#dc2626', '#ffffff', '#111111', 68, S, 'mountain'],
  ['karl', 'Karlsruhe Blue', 'KAR', '#1d4ed8', '#ffffff', '#dc2626', 67, R, 'sunburst'],
  ['pade', 'Paderborn Town', 'PAD', '#1e3a8a', '#111111', '#ffffff', 67, S, 'chevrons', ST],
  ['darm', 'Darmstadt Blue', 'DAR', '#1d4ed8', '#ffffff', '#111111', 67, S, 'gem'],
  ['magd', 'Magdeburg Blue', 'MAG', '#1d4ed8', '#ffffff', '#dc2626', 66, S, 'ship'],
  ['biel', 'Bielefeld Blue', 'BIE', '#1d4ed8', '#111111', '#ffffff', 66, R, 'key'],
  ['dres', 'Dresden Yellow', 'DRE', '#facc15', '#111111', '#ffffff', 66, S, 'bridge'],
  ['fuer', 'Fürth Green', 'FUR', '#ffffff', '#16a34a', '#16a34a', 65, R, 'arrows'],
  ['elve', 'Elversberg Village', 'ELV', '#ffffff', '#111111', '#1d4ed8', 65, R, 'tree'],
  ['brun', 'Brunswick Yellow', 'BRS', '#facc15', '#1d4ed8', '#1d4ed8', 65, S, 'torch'],
  ['rost', 'Rostock Sea', 'ROS', '#1d4ed8', '#ffffff', '#dc2626', 65, R, 'wave'],
  ['muns', 'Münster Green', 'MST', '#16a34a', '#ffffff', '#111111', 64, S, 'tower'],
  ['duis', 'Duisburg Blue', 'DUI', '#1d4ed8', '#ffffff', '#111111', 64, S, 'anchor', ST],
  ['ulmt', 'Ulm Town', 'ULM', '#ffffff', '#111111', '#dc2626', 63, R, 'compass'],
  ['rege', 'Regensburg Red', 'REG', '#dc2626', '#ffffff', '#111111', 63, S, 'horseshoe'],
];

// ---------- ITALY ----------
const ITA1 = [   // Prima Serie
  ['milb', 'Milan Blues', 'MIB', '#1d4ed8', '#111111', '#ffffff', 89, S, 'bolt', { ...ST, venue: 'elite', ground: 'Milano Arena' }],
  ['milr', 'Milan Reds', 'MLR', '#dc2626', '#111111', '#ffffff', 88, S, 'flame', { ...ST, venue: 'elite', ground: 'Milano Arena' }],
  ['napb', 'Naples Blue', 'NAP', '#38bdf8', '#ffffff', '#1e3a8a', 87, R, 'mountain'],
  ['turs', 'Turin Stripes', 'TUS', '#ffffff', '#111111', '#facc15', 87, S, 'gem', ST],
  ['berg', 'Bergamo FC', 'BGM', '#1d4ed8', '#111111', '#ffffff', 84, S, 'laurel', ST],
  ['romi', 'Rome Imperial', 'ROI', '#9f1239', '#facc15', '#ffffff', 83, S, 'torch'],
  ['roms', 'Rome Sky', 'RSK', '#7dd3fc', '#ffffff', '#111111', 81, R, 'sunburst'],
  ['bolo', 'Bologna City', 'BOL', '#dc2626', '#1e3a8a', '#ffffff', 80, S, 'tower'],
  ['flor', 'Florence Purple', 'FLO', '#6d28d9', '#ffffff', '#ffffff', 79, S, 'key'],
  ['como', 'Como Lake', 'COM', '#1d4ed8', '#ffffff', '#facc15', 78, R, 'wave'],
  ['turm', 'Turin Maroon', 'TUM', '#7f1d1d', '#ffffff', '#ffffff', 74, S, 'horseshoe'],
  ['udin', 'Udine Friuli', 'UDI', '#ffffff', '#111111', '#facc15', 73, S, 'castle', ST],
  ['geno', 'Genoa Harbour', 'GEN', '#9f1239', '#1e3a8a', '#ffffff', 70, S, 'anchor'],
  ['sard', 'Sardinia Island', 'SAR', '#9f1239', '#1e3a8a', '#ffffff', 69, R, 'ship'],
  ['parm', 'Parma City', 'PAR', '#ffffff', '#111111', '#facc15', 69, S, 'crown'],
  ['sass', 'Sassuolo Green', 'SAS', '#16a34a', '#111111', '#ffffff', 69, R, 'leaf', ST],
  ['lecc', 'Lecce South', 'LEC', '#facc15', '#dc2626', '#ffffff', 68, S, 'sunburst', ST],
  ['vero', 'Verona City', 'VER', '#1e3a8a', '#facc15', '#ffffff', 68, R, 'bridge'],
  ['crem', 'Cremona Town', 'CRE', '#9ca3af', '#dc2626', '#ffffff', 67, S, 'tower'],
  ['pisa', 'Pisa Tower', 'PIS', '#1e3a8a', '#111111', '#ffffff', 67, S, 'tower', ST],
];
const ITA2 = [   // Seconda Serie
  ['veni', 'Venice Lagoon', 'VEN', '#111111', '#f97316', '#16a34a', 68, R, 'ship'],
  ['empo', 'Empoli Blue', 'EMP', '#1d4ed8', '#ffffff', '#ffffff', 68, S, 'chevrons'],
  ['monz', 'Monza Red', 'MON', '#dc2626', '#ffffff', '#ffffff', 68, S, 'bolt'],
  ['pale', 'Palermo Pink', 'PAL', '#f9a8d4', '#111111', '#111111', 68, R, 'sunburst'],
  ['sapr', 'Genoa Hoops', 'GHP', '#1d4ed8', '#ffffff', '#ffffff', 67, S, 'compass'],
  ['spez', 'Spezia Port', 'SPE', '#ffffff', '#111111', '#facc15', 67, R, 'anchor'],
  ['bari', 'Bari South', 'BAR', '#dc2626', '#ffffff', '#ffffff', 66, S, 'wave'],
  ['fros', 'Frosinone Yellow', 'FRO', '#facc15', '#1d4ed8', '#1d4ed8', 66, S, 'arrows'],
  ['mode', 'Modena Gold', 'MOD', '#facc15', '#1d4ed8', '#1d4ed8', 65, R, 'gear'],
  ['sale', 'Salerno Garnet', 'SLR', '#7f1d1d', '#ffffff', '#ffffff', 65, S, 'castle'],
  ['bres', 'Brescia Blue', 'BSC', '#1d4ed8', '#ffffff', '#ffffff', 64, S, 'chevrons'],
  ['catz', 'Catanzaro Red', 'CTZ', '#dc2626', '#facc15', '#ffffff', 64, R, 'flame'],
  ['regg', 'Reggio Emilia', 'REM', '#7f1d1d', '#ffffff', '#ffffff', 64, S, 'key'],
  ['cese', 'Cesena Coast', 'CES', '#ffffff', '#111111', '#111111', 64, R, 'wave'],
  ['padu', 'Padua City', 'PDU', '#ffffff', '#dc2626', '#dc2626', 64, S, 'laurel'],
  ['carr', 'Carrara Marble', 'CRR', '#facc15', '#1d4ed8', '#ffffff', 63, S, 'gem'],
  ['bolz', 'Bolzano Alps', 'BLZ', '#ffffff', '#dc2626', '#111111', 63, R, 'mountain'],
  ['pesc', 'Pescara Sea', 'PES', '#ffffff', '#1d4ed8', '#1d4ed8', 63, S, 'ship', ST],
  ['avel', 'Avellino Green', 'AVE', '#16a34a', '#ffffff', '#ffffff', 63, S, 'tree'],
  ['mant', 'Mantua Red', 'MAN', '#dc2626', '#ffffff', '#ffffff', 63, R, 'bridge'],
];

// ---------- FRANCE ----------
const FRA1 = [   // Première Ligue
  ['parc', 'Paris Capital', 'PAC', '#1e3a8a', '#dc2626', '#ffffff', 91, R, 'star', { venue: 'elite', ground: 'Stade Capitale' }],
  ['mars', 'Marseille White', 'MRS', '#ffffff', '#38bdf8', '#1e3a8a', 84, S, 'anchor', { venue: 'elite', ground: 'Stade du Vieux-Port' }],
  ['mona', 'Monaco Coast', 'MCO', '#dc2626', '#ffffff', '#111111', 83, S, 'gem'],
  ['lill', 'Lille North', 'LIL', '#dc2626', '#1e3a8a', '#ffffff', 82, R, 'compass'],
  ['lyon', 'Lyon City', 'LYO', '#ffffff', '#1d4ed8', '#dc2626', 82, S, 'bridge'],
  ['nice', 'Nice Riviera', 'NIC', '#dc2626', '#111111', '#ffffff', 80, S, 'sunburst', ST],
  ['lens', 'Lens Gold', 'LEN', '#facc15', '#dc2626', '#111111', 80, R, 'torch'],
  ['renn', 'Rennes Brittany', 'REN', '#dc2626', '#111111', '#ffffff', 79, S, 'laurel'],
  ['stra', 'Strasbourg Alsace', 'STR', '#1d4ed8', '#ffffff', '#ffffff', 78, S, 'tower'],
  ['brst', 'Brest Harbour', 'BRT', '#dc2626', '#ffffff', '#111111', 75, R, 'ship'],
  ['toul', 'Toulouse Purple', 'TOU', '#6d28d9', '#ffffff', '#ffffff', 75, S, 'key'],
  ['nant', 'Nantes Yellow', 'NAN', '#facc15', '#16a34a', '#16a34a', 73, R, 'chevrons'],
  ['auxe', 'Auxerre Burgundy', 'AUX', '#ffffff', '#1d4ed8', '#1d4ed8', 72, S, 'grapes'],
  ['sain', 'Saint-Étienne Green', 'STE', '#16a34a', '#ffffff', '#ffffff', 72, R, 'horseshoe', { city: 'Saint-Étienne' }],
  ['havr', 'Le Havre Sky', 'LHA', '#7dd3fc', '#1e3a8a', '#ffffff', 71, R, 'wave', { city: 'Le Havre' }],
  ['pars', 'Paris South', 'PSO', '#1e3a8a', '#7dd3fc', '#ffffff', 71, S, 'bolt'],
  ['ange', 'Angers Town', 'ANG', '#111111', '#ffffff', '#ffffff', 70, S, 'castle', ST],
  ['lori', 'Lorient Orange', 'LOR', '#f97316', '#111111', '#ffffff', 70, R, 'anchor'],
  ['metz', 'Metz Maroon', 'MET', '#7f1d1d', '#ffffff', '#ffffff', 70, S, 'gear'],
  ['mont', 'Montpellier Sun', 'MPL', '#f97316', '#1e3a8a', '#ffffff', 69, R, 'star'],
];
const FRA2 = [   // Seconde Ligue
  ['reim', 'Reims Champagne', 'REI', '#dc2626', '#ffffff', '#ffffff', 70, S, 'grapes'],
  ['bord', 'Bordeaux Navy', 'BOR', '#1e3a8a', '#ffffff', '#ffffff', 69, S, 'grapes'],
  ['caen', 'Caen Normandy', 'CAE', '#1d4ed8', '#dc2626', '#ffffff', 66, S, 'castle'],
  ['cler', 'Clermont Volcano', 'CLE', '#dc2626', '#1e3a8a', '#ffffff', 66, S, 'flame'],
  ['guin', 'Guingamp Red', 'GUI', '#dc2626', '#111111', '#ffffff', 65, R, 'leaf'],
  ['gren', 'Grenoble Alps', 'GRN', '#1d4ed8', '#ffffff', '#ffffff', 65, R, 'mountain'],
  ['bast', 'Corsica Blue', 'CBL', '#1d4ed8', '#ffffff', '#ffffff', 65, S, 'sunburst'],
  ['troy', 'Troyes Blue', 'TRO', '#1d4ed8', '#ffffff', '#ffffff', 65, S, 'key'],
  ['ajac', 'Corsica Red', 'COS', '#dc2626', '#ffffff', '#ffffff', 64, R, 'ship'],
  ['amie', 'Amiens Picardy', 'AMI', '#ffffff', '#111111', '#1d4ed8', 64, S, 'tower'],
  ['soch', 'Sochaux Gold', 'SOC', '#facc15', '#1e3a8a', '#1e3a8a', 64, R, 'gear'],
  ['dunk', 'Dunkirk Port', 'DUN', '#1d4ed8', '#ffffff', '#ffffff', 64, R, 'anchor'],
  ['nanc', 'Nancy Lorraine', 'NCY', '#dc2626', '#ffffff', '#ffffff', 64, S, 'laurel'],
  ['pauf', 'Pau Pyrenees', 'PAU', '#facc15', '#1d4ed8', '#1d4ed8', 63, S, 'mountain'],
  ['anne', 'Annecy Lake', 'ANN', '#dc2626', '#ffffff', '#ffffff', 63, R, 'wave'],
  ['lava', 'Laval Orange', 'LAV', '#f97316', '#111111', '#ffffff', 63, S, 'bridge'],
  ['souf', 'Saint-Ouen FC', 'SOU', '#16a34a', '#ffffff', '#ffffff', 63, S, 'bolt', { city: 'Saint-Ouen' }],
  ['lman', 'Le Mans Speed', 'LMS', '#dc2626', '#facc15', '#ffffff', 63, R, 'chevrons', { city: 'Le Mans' }],
  ['rode', 'Rodez Red', 'ROD', '#dc2626', '#facc15', '#ffffff', 62, R, 'arrows'],
  ['boul', 'Boulogne Sea', 'BLG', '#dc2626', '#111111', '#ffffff', 62, S, 'wave'],
];

const club = (div) => ([id, name, short, c1, c2, alt, strength, shape, sym, extra = {}]) =>
  ({ id, name, short, c1, c2, alt, strength, shape: shape === R ? 'round' : 'shield', sym, ...extra, div });

// div ids: England = 1 + 2 (in teams.js) · Spain 3 + 4 · Germany 5 + 6 · Italy 7 + 8 · France 9 + 10
export const EUROPE_CLUBS = [
  ...ESP1.map(club(3)), ...ESP2.map(club(4)),
  ...GER1.map(club(5)), ...GER2.map(club(6)),
  ...ITA1.map(club(7)), ...ITA2.map(club(8)),
  ...FRA1.map(club(9)), ...FRA2.map(club(10)),
];

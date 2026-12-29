// ============================================================
// shop.js — the VRCM Store: what you can buy with coins.
// Coins: you start with 1000 and get 50 free coins every day
// (a new day starts at 12 am UK time).
// Bundles cost real money (shown in £ / € / $). Payments are NOT switched on yet:
// there is no payment account, so the Store says so instead of pretending to charge.
// Everything here is an original VRCM design.
//   Boot designs: main colour + accent stripes + lace panel/heel + soleplate
//   (new boot SHAPES will be added here too)
// ============================================================

export const START_COINS = 1000;

export const SHOP_BOOTS = [
  { id: 'volt', name: 'Volt Strike', price: 300, upper: 0xd9ff1f, accent: 0x111111, panel: 0x9fbf10, plate: 0x111111 },
  { id: 'ice', name: 'Ice', price: 350, upper: 0xe0f2fe, accent: 0x0ea5e9, panel: 0x7dd3fc, plate: 0x0c4a6e },
  { id: 'inferno', name: 'Inferno', price: 450, upper: 0xef4444, accent: 0xfacc15, panel: 0xb91c1c, plate: 0x111111 },
  { id: 'pinkflash', name: 'Pink Flash', price: 450, upper: 0xf472b6, accent: 0xffffff, panel: 0xbe185d, plate: 0x111827 },
  { id: 'emerald', name: 'Emerald', price: 600, upper: 0x10b981, accent: 0xfacc15, panel: 0x047857, plate: 0x064e3b },
  { id: 'galaxy', name: 'Galaxy', price: 800, upper: 0x4c1d95, accent: 0x22d3ee, panel: 0x7c3aed, plate: 0x0f172a },
  { id: 'midnight', name: 'Midnight Gold', price: 1000, upper: 0x111111, accent: 0xfacc15, panel: 0x262626, plate: 0xca8a04 },
  { id: 'chrome', name: 'Chrome', price: 1500, upper: 0xcbd5e1, accent: 0x111111, panel: 0x94a3b8, plate: 0x334155 },
  // 0.8
  { id: 'arctic', name: 'Arctic', price: 400, upper: 0xf8fafc, accent: 0x64748b, panel: 0xcbd5e1, plate: 0xe2e8f0 },
  { id: 'mint', name: 'Mint', price: 450, upper: 0xa7f3d0, accent: 0x0f766e, panel: 0x5eead4, plate: 0x134e4a },
  { id: 'sunset', name: 'Sunset', price: 500, upper: 0xfb923c, accent: 0xf472b6, panel: 0xc2410c, plate: 0x1f2937 },
  { id: 'toxic', name: 'Toxic', price: 550, upper: 0x111111, accent: 0x84cc16, panel: 0x1a2e05, plate: 0x84cc16 },
  { id: 'royal', name: 'Royal', price: 650, upper: 0x1d4ed8, accent: 0xfacc15, panel: 0x1e3a8a, plate: 0x0f172a },
  { id: 'lava', name: 'Lava', price: 750, upper: 0x1c1917, accent: 0xf97316, panel: 0x7c2d12, plate: 0xea580c },
  // GIFT ONLY for now (not in the Store, the owner doesn't get it automatically): send it from the Helper Dashboard
  { id: 'crownstorm', name: 'Crown Storm', price: 900, giftOnly: true, upper: 0x09090d, accent: 0x8b5cf6, panel: 0x111111, plate: 0xe5e7eb,
    pattern: 'crownstorm', studs: 0x9333ea, laces: 0x111111, gloss: true },
  // (3.0) GIVEAWAY boots (gift only: never in the Store — send them from the Helper Dashboard)
  { id: 'goldtouch', name: 'Golden Touch', price: 900, giftOnly: true, upper: 0xcf9a1c, accent: 0x111111, panel: 0x8f6611, plate: 0x111111, studs: 0x111111, laces: 0x111111, gloss: true },
  { id: 'auroraedge', name: 'Aurora', price: 900, giftOnly: true, shape: 'edge', pattern: 'edge', upper: 0x0f3d3e, accent: 0x5eead4, panel: 0x0f3d3e, plate: 0x0b1d2a },
  // (2.0) EDGE BOOTS: the Edge shape (laceless, knit collar, piped top, bands round the front) — only in these
  // Store designs, for coins (it isn't a free shape in the Locker). The black + red one is AJayy's and Doxyy's only.
  { id: 'edgefrost', name: 'Edge Frost', price: 1200, shape: 'edge', pattern: 'edge', upper: 0xf1f5f9, accent: 0x38bdf8, panel: 0xf1f5f9, plate: 0xcbd5e1 },
  { id: 'edgevolt', name: 'Edge Volt', price: 1200, shape: 'edge', pattern: 'edge', upper: 0x0d0d10, accent: 0xd9ff1f, panel: 0x0d0d10, plate: 0x0b0b10 },
  { id: 'edgepink', name: 'Edge Pink', price: 1200, shape: 'edge', pattern: 'edge', upper: 0xf472b6, accent: 0xffffff, panel: 0xf472b6, plate: 0x1f2937 },
  { id: 'edgeocean', name: 'Edge Ocean', price: 1300, shape: 'edge', pattern: 'edge', upper: 0x0b1d4a, accent: 0x22d3ee, panel: 0x0b1d4a, plate: 0x0b1d4a },
  { id: 'edgeember', name: 'Edge Ember', price: 1300, shape: 'edge', pattern: 'edge', upper: 0xea580c, accent: 0x111111, panel: 0xea580c, plate: 0x111111 },
  { id: 'edgeroyal', name: 'Edge Royal', price: 1500, shape: 'edge', pattern: 'edge', upper: 0x4c1d95, accent: 0xfacc15, panel: 0x4c1d95, plate: 0x1e1b4b },
  // (2.0) ONLY FOR AJayy (A-0) and Doxyy (B-3): never in the Store, never on the Helper Dashboard, can't be gifted to
  // anyone else (main.js takes it away from any other player ID). It comes with its own shape (Edge).
  // (2.0) VIPER set — also only for AJayy and Doxyy (with the Viper gloves and the Viper backwards cap)
  { id: 'viperboot', name: 'Viper', price: 0, giftOnly: true, exclusive: ['A-0', 'B-3'], shape: 'viper', pattern: 'viper',
    upper: 0x0e0f12, accent: 0x39d353, second: 0x0c6b4e, panel: 0x0e0f12, plate: 0x0b0b10, laces: 0x16171a },
  { id: 'crimsonedge', name: 'Crimson Edge', price: 0, giftOnly: true, exclusive: ['A-0', 'B-3'], shape: 'edge', pattern: 'edge',
    upper: 0x0d0d10, accent: 0xe8262b, panel: 0x0d0d10, plate: 0x0b0b10 },
  // OG Bundle only (not sold for coins)
  { id: 'ogboot', name: 'OG Camo', bundle: 'og', upper: 0x4b4b4b, accent: 0xc8101b, panel: 0x141414, plate: 0x141414, pattern: 'ogcamo' },
];

// premium balls (the 5 starter balls are in ball.js)
export const SHOP_BALLS = [
  { id: 'golden', name: 'Golden', desc: 'Gold & black', price: 700, base: '#facc15', panel: '#111111', seam: '#854d0e' },
  { id: 'galaxyball', name: 'Galaxy', desc: 'Space purple', price: 600, base: '#312e81', panel: '#0f172a', seam: '#6366f1', accent: '#22d3ee' },
  { id: 'frost', name: 'Frost', desc: 'White & ice blue', price: 400, base: '#f8fafc', panel: '#38bdf8', seam: '#cbd5e1', accent: '#e0f2fe' },
  // 0.8
  { id: 'neonball', name: 'Neon', desc: 'Lime & black', price: 450, base: '#d9ff1f', panel: '#111111', seam: '#4d7c0f' },
  { id: 'ruby', name: 'Ruby', desc: 'White & ruby red', price: 500, base: '#f8fafc', panel: '#be123c', seam: '#881337', accent: '#fda4af' },
  { id: 'ocean', name: 'Ocean', desc: 'Sea blue', price: 550, base: '#0ea5e9', panel: '#0c4a6e', seam: '#082f49', accent: '#7dd3fc' },
  { id: 'sunsetball', name: 'Sunset', desc: 'Orange, pink & gold', price: 600, base: '#fb923c', panel: '#db2777', seam: '#7c2d12', accent: '#fde047' },
  // GIFT ONLY for now (send them from the Helper Dashboard): white match balls with painted blades
  { id: 'blueblade', name: 'Blue Blade', desc: 'White, navy & sky blue', price: 600, giftOnly: true, base: '#f3f3f1', panel: '#f3f3f1', seam: '#cfd1d5',
    pattern: 'blades', blades: ['#0b1d4a', '#1d4ed8', '#38bdf8'] },
  { id: 'redblade', name: 'Red Blade', desc: 'White, red & black', price: 600, giftOnly: true, base: '#f3f3f1', panel: '#f3f3f1', seam: '#cfd1d5',
    pattern: 'blades', blades: ['#111111', '#dc2626', '#9ca3af'] },
  // matches the Crown Storm boots: black with purple paint-splatter blades, white blades and white crowns
  { id: 'crownball', name: 'Crown Storm', desc: 'Black & purple · crowns', price: 700, giftOnly: true, base: '#141416', panel: '#141416', seam: '#2e2e34',
    pattern: 'blades', blades: { cols: ['#6d28d9', '#f1f1f3', '#a855f7'], speckle: true, crowns: true } },
  // (3.0) VIPER — part of AJayy's and Doxyy's owner set (with the Viper boots, gloves and cap): only theirs
  { id: 'viperball', name: 'Viper', desc: 'Black & neon green', price: 0, giftOnly: true, exclusive: ['A-0', 'B-3'], base: '#0c0d0f', panel: '#0c0d0f', seam: '#020203',
    pattern: 'viper', blades: { cols: ['#12cf00', '#088a00'] } },
  // OG Bundle only (not sold for coins)
  { id: 'ogball', name: 'OG Ball', desc: 'OG camo · red', bundle: 'og', base: '#e9e9e9', panel: '#c8101b', seam: '#141414', pattern: 'ogcamo' },
];

// hats (you only see them on the Store display / menus in first person; other players will see them in multiplayer)
export const SHOP_HATS = [
  // LIMITED: only for the first players (IDs before K-1). The owner always gets it.
  { id: 'og', name: 'OG Bucket Hat', desc: 'Red camo · OG crown', price: 500, until: 'K-1' },
  // 0.8: more bucket hats
  { id: 'arcticcamo', name: 'Arctic Camo', desc: 'White & ice camo', price: 350 },
  { id: 'junglecamo', name: 'Jungle Camo', desc: 'Green camo', price: 350 },
  { id: 'sunsetcamo', name: 'Sunset Camo', desc: 'Orange & pink camo', price: 400 },
  { id: 'nightcamo', name: 'Night Camo', desc: 'Dark camo · cyan', price: 450 },
  // Crown Storm set (GIFT ONLY for now)
  { id: 'crownhat', name: 'Crown Storm', desc: 'Black & purple · crown', price: 500, giftOnly: true },
  // (3.0) GIVEAWAY hats (gift only)
  { id: 'goldcap', name: 'Golden Touch Cap', desc: 'Backwards cap · black & gold', price: 500, giftOnly: true },
  { id: 'aurorahat', name: 'Aurora Bucket', desc: 'Teal, purple & pink splatter', price: 500, giftOnly: true },
  // (2.0) VIPER set — only for AJayy and Doxyy: a backwards cap
  { id: 'vipercap', name: 'Viper Cap', desc: 'Backwards cap · black & neon green', price: 0, giftOnly: true, exclusive: ['A-0', 'B-3'] },
];

// 0.8: goalkeeper GLOVE designs (the Classic pair is free). Colours: latex palm, backhand, accent
// (fingertips + stripes), cuff, wrist strap, and the ink of the VRCM tab.
export const SHOP_GLOVES = [
  { id: 'classic', name: 'Classic', price: 0, free: true, latex: '#cfd4dc', back: '#15161a', accent: '#d4a017', cuff: '#202329', strap: '#d4a017', ink: '#111111' },
  { id: 'neonglove', name: 'Neon Grip', price: 300, latex: '#eef2e4', back: '#0f1115', accent: '#c6ff1a', cuff: '#16181c', strap: '#c6ff1a', ink: '#111111' },
  { id: 'iceglove', name: 'Ice', price: 350, latex: '#f1f5f9', back: '#e0f2fe', accent: '#0ea5e9', cuff: '#0c4a6e', strap: '#38bdf8', ink: '#0c4a6e' },
  { id: 'pinkglove', name: 'Pink Flash', price: 450, latex: '#fdf2f8', back: '#f472b6', accent: '#ffffff', cuff: '#831843', strap: '#be185d', ink: '#ffffff' },
  { id: 'infernoglove', name: 'Inferno', price: 450, latex: '#e5e7eb', back: '#b91c1c', accent: '#facc15', cuff: '#111111', strap: '#ef4444', ink: '#ffffff' },
  { id: 'galaxyglove', name: 'Galaxy', price: 600, latex: '#ede9fe', back: '#3b0764', accent: '#22d3ee', cuff: '#1e1b4b', strap: '#7c3aed', ink: '#ffffff' },
  { id: 'goldglove', name: 'Midnight Gold', price: 1000, latex: '#fef3c7', back: '#111111', accent: '#facc15', cuff: '#111111', strap: '#ca8a04', ink: '#111111' },
  // Crown Storm set (GIFT ONLY for now): black, purple + white streaks, crown patch, black palm with purple splatter
  { id: 'crownglove', name: 'Crown Storm', price: 700, giftOnly: true, latex: '#16161b', back: '#0b0b0e', accent: '#7c3aed', cuff: '#0b0b0e', strap: '#7c3aed', ink: '#ffffff', pattern: 'crownstorm' },
  // (2.0) VIPER set — only for AJayy and Doxyy: black with neon green edges, a green hexagon on the back, green strap
  { id: 'viperglove', name: 'Viper', price: 0, giftOnly: true, exclusive: ['A-0', 'B-3'], latex: '#f1f3ec', back: '#0d0e11', accent: '#5cff1f', cuff: '#0d0e11', strap: '#5cff1f', ink: '#5cff1f', tabBg: '#0d0e11', pattern: 'viper' },
  { id: 'chromeglove', name: 'Chrome', price: 1500, latex: '#f8fafc', back: '#cbd5e1', accent: '#111111', cuff: '#334155', strap: '#94a3b8', ink: '#111111' },
];
export const gloveById = (id) => SHOP_GLOVES.find((g) => g.id === id) || SHOP_GLOVES[0];

// Bundles: real-money packs. Price shown in your currency (£ in the UK, € in Europe, $ elsewhere).
export const BUNDLES = [
  { id: 'og', name: 'OG Bundle', desc: 'OG Camo boots · OG Ball · OG Bucket Hat', price: { GBP: '£5', EUR: '€5', USD: '$5' },
    items: { boots: ['ogboot'], balls: ['ogball'], hats: ['og'] } },
];
// which currency to show: from the headset's time zone
export function localCurrency() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* ignore */ }
  if (/^Europe\/(London|Belfast|Guernsey|Isle_of_Man|Jersey)$/.test(tz)) return 'GBP';
  if (tz.startsWith('Europe/')) return 'EUR';
  return 'USD';
}
export const PAYMENTS_ON = false; // no payment account yet — never pretend to charge

export const bootDesignById = (id) => SHOP_BOOTS.find((b) => b.id === id) || null;

// (2.0) an item only some player IDs may have (null = anyone)
export const hatById = (id) => SHOP_HATS.find((h) => h.id === id) || null;
export function exclusiveOK(item, pid) { return !item || !item.exclusive || (!!pid && item.exclusive.includes(String(pid).toUpperCase())); }

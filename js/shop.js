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
  // OG Bundle only (not sold for coins)
  { id: 'ogboot', name: 'OG Camo', bundle: 'og', upper: 0x4b4b4b, accent: 0xc8101b, panel: 0x141414, plate: 0x141414, pattern: 'ogcamo' },
];

// premium balls (the 5 starter balls are in ball.js)
export const SHOP_BALLS = [
  { id: 'golden', name: 'Golden', desc: 'Gold & black', price: 700, base: '#facc15', panel: '#111111', seam: '#854d0e' },
  { id: 'galaxyball', name: 'Galaxy', desc: 'Space purple', price: 600, base: '#312e81', panel: '#0f172a', seam: '#6366f1', accent: '#22d3ee' },
  { id: 'frost', name: 'Frost', desc: 'White & ice blue', price: 400, base: '#f8fafc', panel: '#38bdf8', seam: '#cbd5e1', accent: '#e0f2fe' },
  // OG Bundle only (not sold for coins)
  { id: 'ogball', name: 'OG Ball', desc: 'OG camo · red', bundle: 'og', base: '#e9e9e9', panel: '#c8101b', seam: '#141414', pattern: 'ogcamo' },
];

// hats (you only see them on the Store display / menus in first person; other players will see them in multiplayer)
export const SHOP_HATS = [
  // LIMITED: only for the first players (IDs before K-1). The owner always gets it.
  { id: 'og', name: 'OG Bucket Hat', desc: 'Red camo · OG crown', price: 500, until: 'K-1' },
];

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

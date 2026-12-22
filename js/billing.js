// ============================================================
// billing.js — COIN PACKS for real money, through the Meta Horizon Store (Digital Goods API).
//
// This only works when ALL of these are true:
//   1. VRCM is installed from the Meta Horizon Store (any channel: ALPHA, BETA or the real Store)
//   2. that Quest build has Horizon Billing switched on (features.horizonBilling in the build)
//   3. the coin packs below exist as CONSUMABLE add-ons in the Developer Dashboard, with these SKUs
//   4. Data Use Checkup has "In-app purchases and/or downloadable content"
// Anywhere else (a web browser, an older build) the coin packs simply don't show — the game
// never pretends to sell anything. Meta takes the payment; VRCM never sees any card details.
//
// Never giving coins twice: every purchase has a receipt code (purchaseToken). The game keeps a
// list of the ones it has already paid out, and checks it before giving coins. When the game starts
// it also asks the Store for packs that were paid for but not finished (e.g. the headset turned off
// mid-purchase) and gives those coins then.
// ============================================================

const BILLING = 'https://quest.meta.com/billing';

// SKUs must match the add-ons in the Developer Dashboard (Monetization › Add-ons) exactly.
// The PRICE comes from the Store (in the player's own currency), never from here.
export const COIN_PACKS = [
  { sku: 'coins_2500', coins: 2500 },
  { sku: 'coins_6500', coins: 6500, tag: 'POPULAR' },
  { sku: 'coins_15000', coins: 15000, tag: 'BEST VALUE' },
];

let service = null, ready = false, ageCategory = null, pending = null, opts = null;
const details = new Map();

function priceText(p) {
  if (!p) return '';
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency }).format(Number(p.value)); }
  catch (e) { return `${p.value} ${p.currency}`; }
}

export const billing = {
  get ready() { return ready; },
  get ageCategory() { return ageCategory; },
  // the packs the Store really has, with their Store prices
  packs() { return COIN_PACKS.filter((p) => details.has(p.sku)).map((p) => ({ ...p, price: priceText(details.get(p.sku).price) })); },
};

// give the coins for one receipt — only once
function fulfil(sku, token, source) {
  const pack = COIN_PACKS.find((p) => p.sku === sku);
  if (!pack || !token) return 0;
  if (opts.paid().includes(token)) return 0;            // already paid out
  opts.grant(pack.coins, token, source);                 // (main.js adds the coins + saves the receipt)
  // tell the Store the pack is used up, so it can be bought again (if this Store supports it)
  if (service && typeof service.consume === 'function') service.consume(token).catch(() => {});
  return pack.coins;
}

// Start up (once, when the game loads). o = { paid: () => [tokens], grant: (coins, token, source) => {}, session: () => XRSession|null, onReady: () => {} }
export async function initBilling(o) {
  opts = o;
  if (typeof window === 'undefined' || !('getDigitalGoodsService' in window) || !('PaymentRequest' in window)) return false;
  try { service = await window.getDigitalGoodsService(BILLING); } catch (e) { service = null; }
  if (!service) return false;
  // Meta: apps for Mixed Ages must ask the account's age group every time they start
  try { if (typeof service.getUserAccountAgeCategory === 'function') ageCategory = await service.getUserAccountAgeCategory(); } catch (e) { /* ignore */ }
  try {
    const list = await service.getDetails(COIN_PACKS.map((p) => p.sku));
    for (const d of list || []) if (d && d.itemId) details.set(d.itemId, d);
  } catch (e) { /* no add-ons set up yet */ }
  ready = details.size > 0;
  // packs paid for but not finished last time
  try {
    const owned = await service.listPurchases();
    for (const p of owned || []) fulfil(p.itemId, p.purchaseToken, 'restore');
  } catch (e) { /* ignore */ }
  if (ready && opts.onReady) opts.onReady();
  return ready;
}

// Open Meta's payment window. The window needs a REAL trigger press: if this call didn't come straight
// from one (VRCM reads the controllers every frame), it waits for the trigger to be let go and opens then.
// Returns a Promise of { ok, coins?, reason? }.
export function buyCoins(sku) {
  if (!ready || !details.has(sku)) return Promise.resolve({ ok: false, reason: 'Coin packs aren\'t available right now' });
  return new Promise((resolve) => {
    const go = () => { pending = null; show(sku).then(resolve); };
    const ua = navigator.userActivation;
    if (!ua || ua.isActive) { go(); return; }
    const s = opts.session && opts.session();
    if (!s) { go(); return; }
    // wait for the next trigger release (a real 'select' from the headset), at most 4 s
    if (pending) { pending.cancel(); }
    const onSel = () => { cleanup(); go(); };
    const timer = setTimeout(() => { cleanup(); resolve({ ok: false, reason: 'Tap the pack again' }); }, 4000);
    const cleanup = () => { clearTimeout(timer); s.removeEventListener('select', onSel); if (pending && pending.onSel === onSel) pending = null; };
    pending = { onSel, cancel: () => { cleanup(); resolve({ ok: false, reason: '' }); } };
    s.addEventListener('select', onSel);
  });
}

async function show(sku) {
  let response;
  try {
    const req = new PaymentRequest([{ supportedMethods: BILLING, data: { sku } }],
      { total: { label: 'Total', amount: { currency: 'USD', value: '0' } } });   // (the Store shows the real price)
    response = await req.show();
  } catch (e) {
    const n = e && e.name;
    if (n === 'AbortError') return { ok: false, reason: 'Cancelled' };
    if (n === 'SecurityError' || n === 'NotAllowedError') return { ok: false, reason: 'Tap the pack again' };
    return { ok: false, reason: 'The Store couldn\'t open — try again' };
  }
  const token = response && response.details && response.details.purchaseToken;
  const coins = fulfil(sku, token, 'buy');                // save the coins FIRST…
  try { await response.complete(token ? 'success' : 'fail'); } catch (e) { /* ignore */ }   // …then close the payment window
  if (!token) return { ok: false, reason: 'The purchase didn\'t go through' };
  return { ok: true, coins };
}

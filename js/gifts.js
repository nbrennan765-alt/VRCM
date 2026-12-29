// ============================================================
// gifts.js — gifts from the owner to one player (0.7)
//   Each gift goes to one player ID: the items are added to what they own, and the next
//   time they open the menu they see a "You got a gift!" screen with the message.
//   Each gift is only given once (its id is remembered on their headset).
//   items: { boots: [...], balls: [...], hats: [...], gloves: [...] } — ids from shop.js
//   coins: extra coins (optional)
// (0.8) Gifts can also be SENT FROM THE HELPER DASHBOARD (helpers.html) — see giftnet.js.
// Only the keys in HELPERS can send those. To add a helper: they open helpers.html,
// tap "Make my helper key" and send AJayy their helper code (64 letters/numbers);
// it goes in the list below. To stop a helper, delete their line.
// ============================================================

// who can send gifts from the dashboard: helper code → { name, badge, all, maxCoins }
//   all: true = can send a gift to EVERYONE (owner only)
export const HELPERS = {
  // AJayy: signs in on the dashboard with the owner code (this is the matching public key, not the code)
  ded0ee463b665faed0e6a2cbd3eb1a79031fa96e9809aa2fbff46d8e83695e90: { name: 'AJayy', badge: 'owner', all: true, maxCoins: 50000 },
  // Doxyy: helper (added 22 Dec 2026)
  '9375179dd697cd4a9eef0298dd1acb66585fe7b4604414b0d73cddcbb1bce696': { name: 'Doxyy', badge: 'coowner', maxCoins: 1000 },   // (1.0) co-owner
};
export const GIFTS = [
  { id: 'a3-boost-1', to: 'A-3', from: 'AJayy', fromBadge: 'owner', message: 'Thank you for boosting, big junior!',
    items: { hats: ['og'], boots: ['ogboot'] } },
  // (2.0) CRIMSON EDGE: only AJayy and Doxyy have these boots
  { id: 'crimsonedge-a0', to: 'A-0', from: 'AJayy', fromBadge: 'owner', message: 'Crimson Edge: only you and Doxyy have these boots!',
    items: { boots: ['crimsonedge'] } },
  { id: 'crimsonedge-b3', to: 'B-3', from: 'AJayy', fromBadge: 'owner', message: 'Crimson Edge: only you and AJayy have these boots!',
    items: { boots: ['crimsonedge'] } },
  // (2.0) the Viper set: boots, keeper gloves and a backwards cap — owner items, only for AJayy and Doxyy
  { id: 'viperset-a0', to: 'A-0', from: 'AJayy', fromBadge: 'owner', message: 'Viper set: boots, gloves and a backwards cap. Only you and Doxyy have it!',
    items: { boots: ['viperboot'], gloves: ['viperglove'], hats: ['vipercap'] } },
  // (3.0) the Viper ball joins the owner set
  { id: 'viperball-a0', to: 'A-0', from: 'AJayy', fromBadge: 'owner', message: 'Owner set: the Viper ball! Only you and Doxyy have it.',
    items: { balls: ['viperball'] } },
  { id: 'viperball-b3', to: 'B-3', from: 'AJayy', fromBadge: 'owner', message: 'Owner set: the Viper ball! Only you and AJayy have it.',
    items: { balls: ['viperball'] } },
  { id: 'viperset-b3', to: 'B-3', from: 'AJayy', fromBadge: 'owner', message: 'Viper set: boots, gloves and a backwards cap. Only you and AJayy have it!',
    items: { boots: ['viperboot'], gloves: ['viperglove'], hats: ['vipercap'] } },
];

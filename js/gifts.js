// ============================================================
// gifts.js — gifts from the owner to one player (0.7)
//   Each gift goes to one player ID: the items are added to what they own, and the next
//   time they open the menu they see a "You got a gift!" screen with the message.
//   Each gift is only given once (its id is remembered on their headset).
//   items: { boots: [...], balls: [...], hats: [...] } — ids from shop.js
// ============================================================
export const GIFTS = [
  { id: 'a3-boost-1', to: 'A-3', from: 'AJayy', fromBadge: 'owner', message: 'Thank you for boosting, big junior!',
    items: { hats: ['og'], boots: ['ogboot'] } },
];

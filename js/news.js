// ============================================================
// news.js — the version number and "What's new" for players.
// Add the newest update at the TOP. Plain words, no code.
// ============================================================
export const VERSION = '0.4';

export const NEWS = [
  {
    title: 'Version 0.4',
    items: [
      'OFFSIDE: if a team-mate passes to someone who is past the second-last defender (in the other half, ahead of the ball), the ref blows · free kick to the other team · not from throw-ins, goal kicks or corners · the HUD tells you when YOU are offside',
      'FOULS: a mistimed tackle takes the player instead of the ball · he falls over, whistle, free kick',
      'FREE KICKS: for 3 seconds everyone walks back from the ball, so nobody is closer than 9.15 m · near goal the other team lines up a WALL · AI takers curl it over the wall or pass',
      'PENALTIES: a foul in the box = penalty! · everyone waits outside the box · if you are our striker, it is YOUR penalty',
      'Defenders now hold a proper line (no more standing on the goal line) and strikers play on the last defender\'s shoulder',
      'LEGS like VRFS / Kickoff: the whole lower leg (ankle to knee) instead of a short sock, a flat top, feet a bit wider apart and resting where you can see them',
      'Removed the Boot height + Overhead reach settings and the X + stick boot trims: everyone gets the same legs (Recalibrate still there)',
      'Hands over your head = boots well over your head (they no longer stop in front of your face), and the legs always hang back toward you like VRFS',
      'BALL ROLL: a rolling ball is the same as before for the first 3 seconds, then the grass slows it more, so long rolls die away instead of going on forever',
      'STADIUMS: 5 stars = Manchester Red, Manchester Blue and Mersey Athletic (three tiers, giant screens) · 4 stars = the other big Prem clubs (two tiers) · 3 stars = the rest of the Prem, now all proper bowls with a roof · Championship grounds unchanged',
      'FIX: the game no longer lags when you look at the big screens (they were being redrawn every frame) · the screens now show GOAL! and the team name for a few seconds after a goal',
      'SKILL MOVE: drag the ball from one foot to the other (side to side) when a defender comes in · he can go the WRONG way · works every time on Beginner, 3 in 4 on Intermediate, 1 in 2 on Expert',
      'FREE KICKS: if YOU get fouled it is YOUR free kick (or penalty) — you are put behind the ball facing goal · if an AI gets fouled, that AI gets up and takes it',
      'MARKING: when the other team has the ball, their defenders and midfielders each pick up a man (you first, if you are in a dangerous spot) and stay goal-side · good teams mark tight and react fast, weaker teams leave gaps and are slow to get across',
      'AWAY FANS in career matches: the visiting club gets its own end, behind the goal the away team defends (small grounds: the side stand on the away team\'s half) (their colours + an AWAY FANS banner) · they jump with arms up and light flares when THEIR team scores · hands on heads, arms out and a big groan when the home team scores',
    ],
  },
  {
    title: 'Version 0.3',
    items: [
      'VOICE CHAT online: talk to everyone in your match or practice · mute anyone, or everyone',
      'Every club plays its OWN way: a play style (lots of passing, long balls to the striker, shoots on sight, counter-attack, down the wings) PLUS a trait (high press, quick, patient, physical, deep defence, flair, strong in the air, clinical) — no two clubs are the same',
      'AI players CELEBRATE goals: the scorer runs to the corner flag, team-mates chase him · LATE goals (75\'+): knee slides, the whole team (even the keeper) goes wild · if YOU score, they run to you',
      'AI players JUMP for high balls and win headers (shots, flick-ons, clearances) · keepers jump for high balls too',
      'BIGGER PITCHES in every stadium: 130 x 84 m (a real pitch is 105 x 68) · the stands, lines and team shapes all grew with it',
      'Goals: fans light FLARES behind the goal, a stadium goal horn, and the net swishes',
      'After every goal (and at half-time) you go back to your position for the kick-off',
      'Fixed: a shot into the SIDE NETTING is no longer a goal (the nets are solid from outside too)',
      'Make your own public practice on ANY map, even club stadiums · others join from the list',
      'Flares before kick-off in career matches · crowd a bit quieter',
      'New VRCM logo · you get your player ID the first time you start the game',
      'Some club names changed so they are not the same as real clubs',
    ],
  },
  {
    title: 'Version 0.2',
    items: [
      'PLAY ONLINE: 1v1, 2v2 and 3v3 matches against real players (Europe or North America)',
      'Public practice: kick about with anyone online · private rooms with a 4-letter code',
      'See other players\' boots and legs move exactly like their controllers',
      'Player IDs: you get yours (A-1, A-2 …) the first time you go online',
      'Better ball physics: real air drag, spin curls the ball more, backspin checks up',
      'Hold the trigger to keep a boot in the power-shot stance',
      'Better legs: calf-shaped socks and knees, still free to go anywhere (even over your head)',
      'New menu · Locker has your boots, balls and hats (swipe sideways)',
      'OG Bundle: OG Camo boots, OG Ball, OG Bucket Hat (real-money buying not switched on yet)',
      '50 free coins every day (new day at 12 am UK time) instead of coins per match',
      'Stadiums rated out of 5 stars · Expert AI tougher, Intermediate a bit easier',
      'Crowd: no more robot voices, now hundreds of voices, chants and clapping',
      'Boot logo removed',
      'Fixes: the ball curls properly again, new sock look, your boot no longer slips under the ball when tracking glitches',
    ],
  },
  {
    title: 'Version 0.1',
    items: [
      'VRCM Hub: the new starter map, with the VRCM Store on the pitch',
      'Store: buy boot designs, balls and the OG Bucket Hat with coins',
      'Coins: earn them in career matches (goals, assists, wins, cup runs)',
      'Championship: 20 new clubs, promotion and relegation (top 3 up, bottom 3 down)',
      'FC Cup: top 8 of the Prem + Championship, knockout, penalties, upsets',
      'Difficulty: Beginner, Intermediate or Expert for career matches',
      'Every club has its own stadium (Maps > Club stadiums)',
      'Kick-offs: pass it back, everyone stays in their own half',
      'VRFS-style legs and boots: boot + sock copy your controller, big reach',
      'No more sliding: you stop and turn instantly',
      'Ball stays low on mis-hits; dribbling keeps the ball close',
      'Crowd chants your club\'s name, and a big roar for goals',
      'Goalkeeper gloves (tap Y), name with a swear filter, Locker with 5 balls',
      'Mirror in the Hub to see your outfit · new-look players',
      'Player IDs like VRFS (A-0 is the owner) · LIMITED OG Bucket Hat',
    ],
  },
];

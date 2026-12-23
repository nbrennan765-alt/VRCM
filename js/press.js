// ============================================================
// press.js — PRESS CONFERENCES (0.8) before some career matches.
// Reporters ask 3 questions about YOU, your TEAM and today's OPPONENT; you pick one of
// 3 answers with your hand (point + trigger). Every answer has a tone:
//   CONFIDENT — lifts your team (morale) and the fans, sometimes a promise
//   CALM      — safe: a little morale, a little fan love
//   CHEEKY    — the fans love it… but it fires the other team up too
// PROMISES ("I'll score today", "We'll win") are checked after the match: keep one = fans + upgrade
// points, break one = the fans are not happy. Team morale makes your team-mates play a bit better
// in THAT match. Your fans also count a little towards Player of the Year and the Golden Ball.
// Fictional reporters and papers only.
// ============================================================

const OUTLETS = ['VR Sport Daily', 'The Kick Off', 'Goal Line Radio', 'Matchday Live', 'The Terrace Times', 'Football Weekly VR', 'Final Whistle TV', 'The Touchline'];
const FIRST = ['Sam', 'Jo', 'Alex', 'Chris', 'Pat', 'Jamie', 'Robin', 'Charlie', 'Morgan', 'Casey', 'Niamh', 'Ciara', 'Liam', 'Sean', 'Priya', 'Tom', 'Ellie', 'Marco', 'Lena', 'Kofi'];
const LAST = ['Fowler', 'Brady', 'Keane', 'Walsh', 'Moran', 'Shaw', 'Patel', 'Byrne', 'Carter', 'Hughes', 'Nolan', 'Doyle', 'Reid', 'Mensah', 'Rossi', 'Lane', 'Price', 'Quinn', 'Hart', 'Doherty'];

export const TONES = {
  confident: { name: 'CONFIDENT', col: '#facc15' },
  calm: { name: 'CALM', col: '#60a5fa' },
  cheeky: { name: 'CHEEKY', col: '#f87171' },
};
// what a promise means (checked after the match)
export const PROMISES = {
  score: 'Score a goal', win: 'Win the match', clean: 'Keep a clean sheet', assist: 'Get an assist', unbeaten: "Don't lose",
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const A = (tone, t, m, o, f, p = null) => ({ tone, t, m, o, f, p });   // answer: morale (us), opp morale, fans, promise

// c = { opp, oppShort, you, line ('GK'|'DEF'|'MID'|'FWD'), home, big ({kind,label}|null), cup ({name, final}|null),
//       ourPos, oppPos, teams (in the league), week, last ('W'|'D'|'L'|null), streak (+n wins / -n losses), goals, assists, apps,
//       recentGoals (in the last 3 games you played), danger, rumour (club name|null), back (from injury), shape, usual,
//       topScorer (true if you lead the Golden Boot race), fans (0..100), awards (bool) }
function bank(c) {
  const Q = [];
  const add = (w, q, answers) => Q.push({ w, q, answers });
  const attacker = c.line === 'FWD' || c.line === 'MID', keeper = c.line === 'GK', defender = c.line === 'DEF';
  // --- the OPPONENT (always one of these) ---
  if (c.big && c.big.kind === 'derby') add(9, `It's derby day against ${c.opp}. What does this game mean to you?`, [
    A('confident', 'Everything. We will win it for our fans.', 1, 0, 4, 'win'),
    A('calm', "It's a big game, but it's still only 3 points.", 0.5, 0, 1),
    A('cheeky', `This city belongs to us. ${c.opp} know that.`, 1, 1, 6)]);
  else if (c.cup && c.cup.final) add(9, `It's the ${c.cup.name} final. Are you nervous?`, [
    A('confident', "No. We're here to lift the trophy.", 1, 0, 4, 'win'),
    A('calm', 'A little. But nerves are good. We are ready.', 0.5, 0, 2),
    A('cheeky', "Nervous? Ask them if they're nervous.", 1, 1, 5)]);
  else if (c.cup) add(7, `It's ${c.cup.name} football today. How much do you want to go through?`, [
    A('confident', 'A lot. We are going all the way this year.', 1, 0, 3, 'unbeaten'),
    A('calm', 'We take it one round at a time.', 0.5, 0, 1),
    A('cheeky', `${c.opp} should enjoy the day out.`, 1, 1, 5)]);
  else if (c.big && c.big.kind === 'title') add(9, `It's top against top. Is this the game that wins you the league?`, [
    A('confident', 'Yes. Win today and the title is ours.', 1, 0, 4, 'win'),
    A('calm', "There's a long way to go. Every game matters.", 0.5, 0, 1),
    A('cheeky', `${c.opp} are only up there because of luck.`, 1, 1, 5)]);
  else {
    const better = c.oppPos && c.ourPos && c.oppPos < c.ourPos;
    add(5, better ? `${c.opp} are above you in the table. Can you beat them?` : `You play ${c.opp} today. What do you expect?`, [
      A('confident', better ? "Yes. Today we show who's better." : "We're the better team. We will win.", 1, 0, 3, 'win'),
      A('calm', 'They are a good team. We have to work hard.', 0.5, 0, 1),
      A('cheeky', `${c.opp}? I had to look up who they are.`, 1, 1, 4)]);
  }
  if (c.danger) add(4, `${c.opp}'s ${c.danger} is their big danger man. How do you stop him?`, [
    defender || keeper ? A('confident', "He won't score today. Not past us.", 1, 0, 3, 'clean') : A('confident', 'We stop him by scoring more goals than him.', 1, 0, 2),
    A('calm', 'As a team. Nobody stops him alone.', 0.5, 0, 1),
    A('cheeky', "Who? I'm the danger man today.", 0.5, 1, 4)]);
  // --- YOU ---
  if (attacker && c.apps >= 3 && c.recentGoals === 0 && c.goals < c.apps) add(8, "You haven't scored in a while. Are you worried?", [
    A('confident', "No. I'll score today, you'll see.", 1, 0, 3, 'score'),
    A('calm', 'Goals will come. I help the team in other ways.', 0.5, 0, 1),
    A('cheeky', 'Worried? Go and count my goals from last season.', 0.5, 0, 2)]);
  else if (attacker && c.goals >= 3) add(7, `You've scored ${c.goals} goals this season. Will you score today?`, [
    A('confident', "Yes. I'll score today.", 1, 0, 3, 'score'),
    A('calm', "If I get chances, I'll take them.", 0.5, 0, 1),
    A('cheeky', 'I could score with my eyes closed.', 1, 1, 5, 'score')]);
  else if (attacker) add(4, 'What do you want to do in this game?', [
    A('confident', 'Score. That is my job.', 1, 0, 3, 'score'),
    A('calm', 'Help the team. Goals or assists, I don\'t mind.', 0.5, 0, 1, 'assist'),
    A('cheeky', 'Make their defenders dizzy.', 0.5, 1, 4)]);
  if (keeper) add(7, 'Can you keep a clean sheet today?', [
    A('confident', "Yes. Nothing gets past me today.", 1, 0, 3, 'clean'),
    A('calm', "I'll do my best. The whole team defends.", 0.5, 0, 1),
    A('cheeky', 'They can try. My gloves are sticky.', 0.5, 1, 4, 'clean')]);
  else if (defender) add(6, 'How will your defence handle their attack?', [
    A('confident', "We'll keep a clean sheet. Easy.", 1, 0, 3, 'clean'),
    A('calm', 'We stay organised and talk to each other.', 0.5, 0, 1),
    A('cheeky', 'Their strikers should bring shin pads.', 0.5, 1, 4)]);
  if (c.topScorer && c.awards) add(7, "You're the top scorer in the league. Can you win the Golden Boot?", [
    A('confident', "Yes. It's mine this season.", 1, 0, 4, 'score'),
    A('calm', 'The team comes first. Awards come after.', 0.5, 0, 2),
    A('cheeky', 'Tell the others to start practising.', 0.5, 1, 5)]);
  if (c.back) add(8, "You're back from injury. How do you feel?", [
    A('confident', 'Better than ever. I missed this.', 1, 0, 3),
    A('calm', "I'll take it easy and build up again.", 0.5, 0, 1),
    A('cheeky', 'Fit enough to run past their whole team.', 0.5, 1, 3)]);
  if (c.rumour) add(9, `People say ${c.rumour} want to sign you. Are you leaving?`, [
    A('calm', "I'm happy here. I'm staying.", 1, 0, 6),
    A('confident', "I'm only thinking about today's game.", 0.5, 0, 0),
    A('cheeky', 'Maybe. Big clubs want big players.', -0.5, 0, -6)]);
  if (c.fans < 35) add(7, "Some fans aren't happy with you. What do you say to them?", [
    A('confident', "I'll give everything today. Watch me.", 1, 0, 5, 'score'),
    A('calm', 'I understand them. I have to be better.', 0.5, 0, 3),
    A('cheeky', 'They will be singing my name soon.', 0.5, 0, 2)]);
  // --- the TEAM ---
  if (c.streak >= 3) add(6, `That's ${c.streak} wins in a row. Can anyone stop you?`, [
    A('confident', 'No. We keep winning.', 1, 0, 3, 'win'),
    A('calm', 'We stay humble and keep working.', 0.5, 0, 1),
    A('cheeky', 'Maybe the referee can.', 0.5, 1, 4)]);
  else if (c.streak <= -2) add(7, `That's ${-c.streak} defeats in a row. What's going wrong?`, [
    A('confident', 'It stops today. We will win.', 1, 0, 3, 'win'),
    A('calm', 'We need to stay together and keep going.', 0.5, 0, 1),
    A('cheeky', 'Ask the referees, not me.', 0, 0, 2)]);
  else if (c.last === 'W') add(4, 'You won last time. Can you keep it going?', [
    A('confident', "Yes. Another win today.", 1, 0, 2, 'win'),
    A('calm', 'That game is done. We focus on this one.', 0.5, 0, 1),
    A('cheeky', 'We could win with our eyes closed right now.', 1, 1, 3)]);
  else if (c.last === 'L') add(5, 'You lost last time. What went wrong?', [
    A('confident', "We weren't good enough. We'll fix it today.", 1, 0, 2, 'unbeaten'),
    A('calm', "One game doesn't matter. We stay calm.", 0.5, 0, 1),
    A('cheeky', 'Ask the referee.', 0, 0, 2)]);
  if (c.ourPos === 1 && c.week >= 6) add(6, "You're top of the league. Are you going to win it?", [
    A('confident', "Yes. We're the best team in the league.", 1, 0, 3),
    A('calm', "It's too early to say. We keep going.", 0.5, 0, 1),
    A('cheeky', 'Somebody order the trophy.', 1, 1, 4)]);
  else if (c.teams && c.ourPos >= c.teams - 3 && c.week >= 6) add(7, "You're near the bottom. Are you worried about going down?", [
    A('confident', 'No. We are too good to go down.', 1, 0, 3, 'unbeaten'),
    A('calm', 'Every point counts now. We fight for every ball.', 0.5, 0, 2),
    A('cheeky', "The table doesn't know how good we are.", 0.5, 0, 2)]);
  if (c.shape && c.usual && c.shape !== c.usual) add(5, `The boss changed to a ${c.shape} today. Do you like it?`, [
    A('confident', "Yes. It's the right plan for this game.", 1, 0, 2),
    A('calm', 'I trust the boss. I play where he needs me.', 0.5, 0, 1),
    A('cheeky', "I'd play in goal if it meant we won.", 0.5, 0, 3)]);
  if (c.home) add(3, 'You are at home today. How much do the fans help?', [
    A('confident', 'A lot. With them behind us we will win.', 1, 0, 3, 'win'),
    A('calm', 'They help us every week. We want to make them happy.', 0.5, 0, 2),
    A('cheeky', 'They make it scary for the away team.', 0.5, 1, 3)]);
  else add(3, 'You are away from home today. Is that harder?', [
    A('confident', "Not for us. We'll take the 3 points home.", 1, 0, 2, 'win'),
    A('calm', 'Away games are hard. We have to be smart.', 0.5, 0, 1),
    A('cheeky', "Their fans will be quiet once we score.", 0.5, 1, 3)]);
  return Q;
}

// 3 questions for today, from 3 different reporters. The opponent question always comes first.
export function pressQuestions(c) {
  const Q = bank(c), first = Q[0], rest = Q.slice(1);
  const out = [first];
  while (out.length < 3 && rest.length) {
    const tot = rest.reduce((a, q) => a + q.w, 0); let r = Math.random() * tot, i = 0;
    for (; i < rest.length - 1; i++) { r -= rest[i].w; if (r <= 0) break; }
    out.push(rest.splice(i, 1)[0]);
  }
  const used = new Set();
  return out.map((q) => {
    let who; do { who = `${pick(FIRST)} ${pick(LAST)}`; } while (used.has(who)); used.add(who);
    return { ...q, who, outlet: pick(OUTLETS), answers: q.answers.slice() };
  });
}

// a press conference before this match? Always for big games and cup ties, otherwise every 3rd league game
export function pressDue(c) {
  if (c.halfTime) return false;
  if (c.big || c.cup) return true;
  return c.week % 3 === 0;
}

// what the fans and the dressing room think of an answer (shown straight after you pick it)
export function reaction(a) {
  if (a.f >= 5) return a.o > 0 ? 'The fans love it! But their players heard that too…' : 'The fans love it!';
  if (a.f < 0) return "The fans didn't like that one.";
  if (a.p) return `A promise: ${PROMISES[a.p].toLowerCase()}. The fans will remember it.`;
  if (a.tone === 'calm') return 'A sensible answer. Your team-mates nod.';
  return a.o > 0 ? 'Brave! Their team will be fired up now.' : 'Your team-mates like that!';
}

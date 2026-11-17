// ============================================
// DRUG WARZ - Story events (storylets)
// ============================================
// Each storylet is a small scene: requirements, a cooldown, numbers dealt when
// it fires (setup), and choices that act through the StoryKit. The director in
// game.ts decides when one fires; this file only says what they are.
//
// Money is expressed with kit.stake(base): `base` dollars at $25K net worth,
// growing much slower than your wealth (net worth^0.65): a scene bites hard on
// day 3 and still matters on day 300, without cautious choices eating a fortune.

import type { GameState } from './types.ts';
import type { Storylet } from './story-kit.ts';
import { good, bad, meh, heldQty, activeCrew } from './story-kit.ts';
import { ARC_STORYLETS } from './arcs.ts';

export type { Foe, StoryKit, StoryResult, StoryChoice, Storylet } from './story-kit.ts';

// ============================================
// STREET — any time, any city
// ============================================
const STREET: Storylet[] = [
  {
    id: 'too_good',
    kind: 'street', icon: '🧥', title: 'Too Good To Be True',
    setup: (s, k) => {
      // Something you could actually afford a few of
      const options = ['weed', 'shrooms', 'ecstasy', 'ketamine', 'oxy', 'adderall', 'cocaine'].filter(id => Math.round(k.price(id) * 0.45) * 3 <= Math.max(s.cash, 1));
      if (options.length === 0) return null;
      const drug = k.pick(options);
      const unit = Math.max(1, Math.round(k.price(drug) * 0.45));
      const qty = Math.max(3, Math.min(60, Math.floor(Math.min(k.stake(4000), s.cash) / unit)));
      return { drug, qty, cost: unit * qty };
    },
    text: (s, k, d) => `A guy in a long coat opens it like a cartoon. ${d.qty} ${k.drugName(d.drug)} for ${k.money(d.cost)} — less than half the street price. He keeps looking over your shoulder.`,
    choices: (s, k, d) => [
      { label: `Buy it all (${k.money(d.cost)})`, hint: '70% clean · 30% a setup', tone: 'risky', disabled: s.cash < d.cost, run: (s, k) => {
        if (!k.pay(d.cost)) return meh("You couldn't cover it. He shrugs and walks.");
        if (k.chance(0.3)) { k.heat(18); return bad('Undercover. You ditch the bag and run before the cuffs come out. Money gone. +18 heat.'); }
        const got = k.give(d.drug, d.qty, 55);
        return got > 0 ? good(`Legit. ${got} ${k.drugName(d.drug)} for pennies.`) : meh('Legit — but you had no room. You stash what you can and lose the rest.');
      } },
      { label: 'Walk away', tone: 'safe', run: () => meh('You keep walking. Long Coat finds another mark.') },
    ],
    safe: 1,
  },
  {
    id: 'mystery_package',
    kind: 'street', icon: '📦', title: 'A Package With Your Name On It',
    setup: (s, k) => ({ resale: k.stake(3000) }),
    text: () => 'A brown box on your doorstep. Your name in block capitals. No return address. Something inside shifts when you tilt it.',
    choices: (s, k, d) => [
      { label: 'Open it', hint: '65% product · 35% trap', tone: 'risky', run: (s, k) => {
        if (k.chance(0.35)) { k.hurt(25, 'Blown up by a package bomb.'); return bad('BOOM. Somebody wanted you dead. -25 HP.'); }
        const drug = k.pick(['cocaine', 'heroin', 'meth', 'oxy']);
        const got = k.give(drug, k.rand(4, 12), 75);
        return got > 0 ? good(`${got} ${k.drugName(drug)}, vacuum-sealed. A gift from an admirer.`) : meh('Product inside, but no room to carry it.');
      } },
      { label: `Sell it sealed (${k.money(d.resale)})`, tone: 'safe', run: (s, k) => { k.gain(d.resale); return good(`A fence buys it unopened for ${k.money(d.resale)}. Not your problem anymore.`); } },
      { label: 'Throw it in the river', tone: 'safe', run: () => meh('Splash. You will never know.') },
    ],
    safe: 2,
  },
  {
    id: 'abandoned_car',
    kind: 'street', icon: '🚗', title: 'Engine Still Running',
    setup: (s, k) => ({ loot: k.stake(6000) }),
    text: () => 'A black sedan idles in the alley, driver door open, nobody around. The trunk is cracked an inch.',
    choices: (s, k, d) => [
      { label: 'Check the trunk', hint: '65% cash · 35% sting', tone: 'risky', run: (s, k) => {
        if (k.chance(0.35)) { k.heat(12); return bad('Bait car. Cameras everywhere. +12 heat.'); }
        k.gain(d.loot); return good(`A gym bag with ${k.money(d.loot)} inside. Somebody is having a worse night than you.`);
      } },
      { label: 'Keep walking', tone: 'safe', run: () => meh('Street smarts. Or a fortune left behind.') },
    ],
    safe: 1,
  },
  {
    id: 'street_race',
    kind: 'street', icon: '🏎️', title: 'Pink Slips',
    setup: (s, k) => ({ buyIn: k.stake(1500), prize: k.stake(6000) }),
    text: (s, k, d) => `Midnight, empty boulevard, two cars revving. A kid with a lot of rings says the buy-in is ${k.money(d.buyIn)} and the winner takes ${k.money(d.prize)}.`,
    choices: (s, k, d) => [
      { label: `Race (${k.money(d.buyIn)} in)`, hint: '55% win', tone: 'risky', disabled: s.cash < d.buyIn, run: (s, k) => {
        if (!k.pay(d.buyIn)) return meh("You can't cover the buy-in.");
        if (k.chance(0.55)) { k.gain(d.prize); return good(`You win by a bumper. +${k.money(d.prize)}.`); }
        k.hurt(15, 'Died in a street race.'); return bad('You clip a hydrant at 90. Buy-in gone, -15 HP.');
      } },
      { label: 'Watch from the curb', tone: 'safe', run: () => meh('Somebody else totals their car. Good show.') },
    ],
    safe: 1,
  },
  {
    id: 'back_room_poker',
    kind: 'street', icon: '🃏', title: 'Back-Room Poker',
    when: (s) => s.cash >= 1000,
    text: () => 'Cigar smoke, a folding table, five men who all claim to be retired. They deal you in.',
    choices: (s, k) => [
      { label: `Go big (${k.money(Math.round(s.cash * 0.2))})`, hint: 'Coin flip', tone: 'bold', run: (s, k) => {
        const bet = Math.round(s.cash * 0.2);
        if (k.chance(0.5)) { k.gain(bet); return good(`Full house. +${k.money(bet)}.`); }
        k.lose(bet); return bad(`They had a straight flush. Of course they did. -${k.money(bet)}.`);
      } },
      { label: `Play it safe (${k.money(Math.round(s.cash * 0.05))})`, hint: 'Coin flip', tone: 'risky', run: (s, k) => {
        const bet = Math.round(s.cash * 0.05);
        if (k.chance(0.5)) { k.gain(bet); return good(`Small pot, your pot. +${k.money(bet)}.`); }
        k.lose(bet); return bad(`Folded too late. -${k.money(bet)}.`);
      } },
      { label: 'Leave the table', tone: 'safe', run: () => meh('Gambling is for people without a business to run.') },
    ],
    safe: 2,
  },
  {
    id: 'junkie_fence',
    kind: 'street', icon: '⌚', title: 'Hot Watch',
    setup: (s, k) => ({ cost: k.stake(1200), worth: k.stake(3500) }),
    text: (s, k, d) => `A shaking guy offers you a gold watch for ${k.money(d.cost)}. It is real. It is also definitely stolen.`,
    choices: (s, k, d) => [
      { label: `Buy it (${k.money(d.cost)})`, hint: '60% flip it · 40% it’s hot', tone: 'risky', disabled: s.cash < d.cost, run: (s, k) => {
        if (!k.pay(d.cost)) return meh('Not enough cash.');
        if (k.chance(0.6)) { k.gain(d.worth); return good(`A jeweler on the east side gives you ${k.money(d.worth)}. No questions.`); }
        k.heat(8); return bad('The watch belonged to a detective. +8 heat and you eat the cost.');
      } },
      { label: 'Just take it', hint: '+heat', tone: 'bold', run: (s, k) => {
        k.heat(6); k.bump('bad_karma');
        k.gain(Math.round(d.worth * 0.6)); return meh(`You take it. He doesn't fight. +${k.money(Math.round(d.worth * 0.6))}, +6 heat. Not your proudest moment.`);
      } },
      { label: 'Send him on his way', tone: 'safe', run: () => meh('He shuffles off to find another buyer.') },
    ],
    safe: 2,
  },
  {
    id: 'mugging',
    kind: 'street', icon: '🆘', title: 'Somebody Yelling',
    text: (s, k) => `Two blocks from your spot in ${k.city.name}, a kid is pinning an old lady against a wall and grabbing at her purse.`,
    choices: (s, k) => [
      { label: 'Step in', hint: 'Fight · the block will remember', tone: 'bold', run: (s, k) => {
        k.bump('street_rep');
        k.heat(-3);
        k.fight({ name: 'Purse Snatcher', emoji: '🔪', hp: 25, damage: 6, accuracy: 0.4, flee: 0.9, loot: [100, 800], scale: false }, 'The kid turns around with a knife.');
        return meh('You grab his collar. He swings around with a blade.');
      } },
      { label: 'Throw him some cash to leave', hint: 'Small cost', tone: 'safe', run: (s, k) => { const c = Math.min(s.cash, k.stake(300)); k.lose(c); k.bump('street_rep'); return good(`"Get lost." He takes the ${k.money(c)} and runs. She calls you an angel.`); } },
      { label: 'Not your business', tone: 'safe', run: () => meh('You keep your head down. Nobody saw you. Probably.') },
    ],
    safe: 2,
  },
  {
    id: 'frat_order',
    kind: 'street', icon: '🎓', title: 'Rush Week',
    when: (s) => ['weed', 'ecstasy', 'cocaine', 'shrooms', 'acid', 'adderall', 'ketamine'].some(id => (s.inventory[id] || 0) >= 5),
    setup: (s) => {
      const options = ['weed', 'ecstasy', 'cocaine', 'shrooms', 'acid', 'adderall', 'ketamine'].filter(id => (s.inventory[id] || 0) >= 5);
      const drug = options[Math.floor(Math.random() * options.length)];
      return { drug, qty: Math.min(s.inventory[drug], 25 + Math.floor(Math.random() * 40)) };
    },
    text: (s, k, d) => `A frat president texts you a party flyer and a number: ${d.qty} ${k.drugName(d.drug)}, paid in their dads' money, 1.8× street price.`,
    choices: (s, k, d) => [
      { label: `Deliver (${d.qty} at 1.8×)`, hint: '15% one of them is a narc', tone: 'risky', disabled: (s.inventory[d.drug] || 0) < 1, run: (s, k) => {
        if (k.chance(0.15)) { k.take(0.5); k.heat(15); return bad('The pledge master is a narc. You drop half your stash fleeing the house. +15 heat.'); }
        const got = k.sell(d.drug, d.qty, 1.8);
        return got > 0 ? good(`Biggest party of the year. +${k.money(got)}.`) : meh('You showed up empty-handed. Awkward.');
      } },
      { label: 'Pass — too many phones', tone: 'safe', run: () => meh('Somebody else gets the frat money. And the TikTok.') },
    ],
    safe: 1,
  },
  {
    id: 'rapper_retainer',
    kind: 'street', icon: '🎤', title: 'Rising Star',
    weight: 0.7,
    setup: (s, k) => ({ fee: k.stake(5000) }),
    text: (s, k, d) => `A rapper with one viral song wants you as his personal supplier. ${k.money(d.fee)} up front. He films everything.`,
    choices: (s, k, d) => [
      { label: `Take the gig (+${k.money(d.fee)})`, hint: '+8 heat', tone: 'risky', run: (s, k) => { k.gain(d.fee); k.heat(8); return good(`+${k.money(d.fee)}. Your hands are in the background of a music video. +8 heat.`); } },
      { label: 'Decline', tone: 'safe', run: () => meh('He finds another plug. You see the video next week.') },
    ],
    safe: 1,
  },
  {
    id: 'stepped_on',
    kind: 'street', icon: '🧪', title: 'Stepped On',
    when: (s) => heldQty(s) >= 5,
    setup: (s, k) => { const drug = k.pick(k.held()); return { drug }; },
    text: (s, k, d) => `Your ${k.drugName(d.drug)} has been cut with something. Baby laxative, maybe worse. Customers will notice.`,
    choices: (s, k, d) => [
      { label: 'Sell it anyway', hint: '60% fine · 40% angry customers', tone: 'risky', run: (s, k) => {
        if (k.chance(0.4)) { k.hurt(10, 'Beaten by angry customers.'); k.heat(10); return bad('They came back with friends. -10 HP, +10 heat.'); }
        const qty = Math.ceil((s.inventory[d.drug] || 0) * 0.5);
        const got = k.sell(d.drug, qty, 0.9);
        return good(`Moved ${qty} before anyone noticed. +${k.money(got)}.`);
      } },
      { label: 'Dump the bad half', tone: 'safe', run: (s, k) => { const lost = k.take(0.25); return meh(`You flush ${lost} units. Reputation intact.`); } },
    ],
    safe: 1,
  },
  {
    id: 'informant',
    kind: 'market', icon: '🐀', title: 'A Tip From Lenny',
    setup: (s, k) => ({ fee: k.stake(700) }),
    text: (s, k, d) => `Lenny the informant sidles up. "${k.money(d.fee)} and I'll tell you where the money is this week."`,
    choices: (s, k, d) => [
      { label: `Pay Lenny (${k.money(d.fee)})`, tone: 'neutral', disabled: s.cash < d.fee, run: (s, k) => {
        if (!k.pay(d.fee)) return meh('Not enough cash.');
        const t = k.tip(); return t ? good(t) : meh('Lenny had nothing. Lenny never has anything.');
      } },
      { label: 'Ignore him', tone: 'safe', run: () => meh("You can't trust anyone in this game.") },
    ],
    safe: 1,
  },
  {
    id: 'dirty_cop',
    kind: 'heat', icon: '👮', title: 'Shakedown',
    // Street cops ask for what's in your pocket, not what's in your offshore account
    setup: (s, k) => ({ pay: Math.min(Math.round(s.cash * 0.1), k.stake(2500)), fine: Math.min(Math.round(s.cash * 0.15), k.stake(4000)) }),
    text: () => 'A patrol car blocks your path. The officer leans out. "Nice night. Be a shame if I had to search you."',
    choices: (s, k, d) => [
      { label: `Pay him (${k.money(d.pay)})`, tone: 'safe', run: (s, k) => { const c = k.lose(d.pay); return meh(`${k.money(c)} disappears into his vest. He waves you on.`); } },
      { label: 'Talk your way out', hint: '50% free · 50% worse', tone: 'risky', run: (s, k) => {
        if (k.chance(0.5)) return good('You mention his sergeant by name. He laughs and drives off.');
        const c = k.lose(d.fine); k.heat(12); return bad(`Wrong move. ${k.money(c)} and a note in his notebook. +12 heat.`);
      } },
      { label: 'Pull your piece', hint: 'Fight the law', tone: 'bold', run: (s, k) => {
        const enc = k.encounter('police_chase');
        if (enc) k.fightEncounter(enc, 'You drew on a cop. This is happening.');
        k.heat(10);
        return bad('You draw. He draws. +10 heat.');
      } },
    ],
    safe: 0,
  },
  {
    id: 'rival_truce',
    kind: 'street', icon: '🤝', title: 'The Other Crew',
    setup: (s, k) => ({ gift: k.stake(8000), loot: k.stake(6000) }),
    text: (s, k) => `The crew that runs the other side of ${k.city.name} wants to talk. They're offering to split the blocks — and a peace gift.`,
    choices: (s, k, d) => [
      { label: `Accept the truce (+${k.money(d.gift)})`, hint: '-10 heat', tone: 'safe', run: (s, k) => { k.gain(d.gift); k.heat(-10); return good(`Handshakes. +${k.money(d.gift)}, -10 heat.`); } },
      { label: 'Take their corners', hint: 'Loot now · they’ll come back', tone: 'bold', run: (s, k) => {
        k.gain(d.loot); k.heat(10); k.later('rival_payback', k.rand(2, 5), { city: k.city.name });
        return meh(`You run them off and raid their stash. +${k.money(d.loot)}, +10 heat. They will want it back.`);
      } },
    ],
    safe: 0,
  },
  {
    id: 'night_robbery',
    kind: 'combat', icon: '🚪', title: 'Door Kicked In',
    when: (s) => s.cash > 2000 || heldQty(s) > 10,
    weight: 1.2,
    setup: (s, k) => ({ handover: Math.min(Math.round(s.cash * 0.2), k.stake(6000)) }),
    text: () => 'Wood splinters at 3 AM. Two masked men in your room, one with a pistol, one with a duffel bag.',
    choices: (s, k, d) => [
      { label: 'Fight', hint: 'Win and keep everything', tone: 'bold', run: (s, k) => {
        k.fight({ name: 'Home Invaders', emoji: '🥷', hp: 55, damage: 14, accuracy: 0.55, flee: 0.5, loot: [500, 4000] }, 'You roll off the bed swinging.');
        return meh('You go for the gun under the mattress.');
      } },
      { label: `Hand over cash (${k.money(d.handover)})`, tone: 'safe', run: (s, k) => { const c = k.lose(d.handover); return meh(`They take ${k.money(c)} — all they could carry — and leave. Nobody got hurt.`); } },
      { label: 'Hide the stash and play dumb', hint: '50/50', tone: 'risky', run: (s, k) => {
        if (k.chance(k.flag('dog') ? 0.7 : 0.5)) return good(k.flag('dog') ? 'Your dog goes off like an alarm. They bolt.' : 'They toss the place, find nothing, and leave cursing.');
        const lost = k.take(0.3); k.hurt(10, 'Killed in a home invasion.'); return bad(`They find it. ${lost} units gone and a pistol-whip for lying. -10 HP.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'undercover_buyer',
    kind: 'heat', icon: '🕵️', title: 'New Customer',
    when: (s) => s.heat >= 25 && heldQty(s) >= 5,
    setup: (s, k) => ({ drug: k.pick(k.held()) }),
    text: (s, k, d) => `A clean-cut guy wants a lot of ${k.drugName(d.drug)} and pays 1.6× without haggling. His shoes are too nice. His questions are too specific.`,
    choices: (s, k, d) => [
      { label: 'Sell to him', hint: '50% big sale · 50% bust', tone: 'risky', run: (s, k) => {
        if (k.chance(0.5)) { const lost = k.take(1); k.heat(20); return bad(`Badge. You run. ${lost} units in an evidence locker. +20 heat.`); }
        const got = k.sell(d.drug, Math.ceil((s.inventory[d.drug] || 0) * 0.6), 1.6);
        return good(`He was just a rich nerd. +${k.money(got)}.`);
      } },
      { label: 'Make him sample it first', hint: 'Narcs won’t', tone: 'safe', run: (s, k) => {
        if (k.chance(0.6)) { k.heat(-5); return good('He suddenly has somewhere to be. You just dodged a case. -5 heat.'); }
        const got = k.sell(d.drug, Math.ceil((s.inventory[d.drug] || 0) * 0.3), 1.4);
        return good(`He samples. He likes it. +${k.money(got)}.`);
      } },
      { label: 'Refuse', tone: 'safe', run: () => meh('"Never seen you before." You walk.') },
    ],
    safe: 2,
  },
  {
    id: 'snitch_offer',
    kind: 'heat', icon: '🎙️', title: 'The Feds Want A Name',
    when: (s, k) => s.heat >= 35 && k.allies().length > 0,
    text: (s, k) => `Two agents in a diner booth slide a photo across. It's ${k.allies()[0].name}. "Help us and your file goes away."`,
    choices: (s, k) => [
      { label: 'Give them a name', hint: '-25 heat · lose an ally', tone: 'bold', run: (s, k) => {
        const ally = k.allies()[0]; k.heat(-25); k.setDealer(ally.id, 'hostile');
        return bad(`-25 heat. ${ally.name} finds out within a week. They will not forgive.`);
      } },
      { label: 'Say nothing', hint: 'Allies respect it', tone: 'safe', run: (s, k) => { for (const a of k.allies()) k.trust(a.id, 5); return good('"Never heard of them." Word gets around. +5 trust with every plug.'); } },
    ],
    safe: 1,
  },
  {
    id: 'judge_bribe',
    kind: 'heat', icon: '⚖️', title: 'Hizzoner',
    when: (s) => s.heat >= 40,
    setup: (s, k) => ({ cost: k.stake(9000) }),
    text: () => 'Your lawyer says the judge on your case has a gambling problem and a boat payment due.',
    choices: (s, k, d) => [
      { label: `Pay the judge (${k.money(d.cost)})`, hint: '-35 heat', tone: 'safe', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); k.heat(-35); return good(`Case dismissed. -35 heat. ${k.money(d.cost)} lighter.`); } },
      { label: 'Take your chances at trial', hint: '50/50', tone: 'risky', run: (s, k) => { if (k.chance(0.5)) { k.heat(-15); return good('Technicality. You walk. -15 heat.'); } k.heat(15); return bad('Guilty on two counts, appeal pending. +15 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'witness_protection',
    kind: 'heat', icon: '🪪', title: 'A New Life',
    once: true,
    when: (s, k) => s.heat >= 80 && k.nw >= 100_000,
    weight: 0.6,
    text: () => 'A federal prosecutor offers witness protection. New name, new city, zero heat. You keep half your cash. Everything else — every plug, every city — is gone.',
    choices: () => [
      { label: 'Take the deal', hint: 'Lose half your cash, all plugs and turf', tone: 'bold', run: (s, k) => {
        s.cash = Math.round(s.cash * 0.5); s.heat = 0;
        for (const id of Object.keys(s.dealers)) if (s.dealers[id].status === 'allied') { s.dealers[id].status = 'neutral'; s.dealers[id].trust = 0; }
        for (const locId of Object.keys(s.territories)) { const rel = s.dealers[s.territories[locId].dealerId]; if (rel) rel.status = 'hostile'; }
        s.territories = {}; s.consignments = [];
        return meh('You are Gary from Tucson now. Zero heat. Half your cash. No empire.');
      } },
      { label: 'Refuse', hint: '+5 heat', tone: 'safe', run: (s, k) => { k.heat(5); return meh('"I\'ll see you in court." +5 heat.'); } },
    ],
    safe: 1,
  },
  {
    id: 'back_alley_doc',
    kind: 'street', icon: '🩺', title: 'Back-Alley Doc',
    when: (s) => s.health <= 65,
    setup: (s, k) => ({ fee: k.stake(1500) }),
    text: (s, k, d) => `A former surgeon with a suspended license works out of a laundromat basement. ${k.money(d.fee)} and he'll patch you up properly.`,
    choices: (s, k, d) => [
      { label: `Get patched up (${k.money(d.fee)})`, hint: '+40 HP', tone: 'safe', disabled: s.cash < d.fee, run: (s, k) => { if (!k.pay(d.fee)) return meh('Not enough cash.'); k.heal(40); return good('Stitches, antibiotics, and a lollipop. +40 HP.'); } },
      { label: 'Walk it off', tone: 'neutral', run: () => meh('You will heal. Eventually.') },
    ],
    safe: 0,
  },
  {
    id: 'gun_runner',
    kind: 'street', icon: '🔫', title: 'Trunk Full Of Iron',
    when: (s, k) => !!k.nextWeapon(),
    setup: (s, k) => { const w = k.nextWeapon(); return w ? { weaponId: w.id, name: w.name, emoji: w.emoji, cost: Math.round(w.price * 0.6) } : null; },
    text: (s, k, d) => `A gun runner pops his trunk in a parking garage. A ${d.emoji} ${d.name}, 40% under the shop price. Serial numbers filed off.`,
    choices: (s, k, d) => [
      { label: `Buy it (${k.money(d.cost)})`, tone: 'neutral', disabled: s.cash < d.cost, run: (s, k) => {
        const w = k.nextWeapon(); if (!w || w.id !== d.weaponId) return meh('He sold it to someone else.');
        if (!k.pay(d.cost)) return meh('Not enough cash.');
        k.giveWeapon(w); return good(`${d.emoji} ${d.name} acquired. Comes with a full magazine.`);
      } },
      { label: 'Pass', tone: 'safe', run: () => meh('He closes the trunk and drives off.') },
    ],
    safe: 1,
  },
  {
    id: 'stray_dog',
    kind: 'street', icon: '🐕', title: 'A Stray',
    once: true,
    weight: 0.5,
    text: () => 'A scarred pit bull has been following you for three blocks. It sits when you stop. It has clearly seen some things too.',
    choices: () => [
      { label: 'Take him home', hint: 'Better odds when someone breaks in', tone: 'safe', run: (s, k) => { k.flag('dog', true); return good('You name him Tank. Tank barks at anything that moves.'); } },
      { label: 'Toss him a sandwich', tone: 'neutral', run: () => meh('He eats it and trots off. Maybe next time.') },
    ],
    safe: 1,
  },
];

// ============================================
// FOLLOW-UPS — only fire when scheduled
// ============================================
const FOLLOW_UPS: Storylet[] = [
  {
    id: 'rival_payback',
    kind: 'combat', icon: '🔥', title: 'Payback',
    followUp: true,
    text: (s, k, d) => `The crew you ran off in ${d.city || 'town'} found you. Six of them, bats and one shotgun.`,
    choices: (s, k) => [
      { label: 'Fight them', tone: 'bold', run: (s, k) => { k.fight({ name: 'Vengeful Crew', emoji: '🔥', hp: 70, damage: 18, accuracy: 0.55, flee: 0.45, loot: [1000, 6000] }, 'They spread out around you.'); return meh('No talking your way out of this one.'); } },
      { label: `Pay them back double (${k.money(k.stake(6000))})`, tone: 'safe', run: (s, k) => { const c = k.stake(6000); if (!k.pay(c)) { k.hurt(20, 'Beaten to death by a rival crew.'); return bad("You can't cover it. They take it out of your ribs. -20 HP."); } return meh(`${k.money(c)} and it's over. Expensive lesson.`); } },
    ],
    safe: 1,
  },
  {
    id: 'crew_snitch',
    kind: 'crew', icon: '🗣️', title: 'Talking To The DA',
    followUp: true,
    text: (s, k, d) => `Word from the courthouse: ${d.name}, the runner you left in a cell, is talking to the DA.`,
    choices: (s, k) => [
      { label: `Pay for their lawyer (${k.money(k.stake(5000))})`, hint: 'They stay quiet', tone: 'safe', run: (s, k) => { const c = k.stake(5000); if (!k.pay(c)) { k.heat(25); return bad("You can't cover the retainer. They sing. +25 heat."); } return good('A real lawyer and a message: we take care of our own.'); } },
      { label: 'Let it ride', hint: '+25 heat', tone: 'risky', run: (s, k) => { k.heat(25); return bad('They give the DA everything. +25 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'journalist_story',
    kind: 'news', icon: '📰', title: 'Front Page',
    followUp: true,
    text: () => 'The reporter you ignored just published. Your photo is above the fold: "THE INVISIBLE KINGPIN."',
    choices: (s, k) => [
      { label: 'Lay low', hint: '+25 heat', tone: 'safe', run: (s, k) => { k.heat(25); return bad('Every cop in the country has your face now. +25 heat.'); } },
      { label: `Hire a crisis PR firm (${k.money(k.stake(5000))})`, hint: '+10 heat', tone: 'neutral', run: (s, k) => { const c = k.stake(5000); if (!k.pay(c)) { k.heat(25); return bad('No money for spin. +25 heat.'); } k.heat(10); return meh('"Local philanthropist targeted by smear campaign." +10 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'favor_payout',
    kind: 'plug', icon: '🎁', title: 'A Plug Pays Back',
    followUp: true,
    text: (s, k, d) => `${d.name} remembers the favor. A courier hands you a heavy envelope.`,
    choices: (s, k, d) => [
      { label: 'Take it', tone: 'safe', run: (s, k) => { k.gain(d.amount); k.trust(d.dealerId, 5); return good(`+${k.money(d.amount)} and +5 trust.`); } },
    ],
    safe: 0,
  },
];

// ============================================
// CREW
// ============================================
const CREW: Storylet[] = [
  {
    id: 'crew_skim',
    kind: 'crew', icon: '🤏', title: 'Light Count',
    when: (s) => activeCrew(s).length > 0,
    setup: (s, k) => { const tm = k.pick(activeCrew(s)); return { id: tm.id, name: tm.name, owed: k.stake(1200) }; },
    text: (s, k, d) => `The count from ${d.name} is light. Again. About ${k.money(d.owed)} light.`,
    choices: (s, k, d) => [
      { label: 'Let it slide', hint: 'Loyalty up', tone: 'safe', run: (s) => { const tm = s.teammates.find(t => t.id === d.id); if (tm) { tm.tenure = (tm.tenure || 0) + 10; tm.unpaidDays = 0; } return meh(`${d.name} knows you know. They work harder for it.`); } },
      { label: 'Make them pay it back', tone: 'neutral', run: (s, k) => { k.gain(d.owed); const tm = s.teammates.find(t => t.id === d.id); if (tm) tm.unpaidDays = (tm.unpaidDays || 0) + 1; return meh(`+${k.money(d.owed)}. ${d.name} sulks.`); } },
      { label: 'Fire them', hint: 'Set an example', tone: 'bold', run: (s, k) => { k.dropCrew(d.id, 'fled'); for (const t of activeCrew(s)) t.tenure = (t.tenure || 0) + 5; return meh(`${d.name} is done. Everyone else counts twice now.`); } },
    ],
    safe: 0,
  },
  {
    id: 'crew_arrested',
    kind: 'crew', icon: '🚓', title: 'One Call',
    when: (s) => activeCrew(s).length > 0,
    setup: (s, k) => { const tm = k.pick(activeCrew(s)); return { id: tm.id, name: tm.name, bail: k.stake(4000) }; },
    text: (s, k, d) => `${d.name} got picked up with product. This is their one phone call. Bail is ${k.money(d.bail)}.`,
    choices: (s, k, d) => [
      { label: `Post bail (${k.money(d.bail)})`, tone: 'safe', disabled: s.cash < d.bail, run: (s, k) => { if (!k.pay(d.bail)) return meh('Not enough cash.'); const tm = s.teammates.find(t => t.id === d.id); if (tm) tm.tenure = (tm.tenure || 0) + 15; return good(`${d.name} walks out loyal for life.`); } },
      { label: 'Leave them in there', hint: 'They might talk', tone: 'risky', run: (s, k) => { k.dropCrew(d.id, 'busted'); if (k.chance(0.5)) k.later('crew_snitch', k.rand(2, 4), { name: d.name }); return bad(`${d.name} stays in county. They will remember this.`); } },
    ],
    safe: 0,
  },
  {
    id: 'crew_raise',
    kind: 'crew', icon: '💸', title: 'Union Meeting',
    when: (s) => activeCrew(s).length >= 2,
    setup: (s, k) => ({ cost: k.stake(2500) }),
    text: (s, k, d) => `Your crew wants a bonus. ${k.money(d.cost)}, or they start looking at other offers.`,
    choices: (s, k, d) => [
      { label: `Pay up (${k.money(d.cost)})`, tone: 'safe', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); for (const t of activeCrew(s)) { t.tenure = (t.tenure || 0) + 7; t.unpaidDays = 0; } return good('Happy crew, safe product.'); } },
      { label: 'Refuse', hint: 'Flight risk goes up', tone: 'risky', run: (s) => { for (const t of activeCrew(s)) t.unpaidDays = (t.unpaidDays || 0) + 2; return bad('Nobody says anything. That is the problem.'); } },
    ],
    safe: 0,
  },
];

// ============================================
// PLUGS & TERRITORY
// ============================================
const PLUGS: Storylet[] = [
  {
    id: 'plug_exclusive',
    kind: 'plug', icon: '📜', title: 'Exclusive',
    when: (s, k) => k.allies().length >= 1,
    setup: (s, k) => { const p = k.pick(k.allies()); return { id: p.id, name: p.name }; },
    text: (s, k, d) => `${d.name} wants an exclusive: buy only from them and they'll treat you like family. Your other plugs won't love it.`,
    choices: (s, k, d) => [
      { label: 'Sign it', hint: `+15 trust · others -10`, tone: 'neutral', run: (s, k) => { k.trust(d.id, 15); for (const a of k.allies()) if (a.id !== d.id) k.trust(a.id, -10); return good(`${d.name} pours you a drink.`); } },
      { label: 'Keep your options open', hint: '-3 trust', tone: 'safe', run: (s, k) => { k.trust(d.id, -3); return meh('"Your loss, amigo."'); } },
    ],
    safe: 1,
  },
  {
    id: 'plug_favor',
    kind: 'plug', icon: '🧳', title: 'A Favor',
    when: (s, k) => k.allies().length >= 1,
    setup: (s, k) => { const p = k.pick(k.allies()); return { id: p.id, name: p.name, pay: k.stake(7000) }; },
    text: (s, k, d) => `${d.name} needs a suitcase moved across town. No questions. They'll make it worth your while — later.`,
    choices: (s, k, d) => [
      { label: 'Carry it', hint: '25% stopped (+20 heat) · paid later', tone: 'risky', run: (s, k) => {
        k.trust(d.id, 8);
        if (k.chance(0.25)) { k.heat(20); return bad('A traffic stop. You talk your way out, barely. +20 heat. +8 trust anyway.'); }
        k.later('favor_payout', k.rand(1, 3), { name: d.name, dealerId: d.id, amount: d.pay });
        return good('Delivered. +8 trust. They said they owe you.');
      } },
      { label: 'Not my problem', hint: '-5 trust', tone: 'safe', run: (s, k) => { k.trust(d.id, -5); return meh(`${d.name} remembers who helped and who didn't.`); } },
    ],
    safe: 1,
  },
  {
    id: 'plug_message',
    kind: 'plug', icon: '✉️', title: 'A Message',
    when: (s, k) => k.enemies().length >= 1,
    setup: (s, k) => { const p = k.pick(k.enemies()); return { id: p.id, name: p.name, emoji: p.emoji, tribute: p.tributeCost }; },
    text: (s, k, d) => `A kid on a bike drops an envelope from ${d.name}. Inside: a photo of you, taken yesterday, and a price for peace.`,
    choices: (s, k, d) => [
      { label: `Pay for peace (${k.money(d.tribute * 2)})`, tone: 'safe', disabled: s.cash < d.tribute * 2, run: (s, k) => { if (!k.pay(d.tribute * 2)) return meh('Not enough cash.'); k.setDealer(d.id, 'neutral'); return good(`${d.name} calls off their people.`); } },
      { label: 'Send a message back', hint: 'Fight their crew', tone: 'bold', run: (s, k) => {
        k.fight({ name: `${d.name}'s Shooters`, emoji: d.emoji, hp: 80, damage: 20, accuracy: 0.6, flee: 0.35, loot: [d.tribute, d.tribute * 3] }, `${d.name}'s shooters roll up while you're reading.`);
        return meh('You crumple the photo. Car doors open across the street.');
      } },
      { label: 'Ignore it', tone: 'risky', run: () => meh('You burn the envelope. They know where you were yesterday.') },
    ],
    safe: 2,
  },
  {
    id: 'territory_tax',
    kind: 'territory', icon: '🚔', title: 'Precinct Tax',
    when: (s, k) => k.territories().length >= 1,
    setup: (s, k) => { const loc = k.pick(k.territories()); return { loc, city: k.cityName(loc), cost: k.stake(3000) }; },
    text: (s, k, d) => `The precinct captain in ${d.city} wants a monthly envelope, or his guys start raiding your corners.`,
    choices: (s, k, d) => [
      { label: `Pay the envelope (${k.money(d.cost)})`, hint: '-10 heat', tone: 'safe', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); k.heat(-10); return good('The raids stop. -10 heat.'); } },
      { label: 'Tell him to get lost', hint: '50% they raid', tone: 'risky', run: (s, k) => { if (k.chance(0.5)) { k.heat(10); return bad(`${k.loseTurf(d.loc)} +10 heat.`); } return good('He blinks first.'); } },
    ],
    safe: 0,
  },
];

// ============================================
// HEAT
// ============================================
const HEAT: Storylet[] = [
  {
    id: 'detective_tail',
    kind: 'heat', icon: '🚬', title: 'Same Grey Car',
    when: (s) => s.heat >= 35,
    setup: (s, k) => ({ bribe: k.stake(3000) }),
    text: () => 'Same grey Crown Vic behind you for three days. Same detective, same coffee, same tired eyes.',
    choices: (s, k, d) => [
      { label: `Envelope on his windshield (${k.money(d.bribe)})`, hint: '-15 heat', tone: 'safe', disabled: s.cash < d.bribe, run: (s, k) => { if (!k.pay(d.bribe)) return meh('Not enough cash.'); k.heat(-15); return good('The grey car is gone the next morning. -15 heat.'); } },
      { label: 'Lose him', hint: '60% -10 heat · 40% +10', tone: 'risky', run: (s, k) => { if (k.chance(0.6)) { k.heat(-10); return good('Three subway transfers and a laundromat back door. -10 heat.'); } k.heat(10); return bad('He saw the whole thing. +10 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'journalist',
    kind: 'news', icon: '🗞️', title: 'Investigative Reporter',
    when: (s, k) => k.nw >= 250_000,
    setup: (s, k) => ({ cost: k.stake(3000) }),
    text: () => 'A reporter has been asking around about you. She has a source, a deadline, and a Pulitzer on her mind.',
    choices: (s, k, d) => [
      { label: `Buy her silence (${k.money(d.cost)})`, tone: 'safe', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); return good('The story gets "killed by legal."'); } },
      { label: 'Scare her off', hint: '+12 heat', tone: 'bold', run: (s, k) => { k.heat(12); return meh('She drops it. Her editor does not. +12 heat.'); } },
      { label: 'Ignore it', hint: 'The story runs in a few days', tone: 'risky', run: (s, k) => { k.later('journalist_story', k.rand(3, 5)); return meh('Nobody reads newspapers anymore. Right?'); } },
    ],
    safe: 0,
  },
  {
    id: 'wiretap',
    kind: 'heat', icon: '📞', title: 'Clicks On The Line',
    when: (s) => s.heat >= 45,
    setup: (s, k) => ({ cost: k.stake(1500) }),
    text: () => 'Your phone clicks when you pick up. Twice it called you back from your own number.',
    choices: (s, k, d) => [
      { label: `Burn every phone (${k.money(d.cost)})`, hint: '-15 heat', tone: 'safe', run: (s, k) => { k.lose(d.cost); k.heat(-15); return good('Fresh burners all round. -15 heat.'); } },
      { label: 'Feed them fake info', hint: '60% -25 · 40% +15', tone: 'risky', run: (s, k) => { if (k.chance(0.6)) { k.heat(-25); return good('They raid an empty warehouse in Jersey. -25 heat.'); } k.heat(15); return bad('They saw through it. +15 heat.'); } },
    ],
    safe: 0,
  },
];

// ============================================
// BIG MONEY — the higher you climb, the stranger it gets
// ============================================
const WEALTH: Storylet[] = [
  {
    id: 'councilman',
    kind: 'money', icon: '🏛️', title: 'A Donation',
    when: (s, k) => k.nw >= 1_000_000,
    setup: (s, k) => ({ cost: k.stake(3000) }),
    text: (s, k, d) => `A city councilman wants a "campaign donation" of ${k.money(d.cost)}. In exchange, a task force gets defunded.`,
    choices: (s, k, d) => [
      { label: `Donate (${k.money(d.cost)})`, hint: '-25 heat', tone: 'safe', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); k.heat(-25); return good('The task force is "reallocated." -25 heat.'); } },
      { label: 'Refuse', hint: '+10 heat', tone: 'risky', run: (s, k) => { k.heat(10); return meh('He gives a speech about crime the next morning. +10 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'art_launder',
    kind: 'money', icon: '🖼️', title: 'Abstract Expressionism',
    when: (s) => s.cash >= 200_000,
    text: (s, k) => `A gallery owner will "sell" you a painting and buy it back through a shell company. Your dirty cash comes out clean in the bank — minus her 15%.`,
    choices: (s, k) => [
      { label: `Launder half (${k.money(Math.round(s.cash * 0.5))})`, hint: '15% fee · better than the bank’s 20%', tone: 'safe', run: (s, k) => { const amt = Math.round(s.cash * 0.5); const fee = Math.round(amt * 0.15); k.lose(amt); k.bank(amt - fee); return good(`${k.money(amt - fee)} lands in the bank, clean. The painting is a blue square.`); } },
      { label: 'Pass', tone: 'neutral', run: () => meh('You never understood modern art anyway.') },
    ],
    safe: 1,
  },
  {
    id: 'crypto_bro',
    kind: 'money', icon: '🪙', title: 'To The Moon',
    when: (s) => s.cash >= 50_000,
    text: () => 'A 23-year-old in a fleece vest wants you in on $GRIND, "a decentralized liquidity protocol." It is up 4,000% this month.',
    choices: (s, k) => [
      { label: `Ape in (${k.money(Math.round(s.cash * 0.1))})`, hint: '35% triple · 65% rug', tone: 'bold', run: (s, k) => { const amt = Math.round(s.cash * 0.1); k.lose(amt); if (k.chance(0.35)) { k.gain(amt * 3); return good(`You sold the top. +${k.money(amt * 2)} profit.`); } return bad(`Rug pulled. The founder is in Dubai. -${k.money(amt)}.`); } },
      { label: 'Hard pass', tone: 'safe', run: () => meh('He calls you a boomer.') },
    ],
    safe: 1,
  },
  {
    id: 'yacht_party',
    kind: 'money', icon: '🛥️', title: 'Yacht Week',
    when: (s, k) => k.nw >= 10_000_000,
    setup: (s, k) => ({ deal: k.stake(15000) }),
    text: () => 'An invitation to a superyacht off the coast. Bankers, an actor, two people who are definitely buyers.',
    choices: (s, k, d) => [
      { label: 'Go', hint: '80% a deal · 20% the Coast Guard', tone: 'risky', run: (s, k) => { if (k.chance(0.2)) { k.heat(20); const lost = k.take(0.3); return bad(`Coast Guard boarding. ${lost} units overboard. +20 heat.`); } k.gain(d.deal); k.heat(5); return good(`You close a deal on the sundeck. +${k.money(d.deal)}.`); } },
      { label: 'Decline', tone: 'safe', run: () => meh('You watch the photos on Instagram.') },
    ],
    safe: 1,
  },
  {
    id: 'hit_contract',
    kind: 'combat', icon: '🎯', title: 'A Price On Your Head',
    when: (s, k) => k.nw >= 3_000_000,
    weight: 1.2,
    setup: (s, k) => ({ cancel: k.stake(5000) }),
    text: (s, k, d) => `Your guy at the precinct says there's an open contract on you. Whoever put it up has deep pockets. You could buy it back for ${k.money(d.cancel)}.`,
    choices: (s, k, d) => [
      { label: `Buy back the contract (${k.money(d.cancel)})`, tone: 'safe', disabled: s.cash < d.cancel, run: (s, k) => { if (!k.pay(d.cancel)) return meh('Not enough cash.'); return good('The contract closes. Whoever paid for it lost their deposit.'); } },
      { label: 'Hunt the shooter first', hint: 'Fight', tone: 'bold', run: (s, k) => { const enc = k.encounter(k.nw >= 50_000_000 ? 'merc_kill_team' : 'rival_hit_squad'); if (enc) k.fightEncounter(enc, 'You find them first. They are not happy about it.'); return meh('You go looking for the people looking for you.'); } },
      { label: 'Do nothing', hint: 'They might be bluffing', tone: 'risky', run: (s, k) => { if (k.chance(0.5)) return good('Nobody comes. A bluff, or a coward.'); const enc = k.encounter(k.nw >= 50_000_000 ? 'merc_kill_team' : 'rival_hit_squad'); if (enc) k.fightEncounter(enc, 'Not a bluff. They come at dawn.'); return bad('They were not bluffing.'); } },
    ],
    safe: 0,
  },
  {
    id: 'pmc_offer',
    kind: 'money', icon: '🪖', title: 'Professional Protection',
    when: (s, k) => k.nw >= 1_000_000 && k.security < 4,
    weight: 0.8,
    text: (s, k) => `A former colonel offers a security contract at a friend price. Your enemies are getting richer, too.`,
    choices: (s, k) => {
      const next = Math.min(4, k.security + 1);
      const prices = [0, 250_000, 2_500_000, 25_000_000, 250_000_000];
      const cost = Math.round(prices[next] * 0.7);
      return [
        { label: `Sign (${k.money(cost)}, 30% off)`, hint: 'Upgrades your security', tone: 'neutral', disabled: s.cash < cost, run: (s, k) => { if (!k.pay(cost)) return meh('Not enough cash.'); k.setSecurity(next); return good('Your new people are already on the roof.'); } },
        { label: 'Not yet', tone: 'safe', run: () => meh('He leaves a card. Matte black.') },
      ];
    },
    safe: 1,
  },
  {
    id: 'documentary',
    kind: 'news', icon: '🎬', title: 'Streaming Rights',
    when: (s, k) => k.nw >= 50_000_000,
    once: true,
    setup: (s, k) => ({ fee: k.stake(12000), kill: k.stake(5000) }),
    text: (s, k, d) => `A streaming service wants a docuseries about you. They're making it either way. They'll pay ${k.money(d.fee)} if you sit for interviews.`,
    choices: (s, k, d) => [
      { label: `Sit for it (+${k.money(d.fee)})`, hint: '+30 heat', tone: 'bold', run: (s, k) => { k.gain(d.fee); k.heat(30); return meh(`Number one in 40 countries. +${k.money(d.fee)}, +30 heat.`); } },
      { label: `Kill the project (${k.money(d.kill)})`, tone: 'safe', disabled: s.cash < d.kill, run: (s, k) => { if (!k.pay(d.kill)) return meh('Not enough cash.'); return good('"Creative differences." The project is shelved.'); } },
      { label: 'Let them make it', hint: '+15 heat', tone: 'risky', run: (s, k) => { k.heat(15); return meh('They cast someone handsomer than you. +15 heat.'); } },
    ],
    safe: 1,
  },
  {
    id: 'island',
    kind: 'money', icon: '🏝️', title: 'An Island',
    once: true,
    when: (s, k) => k.nw >= 200_000_000,
    setup: (s, k) => ({ cost: Math.round(k.nw * 0.08) }),
    text: (s, k, d) => `A private island with a runway and no extradition treaty is for sale. ${k.money(d.cost)}.`,
    choices: (s, k, d) => [
      { label: `Buy it (${k.money(d.cost)})`, hint: 'Heat cools much faster forever', tone: 'neutral', disabled: s.cash < d.cost, run: (s, k) => { if (!k.pay(d.cost)) return meh('Not enough cash.'); k.flag('island', true); k.heat(-30); return good('You own a country-sized alibi. Heat now cools faster every night.'); } },
      { label: 'Maybe next year', tone: 'safe', run: () => meh('A tech founder buys it instead.') },
    ],
    safe: 1,
  },
];

// ============================================
// REPUTATION — the street keeps score of how you treated people
// ============================================
const REPUTATION: Storylet[] = [
  {
    id: 'block_remembers',
    kind: 'street', icon: '🏘️', title: 'The Block Remembers',
    once: true,
    weight: 2,
    when: (s, k) => (k.flag('street_rep') || 0) >= 3 && s.heat >= 20,
    setup: (s, k) => ({ thanks: k.stake(1500) }),
    text: () => `A sweep comes through at dusk — vans at both ends of the street. Before you can move, a door opens. Miss Odessa from 3B, who has never said a word to you: "In. Now." Six apartments pass you along like a bucket brigade.`,
    choices: (s, k, d) => [
      { label: 'Go where they point', hint: '-20 heat', tone: 'safe', run: (s, k) => { k.heat(-20); return good("Through a kitchen, a fire escape, a daycare. You come out three blocks away with a plate of somebody's cornbread. -20 heat."); } },
      { label: `Leave something at every door (${k.money(d.thanks)})`, hint: '-20 heat · they will do it again', tone: 'neutral', disabled: s.cash < d.thanks, run: (s, k) => { k.lose(d.thanks); k.heat(-20); k.bump('street_rep'); return good('An envelope under each mat on the way back. Nobody mentions it. The block gets very bad at answering police questions. -20 heat.'); } },
    ],
    safe: 0,
  },
  {
    id: 'what_goes_around',
    kind: 'combat', icon: '🏏', title: 'What Goes Around',
    once: true,
    weight: 2,
    when: (s, k) => (k.flag('bad_karma') || 0) >= 2,
    setup: (s, k) => ({ debt: k.stake(4000) }),
    text: () => `Somebody you stepped on has a brother. The brother has a bat, three friends, and a very specific description of you. They're waiting by your car.`,
    choices: (s, k, d) => [
      { label: `Make it right (${k.money(d.debt)})`, tone: 'safe', disabled: s.cash < d.debt, run: (s, k) => { k.lose(d.debt); k.flag('bad_karma', 0); return meh(`${k.money(d.debt)}, and an apology you mostly mean. The brother counts it, nods, and takes one swing at your side mirror on principle.`); } },
      { label: 'Fight', tone: 'bold', run: (s, k) => { k.fight({ name: 'The Brother', emoji: '🏏', hp: 65, damage: 15, accuracy: 0.55, flee: 0.5, loot: [200, 1500] }, 'He taps the bat on the pavement twice.'); return meh('You put your keys back in your pocket.'); } },
      { label: 'Go out the back and stay gone a while', hint: '+6 heat', tone: 'risky', run: (s, k) => { k.heat(6); return meh('They do things to your car that an insurance adjuster will later describe as "thorough." +6 heat.'); } },
    ],
    safe: 2,
  },
  {
    id: 'fake_cop',
    kind: 'street', icon: '🥸', title: 'Wrong Shoes',
    setup: (s, k) => ({ fine: Math.min(Math.round(s.cash * 0.12), k.stake(2500)), loot: k.stake(1800) }),
    text: (s, k, d) => `A plainclothes cop badges you outside a bodega and says he can make this go away for ${k.money(d.fine)}. The badge looks right. The sneakers don't.`,
    choices: (s, k, d) => [
      { label: 'Ask for his precinct and badge number', hint: '70% he is a fake', tone: 'risky', run: (s, k) => {
        if (k.chance(0.7)) { k.gain(d.loot); return good(`He bolts. He drops his "evidence bag" on the way: ${k.money(d.loot)} he took off the last three people.`); }
        k.heat(10); const c = k.lose(d.fine); return bad(`He recites both, from memory, slowly. Real cop, bad shoes. ${k.money(c)} and a note in his book. +10 heat.`);
      } },
      { label: `Pay him (${k.money(d.fine)})`, tone: 'safe', run: (s, k) => { const c = k.lose(d.fine); return meh(`${k.money(c)} gone. You watch him walk to a car with a child seat in the back and no police radio.`); } },
    ],
    safe: 1,
  },
  {
    id: 'plug_wedding',
    kind: 'plug', icon: '💒', title: 'Save The Date',
    cooldown: 20,
    when: (s, k) => k.allies().length >= 1,
    setup: (s, k) => { const p = k.pick(k.allies()); return { id: p.id, name: p.name, big: k.stake(6000), small: k.stake(800) }; },
    text: (s, k, d) => `${d.name}'s daughter is getting married. You're invited — which is an honor — and expected to bring a gift, which is an audition.`,
    choices: (s, k, d) => [
      { label: `An envelope that makes people look twice (${k.money(d.big)})`, hint: '+18 trust', tone: 'neutral', disabled: s.cash < d.big, run: (s, k) => { k.lose(d.big); k.trust(d.id, 18); return good(`${d.name} opens it at the table, which you're not supposed to do, and seats you next to the grandmother, which is the best seat. +18 trust.`); } },
      { label: `Something tasteful (${k.money(d.small)})`, hint: '+5 trust', tone: 'safe', run: (s, k) => { k.lose(d.small); k.trust(d.id, 5); return meh('A crystal bowl. It joins eleven other crystal bowls. +5 trust.'); } },
      { label: 'Send regrets', hint: '-8 trust', tone: 'risky', run: (s, k) => { k.trust(d.id, -8); return meh(`${d.name} notices the empty chair. Everyone notices the empty chair. -8 trust.`); } },
    ],
    safe: 1,
  },
  {
    id: 'podcast',
    kind: 'news', icon: '🎧', title: 'Anonymous Source',
    cooldown: 25,
    when: (s, k) => k.nw >= 300_000,
    setup: (s, k) => ({ fee: k.stake(5000) }),
    text: (s, k, d) => `A true-crime podcast wants you on as an anonymous source. Voice changer, no names, ${k.money(d.fee)} in cash. The host has four million subscribers and a mattress sponsor.`,
    choices: (s, k, d) => [
      { label: `Do the interview (+${k.money(d.fee)})`, hint: '65% clean · 35% somebody recognizes the stories', tone: 'risky', run: (s, k) => {
        k.gain(d.fee);
        if (k.chance(0.35)) { k.heat(18); return bad(`+${k.money(d.fee)}. The voice changer works. Your habit of saying "allegedly" before everything does not. A detective plays the episode twice. +18 heat.`); }
        return good(`+${k.money(d.fee)}. Episode 212, "The Ghost." Top of the charts for a week. Your mother listens to it and says the guy sounds like a jerk.`);
      } },
      { label: 'Decline', tone: 'safe', run: () => meh('They interview somebody who claims to be you. He gets several details right, which is worrying.') },
    ],
    safe: 1,
  },
  {
    id: 'old_friend',
    kind: 'street', icon: '🧑‍🍳', title: 'Remember Me?',
    cooldown: 30,
    when: (s) => s.cash >= 3000,
    setup: (s, k) => ({ loan: k.stake(2500) }),
    text: (s, k, d) => `Marcus, from high school. He's opening a food truck and the bank laughed at him. He needs ${k.money(d.loan)}, and he says "invest," not "lend," which you respect.`,
    choices: (s, k, d) => [
      { label: `Invest (${k.money(d.loan)})`, hint: 'You find out in a couple of weeks', tone: 'risky', disabled: s.cash < d.loan, run: (s, k) => { k.lose(d.loan); k.later('old_friend_back', k.rand(8, 14), { loan: d.loan }); return meh('He shakes your hand for too long. The truck is going to be called "Wrap Sheet."'); } },
      { label: 'Wish him luck', tone: 'safe', run: () => meh('"No worries, man." There are worries. You can see them.') },
    ],
    safe: 1,
  },
  {
    id: 'church_roof',
    kind: 'street', icon: '⛪', title: 'The Roof Fund',
    cooldown: 25,
    setup: (s, k) => ({ gift: k.stake(1200) }),
    text: (s, k, d) => `Pastor Greene catches you outside the barbershop. The roof of Mount Olive has been leaking onto the choir since March. He doesn't ask where your money comes from. He does ask for ${k.money(d.gift)} of it.`,
    choices: (s, k, d) => [
      { label: `Fix the roof (${k.money(d.gift)})`, hint: '-6 heat · the block notices', tone: 'neutral', disabled: s.cash < d.gift, run: (s, k) => { k.lose(d.gift); k.heat(-6); k.bump('street_rep'); return good('Your name goes on a brass plaque by the door. Under "Friends of Mount Olive." Next to a city councilman and a funeral home. -6 heat.'); } },
      { label: 'Put a twenty in the plate', tone: 'safe', run: (s, k) => { k.lose(20); return meh('"Every little bit," says Pastor Greene, in a voice that means the opposite.'); } },
    ],
    safe: 1,
  },
];

const MORE_FOLLOW_UPS: Storylet[] = [
  {
    // The first card of every run (app.ts fires it on day 1; the director never picks it)
    id: 'prologue',
    kind: 'street', icon: '🌃', title: 'Day One', scene: 'alley',
    followUp: true,
    text: (s, k) => `${k.city.name}, 4 AM. You have ${k.money(s.cash)}, a switchblade, and a debt to Vinnie the Shark that grows ten percent every night. He gave you until day ${s.loan?.dueDay ?? 11}. Everybody starts somewhere. Where do you start?`,
    choices: () => [
      { label: 'The bus station', hint: 'Start with a little product', tone: 'neutral', run: (s, k) => { const got = k.give('weed', 8, 60); return good(`A guy getting off the 4:15 from Macon sells you his whole bag before he loses his nerve. ${got} Weed, and your first customers are already walking past.`); } },
      { label: "Your cousin's couch — and his car", hint: '+15 carrying space', tone: 'neutral', run: (s) => { s.inventorySize += 15; return good('Your cousin Dre says the trunk is yours as long as you fill the tank. +15 space. He does not ask what it is for.'); } },
      { label: 'Stay invisible', hint: '+$500 · nobody knows your face', tone: 'safe', run: (s, k) => { k.gain(500); return good('You pawn the TV and keep your hood up. +$500, and not one person on this block could pick you out of a lineup.'); } },
    ],
    safe: 2,
  },
  {
    id: 'old_friend_back',
    kind: 'money', icon: '🌯', title: 'Wrap Sheet',
    followUp: true,
    text: (s, k, d) => `A text from Marcus about the ${k.money(d.loan || 0)} you put into his food truck.`,
    choices: (s, k, d) => [
      { label: 'Read it', tone: 'safe', run: (s, k) => {
        const loan = d.loan || k.stake(2500);
        if (k.chance(0.6)) { k.gain(loan * 3); return good(`A line around the block and a write-up in the paper. Marcus sends your cut: ${k.money(loan * 3)}, with a coupon for a free burrito.`); }
        return bad('"Health inspector. Long story. I\'m so sorry." The truck is for sale on the internet. Somebody has already spray-painted over the name.');
      } },
    ],
    safe: 0,
  },
];

// ============================================
// CITIES — things that only happen in one place
// ============================================
const PARTY_DRUGS = ['weed', 'ecstasy', 'cocaine', 'shrooms', 'acid', 'ketamine'];
const partyStock = (s: GameState) => PARTY_DRUGS.filter(id => (s.inventory[id] || 0) >= 3);

const CITIES: Storylet[] = [
  {
    id: 'miami_storm',
    kind: 'market', icon: '🌀', title: 'Category Four', scene: 'docks',
    cooldown: 25,
    when: (s) => s.location.id === 'miami',
    setup: (s, k) => ({ run: k.stake(9000) }),
    text: () => `Evacuation orders. Plywood on every window on Ocean Drive. A cigarette-boat captain finds you at the marina: the Coast Guard is too busy with the storm to watch the water tonight.`,
    choices: (s, k, d) => [
      { label: 'Run a load through the storm', hint: '60% big payday · 40% the sea wins', tone: 'bold', run: (s, k) => {
        if (k.chance(0.6)) { k.gain(d.run); return good(`Twelve-foot swells and not one patrol boat. You are seasick for two days and ${k.money(d.run)} richer.`); }
        const lost = k.take(0.4); k.hurt(15, 'Drowned running a load through a hurricane.'); return bad(`The boat flips a mile out. You swim. ${lost} units feed the fish. -15 HP.`);
      } },
      { label: 'Stay and sell to everyone who stayed', hint: 'Sells half your stash at 1.5×', tone: 'neutral', disabled: k.held().length === 0, run: (s, k) => {
        let total = 0; for (const id of k.held()) total += k.sell(id, Math.ceil((s.inventory[id] || 0) / 2), 1.5);
        return total > 0 ? good(`Hurricane parties on every balcony. +${k.money(total)}.`) : meh('Nothing to sell. You watch the palm trees bend.');
      } },
      { label: 'Evacuate like a sensible person', tone: 'safe', run: () => meh('Fourteen hours on I-95 behind a truck full of patio furniture.') },
    ],
    safe: 2,
  },
  {
    id: 'nyc_blackout',
    kind: 'market', icon: '🕯️', title: 'Blackout', scene: 'rooftop',
    cooldown: 25,
    when: (s) => s.location.id === 'nyc',
    setup: (s, k) => ({ ice: k.stake(800) }),
    text: () => `The grid goes down at 9 PM. No cameras, no streetlights, no subway. Eight million people in the dark, and from your roof the whole island looks like it's holding its breath.`,
    choices: (s, k, d) => [
      { label: 'Move product while the cameras are dead', hint: 'Sells half your stash at 1.4× · -5 heat', tone: 'neutral', disabled: k.held().length === 0, run: (s, k) => {
        let total = 0; for (const id of k.held()) total += k.sell(id, Math.ceil((s.inventory[id] || 0) / 2), 1.4);
        k.heat(-5); return good(`Candlelight and cash only. +${k.money(total)}, and not one frame of footage. -5 heat.`);
      } },
      { label: `Hand out ice and flashlights on your block (${k.money(d.ice)})`, hint: 'The block notices', tone: 'safe', run: (s, k) => { k.lose(d.ice); k.bump('street_rep', 2); return good('By midnight there is a grill going in the street and somebody has a trumpet. People will remember who showed up.'); } },
      { label: 'Guard the stash and wait', tone: 'safe', run: () => meh('You sit on the fire escape with a bat and watch the stars come out over Manhattan for the first time in your life.') },
    ],
    safe: 2,
  },
  {
    id: 'la_afterparty',
    kind: 'street', icon: '🎬', title: 'After-Party', scene: 'yacht',
    cooldown: 20,
    when: (s) => s.location.id === 'la' && partyStock(s).length > 0,
    setup: (s, k) => { const drug = k.pick(partyStock(s)); return { drug, qty: Math.min(s.inventory[drug], k.rand(20, 50)) }; },
    text: (s, k, d) => `A producer wants you at a premiere after-party in the Hills. Infinity pool, a DJ who is somebody's son, and a guest list that will pay 2.2× for ${k.drugName(d.drug)} without asking what it is.`,
    choices: (s, k, d) => [
      { label: `Work the party (${d.qty} at 2.2×)`, hint: '20% you end up in a paparazzi shot', tone: 'risky', run: (s, k) => {
        const got = k.sell(d.drug, d.qty, 2.2);
        if (k.chance(0.2)) { k.heat(15); return meh(`+${k.money(got)}. You are also in the background of a photo captioned "STAR'S WILD NIGHT." +15 heat.`); }
        return good(`+${k.money(got)}. Someone pitches you a limited series about your life. You say you'll think about it.`);
      } },
      { label: 'Skip it', tone: 'safe', run: () => meh('You hear later that someone drove a golf cart into the pool.') },
    ],
    safe: 1,
  },
  {
    id: 'tijuana_tunnel',
    kind: 'market', icon: '🚇', title: 'Under The Taquería', scene: 'desert',
    cooldown: 20,
    when: (s) => s.location.id === 'tijuana' && heldQty(s) >= 10,
    setup: (s, k) => ({ toll: k.stake(2500) }),
    text: (s, k, d) => `Behind the walk-in freezer of a taquería there's a hole in the floor. Eight hundred meters of tunnel: rails, lights, ventilation. One trip north for ${k.money(d.toll)}, and everything in your bag sells at San Diego prices.`,
    choices: (s, k, d) => [
      { label: `Send everything through (${k.money(d.toll)})`, hint: '75% sells at 1.7× · 25% the far end is waiting', tone: 'risky', disabled: s.cash < d.toll, run: (s, k) => {
        k.lose(d.toll);
        if (k.chance(0.25)) { const lost = k.take(1); k.heat(15); return bad(`Border Patrol is sitting on the exit with folding chairs and coffee. ${lost} units, gone. +15 heat.`); }
        let total = 0; for (const id of k.held()) total += k.sell(id, s.inventory[id] || 0, 1.7);
        return good(`The cart comes back empty with an envelope taped to it: ${k.money(total)}.`);
      } },
      { label: 'Just have the tacos', tone: 'safe', run: () => meh('The al pastor is, honestly, worth the trip on its own.') },
    ],
    safe: 1,
  },
  {
    id: 'bangkok_market',
    kind: 'market', icon: '🏮', title: 'Stall 44', scene: 'market',
    cooldown: 20,
    when: (s) => s.location.id === 'bangkok' && s.cash >= 2000,
    setup: (s, k) => { const unit = Math.max(1, Math.round(k.price('meth') * 0.4)); const qty = Math.max(5, Math.min(60, Math.floor(Math.min(k.stake(5000), s.cash) / unit))); return { qty, cost: unit * qty }; },
    text: (s, k, d) => `The night market: grilled squid, counterfeit handbags, a thousand paper lanterns. Stall 44 sells phone cases in front and little orange pills in back — ${d.qty} for ${k.money(d.cost)}, less than half what they go for anywhere else.`,
    choices: (s, k, d) => [
      { label: `Buy the lot (${k.money(d.cost)})`, hint: '75% good pills · 25% the stall is a sting', tone: 'risky', disabled: s.cash < d.cost, run: (s, k) => {
        k.lose(d.cost);
        if (k.chance(0.25)) { k.heat(16); return bad('The phone-case lady has a badge. So does the squid guy. You lose the money and leave through a noodle stand. +16 heat.'); }
        const got = k.give('meth', d.qty, 80); return got > 0 ? good(`${got} pills at 80%, wrapped in a counterfeit handbag. She throws in the handbag.`) : meh('No room to carry them. You buy a phone case.');
      } },
      { label: 'Eat squid, buy nothing', tone: 'safe', run: () => meh('Forty baht. Best thing you have eaten all year.') },
    ],
    safe: 1,
  },
  {
    id: 'lagos_container',
    kind: 'market', icon: '🚢', title: 'Container 4471', scene: 'docks',
    cooldown: 20,
    when: (s) => s.location.id === 'lagos' && s.cash >= 3000,
    setup: (s, k) => ({ fee: k.stake(4000), sneakers: k.stake(1500) }),
    text: (s, k, d) => `A customs officer's cousin says container 4471 was "misdelivered." For ${k.money(d.fee)} the manifest can say whatever you like, and what's inside is yours. He has not looked inside. Nobody has.`,
    choices: (s, k, d) => [
      { label: `Buy it blind (${k.money(d.fee)})`, hint: '65% product · 35% not product', tone: 'risky', disabled: s.cash < d.fee, run: (s, k) => {
        k.lose(d.fee);
        if (k.chance(0.35)) { k.gain(d.sneakers); return meh(`Nine thousand left-foot sneakers. A man at the market gives you ${k.money(d.sneakers)} for them and doesn't explain why.`); }
        const drug = k.pick(['cocaine', 'heroin', 'oxy']);
        const got = k.give(drug, k.rand(15, 35), 80);
        return got > 0 ? good(`Behind a wall of rice sacks: ${got} ${k.drugName(drug)}, factory-sealed.`) : meh('Product, and no room to carry any of it. The cousin keeps your fee and the container.');
      } },
      { label: 'Walk away', tone: 'safe', run: () => meh('Somebody else buys 4471. You never hear what was in it, and it bothers you for weeks.') },
    ],
    safe: 1,
  },
  {
    id: 'poppy_harvest',
    kind: 'market', icon: '🌺', title: 'The Well', scene: 'desert',
    cooldown: 25,
    when: (s) => (s.location.id === 'kabul' || s.location.id === 'kandahar') && s.cash >= 2000,
    setup: (s, k) => ({ well: k.stake(4000) }),
    text: (s, k, d) => `A village elder offers you this season's whole crop at the farm gate. He doesn't want money — the last buyer paid in money and it's worth nothing here. He wants a well. A real one, with a pump. About ${k.money(d.well)}.`,
    choices: (s, k, d) => [
      { label: `Dig the well (${k.money(d.well)})`, hint: 'The crop is yours', tone: 'neutral', disabled: s.cash < d.well, run: (s, k) => {
        k.lose(d.well); const got = k.give('heroin', k.rand(25, 45), 88);
        return got > 0 ? good(`The pump runs on the third day. The whole village comes out to watch the water. ${got} Heroin at 88%, and a standing invitation to weddings.`) : meh('The well goes in. You have no room for the crop. The elder holds it for you until it spoils.');
      } },
      { label: 'Offer cash instead', hint: '50% he is insulted', tone: 'risky', run: (s, k) => {
        if (k.chance(0.5)) return meh('He spits a date pit into the dust and walks back to his fields.');
        const cost = k.lose(Math.round(d.well * 0.7)); const got = k.give('heroin', k.rand(12, 22), 80);
        return good(`He takes ${k.money(cost)}, joylessly. ${got} Heroin. No wedding invitations.`);
      } },
      { label: 'Decline politely', tone: 'safe', run: () => meh('Tea, three cups, and an hour of talk about rain.') },
    ],
    safe: 2,
  },
  {
    id: 'amsterdam_houseboat',
    kind: 'street', icon: '🛶', title: 'The Houseboat', scene: 'canal',
    cooldown: 20,
    when: (s) => s.location.id === 'amsterdam',
    setup: (s, k) => ({ rent: k.stake(1500) }),
    text: (s, k, d) => `A houseboat on the Prinsengracht with a hand-painted sign: MUSEUM OF SMELLS. The owner, a retired customs dog handler, rents the hold to people who need to be forgotten for a week. ${k.money(d.rent)}.`,
    choices: (s, k, d) => [
      { label: `Lie low on the boat (${k.money(d.rent)})`, hint: '-18 heat · +15 HP', tone: 'safe', disabled: s.cash < d.rent, run: (s, k) => { k.lose(d.rent); k.heat(-18); k.heal(15); return good('A week of herring, rain on the deck, and a very old German shepherd who sniffs you once and decides not to mention it. -18 heat, +15 HP.'); } },
      { label: 'Ask what the dog can still do', hint: 'A tip on where the money is', tone: 'neutral', run: (s, k) => { const t = k.tip(); return t ? good(`The handler still hears things from the port. ${t}`) : meh('The dog is asleep. The handler has nothing this week.'); } },
    ],
    safe: 1,
  },
  {
    id: 'patron_birthday',
    kind: 'plug', icon: '🎂', title: "The Patrón's Birthday", scene: 'bar',
    cooldown: 25,
    when: (s) => s.location.id === 'medellin' || s.location.id === 'bogota',
    setup: (s, k) => ({ horse: k.stake(9000), bottle: k.stake(700), deal: k.stake(14000) }),
    text: () => `You are invited to a birthday at a hacienda in the hills. There is a hippo in the pond. Everyone has brought a gift, and the gifts are being ranked, out loud, by the host.`,
    choices: (s, k, d) => [
      { label: `Give him a racehorse (${k.money(d.horse)})`, hint: 'He remembers generous people', tone: 'bold', disabled: s.cash < d.horse, run: (s, k) => { k.lose(d.horse); k.gain(d.deal); k.heat(-5); return good(`He names the horse after you. By the end of the night he has thrown you a contract worth ${k.money(d.deal)} and told a colonel to leave you alone. -5 heat.`); } },
      { label: `Bring a good bottle (${k.money(d.bottle)})`, tone: 'safe', run: (s, k) => { k.lose(d.bottle); return meh('It is ranked ninth of forty. Respectable. You are seated near the hippo.'); } },
      { label: 'Come empty-handed', hint: '50% he finds it funny', tone: 'risky', run: (s, k) => {
        if (k.chance(0.5)) { k.gain(d.bottle * 3); return good(`"Finally, an honest man!" He stuffs ${k.money(d.bottle * 3)} in your shirt pocket for the nerve.`); }
        k.hurt(12, 'Offended the wrong man at a birthday party.'); return bad('You are escorted to the gate by the elbows and thrown, with some care, into a hedge. -12 HP.');
      } },
    ],
    safe: 1,
  },
];

/** Art direction: which illustration each older scene gets (newer ones carry their own `scene`) */
const SCENES: Record<string, string> = {
  too_good: 'alley', mystery_package: 'home', abandoned_car: 'car', street_race: 'car', back_room_poker: 'bar', junkie_fence: 'alley',
  mugging: 'alley', frat_order: 'corner', rapper_retainer: 'bar', stepped_on: 'lab', informant: 'phone', dirty_cop: 'cops',
  rival_truce: 'corner', night_robbery: 'home', undercover_buyer: 'corner', snitch_offer: 'diner', judge_bribe: 'office',
  witness_protection: 'office', back_alley_doc: 'hospital', gun_runner: 'car', stray_dog: 'alley',
  rival_payback: 'alley', crew_snitch: 'office', journalist_story: 'office', favor_payout: 'car',
  crew_skim: 'corner', crew_arrested: 'phone', crew_raise: 'bar',
  plug_exclusive: 'bar', plug_favor: 'docks', plug_message: 'car', territory_tax: 'cops',
  detective_tail: 'car', journalist: 'diner', wiretap: 'phone',
  councilman: 'office', art_launder: 'office', crypto_bro: 'bar', yacht_party: 'yacht', hit_contract: 'rooftop', pmc_offer: 'hangar',
  documentary: 'office', island: 'island',
  block_remembers: 'corner', what_goes_around: 'car', fake_cop: 'corner', plug_wedding: 'bar', podcast: 'phone', old_friend: 'truck',
  church_roof: 'corner', old_friend_back: 'truck',
};

export const STORYLETS: readonly Storylet[] = [...STREET, ...REPUTATION, ...FOLLOW_UPS, ...MORE_FOLLOW_UPS, ...CREW, ...PLUGS, ...HEAT, ...WEALTH, ...CITIES, ...ARC_STORYLETS]
  .map(st => (st.scene || !SCENES[st.id] ? st : { ...st, scene: SCENES[st.id] }));

export function getStorylet(id: string): Storylet | undefined {
  return STORYLETS.find(s => s.id === id);
}

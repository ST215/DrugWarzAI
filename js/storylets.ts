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

import type { GameState, GameEvent, FeedKind, FeedTone, StoryTone, Location, NpcDealer, TeammateInstance, EncounterType, Weapon } from './types.ts';

export interface Foe {
  name: string;
  emoji: string;
  hp: number;
  damage: number;
  accuracy: number;
  flee?: number;
  /** Share of cash a bribe costs (0 = can't be bribed) */
  bribe?: number;
  loot?: [number, number];
  description?: string;
  /** Scale toughness with your wealth tier (default true) */
  scale?: boolean;
}

export interface StoryKit {
  nw: number;
  city: Location;
  security: number;
  money: (n: number) => string;
  rand: (min: number, max: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(arr: readonly T[]) => T;
  stake: (base: number) => number;
  cashPct: (p: number, min?: number) => number;
  gain: (n: number) => void;
  pay: (n: number) => boolean;
  lose: (n: number) => number;
  bank: (n: number) => void;
  heat: (n: number) => void;
  hurt: (n: number, cause: string) => void;
  heal: (n: number) => void;
  give: (drugId: string, qty: number, purity?: number) => number;
  take: (pct: number) => number;
  sell: (drugId: string, qty: number, mult: number) => number;
  held: () => string[];
  drugName: (id: string) => string;
  price: (id: string) => number;
  allies: () => NpcDealer[];
  enemies: () => NpcDealer[];
  trust: (dealerId: string, n: number) => void;
  setDealer: (dealerId: string, status: 'neutral' | 'allied' | 'hostile') => void;
  crew: () => TeammateInstance[];
  dropCrew: (id: string, status: 'busted' | 'fled') => void;
  fight: (foe: Foe, opener: string) => void;
  encounter: (id: string) => EncounterType | undefined;
  fightEncounter: (enc: EncounterType, opener: string) => void;
  later: (id: string, inDays: number, data?: Record<string, any>) => void;
  flag: (key: string, value?: any) => any;
  territories: () => string[];
  loseTurf: (locationId: string) => string;
  cityName: (locationId: string) => string;
  tip: () => string | null;
  setSecurity: (level: number) => void;
  nextWeapon: () => Weapon | null;
  giveWeapon: (w: Weapon) => void;
  /** Events this choice spawned (fights, follow-ups shown right away) */
  spawned: GameEvent[];
}

export type StoryResult = string | { text: string; tone?: FeedTone };

export interface StoryChoice {
  label: string;
  hint?: string;
  tone?: StoryTone;
  disabled?: boolean;
  run: (s: GameState, k: StoryKit) => StoryResult;
}

type Data = Record<string, any>;

export interface Storylet {
  id: string;
  kind: FeedKind;
  icon: string;
  title: string | ((s: GameState, k: StoryKit, d: Data) => string);
  weight?: number | ((s: GameState, k: StoryKit) => number);
  /** Days before it can fire again (default 8) */
  cooldown?: number;
  once?: boolean;
  /** Only fires when an earlier choice scheduled it */
  followUp?: boolean;
  when?: (s: GameState, k: StoryKit) => boolean;
  /** Numbers dealt when it fires; return null to skip */
  setup?: (s: GameState, k: StoryKit) => Data | null;
  text: (s: GameState, k: StoryKit, d: Data) => string;
  choices: (s: GameState, k: StoryKit, d: Data) => StoryChoice[];
  /** Index of the cautious choice used when the player skips */
  safe?: number;
}

// ---- small helpers ----
const good = (text: string): StoryResult => ({ text, tone: 'good' });
const bad = (text: string): StoryResult => ({ text, tone: 'bad' });
const meh = (text: string): StoryResult => ({ text, tone: 'info' });
const heldQty = (s: GameState) => Object.values(s.inventory).reduce((a, b) => a + b, 0);
const activeCrew = (s: GameState) => s.teammates.filter(t => t.status === 'idle' || t.status === 'working');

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
        k.heat(6); k.flag('bad_karma', (k.flag('bad_karma') || 0) + 1);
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
        k.flag('street_rep', (k.flag('street_rep') || 0) + 1);
        k.heat(-3);
        k.fight({ name: 'Purse Snatcher', emoji: '🔪', hp: 25, damage: 6, accuracy: 0.4, flee: 0.9, loot: [100, 800], scale: false }, 'The kid turns around with a knife.');
        return meh('You grab his collar. He swings around with a blade.');
      } },
      { label: 'Throw him some cash to leave', hint: 'Small cost', tone: 'safe', run: (s, k) => { const c = Math.min(s.cash, k.stake(300)); k.lose(c); k.flag('street_rep', (k.flag('street_rep') || 0) + 1); return good(`"Get lost." He takes the ${k.money(c)} and runs. She calls you an angel.`); } },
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
    id: 'agency',
    kind: 'heat', icon: '🛰️', title: 'The Agency',
    once: true,
    when: (s, k) => k.nw >= 100_000_000 && s.heat >= 40,
    text: () => 'A man with no name and a very good suit says his "agency" could use someone with your logistics. In return, the domestic investigations stop.',
    choices: () => [
      { label: 'Shake his hand', hint: 'Heat to zero · they’ll call in a favor', tone: 'bold', run: (s, k) => { s.heat = 0; k.flag('agency', true); return meh('Every case against you goes quiet overnight. You now owe some very serious people.'); } },
      { label: 'Decline', hint: '+10 heat', tone: 'safe', run: (s, k) => { k.heat(10); return meh('"Pity." The next morning your accounts are audited. +10 heat.'); } },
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

export const STORYLETS: readonly Storylet[] = [...STREET, ...FOLLOW_UPS, ...CREW, ...PLUGS, ...HEAT, ...WEALTH];

export function getStorylet(id: string): Storylet | undefined {
  return STORYLETS.find(s => s.id === id);
}

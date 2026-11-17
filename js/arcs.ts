// ============================================
// DRUG WARZ - Storylines (arcs)
// ============================================
// A storyline is a run of chapters about one person. Each chapter is an
// ordinary storylet tagged with `arc` and `chapter`; the director only offers
// chapter N once you've played N-1, a few days apart. Every choice closes its
// chapter with k.chapter(…) or ends the story with k.ending(…). Endings can
// leave something behind for the rest of the run (see ARC_PERKS in game.ts).
//
// Where one chapter has several versions (it depends on what you did earlier),
// they share a chapter number and differ in `when`.

import type { GameState, DirectorState } from './types.ts';
import type { Storylet } from './story-kit.ts';
import { good, bad, meh, heldQty } from './story-kit.ts';

export interface ArcEnding {
  title: string;
  /** What became of them, shown when the run ends */
  epilogue: string;
  /** Lasting effect on the rest of the run, in plain words */
  perk?: string;
  tone: 'good' | 'bad' | 'mixed';
}

export interface Arc {
  id: string;
  title: string;
  /** The person it's about */
  who: string;
  role: string;
  icon: string;
  color: string;
  chapters: number;
  /** Shown in the Story tab before it starts */
  tease: string;
  endings: Record<string, ArcEnding>;
}

export const ARCS: readonly Arc[] = [
  {
    id: 'paulie', title: "Vinnie's Nephew", who: 'Paulie', role: 'Work experience', icon: '🍦', color: '#ffd60a', chapters: 4,
    tease: 'Square things with Vinnie and he may ask for something worse than money.',
    endings: {
      family: { title: 'Family', tone: 'good', perk: 'Vinnie lends at half his usual rate. Paulie is on your crew for good.', epilogue: 'Paulie runs three ice-cream trucks now. Two of them are legitimate. Vinnie tears up at the mention of your name.' },
      reference: { title: 'Glowing Reference', tone: 'good', epilogue: 'Paulie manages a storage facility. It has four hundred units. He knows what is in every one.' },
      returned: { title: 'Returned', tone: 'mixed', epilogue: 'Paulie went back to Vinnie. Last anyone heard, he was lost in a parking garage.' },
      declined: { title: 'Dodged', tone: 'mixed', epilogue: "You never did meet Vinnie's nephew. By all accounts you got off easy." },
    },
  },
  {
    id: 'kid', title: 'The Kid', who: 'Deuce', role: 'Lookout, age 14', icon: '🚲', color: '#4a9eff', chapters: 5,
    tease: 'Somebody on the block is watching you work. He is about four feet tall.',
    endings: {
      lieutenant: { title: 'Lieutenant', tone: 'good', perk: 'Deuce is on your crew and will never run off with your money.', epilogue: 'Deuce ran your blocks until he was old enough to run his own. He never once came up short.' },
      ghost: { title: 'Savannah', tone: 'mixed', epilogue: "Deuce works a shrimp boat out of Savannah under his aunt's name. A postcard comes every Christmas. No return address." },
      scholar: { title: 'Scholar', tone: 'good', perk: 'The block looks out for you: heat cools 1 faster every night.', epilogue: 'Deuce graduated second in his class. His speech thanked "a guy who told me to go home."' },
      rival: { title: 'Rival', tone: 'mixed', epilogue: "Deuce owns six corners now. You taught him everything, including the part about finder's fees." },
      lost: { title: 'Lost', tone: 'bad', epilogue: 'Deuce did four years and never said your name. Miss Lorraine crosses the street when she sees you.' },
    },
  },
  {
    id: 'okafor', title: 'The Detective', who: 'Det. Ines Okafor', role: 'Narcotics, 19 years', icon: '🔎', color: '#ff9f0a', chapters: 5,
    tease: 'Draw enough heat and somebody patient starts taking notes.',
    endings: {
      ally: { title: 'Even', tone: 'good', perk: 'Okafor loses your paperwork: heat cools 2 faster every night.', epilogue: 'Okafor made lieutenant. Your file was never found. Neither of you ever said thank you.' },
      stalemate: { title: "Somebody Else's Problem", tone: 'mixed', epilogue: 'Okafor retired to a house with a porch. Your case is in a box, in a basement, under other boxes.' },
      busted: { title: 'Busted', tone: 'bad', epilogue: 'Your arrest is taught at the academy. Okafor kept your mugshot on her desk until the day she retired.' },
      fugitive: { title: 'Fugitive', tone: 'bad', epilogue: "There is a warrant with your name on it in Okafor's desk drawer. She checks it every Monday." },
    },
  },
  {
    id: 'nia', title: 'Sunday Dinner', who: 'Nia', role: 'Your sister, ER nurse', icon: '🍲', color: '#ff6b9d', chapters: 4,
    tease: 'Your sister still cooks on Sundays. She has started asking questions.',
    endings: {
      family: { title: 'A Plate On Sundays', tone: 'good', perk: 'Nia patches you up: you heal 8 HP a night instead of 3.', epilogue: "Nia's clinic is still open. There is a back-door key on your ring, and a plate for you on Sundays." },
      front: { title: 'The Front', tone: 'mixed', perk: 'The clinic washes your money: bank deposits cost 10% instead of 20%.', epilogue: "The clinic's books are spotless. Nia runs it like a saint and has not said your name in years." },
      estranged: { title: 'Empty Chair', tone: 'bad', epilogue: 'Your mother still asks about you. Nia changes the subject.' },
    },
  },
  {
    id: 'vale', title: 'The Chemist', who: 'Dr. Imani Vale', role: 'Pharmacologist, formerly legal', icon: '⚗️', color: '#bf5af2', chapters: 4,
    tease: 'Someone with a doctorate has opinions about your product.',
    endings: {
      partner: { title: 'Fifty-Fifty', tone: 'good', perk: 'Vale reworks your stash every night: purity climbs toward 96%.', epilogue: "Aurora is still the purest thing on the street. Vale's name is on a patent again, under a holding company that is half yours." },
      staff: { title: 'Staff', tone: 'mixed', perk: 'Vale keeps your product honest: purity climbs toward 80%.', epilogue: 'Vale opened her own lab the day her contract ran out. She still takes your calls. She bills for them.' },
      sold: { title: 'Sold', tone: 'bad', epilogue: "Vale runs a lab in the mountains with a view and no decent coffee. Aurora is somebody else's brand now." },
      gone: { title: 'Forwarding Address', tone: 'mixed', epilogue: 'Somewhere, a very good chemist is making somebody else rich.' },
    },
  },
  {
    id: 'silk', title: 'Silk', who: 'Cassius "Silk" Moreau', role: 'The competition', icon: '🎩', color: '#3ddc84', chapters: 4,
    tease: 'Make real money and you will meet the other person making it.',
    endings: {
      partner: { title: 'Partners', tone: 'good', perk: "Silk's ports pay you a cut every night.", epilogue: 'You and Silk have dinner once a year. He still picks up the check. You still count the silverware.' },
      kingslayer: { title: 'Kingslayer', tone: 'good', epilogue: "Silk's penthouse is yours now. You kept the brick." },
      truce: { title: 'Truce', tone: 'mixed', epilogue: 'Silk runs a very tasteful hotel in Lisbon. A fruit basket arrives every year. You have never eaten the fruit.' },
      informant: { title: 'Informant', tone: 'mixed', epilogue: 'Silk is doing fifteen years somewhere with a tennis court. He writes you letters. They are extremely polite.' },
    },
  },
  {
    id: 'agency', title: 'The Agency', who: 'The man in the very good suit', role: 'No name given', icon: '🛰️', color: '#8fa3b8', chapters: 4,
    tease: 'Get rich and hot enough and the people who come are not police.',
    endings: {
      asset: { title: 'Asset', tone: 'good', perk: 'Government strikes land far less often.', epilogue: 'Officially you are an agricultural consultant from Winnipeg. Unofficially, three governments owe you a favor.' },
      free: { title: 'Square', tone: 'good', epilogue: 'You handed the folder back. In a building with no sign on it, a file with your name is stamped CLOSED.' },
      burned: { title: 'Disavowed', tone: 'mixed', epilogue: "The Agency's file on you is stamped DISAVOWED. You framed a copy." },
      declined: { title: 'Declined', tone: 'mixed', epilogue: 'A man in a very good suit once offered you the world. You still wonder what it would have cost.' },
    },
  },
];

export function getArc(id: string): Arc | undefined {
  return ARCS.find(a => a.id === id);
}

/** Which ending a storyline reached, if it has finished */
export function arcEnding(director: DirectorState | undefined, id: string): string | undefined {
  const p = director?.arcs?.[id];
  return p?.status === 'done' ? p.ending : undefined;
}

/** "Where they ended up" lines for the end of a run: finished stories first, then ones left hanging */
export function storyRecap(director: DirectorState | undefined): { arc: Arc; ending?: ArcEnding; text: string }[] {
  const out: { arc: Arc; ending?: ArcEnding; text: string }[] = [];
  for (const arc of ARCS) {
    const p = director?.arcs?.[arc.id];
    if (!p || p.chapter === 0) continue;
    const ending = p.status === 'done' && p.ending ? arc.endings[p.ending] : undefined;
    out.push({ arc, ending, text: ending ? ending.epilogue : `You never found out how things ended with ${arc.who}.` });
  }
  return out.sort((a, b) => Number(!!b.ending) - Number(!!a.ending));
}

const broke = (s: GameState, n: number) => s.cash < n;

// ============================================
// VINNIE'S NEPHEW — early, cheap, mostly funny
// ============================================
const PAULIE: Storylet[] = [
  {
    id: 'paulie_1', arc: 'paulie', chapter: 1, kind: 'lender', icon: '🦈', scene: 'bar', title: 'A Favor For Vinnie',
    when: (s) => s.day >= 4 && s.debt <= 0 && !s.lenderHostility?.vinnie,
    setup: (s, k) => ({ fee: k.stake(1500) }),
    text: () => `Vinnie the Shark wants a word, and for once it isn't about money. His sister's boy, Paulie, needs "work experience." Paulie is twenty-six, wears a tracksuit to funerals, and once got lost in a parking garage for a day and a half. "Just keep him alive," Vinnie says. "It's for my sister."`,
    choices: (s, k, d) => [
      { label: 'Take Paulie on', tone: 'safe', run: (s, k) => { k.chapter("Took on Vinnie's nephew.", 'Paulie starts Monday. He thinks.'); return meh('Paulie shakes your hand with both of his and calls you "boss" eleven times before he reaches the door.'); } },
      { label: `Take him — for a babysitting fee (+${k.money(d.fee)})`, tone: 'neutral', run: (s, k) => { k.gain(d.fee); k.chapter("Took on Vinnie's nephew, for a fee.", 'Paulie starts Monday. He thinks.'); return good(`Vinnie peels off ${k.money(d.fee)} without blinking. That is when you understand how bad it's going to be.`); } },
      { label: 'Absolutely not', tone: 'risky', run: (s, k) => { k.ending('declined', "Turned down Vinnie's favor."); return meh('"No hard feelings," Vinnie says. There are some hard feelings.'); } },
    ],
    safe: 0,
  },
  {
    id: 'paulie_2', arc: 'paulie', chapter: 2, gap: 2, kind: 'crew', icon: '🧳', scene: 'alley', title: 'Paulie Helps',
    setup: (s, k) => ({ find: k.stake(2500), loss: k.stake(1500), bribe: k.stake(600), coins: k.stake(900) }),
    text: () => `Paulie "helped." He moved your emergency duffel somewhere safer, and now he can't remember which storage unit. He has narrowed it down to one facility. It has four hundred units. He's very sorry, boss.`,
    choices: (s, k, d) => [
      { label: 'Search all night with him', hint: '70% you find it — and maybe more', tone: 'risky', run: (s, k) => {
        k.chapter("Spent a night in a storage facility with Paulie.", 'Paulie has an idea.');
        if (k.chance(0.7)) { k.gain(d.find); return good(`Unit 217, at 5 AM. Your duffel — and beside it somebody else's, with ${k.money(d.find)} inside. Paulie cries a little.`); }
        const lost = k.lose(d.loss); return bad(`Four hundred units. You open ninety. The duffel is gone, and ${k.money(lost)} with it. Paulie buys you breakfast with your own money.`);
      } },
      { label: `Bribe the night manager (${k.money(d.bribe)})`, tone: 'safe', disabled: broke(s, d.bribe), run: (s, k) => { k.lose(d.bribe); k.chapter('Paid a night manager to find what Paulie lost.', 'Paulie has an idea.'); return meh('The manager checks the log. Unit 12. It was the first one. Paulie says he had a feeling.'); } },
      { label: 'Make Paulie cover it', tone: 'neutral', run: (s, k) => { k.gain(d.coins); k.chapter('Made Paulie pay for his mistake.', 'Paulie has an idea.'); return meh(`He pays you ${k.money(d.coins)} out of his commemorative coin collection. One coin at a time. He tells you about each coin.`); } },
    ],
    safe: 1,
  },
  {
    id: 'paulie_3', arc: 'paulie', chapter: 3, gap: 3, kind: 'crew', icon: '🍦', scene: 'truck', title: 'Laminated',
    setup: (s, k) => ({ win: k.stake(6000), sale: k.stake(1200) }),
    text: () => `Paulie has a business plan. It is laminated. He wants to sell out of an ice-cream truck, "because nobody suspects ice cream." He has already bought the truck. It plays "Pop Goes the Weasel" and it will not stop.`,
    choices: (s, k, d) => [
      { label: 'Fine. Run the truck.', hint: '55% goldmine · 45% the jingle draws cops', tone: 'risky', run: (s, k) => {
        k.chapter("Let Paulie run the ice-cream truck.", 'Paulie is trying very hard.');
        if (k.chance(0.55)) { k.gain(d.win); return good(`It turns out the customers are the parents. Paulie clears ${k.money(d.win)} in a weekend and sells out of rocket pops too.`); }
        k.heat(12); return bad('A patrol car follows the jingle for six blocks. Paulie offers the officers a free cone. They take the cones. +12 heat.');
      } },
      { label: `Sell the truck (+${k.money(d.sale)})`, tone: 'safe', run: (s, k) => { k.gain(d.sale); k.chapter("Sold Paulie's ice-cream truck.", 'Paulie is trying very hard.'); return meh('A church youth group buys it. Paulie waves goodbye to it. Actually waves.'); } },
      { label: 'Send him back to Vinnie', tone: 'neutral', run: (s, k) => { k.ending('returned', 'Sent Paulie back to Vinnie.'); return meh('Vinnie takes him back without a word and looks at you the way people look at a returned sweater.'); } },
    ],
    safe: 1,
  },
  {
    id: 'paulie_4', arc: 'paulie', chapter: 4, gap: 3, kind: 'lender', icon: '🥮', scene: 'corner', title: 'Made',
    setup: (s, k) => ({ gift: k.stake(5000) }),
    text: () => `Two guys try to stick you up outside Vinnie's laundromat. Paulie — Paulie — trips on the curb, takes both of them down with him, and comes up holding their gun by the wrong end. Vinnie arrives in person with a box of cannoli. "You kept him alive. And employed. Nobody's ever done both."`,
    choices: (s, k, d) => [
      { label: 'Keep Paulie on', hint: 'Vinnie treats you like family', tone: 'safe', run: (s, k) => { k.addCrew('Paulie', 'runner'); k.ending('family', 'Kept Paulie. Vinnie calls you family.'); return good('Vinnie kisses you on both cheeks, which is somehow more frightening than being threatened by him. Paulie gets a new tracksuit for the occasion.'); } },
      { label: `Hand him back with a reference (+${k.money(d.gift)})`, tone: 'neutral', run: (s, k) => { k.gain(d.gift); k.ending('reference', 'Wrote Paulie a reference.'); return good(`You write "punctual" and "enthusiastic," which are both true. Vinnie presses ${k.money(d.gift)} into your hand and says you're a saint.`); } },
    ],
    safe: 0,
  },
];

// ============================================
// THE KID — what you do with a fourteen-year-old who is good at this
// ============================================
const KID: Storylet[] = [
  {
    id: 'kid_1', arc: 'kid', chapter: 1, kind: 'street', icon: '🚲', scene: 'corner', title: 'Corner Kid',
    when: (s) => s.day >= 3,
    setup: (s, k) => ({ tip: k.stake(300) }),
    text: (s, k) => `A kid on a BMX circles you twice, then skids to a stop. Fourteen, maybe. "Unmarked Charger, two blocks east. Been sitting there an hour." He holds out a palm. "You're welcome." Around ${k.city.name} they call him Deuce.`,
    choices: (s, k, d) => [
      { label: `Pay him — and keep him on lookout (${k.money(d.tip)})`, hint: '-6 heat · he works for you now', tone: 'neutral', run: (s, k) => {
        k.lose(d.tip); k.heat(-6); k.flag('kid_in', true); k.bump('kid_bond');
        k.chapter('Put Deuce on lookout.', 'Deuce is watching your block.');
        return good('You go around the long way. The Charger sits there all night watching nothing. Deuce pockets the cash without counting it. -6 heat.');
      } },
      { label: `Pay him and send him home (${k.money(d.tip)})`, hint: '-6 heat', tone: 'safe', run: (s, k) => {
        k.lose(d.tip); k.heat(-6); k.bump('kid_bond');
        k.chapter('Paid Deuce and sent him home.', 'Deuce knows where to find you.');
        return good(`"Home," he says, like it's a word in another language. He takes the money. He does not go home. -6 heat.`);
      } },
      { label: 'Wave him off', hint: '50% the Charger is real', tone: 'risky', run: (s, k) => {
        k.chapter('Waved Deuce off.', 'That kid on the bike is still around.');
        if (k.chance(0.5)) { k.heat(8); return bad('The Charger was real. Two detectives photograph you for an hour. +8 heat. The kid watches from across the street, eating a honey bun.'); }
        return meh("Nothing happens. The kid shrugs and rides off slowly, so you know he isn't scared of you.");
      } },
    ],
    safe: 1,
  },
  {
    id: 'kid_2', arc: 'kid', chapter: 2, gap: 3, kind: 'street', icon: '💵', scene: 'corner', title: 'Fast Learner',
    setup: (s, k) => ({ cut: k.stake(2200) }),
    text: (s, k, d) => `Deuce is waiting on your stoop with a rubber-banded roll. "Found a package behind the laundromat. Sold it. That's your half." It's ${k.money(d.cut)}. He's proud. He is also supposed to be in third period — and his grandmother, Miss Lorraine, is coming up the block like weather.`,
    choices: (s, k, d) => [
      { label: `Take your half. He's hired. (+${k.money(d.cut)})`, tone: 'neutral', run: (s, k) => {
        k.gain(d.cut); k.flag('kid_in', true); k.bump('kid_bond');
        k.chapter('Took Deuce on for real.', 'Deuce is working your corner.');
        return meh('Miss Lorraine looks at the money, then at you, for a long time. "He was a good boy," she says. Past tense.');
      } },
      { label: 'Hand the whole roll to Miss Lorraine', hint: 'The block notices', tone: 'safe', run: (s, k) => {
        k.bump('kid_bond', 2); k.bump('street_rep');
        k.chapter("Gave Deuce's money to his grandmother.", 'Miss Lorraine has stopped glaring at you.');
        return good(`"For his school clothes," you say. She doesn't thank you. She does stop looking at you like something on her shoe. Deuce is furious for about a day.`);
      } },
      { label: `Take all of it. Finder's fee. (+${k.money(d.cut * 2)})`, tone: 'bold', run: (s, k) => {
        k.gain(d.cut * 2); k.flag('kid_in', true); k.bump('kid_bond', -1); k.bump('bad_karma');
        k.chapter("Took Deuce's half too.", 'Deuce is working your corner. He counts everything now.');
        return meh(`He watches you pocket both halves. "That's how it is?" That's how it is.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'kid_3', arc: 'kid', chapter: 3, gap: 4, kind: 'combat', icon: '🩹', scene: 'alley', title: 'First Blood',
    setup: (s, k) => ({ cab: k.stake(400) }),
    text: () => `Deuce doesn't show for two days. You find him behind the bodega with a split lip and one sneaker. "Tre's boys. Said this corner pays a tax now." He wipes his mouth and looks at your waistband. "Lemme hold something."`,
    choices: (s, k, d) => [
      { label: 'Go see Tre yourself', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.bump('kid_bond');
        k.chapter('Went after Tre for what he did to Deuce.', 'Deuce owes you one.');
        k.fight({ name: "Tre's Boys", emoji: '🧢', hp: 50, damage: 11, accuracy: 0.5, flee: 0.6, loot: [300, 2500] }, 'Tre is on a stoop three blocks over with four friends and a pit bull.');
        return meh('"Stay here." It takes you ten minutes to find Tre.');
      } },
      { label: 'Give him a piece', hint: '+4 heat', tone: 'risky', run: (s, k) => {
        k.flag('kid_armed', true); k.flag('kid_in', true); k.heat(4);
        k.chapter("Put a gun in Deuce's hand.", 'Deuce is carrying now.');
        return meh("He holds it like it's hot. Then, after a minute, like it isn't. That's the part that stays with you. +4 heat.");
      } },
      { label: `Send him to his aunt's for the summer (${k.money(d.cab)})`, tone: 'safe', run: (s, k) => {
        k.lose(d.cab); k.flag('kid_in', false); k.bump('kid_bond');
        k.chapter('Got Deuce off the corner for the summer.', 'Deuce is off the street — for now.');
        return good(`A bus ticket to Macon and ${k.money(d.cab)} for his aunt, who did not ask for a teenager. He calls you a name through the bus window. He's safe, and he hates you a little.`);
      } },
    ],
    safe: 2,
  },
  {
    id: 'kid_4', arc: 'kid', chapter: 4, gap: 4, kind: 'crew', icon: '🤝', scene: 'corner', title: 'The Offer',
    setup: (s, k) => ({ partner: k.stake(3500), school: k.stake(5000) }),
    text: () => `Deuce tells you himself, which counts for something: Tre's cousin offered him his own block. "Double what you pay. But they ain't you." Miss Lorraine has an offer too — a boarding school upstate will take him on scholarship if somebody covers the rest. He's waiting to hear what you say.`,
    choices: (s, k, d) => [
      { label: `Make him your partner on the block (${k.money(d.partner)})`, tone: 'neutral', disabled: broke(s, d.partner), run: (s, k) => {
        k.lose(d.partner); k.flag('kid_path', 'street');
        k.chapter('Made Deuce a partner.', 'Deuce runs the block with you.');
        return good(`"Partner," he says, trying the word out. He's fifteen and he has a title. God help you both.`);
      } },
      { label: `Cover the school (${k.money(d.school)})`, hint: 'The block notices', tone: 'safe', disabled: broke(s, d.school), run: (s, k) => {
        k.lose(d.school); k.flag('kid_path', 'school'); k.bump('kid_bond', 2); k.bump('street_rep');
        k.chapter("Paid for Deuce's school.", 'Deuce is upstate. Miss Lorraine has your number.');
        return good(`Miss Lorraine counts it twice and puts it in her purse. "He'll write you." He doesn't want to go. He goes.`);
      } },
      { label: "It's a free market. Let him choose.", hint: 'Depends how you treated him', tone: 'risky', run: (s, k) => {
        const stays = (k.flag('kid_bond') || 0) >= 3;
        k.flag('kid_path', stays ? 'street' : 'gone');
        k.chapter(stays ? 'Let Deuce choose. He chose you.' : "Let Deuce choose. He took the other offer.", stays ? 'Deuce runs the block with you.' : "Deuce works for Tre's cousin now.");
        return stays
          ? good(`He thinks about it for a full day. Then he's back on your corner like nothing happened. "They ain't you," he says again.`)
          : bad("He takes the other offer. Double is double. You taught him that.");
      } },
    ],
    safe: 2,
  },
  {
    id: 'kid_5_gun', arc: 'kid', chapter: 5, gap: 5, kind: 'heat', icon: '🚨', scene: 'cops', title: 'Shots On The Block',
    when: (s, k) => k.flag('kid_path') === 'street' && !!k.flag('kid_armed'),
    setup: (s, k) => ({ bus: k.stake(3000) }),
    text: (s, k) => `Sirens. Deuce comes through your back door breathing like he ran the whole way, the gun you gave him still warm. Tre is on the pavement on 9th Street, and every cop in ${k.city.name} wants to know who taught a fifteen-year-old to shoot.`,
    choices: (s, k, d) => [
      { label: 'Say it was yours. Take the weight.', hint: '+30 heat · he never forgets it', tone: 'bold', run: (s, k) => {
        k.heat(30); k.addCrew('Deuce', 'dealer'); k.ending('lieutenant', 'Took the weight for Deuce.');
        return meh('You walk out with your hands up and the gun in your belt. Two nights in a cell, one very expensive lawyer, and a kid who would now walk through a wall for you. +30 heat.');
      } },
      { label: `Put him on a bus south (${k.money(d.bus)})`, hint: '+10 heat', tone: 'safe', run: (s, k) => {
        k.lose(d.bus); k.heat(10); k.ending('ghost', 'Sent Deuce south.');
        return meh('An aunt in Savannah, a ticket bought with cash, a hoodie pulled low. He looks back once from the bus steps. +10 heat.');
      } },
      { label: "He's on his own", tone: 'risky', run: (s, k) => {
        k.bump('bad_karma', 2); k.ending('lost', "Didn't open the door for Deuce.");
        return bad("You don't open the door. They pick him up an hour later. He doesn't say your name — not that night, and not at the trial.");
      } },
    ],
    safe: 1,
  },
  {
    id: 'kid_5_bodega', arc: 'kid', chapter: 5, gap: 5, kind: 'combat', icon: '🏪', scene: 'corner', title: 'Closing Time',
    when: (s, k) => k.flag('kid_path') === 'street' && !k.flag('kid_armed'),
    setup: (s, k) => ({ ransom: k.stake(4500) }),
    text: () => `Tre's boys catch Deuce alone at closing time. By the time you hear, they have him in the back of the bodega, and they're asking for you by name.`,
    choices: (s, k, d) => [
      { label: 'Go in the front door', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.addCrew('Deuce', 'dealer'); k.ending('lieutenant', 'Walked into the bodega for Deuce.');
        k.fight({ name: "Tre's Crew", emoji: '🧢', hp: 80, damage: 16, accuracy: 0.55, flee: 0.4, loot: [1500, 7000] }, 'The bell over the door rings. Six heads turn.');
        return meh("You don't bother with the back.");
      } },
      { label: `Buy him back (${k.money(d.ransom)})`, tone: 'safe', disabled: broke(s, d.ransom), run: (s, k) => {
        k.lose(d.ransom); k.addCrew('Deuce', 'dealer'); k.ending('lieutenant', 'Bought Deuce back.');
        return good(`${k.money(d.ransom)} in a paper bag on the counter. Tre counts it. Deuce walks out under his own power and doesn't say a word for six blocks. Then: "I'll pay you back." He does.`);
      } },
      { label: "Send word you don't know him", tone: 'risky', run: (s, k) => {
        k.bump('bad_karma', 2); k.ending('lost', 'Left Deuce in the bodega.');
        return bad('The message goes back. So does a sneaker, the next morning, on your doorstep.');
      } },
    ],
    safe: 1,
  },
  {
    id: 'kid_5_school', arc: 'kid', chapter: 5, gap: 6, kind: 'street', icon: '✉️', scene: 'kitchen', title: 'A Letter',
    when: (s, k) => k.flag('kid_path') === 'school',
    setup: (s, k) => ({ tuition: k.stake(5000) }),
    text: () => `An envelope with a school crest. A report card — five A's and a C in gym — and a photo of Deuce in a blazer, looking deeply embarrassed. On the back, in Miss Lorraine's handwriting: "He asks about you. I told him you moved."`,
    choices: (s, k, d) => [
      { label: `Send next year's tuition, no name (${k.money(d.tuition)})`, tone: 'neutral', disabled: broke(s, d.tuition), run: (s, k) => {
        k.lose(d.tuition); k.bump('street_rep', 2); k.ending('scholar', "Paid Deuce's tuition, no name on it.");
        return good("A money order, no return address. A month later the kids on the block start nodding at you. Miss Lorraine has told exactly one person, which means everybody knows.");
      } },
      { label: 'Keep the photo', tone: 'safe', run: (s, k) => {
        k.ending('scholar', "Kept Deuce's school photo.");
        return good("You put it in your wallet behind the fake ID. Best money you ever spent on something you can't sell.");
      } },
    ],
    safe: 1,
  },
  {
    id: 'kid_5_gone', arc: 'kid', chapter: 5, gap: 5, kind: 'combat', icon: '👑', scene: 'alley', title: 'Trained Him Yourself',
    when: (s, k) => k.flag('kid_path') === 'gone',
    text: () => `Somebody hits your stash spot at 4 AM — fast, quiet, exactly the way you would have done it. On the wall, in marker: a 2 with a crown over it. Deuce runs corners for Tre's cousin now, and he learned from the best.`,
    choices: () => [
      { label: 'Take it back', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.ending('rival', 'Went to war with the kid you trained.');
        k.fight({ name: "Deuce's Crew", emoji: '👑', hp: 70, damage: 15, accuracy: 0.55, flee: 0.5, loot: [1000, 6000] }, "Deuce steps out front. He doesn't look fourteen anymore.");
        return meh('You find them in a garage, counting your product.');
      } },
      { label: 'Let him have it. Call it severance.', hint: 'Lose a quarter of your stash', tone: 'safe', run: (s, k) => {
        const lost = k.take(0.25); k.ending('rival', 'Let Deuce keep what he took.');
        return meh(`${lost} units gone. You send a message: we're even. He sends one back: a honey bun, still in the wrapper.`);
      } },
    ],
    safe: 1,
  },
];

// ============================================
// THE DETECTIVE — she can't be bought, so what can she be?
// ============================================
const OKAFOR: Storylet[] = [
  {
    id: 'okafor_1', arc: 'okafor', chapter: 1, kind: 'heat', icon: '🪪', scene: 'car', title: 'A Card On Your Windshield',
    when: (s) => s.day >= 4 && s.heat >= 25,
    setup: (s, k) => ({ tail: k.stake(800) }),
    text: () => `Under your wiper: a business card. DET. INES OKAFOR — NARCOTICS. On the back, in tidy handwriting: "You're not as careful as you think. Call me before someone worse does."`,
    choices: (s, k, d) => [
      { label: 'Call the number', tone: 'safe', run: (s, k) => {
        k.bump('okafor_rep');
        k.chapter('Called Detective Okafor.', 'Okafor wants to meet.');
        return meh('She picks up on the first ring. "Good. You can read." Coffee, tomorrow, somewhere with windows.');
      } },
      { label: `Have her followed (${k.money(d.tail)})`, tone: 'neutral', disabled: broke(s, d.tail), run: (s, k) => {
        k.lose(d.tail); k.flag('okafor_intel', true);
        k.chapter('Had Okafor followed.', 'You know where Okafor lives. She knows you know.');
        return meh('Lives alone. Fifteen-year-old Corolla. Nineteen years on the job and she has never taken a dollar. That last part is the bad news.');
      } },
      { label: 'Tear it up', hint: '+5 heat', tone: 'risky', run: (s, k) => {
        k.heat(5); k.bump('okafor_rep', -1);
        k.chapter("Tore up Okafor's card.", 'Okafor is still out there.');
        return bad('You drop the pieces in the gutter. A grey Corolla at the end of the block starts its engine. +5 heat.');
      } },
    ],
    safe: 0,
  },
  {
    id: 'okafor_2', arc: 'okafor', chapter: 2, gap: 3, kind: 'heat', icon: '☕', scene: 'diner', title: 'Coffee, Black',
    setup: (s, k) => { const e = k.enemies()[0]; return { enemyId: e?.id || '', enemy: e?.name || '', bribe: k.stake(4000) }; },
    text: () => `Okafor takes the booth across from you and orders for both of you. "I don't want you. You're a symptom." She stirs nothing into her coffee. "I want whoever sits above you. Give me a name and I'll be busy for a while."`,
    choices: (s, k, d) => [
      { label: d.enemy ? `Give her ${d.enemy}` : 'Give her a crew across town', hint: d.enemy ? '-15 heat · they stop hunting you' : '-12 heat', tone: 'neutral', run: (s, k) => {
        k.bump('okafor_rep'); k.flag('okafor_snitch', true);
        if (d.enemyId) { k.setDealer(d.enemyId, 'neutral'); k.heat(-15); }
        else k.heat(-12);
        k.chapter(d.enemy ? `Gave Okafor ${d.enemy}.` : 'Gave Okafor a name.', 'Okafor is busy with someone else.');
        return good(d.enemy
          ? `You write a name and an address on a napkin. ${d.enemy}'s stash houses get hit by the end of the week. Their people are too busy with lawyers to remember they hated you. -15 heat.`
          : 'You write a name and an address on a napkin. Somebody you never liked has a very bad Thursday. -12 heat.');
      } },
      { label: `Slide an envelope across (${k.money(d.bribe)})`, hint: 'She has never taken one', tone: 'bold', run: (s, k) => {
        k.heat(10); k.bump('okafor_rep', -1);
        k.chapter('Tried to buy Okafor.', 'Okafor wrote something down.');
        return bad(`She looks at the envelope the way you'd look at a dead rat. "That's a second charge." You keep the money. You lose the room. +10 heat.`);
      } },
      { label: 'Give her nothing', hint: '+3 heat', tone: 'safe', run: (s, k) => {
        k.heat(3);
        k.chapter('Gave Okafor nothing.', 'Okafor is building a case.');
        return meh(`"Okay," she says, and pays for both coffees. Somehow that's worse. +3 heat.`);
      } },
    ],
    safe: 2,
  },
  {
    id: 'okafor_3', arc: 'okafor', chapter: 3, gap: 4, kind: 'heat', icon: '🧵', scene: 'office', title: 'The Board',
    setup: (s, k) => ({ cost: k.stake(7000) }),
    text: (s, k, d) => `Your guy in the evidence room sends a photo of Okafor's office wall. Red string, receipts, mugshots — your face dead center. Her partner, Det. Brill, has a side offer: ${k.money(d.cost)}, and the whole file has an accident.`,
    choices: (s, k, d) => [
      { label: `Pay Brill (${k.money(d.cost)})`, hint: '-25 heat', tone: 'neutral', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost); k.heat(-25); k.flag('brill', true); k.bump('okafor_rep', -1);
        k.chapter('Paid Brill to lose the file.', 'Brill has your money. Okafor has a blank wall.');
        return good('The wall is bare by morning. Okafor stands in front of it for a long time. She knows exactly who, and exactly why. -25 heat.');
      } },
      { label: 'Tell Okafor her partner is for sale', hint: "-5 heat · she won't forget it", tone: 'bold', run: (s, k) => {
        k.bump('okafor_rep', 2); k.heat(-5);
        k.chapter('Told Okafor about Brill.', 'Okafor owes you, and hates that.');
        return good(`A long silence on the line. "I know what telling me cost you," she says. It cost you nothing. You don't correct her. -5 heat.`);
      } },
      { label: 'Leave it alone', hint: '+8 heat', tone: 'safe', run: (s, k) => {
        k.heat(8);
        k.chapter('Left the board alone.', "Your face is still on Okafor's wall.");
        return meh('The string gets longer. Somebody adds a photo of your car. +8 heat.');
      } },
    ],
    safe: 2,
  },
  {
    id: 'okafor_4', arc: 'okafor', chapter: 4, gap: 4, kind: 'heat', icon: '🗂️', scene: 'home', title: 'Internal Affairs',
    setup: (s, k) => ({ lawyer: k.stake(2500) }),
    text: (s, k) => k.flag('brill')
      ? `Brill got greedy with somebody else, and Internal Affairs flipped him in an afternoon. Now he wants to "meet about a refund" — sweating through a shirt with a wire under it. Okafor is benched while they sort out who was dirty. She's at your door at midnight, no badge. "Tell me you kept something on him."`
      : `Okafor is outside your door at midnight. No badge, no gun, no Corolla — she walked. Brill filed a complaint that says she's the dirty one, and Internal Affairs has her benched. "I need what you have on him."`,
    choices: (s, k, d) => [
      { label: 'Give her everything you have on Brill', hint: 'Clears her name', tone: 'neutral', run: (s, k) => {
        k.bump('okafor_rep', 2);
        k.chapter("Cleared Okafor's name.", 'Okafor is back on the job.');
        return good(`Dates, amounts, a recording you made for insurance. She reads it standing up. "This doesn't make us friends." She's back at her desk in a week. Brill is not.`);
      } },
      { label: `Stay out of it and lawyer up (${k.money(d.lawyer)})`, tone: 'safe', run: (s, k) => {
        const paid = k.lose(d.lawyer); if (paid < d.lawyer) k.heat(10);
        k.chapter('Stayed out of the Brill mess.', 'Internal Affairs is still digging.');
        return meh(paid < d.lawyer ? 'You can only afford half a lawyer. Half a lawyer says "no comment" half as convincingly. +10 heat.' : 'Your lawyer bills in six-minute increments and says "no comment" for a living. It holds. Barely.');
      } },
      { label: 'Let her sink', hint: '-10 heat · Brill ends up running narcotics', tone: 'bold', run: (s, k) => {
        k.bump('okafor_rep', -2); k.heat(-10); k.bump('bad_karma');
        k.chapter('Let Okafor take the fall.', 'Brill runs narcotics now.');
        return meh("Okafor is reassigned to property crimes. Brill gets her office and sends you a price list. -10 heat. It doesn't feel like winning.");
      } },
    ],
    safe: 1,
  },
  {
    id: 'okafor_5_ally', arc: 'okafor', chapter: 5, gap: 5, kind: 'heat', icon: '📞', scene: 'phone', title: "An Hour's Warning",
    when: (s, k) => (k.flag('okafor_rep') || 0) >= 3,
    setup: (s, k) => ({ league: k.stake(4000) }),
    text: () => `Unknown number, 5 AM. Okafor's voice, flat as a dial tone. "Task force hits your place at six. I'm not telling you this." A pause. "We're even."`,
    choices: (s, k, d) => [
      { label: 'Clear out and say nothing', hint: '-30 heat', tone: 'safe', run: (s, k) => {
        k.heat(-30); k.ending('ally', "Okafor warned you about the raid.");
        return good('By six the place is empty and smells like bleach. Forty officers kick in the door on a folding chair and a houseplant. -30 heat.');
      } },
      { label: `Clear out — and fund her precinct's youth league (${k.money(d.league)})`, hint: '-30 heat · the block notices', tone: 'neutral', disabled: broke(s, d.league), run: (s, k) => {
        k.lose(d.league); k.heat(-30); k.bump('street_rep'); k.ending('ally', "Okafor warned you about the raid. You paid her back the only way she'd allow.");
        return good("An empty apartment and an anonymous cashier's check. The league's new jerseys say OKAFOR'S ALL-STARS. She knows. She will never mention it. -30 heat.");
      } },
    ],
    safe: 0,
  },
  {
    id: 'okafor_5_raid', arc: 'okafor', chapter: 5, gap: 5, kind: 'heat', icon: '🚪', scene: 'cops', title: 'Six A.M.',
    when: (s, k) => (k.flag('okafor_rep') || 0) <= 0,
    text: () => `The door comes off its hinges at six sharp. Flashlights, vests, a dog. Okafor stands at the foot of your bed holding the warrant like a receipt. "I gave you every chance."`,
    choices: () => [
      { label: 'Go quietly', hint: 'Lose your stash and a quarter of your cash · heat to zero', tone: 'safe', run: (s, k) => {
        const lost = k.take(1); const cash = k.lose(Math.round(s.cash * 0.25)); s.heat = 0;
        k.ending('busted', 'Okafor arrested you.');
        return meh(`Eleven days in county, one plea, one very good lawyer. They keep ${lost} units and ${k.money(cash)}. You walk out with nothing hanging over you — which is exactly what she wanted.`);
      } },
      { label: 'Out the window', hint: 'Fight the task force · +15 heat', tone: 'bold', run: (s, k) => {
        k.heat(15); k.ending('fugitive', "Ran from Okafor's raid.");
        const enc = k.encounter('dea_raid');
        if (enc) k.fightEncounter(enc, 'You hit the fire escape. So do they.');
        return bad('Glass, cold air, a four-story drop to a dumpster. +15 heat.');
      } },
    ],
    safe: 0,
  },
  {
    id: 'okafor_5_retire', arc: 'okafor', chapter: 5, gap: 5, kind: 'heat', icon: '📦', scene: 'office', title: "Somebody Else's Problem",
    when: (s, k) => { const r = k.flag('okafor_rep') || 0; return r > 0 && r < 3; },
    text: () => `Okafor is retiring. Twenty years, a sheet cake, a plaque. Your case goes into a banker's box in a basement. A card arrives in the mail — hers, one last time. On the back: "Somebody else's problem now."`,
    choices: () => [
      { label: 'Send flowers to the party', hint: '-15 heat', tone: 'neutral', run: (s, k) => {
        k.heat(-15); k.ending('stalemate', 'Okafor retired with your case unsolved.');
        return good("No card. She'll know. The detective who inherits your file is twenty-nine and has never heard of you. -15 heat.");
      } },
      { label: 'Keep the card', hint: '-15 heat', tone: 'safe', run: (s, k) => {
        k.heat(-15); k.ending('stalemate', 'Okafor retired with your case unsolved.');
        return good('You put it in the drawer with the first one. Nineteen years, and you are the one that got away. -15 heat.');
      } },
    ],
    safe: 1,
  },
];

// ============================================
// SUNDAY DINNER — your sister works in the ER
// ============================================
const NIA: Storylet[] = [
  {
    id: 'nia_1', arc: 'nia', chapter: 1, kind: 'street', icon: '🍲', scene: 'kitchen', title: 'Sunday Dinner',
    when: (s) => s.day >= 5,
    setup: (s, k) => ({ gift: k.stake(1000) }),
    text: () => `Your sister Nia works twelve-hour shifts in the ER and still cooks on Sundays. She waits until your mouth is full. "Mama's rent got paid three months ahead. In cash." She sets down the spoon. "You want to tell me about that?"`,
    choices: (s, k, d) => [
      { label: 'Tell her the truth', tone: 'bold', run: (s, k) => {
        k.bump('nia'); k.flag('nia_knows', true);
        k.chapter('Told Nia the truth.', 'Nia knows what you do.');
        return meh("She doesn't yell. She takes your plate before you're finished and scrapes it into the trash, slowly, so you can watch.");
      } },
      { label: `"I'm in logistics."`, tone: 'safe', run: (s, k) => {
        k.chapter('Lied to Nia.', "Nia isn't buying it.");
        return meh(`"Logistics," she repeats, the way she'd repeat a patient saying he only had two beers. She lets it sit there. You have seconds.`);
      } },
      { label: `Leave an envelope for Mama and go (${k.money(d.gift)})`, tone: 'neutral', run: (s, k) => {
        const paid = k.lose(d.gift);
        k.chapter('Left money on the table.', 'Nia has questions.');
        return meh(`You put ${k.money(paid)} under the salt shaker. When you look back from the door, Nia is holding it up to the light like a counterfeit.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'nia_2', arc: 'nia', chapter: 2, gap: 4, kind: 'street', icon: '🚑', scene: 'hospital', title: 'Night Shift',
    setup: (s, k) => ({ crate: k.stake(2000) }),
    text: (s, k) => `3 AM. Nia, calling from the ambulance bay — you can hear monitors behind her. "Six overdoses since midnight. Same stamp on every bag." Her voice is very level. "Tell me it isn't yours." ${k.flag('fent') ? "You moved fentanyl not long ago. You honestly don't know." : "It isn't. You're almost sure."}`,
    choices: (s, k, d) => [
      { label: "Find out who's cutting it", hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.bump('nia', 2); k.bump('street_rep');
        k.chapter('Shut down the house that was cutting bags.', 'Nia heard what you did.');
        k.fight({ name: 'Cut House Crew', emoji: '☠️', hp: 60, damage: 14, accuracy: 0.5, flee: 0.5, loot: [800, 5000] }, "Four men, a pill press, and a bucket of something that isn't supposed to be blue.");
        return meh('It takes two phone calls to find the house.');
      } },
      { label: `Send the ER a crate of naloxone (${k.money(d.crate)})`, hint: '-4 heat', tone: 'safe', disabled: broke(s, d.crate), run: (s, k) => {
        k.lose(d.crate); k.bump('nia'); k.heat(-4);
        k.chapter("Sent naloxone to Nia's ER.", 'Nia knows where the crate came from.');
        return good('It shows up on the loading dock with no paperwork. Nia signs for it. Nobody dies on her shift for a week. -4 heat.');
      } },
      { label: '"Not mine. Not my problem."', tone: 'risky', run: (s, k) => {
        k.bump('nia', -2);
        k.chapter("Told Nia it wasn't your problem.", 'Nia stopped calling.');
        return bad('"Okay," she says, and hangs up, and you sit there listening to nothing.');
      } },
    ],
    safe: 1,
  },
  {
    id: 'nia_3', arc: 'nia', chapter: 3, gap: 5, kind: 'money', icon: '🏥', scene: 'corner', title: 'The Clinic',
    when: (s, k) => k.nw >= 40_000,
    setup: (s, k) => ({ cost: k.stake(12000) }),
    text: (s, k, d) => `Nia wants to open a free clinic in the old laundromat on your mother's block. She has the license, the volunteers, and a floor plan drawn on a pizza box. She's short ${k.money(d.cost)}, and she is asking you last, on purpose.`,
    choices: (s, k, d) => [
      { label: `Fund it. No strings. (${k.money(d.cost)})`, tone: 'neutral', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost); k.bump('nia', 2); k.flag('clinic', 'clean');
        k.chapter("Funded Nia's clinic.", 'The clinic opens soon.');
        return good("You hand it over in a grocery bag. She doesn't ask where it came from. That's the gift she's giving you.");
      } },
      { label: `Fund it — and run your cash through its books (${k.money(d.cost)})`, hint: 'She will find out', tone: 'risky', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost); k.flag('clinic', 'front');
        k.chapter('Funded the clinic and used its books.', "The clinic is washing your money. Nia doesn't know yet.");
        return meh(`The clinic's "anonymous donors" get very generous, very fast. Your accountant calls it elegant. You don't call Nia.`);
      } },
      { label: 'Not right now', tone: 'safe', run: (s, k) => {
        k.bump('nia', -1);
        k.chapter('Passed on the clinic.', 'Nia is raising the money herself.');
        return meh('"Sure," she says. She starts a bake sale. A bake sale.');
      } },
    ],
    safe: 2,
  },
  {
    id: 'nia_4_open', arc: 'nia', chapter: 4, gap: 5, kind: 'street', icon: '🗝️', scene: 'corner', title: 'Opening Day',
    when: (s, k) => k.flag('clinic') === 'clean',
    text: () => `The clinic opens with a ribbon, a sheet cake, and a line around the block. Nia finds you standing across the street. She presses a key into your hand. "Back door. For when you get hurt." Not if.`,
    choices: () => [
      { label: 'Take the key', hint: '+30 HP', tone: 'safe', run: (s, k) => {
        k.heal(30); k.ending('family', "Nia gave you a key to the clinic's back door.");
        return good("It's the only key on your ring that opens something legal. +30 HP, and somewhere to go.");
      } },
      { label: "Tell her you can't be seen here", tone: 'neutral', run: (s, k) => {
        k.ending('family', "Nia gave you a key to the clinic's back door.");
        return good('"I know," she says, and puts the key in your pocket anyway.');
      } },
    ],
    safe: 0,
  },
  {
    id: 'nia_4_books', arc: 'nia', chapter: 4, gap: 5, kind: 'money', icon: '📒', scene: 'office', title: 'The Books',
    when: (s, k) => k.flag('clinic') === 'front',
    text: () => `Nia slides a ledger across the clinic's front desk. Her volunteer accountant flagged it: forty "anonymous donors," all depositing on Tuesdays. "You used my clinic." She isn't asking.`,
    choices: () => [
      { label: 'Pull the money out and apologize', tone: 'safe', run: (s, k) => {
        k.ending('family', 'Came clean with Nia about the books.');
        return meh("It takes a month to unwind. She makes you mop the waiting room every Sunday until it's done. You mop.");
      } },
      { label: 'Tell her it keeps the lights on', hint: 'Deposits cost 10% from now on · you lose her', tone: 'bold', run: (s, k) => {
        k.ending('front', "Kept washing money through Nia's clinic.");
        return meh(`"Then keep them on," she says. She hands you the ledger, and she doesn't set a place for you on Sunday. The clinic washes your money beautifully.`);
      } },
    ],
    safe: 0,
  },
  {
    id: 'nia_4_chair', arc: 'nia', chapter: 4, gap: 5, kind: 'street', icon: '🪑', scene: 'kitchen', title: 'Empty Chair',
    when: (s, k) => !k.flag('clinic'),
    setup: (s, k) => ({ owed: k.stake(2000) }),
    text: () => `Sunday. You let yourself in with your old key. The table is set for two — Nia and your mother. Nobody tells you to leave. Nobody gets up for another plate, either.`,
    choices: (s, k, d) => [
      { label: `Leave what you owe and go (${k.money(d.owed)})`, tone: 'safe', run: (s, k) => {
        k.lose(d.owed); k.ending('estranged', 'Left money and went.');
        return meh('You put it by the door, under the bowl where the keys go. Yours used to go there.');
      } },
      { label: 'Sit down anyway', hint: 'Depends how you treated her', tone: 'risky', run: (s, k) => {
        if ((k.flag('nia') || 0) >= 0) { k.ending('family', 'Sat down at the table anyway.'); return good(`A long minute. Then Nia gets up, gets a plate, and drops it in front of you hard enough to chip it. "Don't talk about work."`); }
        k.ending('estranged', 'Sat down. Nobody passed you anything.');
        return bad('You sit. They eat. Nobody passes you anything. After a while you understand that this is the conversation.');
      } },
    ],
    safe: 0,
  },
];

// ============================================
// THE CHEMIST — product so good it has a name
// ============================================
const VALE: Storylet[] = [
  {
    id: 'vale_1', arc: 'vale', chapter: 1, kind: 'cook', icon: '🔬', scene: 'bar', title: 'Baby Formula And Optimism',
    when: (s, k) => s.day >= 6 && k.nw >= 15_000 && heldQty(s) >= 5,
    setup: (s, k) => ({ fee: k.stake(2000) }),
    text: () => `A woman at the end of the bar has been watching you make a sale. She walks over, dips a key in your product and holds it up to the light. "Forty percent. The rest is baby formula and optimism." Dr. Imani Vale: twelve years in pharma R&D, until a patent fight and an expensive divorce.`,
    choices: (s, k, d) => [
      { label: `Pay her to fix what you're holding (${k.money(d.fee)})`, hint: 'Everything you hold becomes 85% pure', tone: 'neutral', disabled: broke(s, d.fee), run: (s, k) => {
        k.lose(d.fee); k.purify(85); k.bump('vale');
        k.chapter('Hired Dr. Vale for one batch.', 'Dr. Vale has your number.');
        return good(`She works out of your kitchen for six hours with a hot plate and contempt. Everything you're holding tests at 85. "Don't tell anyone I did this in a saucepan."`);
      } },
      { label: 'Ask what she wants', tone: 'safe', run: (s, k) => {
        k.bump('vale');
        k.chapter('Heard Dr. Vale out.', 'Dr. Vale is thinking about your operation.');
        return meh(`"A lab that isn't a bathtub. And twenty percent." She writes a number on a napkin and takes your drink with her when she leaves.`);
      } },
      { label: 'Tell her to mind her own drink', tone: 'risky', run: (s, k) => {
        k.chapter('Brushed off Dr. Vale.', 'That chemist is still in town.');
        return meh(`She shrugs. "Your customers already know. I'm just the first one to say it to your face."`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'vale_2', arc: 'vale', chapter: 2, gap: 3, kind: 'cook', icon: '🧪', scene: 'lab', title: 'Aurora',
    setup: (s, k) => ({ cost: k.stake(8000), sample: k.stake(3500) }),
    text: (s, k, d) => `Vale has been cooking in a rented dental office. She sets a vial on the tray between you: crystals with an oil-slick sheen. "Ninety-six percent. I'm calling it Aurora. There is nothing like it on this continent." She needs ${k.money(d.cost)} in glassware to make more than a vial.`,
    choices: (s, k, d) => [
      { label: `Fund the lab (${k.money(d.cost)})`, hint: 'The first batch is yours', tone: 'neutral', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost); k.flag('vale_lab', true); k.bump('vale');
        const got = k.give('meth', k.rand(12, 20), 96);
        k.chapter("Funded Dr. Vale's lab.", 'Aurora is on the street.');
        return good(got > 0 ? `The first batch arrives in a cooler marked BIOHAZARD: ${got} units at 96%. Customers start asking for it by name.` : 'The first batch arrives in a cooler marked BIOHAZARD — and you have nowhere to put it. Vale sells it herself and keeps the money. Fair.');
      } },
      { label: `Take the vial and test the market (+${k.money(d.sample)})`, tone: 'safe', run: (s, k) => {
        k.gain(d.sample);
        k.chapter("Sold Vale's sample.", 'People are asking where Aurora came from.');
        return good(`A club owner pays ${k.money(d.sample)} for one vial and asks for a standing order you can't fill. Vale is unimpressed.`);
      } },
      { label: 'Too rich for me', tone: 'risky', run: (s, k) => {
        k.bump('vale', -1);
        k.chapter('Passed on Aurora.', 'Dr. Vale is shopping her formula around.');
        return meh(`She caps the vial. "Then someone else will." She isn't bluffing.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'vale_3', arc: 'vale', chapter: 3, gap: 4, kind: 'cook', icon: '🕶️', scene: 'car', title: 'Headhunters',
    setup: (s, k) => ({ raise: k.stake(10000), sale: k.stake(18000) }),
    text: () => `Two men in linen suits are leaning on Vale's car. Cartel recruiters — the kind with a dental plan. They've offered her a lab in the mountains and a number with a lot of zeros. She tells you about it herself, which means she hasn't said yes. Yet.`,
    choices: (s, k, d) => [
      { label: `Beat their offer (${k.money(d.raise)})`, tone: 'safe', disabled: broke(s, d.raise), run: (s, k) => {
        k.lose(d.raise); k.flag('vale_loyal', true);
        k.chapter('Outbid the cartel for Dr. Vale.', 'Vale is staying.');
        return good(`"I was hoping you'd say that," she says. "I'd have hated the mountains. No decent coffee."`);
      } },
      { label: 'Send the recruiters home in an ambulance', hint: 'Fight · +6 heat', tone: 'bold', run: (s, k) => {
        k.flag('vale_loyal', true); k.heat(6);
        k.chapter("Ran the cartel's recruiters out of town.", 'Vale is staying. The cartel noticed.');
        k.fight({ name: 'Cartel Recruiters', emoji: '🕶️', hp: 70, damage: 17, accuracy: 0.55, flee: 0.45, loot: [2000, 9000] }, 'The taller one takes off his jacket and folds it first.');
        return meh('You walk up while they are still admiring the car. +6 heat.');
      } },
      { label: `Sell them her contract (+${k.money(d.sale)})`, tone: 'risky', run: (s, k) => {
        k.gain(d.sale); k.bump('bad_karma'); k.ending('sold', 'Sold Dr. Vale to the cartel.');
        return meh('They pay in clean hundreds and help her pack. She looks at you once from the passenger seat, the way she looked at your product that first night.');
      } },
      { label: "Tell her it's her call", hint: 'Depends how you treated her', tone: 'safe', run: (s, k) => {
        const stays = (k.flag('vale') || 0) >= 2;
        if (stays) k.flag('vale_loyal', true);
        k.chapter("Left the cartel's offer up to Dr. Vale.", stays ? 'Vale is staying.' : 'Vale is thinking it over.');
        return stays
          ? good(`She looks at the two men, then at you. "They'd give me a lab. You gave me the first one." She gets in her car and drives to work.`)
          : meh(`"That's refreshingly honest," she says. She takes their card. She doesn't throw it away.`);
      } },
    ],
    safe: 3,
  },
  {
    id: 'vale_4_partner', arc: 'vale', chapter: 4, gap: 4, kind: 'cook', icon: '📝', scene: 'lab', title: 'Fifty-Fifty',
    when: (s, k) => !!k.flag('vale_loyal'),
    setup: (s, k) => ({ buyIn: k.stake(15000) }),
    text: () => `Vale slides a contract across the lab bench. She had a real lawyer draft it. "Fifty-fifty on Aurora — or you keep paying me like staff and I keep one foot out the door."`,
    choices: (s, k, d) => [
      { label: `Sign. Partners. (${k.money(d.buyIn)} buy-in)`, hint: 'She reworks everything you hold, every night', tone: 'neutral', disabled: broke(s, d.buyIn), run: (s, k) => {
        k.lose(d.buyIn); k.purify(96); k.ending('partner', 'Went fifty-fifty with Dr. Vale.');
        return good('You sign on a lab bench with a pen that says VALE DENTAL. From now on nothing leaves your hands under ninety.');
      } },
      { label: "Staff. That's the deal.", tone: 'safe', run: (s, k) => {
        k.ending('staff', 'Kept Dr. Vale on salary.');
        return meh(`"Staff," she agrees, pleasantly, and writes down the name of your glassware supplier for her own records.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'vale_4_gone', arc: 'vale', chapter: 4, gap: 4, kind: 'cook', icon: '🪟', scene: 'lab', title: 'Forwarding Address',
    when: (s, k) => !k.flag('vale_loyal'),
    setup: (s, k) => ({ vial: k.stake(5000) }),
    text: () => `The dental office is empty. No glassware, no hot plates — just one vial on the windowsill with a note under it: "For the record, yours was the worst product I ever tested. Good luck. — I.V."`,
    choices: (s, k, d) => [
      { label: `Sell the vial (+${k.money(d.vial)})`, tone: 'neutral', run: (s, k) => {
        k.gain(d.vial); k.ending('gone', 'Dr. Vale left town.');
        return good(`${k.money(d.vial)} for the last Aurora anybody on this coast will see.`);
      } },
      { label: 'Keep it', tone: 'safe', run: (s, k) => {
        k.ending('gone', 'Dr. Vale left town.');
        return meh('It sits on your shelf catching the light. A reminder that somebody once told you the truth for free.');
      } },
    ],
    safe: 1,
  },
];

// ============================================
// SILK — the competition wears a better suit
// ============================================
const SILK: Storylet[] = [
  {
    id: 'silk_1', arc: 'silk', chapter: 1, kind: 'territory', icon: '🎩', scene: 'corner', title: 'Same Corner, Better Suit',
    when: (s, k) => k.nw >= 60_000,
    setup: (s, k) => ({ war: k.stake(3000), spill: k.stake(1500) }),
    text: (s, k) => `There's a new operator on your side of ${k.city.name}. Cassius Moreau — "Silk" — sells the same product two dollars cheaper and remembers every customer's birthday. He finds you before you find him and holds out a manicured hand. "Plenty of city for both of us. For now."`,
    choices: (s, k, d) => [
      { label: 'Shake it', tone: 'safe', run: (s, k) => {
        k.bump('silk');
        k.chapter('Shook hands with Silk.', 'Silk is watching how you work.');
        return meh('His handshake is dry and exactly long enough. "For now" stays in the air after he leaves.');
      } },
      { label: `Start a price war (${k.money(d.war)})`, tone: 'risky', run: (s, k) => {
        const cost = k.lose(d.war); k.bump('silk', -1);
        k.chapter('Went to war on price with Silk.', 'Silk is losing money. So are you.');
        return meh(`You undercut him for a week and it costs you ${k.money(cost)}. He sends your customers a thank-you note. With coupons.`);
      } },
      { label: 'Put a brick through his window', hint: '+8 heat', tone: 'bold', run: (s, k) => {
        k.heat(8); k.bump('silk', -2); k.gain(d.spill);
        k.chapter('Sent Silk a brick.', "Silk doesn't forget.");
        return meh(`His storefront is closed for two days and you pick up the overflow: +${k.money(d.spill)}. The glazier's bill arrives at your address. He has your address. +8 heat.`);
      } },
    ],
    safe: 0,
  },
  {
    id: 'silk_2', arc: 'silk', chapter: 2, gap: 4, kind: 'crew', icon: '🧺', scene: 'home', title: 'Nothing Personal',
    when: (s, k) => k.nw >= 150_000,
    setup: (s, k) => { const tm = k.crew()[0]; return { tmId: tm?.id || '', name: tm?.name || '', cost: k.stake(3500), win: k.stake(8000), loss: k.stake(4000) }; },
    text: (s, k, d) => d.name
      ? `Silk hired ${d.name} away from you. Doubled the pay, added dental. There's a fruit basket on your doorstep with a card: "Nothing personal. — S."`
      : `Silk bought your stash-house landlord, your favorite corner store, and the car wash you were about to buy. There's a fruit basket on your doorstep with a card: "Nothing personal. — S."`,
    choices: (s, k, d) => [
      { label: `Outbid him (${k.money(d.cost)})`, tone: 'safe', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost);
        k.chapter('Outbid Silk.', 'Silk raised an eyebrow.');
        return good(d.name ? `${d.name} stays, with a raise and a new respect for the free market.` : 'You buy it all back at a markup. The landlord sends you a fruit basket too.');
      } },
      { label: 'Let it go — and feed him bad numbers', hint: '60% it costs him · 40% it costs you', tone: 'risky', run: (s, k) => {
        if (d.tmId) k.dropCrew(d.tmId, 'fled');
        k.chapter('Fed Silk bad numbers.', 'Silk is doing the math.');
        if (k.chance(0.6)) { k.gain(d.win); k.bump('silk', -1); return good(`He plans three weeks around a delivery schedule you made up. You sell into the gap he leaves: +${k.money(d.win)}.`); }
        const lost = k.lose(d.loss); return bad(`He reads the numbers, smiles, and does the opposite. You lose ${k.money(lost)} learning that he's smarter than your plan.`);
      } },
      { label: 'Send the basket back with a brick in it', hint: '+5 heat', tone: 'bold', run: (s, k) => {
        if (d.tmId) k.dropCrew(d.tmId, 'fled');
        k.heat(5); k.bump('silk', -2);
        k.chapter('Sent Silk another brick.', 'Silk has started a collection.');
        return meh("He has it mounted on a little plaque. You find this out because he sends you a photo. +5 heat.");
      } },
    ],
    safe: 0,
  },
  {
    id: 'silk_3', arc: 'silk', chapter: 3, gap: 5, kind: 'territory', icon: '🥩', scene: 'bar', title: 'The Sit-Down',
    when: (s, k) => k.nw >= 750_000,
    text: () => `Silk books the back room of a steakhouse and orders for both of you. Between courses he lays it out: his ports, your streets, one operation. "Or we keep doing this until one of us is a cautionary tale." He cuts his steak into very even pieces.`,
    choices: () => [
      { label: 'Partners', tone: 'neutral', run: (s, k) => {
        k.flag('silk_path', 'partner');
        k.chapter('Went into business with Silk.', 'You and Silk are partners. Watch the books.');
        return good('You shake on it over the dessert menu. He picks up the check. He always picks up the check — that should tell you something.');
      } },
      { label: 'Tell him he can work for you', tone: 'bold', run: (s, k) => {
        k.flag('silk_path', 'war'); k.bump('silk', -1);
        k.chapter('Told Silk he could work for you.', "It's war with Silk.");
        return meh(`He laughs — the first real one you've heard from him. "I'll send flowers," he says. He means to the funeral.`);
      } },
      { label: "No deal. Stay out of each other's way.", tone: 'safe', run: (s, k) => {
        k.flag('silk_path', 'war');
        k.chapter('Turned Silk down.', 'You and Silk are staying out of each other’s way. Supposedly.');
        return meh('He nods and signals for the check. Neither of you believes it.');
      } },
    ],
    safe: 2,
  },
  {
    id: 'silk_4_ledger', arc: 'silk', chapter: 4, gap: 5, kind: 'money', icon: '📚', scene: 'office', title: 'The Second Ledger',
    when: (s, k) => k.flag('silk_path') === 'partner',
    setup: (s, k) => ({ skim: k.stake(25000) }),
    text: (s, k, d) => `First quarter with Silk, and the money is real. So is the second set of books your accountant found. He's been skimming ${k.money(d.skim)} off the top — elegantly, the way he does everything.`,
    choices: (s, k, d) => [
      { label: 'Confront him and renegotiate', hint: 'He pays it back; the partnership holds', tone: 'neutral', run: (s, k) => {
        k.gain(d.skim); k.ending('partner', 'Caught Silk skimming and kept the partnership.');
        return good(`He doesn't deny it. "I wanted to see how long it took you." He wires back ${k.money(d.skim)} and re-cuts the deal your way. You never fully relax again. Neither does he.`);
      } },
      { label: 'Take his half', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.ending('kingslayer', "Took Silk's half by force.");
        k.fight({ name: "Silk's Inner Circle", emoji: '🎩', hp: 130, damage: 24, accuracy: 0.6, flee: 0.3, loot: [40000, 120000] }, 'His people are very good. So are you.');
        return meh("You don't call ahead.");
      } },
      { label: 'Let it ride', tone: 'safe', run: (s, k) => {
        k.ending('partner', "Let Silk's skimming slide.");
        return meh('You say nothing. He knows you know. It becomes the most honest part of the relationship.');
      } },
    ],
    safe: 2,
  },
  {
    id: 'silk_4_tower', arc: 'silk', chapter: 4, gap: 5, kind: 'combat', icon: '🏙️', scene: 'rooftop', title: 'Forty Floors',
    when: (s, k) => k.flag('silk_path') === 'war',
    setup: (s, k) => ({ terms: k.stake(20000) }),
    text: () => `Silk's last building. Forty floors of glass, his name nowhere on it. Everybody who worked for him has switched sides or left town. He's on the top floor, the lights are on, and the elevator still works.`,
    choices: (s, k, d) => [
      { label: 'Go up', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.ending('kingslayer', "Rode the elevator to Silk's top floor.");
        k.fight({ name: 'Silk', emoji: '🎩', hp: 120, damage: 26, accuracy: 0.6, flee: 0.3, loot: [50000, 150000] }, 'He has two glasses poured and six men behind the furniture.');
        return meh('The elevator plays a bossa nova the whole way up.');
      } },
      { label: `Offer him terms (${k.money(d.terms)})`, tone: 'safe', disabled: broke(s, d.terms), run: (s, k) => {
        k.lose(d.terms); k.ending('truce', 'Bought Silk out of town.');
        return good('You send the number up on a napkin. It comes back signed, with a wax seal, because of course it does. He leaves town on his own plane.');
      } },
      { label: 'Hand him to the feds', hint: '-20 heat · every plug hears about it', tone: 'risky', run: (s, k) => {
        k.heat(-20); for (const a of k.allies()) k.trust(a.id, -10);
        k.ending('informant', 'Gave Silk to the feds.');
        return meh('An anonymous package of ledgers, to the right desk. Silk is led out in handcuffs and a very good coat. -20 heat. Nobody on the street says the word, but you can hear them thinking it.');
      } },
    ],
    safe: 1,
  },
];

// ============================================
// THE AGENCY — a favor for people without names
// ============================================
const AGENCY_CITIES = ['lagos', 'kabul', 'bangkok', 'marseille', 'caracas', 'amsterdam'];

const AGENCY: Storylet[] = [
  {
    id: 'agency_1', arc: 'agency', chapter: 1, kind: 'heat', icon: '🛰️', scene: 'rooftop', title: 'The Agency',
    when: (s, k) => k.nw >= 20_000_000 && s.heat >= 35,
    text: () => 'A man with no name and a very good suit says his "agency" could use someone with your logistics. In return, the domestic investigations stop.',
    choices: () => [
      { label: 'Shake his hand', hint: "Heat to zero · they'll call in a favor", tone: 'bold', run: (s, k) => {
        s.heat = 0; k.flag('agency', true);
        k.chapter('Shook hands with the Agency.', "A phone you don't own is going to ring.");
        return meh('Every case against you goes quiet overnight. You now owe some very serious people.');
      } },
      { label: 'Decline', hint: '+10 heat', tone: 'safe', run: (s, k) => {
        k.heat(10); k.ending('declined', 'Turned the Agency down.');
        return meh('"Pity." The next morning your accounts are audited. +10 heat.');
      } },
    ],
    safe: 1,
  },
  {
    id: 'agency_2', arc: 'agency', chapter: 2, gap: 4, kind: 'heat', icon: '📱', scene: 'phone', title: 'The Favor',
    setup: (s, k) => { const city = k.pick(AGENCY_CITIES.filter(c => c !== s.location.id)); return { city, name: k.cityName(city), due: s.day + 9 }; },
    text: (s, k, d) => `A phone you don't own rings inside your jacket. "There's a crate waiting for you. It needs to be in ${d.name} by day ${d.due}. You will not open it." The line goes dead before you can ask what happens if you do.`,
    choices: (s, k, d) => [
      { label: 'Understood.', hint: `Be in ${d.name} by day ${d.due}`, tone: 'safe', run: (s, k) => {
        k.flag('agency_city', d.city);
        k.later('agency_late', Math.max(1, d.due - s.day + 1));
        k.chapter("Took the Agency's crate.", `Be in ${d.name} by day ${d.due}.`);
        return meh("The crate is in your trunk by morning. It's heavier than it looks, and it hums, very slightly, when it rains.");
      } },
      { label: 'Find someone else.', hint: "+25 heat · they don't take no", tone: 'bold', run: (s, k) => {
        k.heat(25); k.flag('agency_burn', true);
        k.chapter('Refused the Agency.', 'The Agency is reconsidering you.');
        return bad(`"That's disappointing," the voice says. By noon every case that went quiet is loud again. +25 heat.`);
      } },
    ],
    safe: 0,
  },
  {
    id: 'agency_3_drop', arc: 'agency', chapter: 3, gap: 0, urgent: true, kind: 'money', icon: '📦', scene: 'hangar', title: 'The Drop',
    when: (s, k) => !k.flag('agency_burn') && k.flag('agency_city') === s.location.id,
    setup: (s, k) => ({ pay: k.stake(30000) }),
    text: (s, k, d) => `A hangar outside ${k.city.name}, lit by one work lamp. A man in a windbreaker signs for the crate with a pen that is probably also a radio. He hands you a duffel: ${k.money(d.pay)}. "You never asked what was in it," he says. "People usually ask."`,
    choices: (s, k, d) => [
      { label: 'Take the money and go', tone: 'safe', run: (s, k) => {
        k.gain(d.pay);
        k.chapter('Delivered the crate.', 'The Agency will be in touch.');
        return good(`+${k.money(d.pay)}. Behind you, they load the crate onto a plane with no tail number.`);
      } },
      { label: '"So what was in it?"', tone: 'risky', run: (s, k) => {
        k.gain(d.pay); k.flag('agency_curious', true);
        k.chapter('Delivered the crate — and asked about it.', 'The Agency made a note of your curiosity.');
        return meh(`He smiles with half his face. "Vaccines." +${k.money(d.pay)}. The crate is still humming when they load it onto a plane with no tail number.`);
      } },
    ],
    safe: 0,
  },
  {
    id: 'agency_late', arc: 'agency', chapter: 3, gap: 0, followUp: true, kind: 'heat', icon: '⏱️', scene: 'phone', title: 'Past Due',
    text: () => 'The phone rings once and stops. Then a text, from a number that is all zeros: "The crate was due yesterday."',
    choices: () => [
      { label: 'Deliver it late', hint: '+15 heat', tone: 'safe', run: (s, k) => {
        k.heat(15); k.flag('agency_burn', true);
        k.chapter("Missed the Agency's deadline.", "The Agency doesn't forgive late.");
        return bad('You get it there four days late. The hangar is empty. When you come back from the restroom, the crate is gone from your trunk. +15 heat.');
      } },
      { label: 'Dump the crate in a river', hint: '+25 heat', tone: 'bold', run: (s, k) => {
        k.heat(25); k.flag('agency_burn', true);
        k.chapter("Threw the Agency's crate in a river.", 'The Agency knows.');
        return bad('It floats. It should not float. You stand on the bridge and watch it hum its way downstream. +25 heat.');
      } },
    ],
    safe: 0,
  },
  {
    id: 'agency_4_asset', arc: 'agency', chapter: 4, gap: 4, kind: 'heat', icon: '🗃️', scene: 'car', title: 'The Folder',
    when: (s, k) => !k.flag('agency_burn') && !k.flag('agency_curious'),
    text: () => `The man in the very good suit again, in the back of a car that isn't yours. He hands you a folder: a passport in a new name, and a list of agencies that will no longer be looking at you. "You're an asset now. Assets get looked after."`,
    choices: () => [
      { label: 'Take the folder', hint: '-30 heat · strikes become rare', tone: 'neutral', run: (s, k) => {
        k.heat(-30); k.ending('asset', "Became the Agency's asset.");
        return good('The passport says you are an agricultural consultant from Winnipeg. -30 heat.');
      } },
      { label: "Hand it back. We're square.", hint: '-20 heat', tone: 'safe', run: (s, k) => {
        k.heat(-20); k.ending('free', 'Handed the folder back.');
        return good(`He looks at you for a long moment. "Almost nobody does that." The car drops you exactly where it picked you up, and you never see it again. -20 heat.`);
      } },
    ],
    safe: 1,
  },
  {
    id: 'agency_4_burn', arc: 'agency', chapter: 4, gap: 4, kind: 'combat', icon: '🚙', scene: 'rooftop', title: 'Burn Notice',
    when: (s, k) => !!k.flag('agency_burn') || !!k.flag('agency_curious'),
    setup: (s, k) => ({ cost: k.stake(40000) }),
    text: () => `At 9:00 your accounts freeze. At 9:04 four black SUVs turn onto your street with their lights off. The man in the very good suit isn't with them. He doesn't do this part.`,
    choices: (s, k, d) => [
      { label: 'Fight your way out', hint: 'Fight', tone: 'bold', run: (s, k) => {
        k.ending('burned', 'Survived the Agency.');
        const enc = k.encounter('black_ops');
        if (enc) k.fightEncounter(enc, 'They come through the walls instead of the doors.');
        return meh('You kill the lights and wait at the top of the stairs.');
      } },
      { label: `Buy your way out (${k.money(d.cost)})`, hint: 'Everything has a price', tone: 'safe', disabled: broke(s, d.cost), run: (s, k) => {
        k.lose(d.cost); k.ending('burned', 'Bought your way out from under the Agency.');
        return meh("It turns out even they have a number. It's a big number. The SUVs idle for a minute, then leave in reverse order.");
      } },
    ],
    safe: 1,
  },
];

export const ARC_STORYLETS: readonly Storylet[] = [...PAULIE, ...KID, ...OKAFOR, ...NIA, ...VALE, ...SILK, ...AGENCY];

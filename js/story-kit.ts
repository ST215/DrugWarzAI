// ============================================
// DRUG WARZ - Story building blocks
// ============================================
// The shapes shared by one-off scenes (storylets.ts) and chaptered
// storylines (arcs.ts). A storylet says what a scene is; the director in
// game.ts decides when it fires and hands every choice a StoryKit to act with.

import type { GameState, GameEvent, FeedKind, FeedTone, StoryTone, Location, NpcDealer, TeammateInstance, EncounterType, Weapon, ArcProgress } from './types.ts';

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
  day: number;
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
  /** Add a named crew member who never runs off */
  addCrew: (name: string, typeId: string) => void;
  fight: (foe: Foe, opener: string) => void;
  encounter: (id: string) => EncounterType | undefined;
  fightEncounter: (enc: EncounterType, opener: string) => void;
  later: (id: string, inDays: number, data?: Record<string, any>) => void;
  flag: (key: string, value?: any) => any;
  /** Add to a numeric flag (relationships, reputation) and return the new value */
  bump: (key: string, n?: number) => number;
  territories: () => string[];
  loseTurf: (locationId: string) => string;
  cityName: (locationId: string) => string;
  tip: () => string | null;
  setSecurity: (level: number) => void;
  nextWeapon: () => Weapon | null;
  giveWeapon: (w: Weapon) => void;
  /** Bring everything you hold up to at least this purity */
  purify: (min: number) => void;
  /** Progress of a storyline (blank if it hasn't started) */
  arc: (id: string) => ArcProgress;
  /** Close this chapter of the current storyline: a line for the journal, and what happens next */
  chapter: (text: string, next?: string) => void;
  /** End the current storyline with one of its endings */
  ending: (key: string, text: string) => void;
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

export type Data = Record<string, any>;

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
  /** Illustration at the top of the card (see scenes.ts); defaults by kind */
  scene?: string;
  /** Storyline this scene belongs to, and which chapter it is */
  arc?: string;
  chapter?: number;
  /** Days that must pass after the previous chapter (default 3) */
  gap?: number;
  /** Fires the moment its conditions hold instead of waiting for the dice (arrivals, deadlines) */
  urgent?: boolean;
}

// ---- small helpers ----
export const good = (text: string): StoryResult => ({ text, tone: 'good' });
export const bad = (text: string): StoryResult => ({ text, tone: 'bad' });
export const meh = (text: string): StoryResult => ({ text, tone: 'info' });
export const heldQty = (s: GameState) => Object.values(s.inventory).reduce((a, b) => a + b, 0);
export const activeCrew = (s: GameState) => s.teammates.filter(t => t.status === 'idle' || t.status === 'working');

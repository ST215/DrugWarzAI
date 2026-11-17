// ============================================
// DRUG WARZ - Type Definitions
// ============================================

// ---- Data types ----

export interface Drug {
  id: string;
  name: string;
  emoji: string;
  minPrice: number;
  maxPrice: number;
  category: 'low' | 'mid' | 'high' | 'extreme';
  volatility: number;
  heat: number;
  description: string;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  region: string;
  color: string;
  priceModifiers?: Record<string, number>;
  dangerLevel: number;
  travelCost: number;
}

export interface Weapon {
  id: string;
  name: string;
  emoji: string;
  damage: number;
  accuracy: number;
  price: number;
  description: string;
  ammoCapacity?: number;
  ammoCost?: number;
}

export interface Property {
  id: string;
  name: string;
  emoji: string;
  price: number;
  storageBonus: number;
  incomePerDay: number;
  description: string;
}

export interface OwnedProperty extends Property {
  locationId: string;
}

export interface CityItem {
  id: string;
  name: string;
  emoji: string;
  price: number;
  effect: string;
  value: number;
  description: string;
}

export interface TeammateType {
  id: string;
  name: string;
  emoji: string;
  hireCost: number;
  dailyPay: number;
  sellSpeed: number;
  loyalty: number;
  bustChance: number;
  skimRate: number;
  description: string;
}

export interface EncounterType {
  id: string;
  name: string;
  emoji: string;
  enemyHP: number;
  enemyDamage: number;
  enemyAccuracy: number;
  lootCash: { min: number; max: number };
  fleeChance: number;
  bribeCost: number;
  region?: string;
  description: string;
  tier?: number;
  minHeat?: number;
  minNetWorth?: number;
}

export interface RandomEvent {
  id: string;
  type: string;
  probability: number;
  title: string;
  message?: string;
  getMessage?: (...args: any[]) => string;
  effect: string;
  multiplier?: number;
  targetCategory?: string;
  targetDrugs?: string[];
  targetDrug?: string;
  amount?: number | { min: number; max: number };
  value?: number;
  requiresLab?: boolean;
}

export interface GovernmentStrikeEvent {
  id: string;
  title: string;
  message: string;
  effect: string;
  cashLoss: number;
  healthLoss: number;
  canSeizeProperty?: boolean;
  seizeChance?: number;
  minNetWorth?: number;
}

export interface NpcDealer {
  id: string;
  name: string;
  emoji: string;
  location: string;
  specialDrug: string;
  personality: string;
  tributeCost: number;
  bulkDiscount: number;
  dialogues: {
    neutral: string;
    allied: string;
    hostile: string;
    defeated: string;
  };
}

export interface LoanTier {
  amount: number;
  interestRate: number;
  label: string;
  requirement: string;
}

export interface LoanShark {
  initialDebt: number;
  interestRate: number;
  warningThreshold: number;
  violenceThreshold: number;
  messages: {
    friendly: string;
    warning: string;
    violent: string;
    paid: string;
  };
  loanTiers: LoanTier[];
}

export type FlavorFn = (...args: any[]) => string;
export type FlavorCategory = Record<string, FlavorFn[]>;

export interface FlavorMessages {
  buy: FlavorCategory;
  sell: FlavorCategory;
  travel: FlavorCategory;
  stayNight: FlavorFn[];
}

export interface GameModeConfig {
  maxDays: number;
  startingCash: number;
  startingDebt: number;
  inventorySize: number;
  startingHealth: number;
}

export interface TechStackItem {
  name: string;
  description: string;
  icon: string;
}

export interface HelpSection {
  title: string;
  content: string;
}

export interface WealthEvent {
  id: string;
  title: string;
  message: string;
  minNetWorth: number;
  effect: string;
  drainPct?: number;
  minDrain?: number;
  lossPct?: number;
  heatAmount?: number;
  healthLoss?: number;
}

// ---- Manufacturing / Cooking types ----

export interface Precursor {
  id: string;
  name: string;
  emoji: string;
  minPrice: number;
  maxPrice: number;
  heat: number;
  availableAt: string[];
  description: string;
}

export interface Recipe {
  id: string;
  outputDrug: string;
  name: string;
  emoji: string;
  precursors: { id: string; qty: number }[];
  baseYield: number;
  cookDays: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
  minPurity: number;
  maxPurity: number;
  description: string;
}

export interface LabUpgrade {
  level: number;
  name: string;
  emoji: string;
  price: number;
  description: string;
  yieldBonus: number;
  successBonus: number;
  maxConcurrent: number;
  cookTimeReduction: number;
  heatReduction: number;
  purityBonus: number;
}

export interface CookJob {
  id: string;
  recipeId: string;
  locationId: string;
  daysRemaining: number;
  totalDays: number;
  startedDay: number;
}

// ---- Game state types ----

export interface CostBasisEntry {
  totalCost: number;
  totalQty: number;
}

export type DealerStatus = 'neutral' | 'allied' | 'hostile' | 'defeated';

export interface DealerState {
  /** 'defeated' means the plug is gone and their city is your territory */
  status: DealerStatus;
  lastInteraction: number;
  /** 0-100 relationship while allied — grows with business, unlocks better terms */
  trust?: number;
}

export interface TeammateInstance {
  id: string;
  type: string;
  name: string;
  location: string;
  drugId: string | null;
  drugQty: number;
  earnings: number;
  daysActive: number;
  status: 'idle' | 'working' | 'busted' | 'fled';
  /** Days on the payroll — loyalty grows with tenure */
  tenure?: number;
  /** Consecutive days you couldn't make payroll */
  unpaidDays?: number;
  stolenEarnings?: number;
  huntAvailable?: boolean;
  /** Story crew who will never run off with your money */
  loyal?: boolean;
  transitDays?: number;
  transitFrom?: string;
}

export interface CombatState {
  encounter: EncounterType;
  enemyHP: number;
  enemyMaxHP: number;
  playerTurn: boolean;
  log: string[];
  resolved: boolean;
  result: string | null;
  /** Failed escape attempts this fight — each one makes the next more likely */
  fleeAttempts?: number;
  /** Took cover last round: next shot is steadier */
  braced?: boolean;
  /** Lender id when this is a collection crew */
  lenderId?: string;
  /** What winning does beyond loot (e.g. clears a lender's hunt) */
  onWin?: string;
}

export interface SessionHighLow {
  high: number;
  low: number;
}

export interface NetWorthEntry {
  day: number;
  value: number;
}

export interface StrikeRecord {
  day: number;
  type: string;
  title: string;
  location: string;
  cashLost: number;
  healthLost: number;
  seizedProperty?: string;
  drugsConfiscated?: string;
}

export interface GameStats {
  netWorthHistory: NetWorthEntry[];
  totalRevenue: number;
  totalSpent: number;
  drugsSold: number;
  drugsBought: number;
  biggestTrade: number;
  citiesVisited: string[];
  combatsWon: number;
  combatsLost: number;
  combatsFled: number;
  daysInCity: number;
  wealthEventsTriggered: number;
  strikeRecords: StrikeRecord[];
  totalCooks?: number;
  cookedDrugsProduced?: number;
  cookDisasters?: number;
}

export interface ConsignmentDeal {
  dealerId: string;
  drugId: string;
  qty: number;
  originalValue: number;
  dealerCut: number;
  dueDay: number;
}

export interface Territory {
  dealerId: string;
  /** Buy-price multiplier in this city (derived from level; kept for old saves) */
  discount: number;
  /** 1-5, see TERRITORY_LEVELS */
  level?: number;
  /** Day the city became yours */
  since?: number;
}

export interface TerritoryLevel {
  level: number;
  name: string;
  upgradeCost: number;
  incomePerDay: number;
  discount: number;
  /** Daily heat this level draws on its own */
  heat: number;
}

/** Remembered market for one city: the underlying price level and what you've seen */
export interface MarketMemory {
  day: number;
  level: Record<string, number>;
  history: Record<string, number[]>;
}

/** Feed categories — drive the icon, color and filter for each entry */
export type FeedKind =
  | 'trade' | 'travel' | 'street' | 'combat' | 'plug' | 'crew' | 'money'
  | 'lender' | 'heat' | 'territory' | 'cook' | 'milestone' | 'market' | 'news';
export type FeedTone = 'good' | 'bad' | 'warn' | 'info';

export interface EventLogEntry {
  day: number;
  event: string;
  kind?: FeedKind;
  tone?: FeedTone;
  /** City where it happened */
  city?: string;
  /** Short effect chips, e.g. "+$12K", "-10 HP" */
  chips?: string[];
  cashLost?: number;
  healthLost?: number;
}

// ---- Lenders ----

export interface Lender {
  id: string;
  name: string;
  /** Short role line: "Neighborhood loan shark" */
  title: string;
  emoji: string;
  /** Net worth needed before they'll take your call */
  minNetWorth: number;
  /** Most they'll lend, in dollars */
  maxLoan: number;
  /** Share of your net worth they'll lend */
  netWorthRatio: number;
  /** Daily interest */
  rate: number;
  /** Days until the loan is due */
  termDays: number;
  blurb: string;
  /** How collection goes when you're late */
  collectors: string;
  /** Encounter their collectors use (built at runtime and scaled) */
  enforcer: { name: string; emoji: string; hp: number; damage: number; accuracy: number };
  messages: { due: string; late: string; hunt: string; paid: string };
}

export interface LoanState {
  lenderId: string;
  principal: number;
  rate: number;
  borrowedDay: number;
  dueDay: number;
  /** Times you've been collected on for this loan */
  strikes: number;
  /** Extensions bought on this loan */
  extensions: number;
}

export interface SecurityTier {
  level: number;
  name: string;
  emoji: string;
  price: number;
  /** Daily upkeep */
  upkeep: number;
  /** Extra damage your people deal each round */
  damage: number;
  /** Share of incoming damage they soak */
  reduction: number;
  description: string;
}

// ---- Story events (storylets) ----

export type StoryTone = 'safe' | 'risky' | 'bold' | 'neutral';

export interface StoryChoiceView {
  label: string;
  /** Odds, cost or consequence shown under the label */
  hint?: string;
  tone?: StoryTone;
  disabled?: boolean;
}

/** One director "beat" waiting for later (court date, retaliation, payout) */
export interface ScheduledBeat {
  id: string;
  day: number;
  data?: Record<string, any>;
}

export interface DirectorState {
  /** Days since the last beat that asked something of you */
  quietDays: number;
  /** Last day each storylet fired, for cooldowns */
  lastFired: Record<string, number>;
  /** Storylets that already ran (for once-only stories) */
  done: string[];
  /** Follow-ups queued by earlier choices */
  scheduled: ScheduledBeat[];
  /** Total beats so far */
  beats: number;
  /** Persistent story flags (reputation, grudges, favors) */
  flags: Record<string, any>;
  /** Storylines in progress or finished, by arc id */
  arcs?: Record<string, ArcProgress>;
  /** Last day a storyline chapter fired (keeps chapters from stacking up) */
  lastArcDay?: number;
}

/** Where you are in one storyline */
export interface ArcProgress {
  /** Last chapter you played (0 = not started) */
  chapter: number;
  status: 'active' | 'done';
  /** Which ending you got, once it's done */
  ending?: string;
  /** Day of the latest chapter */
  day: number;
  /** One line per chapter, as you played it */
  log: { day: number; chapter: number; text: string }[];
  /** What the story is waiting on, shown in the Story tab */
  next?: string;
}

export type Pace = 'chill' | 'street' | 'warzone';

export interface GameState {
  mode: 'classic' | 'endless';
  day: number;
  maxDays: number;
  cash: number;
  debt: number;
  bank: number;
  health: number;
  maxHealth: number;
  armor: number;
  inventorySize: number;
  inventory: Record<string, number>;
  location: Location;
  prices: Record<string, number>;
  purity: Record<string, number>;
  /** Sparkline data for the current city (prices on previous visits/days) */
  priceHistory: Record<string, number[]>;
  /** Per-city price memory, advanced lazily when you look at a city */
  markets?: Record<string, MarketMemory>;
  /** Purity of the stock you're holding (weighted average of what you bought or cooked) */
  stockPurity?: Record<string, number>;
  /** Net-worth milestones already announced */
  milestones?: number[];
  kingpin?: boolean;
  retired?: boolean;
  weapon: Weapon;
  ammo: number;
  properties: Record<string, string[]>;
  totalPropertyIncome: number;
  teammates: TeammateInstance[];
  dealers: Record<string, DealerState>;
  loanTier: number;
  loansRepaid: number;
  totalDrugsMoved: number;
  heat: number;
  governmentStrikes: number;
  totalBuys: number;
  totalSells: number;
  totalProfit: number;
  highestCash: number;
  kills: number;
  stats: GameStats;
  territories: Record<string, Territory>;
  consignments: ConsignmentDeal[];
  dealersKilled: number;
  heatReduceUses: number;
  combat: CombatState | null;
  costBasis: Record<string, CostBasisEntry>;
  sessionHighLow: Record<string, SessionHighLow>;
  eventsLog: EventLogEntry[];
  gameOver: boolean;
  gameOverReason: string;
  score: number;
  // Optional fields set by city items / loans
  currentInterestRate?: number | null;
  /** What you borrowed — loan shark thresholds scale with it */
  loanPrincipal?: number;
  hasBribeKit?: boolean;
  hasSpeedBoat?: boolean;
  medkitsUsedToday?: number;
  lastMedkitDay?: number;
  cityDays: Record<string, number>;
  loanGraceDays: number;
  priceTips: Record<string, { prices: Record<string, number>; day: number }>;

  // v0.7: director, lenders, security, feed
  pace?: Pace;
  director?: DirectorState;
  /** The loan you're carrying (null when debt-free) */
  loan?: LoanState | null;
  /** Lenders you've stiffed — they send people until you pay */
  lenderHostility?: Record<string, number>;
  /** Lenders you've repaid on time (better terms next time) */
  lenderRep?: Record<string, number>;
  /** 0 = none; see SECURITY_TIERS */
  security?: number;
  /** Events waiting for a decision when the game was saved */
  pendingEvents?: GameEvent[];
  /** How many feed entries you've seen */
  feedSeen?: number;
  /** How many storyline journal lines you've seen (drives the dot on the Story tab) */
  storySeen?: number;

  // Manufacturing / Cooking (added by cook lab feature — optional until fully implemented)
  cookJobs?: CookJob[];
  precursorInventory?: Record<string, number>;
  labLevels?: Record<string, number>;
  totalCooks?: number;
  precursorPrices?: Record<string, number>;

  // Dynamic cooldown keys for heat reduction items
  [key: `lastHeatReduce_${string}`]: number | undefined;
  // Serialization helper
  locationId?: string;
}

// ---- Action result types ----

export interface ActionResult {
  success: boolean;
  message: string;
  flavorMessage?: string;
}

export interface TravelResult extends ActionResult {
  events: GameEvent[];
}

export interface CombatActionResult {
  result: 'win' | 'fled' | 'bribed' | 'surrendered' | 'continue';
  log: string[];
  encounter?: EncounterType;
  /** Damage dealt/taken this round, for hit animations */
  dealt?: number;
  taken?: number;
}

export interface EventChoice {
  label: string;
  effect: string;
  params?: Record<string, any>;
  hint?: string;
  tone?: StoryTone;
  disabled?: boolean;
}

export interface GameEvent {
  type: string;
  title: string;
  message: string;
  details?: string[];
  encounter?: EncounterType;
  choices?: EventChoice[];
  /** Feed category and small label above the title ("STREET · MIAMI") */
  kind?: FeedKind;
  kicker?: string;
  icon?: string;
  /** Storylet that produced it, and the numbers it was dealt */
  storyId?: string;
  storyData?: Record<string, any>;
  /** Choice index used by "skip" (the cautious option) */
  defaultChoice?: number;
  /** Illustration drawn at the top of the card (see scenes.ts) */
  scene?: string;
  /** Storyline this card belongs to */
  arc?: { id: string; title: string; who: string; chapter: number; of: number; color: string };
}

/** What a decision did — shown on the outcome card and logged to the feed */
export interface ChoiceOutcome {
  message: string;
  events?: GameEvent[];
  tone?: FeedTone;
  chips?: string[];
}

export interface InteractResult extends ActionResult {
  status?: string;
  combat?: boolean;
}

// ---- High score ----

export interface HighScoreEntry {
  name: string;
  score: number;
  mode: string;
  days: number;
  date: string;
}

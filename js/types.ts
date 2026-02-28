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

export interface PlugType {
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
}

export interface GovernmentStrikeEvent {
  id: string;
  title: string;
  message: string;
  effect: string;
  cashLoss: number;
  healthLoss: number;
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

// ---- Game state types ----

export interface CostBasisEntry {
  totalCost: number;
  totalQty: number;
}

export interface DealerState {
  status: 'neutral' | 'allied' | 'hostile' | 'defeated';
  lastInteraction: number;
}

export interface PlugInstance {
  id: string;
  type: string;
  name: string;
  location: string;
  drugId: string | null;
  drugQty: number;
  earnings: number;
  daysActive: number;
  status: 'idle' | 'working' | 'busted' | 'fled';
  stolenEarnings?: number;
  huntAvailable?: boolean;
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
}

export interface SessionHighLow {
  high: number;
  low: number;
}

export interface NetWorthEntry {
  day: number;
  value: number;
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
}

export interface Territory {
  dealerId: string;
  discount: number;
}

export interface EventLogEntry {
  day: number;
  event: string;
  cashLost?: number;
  healthLost?: number;
}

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
  priceHistory: Record<string, number[]>;
  weapon: Weapon;
  ammo: number;
  properties: Record<string, string[]>;
  totalPropertyIncome: number;
  plugs: PlugInstance[];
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
  hasBribeKit?: boolean;
  hasSpeedBoat?: boolean;
  medkitsUsedToday?: number;
  lastMedkitDay?: number;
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
  result: 'win' | 'fled' | 'bribed' | 'continue';
  log: string[];
  encounter?: EncounterType;
}

export interface GameEvent {
  type: string;
  title: string;
  message: string;
  details?: string[];
  encounter?: EncounterType;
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

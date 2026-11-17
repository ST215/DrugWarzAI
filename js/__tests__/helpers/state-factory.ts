import { DRUGS, LOCATIONS, WEAPONS, NPC_DEALERS, GAME_CONFIG } from '../../data.ts';

/**
 * Creates a deterministic game state for testing.
 * No Math.random calls — all values are fixed at midpoints.
 */
export function createTestState(overrides: Record<string, any> = {}) {
  const atlanta = LOCATIONS.find(l => l.id === 'atlanta')!;
  const config = GAME_CONFIG.classic;

  // Deterministic prices at midpoint of min/max range
  const prices: Record<string, number> = {};
  for (const drug of DRUGS) {
    prices[drug.id] = Math.round((drug.minPrice + drug.maxPrice) / 2);
  }

  // Deterministic purity at 70 for all drugs
  const purity: Record<string, number> = {};
  for (const drug of DRUGS) {
    purity[drug.id] = 70;
  }

  // Held stock defaults to the same 70% purity
  const stockPurity: Record<string, number> = { ...purity };

  const state: any = {
    mode: 'classic',
    day: 1,
    maxDays: config.maxDays,
    cash: config.startingCash,
    debt: config.startingDebt,
    bank: 0,
    health: config.startingHealth,
    maxHealth: 100,
    armor: 0,
    inventorySize: config.inventorySize,
    inventory: {},
    location: atlanta,
    prices,
    purity,
    stockPurity,
    priceHistory: {},
    markets: {},
    milestones: [],
    weapon: WEAPONS[1], // switchblade (starting weapon)
    ammo: 0,
    properties: {},
    totalPropertyIncome: 0,
    teammates: [],
    dealers: Object.fromEntries(
      NPC_DEALERS.map(d => [d.id, { status: 'neutral', lastInteraction: 0 }])
    ),
    loanTier: 0,
    loansRepaid: 0,
    totalDrugsMoved: 0,
    heat: 0,
    governmentStrikes: 0,
    totalBuys: 0,
    totalSells: 0,
    totalProfit: 0,
    highestCash: config.startingCash,
    kills: 0,
    stats: {
      netWorthHistory: [],
      totalRevenue: 0,
      totalSpent: 0,
      drugsSold: 0,
      drugsBought: 0,
      biggestTrade: 0,
      citiesVisited: [],
      combatsWon: 0,
      combatsLost: 0,
      combatsFled: 0,
      daysInCity: 0,
      wealthEventsTriggered: 0,
      strikeRecords: [],
      totalCooks: 0,
      cookedDrugsProduced: 0,
      cookDisasters: 0,
    },
    territories: {},
    consignments: [],
    cityDays: {},
    loanGraceDays: 0,
    priceTips: {},
    dealersKilled: 0,
    heatReduceUses: 0,
    combat: null,
    costBasis: {},
    sessionHighLow: {},
    eventsLog: [],
    gameOver: false,
    gameOverReason: '',
    score: 0,
    // Manufacturing
    cookJobs: [],
    precursorInventory: {},
    labLevels: {},
    totalCooks: 0,
    precursorPrices: {},
  };

  const merged = { ...state, ...overrides };
  // A debt always comes with a loan record in a real game (createGameState, loadGame)
  if (merged.debt > 0 && merged.loan === undefined) {
    merged.loan = { lenderId: 'vinnie', principal: merged.debt, rate: 0.1, borrowedDay: 1, dueDay: 11, strikes: 0, extensions: 0 };
  }
  return merged;
}

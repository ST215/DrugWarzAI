import { describe, it, expect, beforeEach } from 'bun:test';
import {
  renderTitleScreen,
  renderMarket,
  renderHUD,
  renderTravel,
  renderFinance,
  renderStats,
  renderGameNav,
} from '../../js/ui.ts';
import { createTestState } from './helpers/state-factory.ts';

let container: HTMLElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

describe('renderTitleScreen', () => {
  it('contains "New Game" text', () => {
    const handlers = { hasSave: false, onNewGame: () => {}, onContinue: () => {}, onHighScores: () => {}, onHelp: () => {} };
    renderTitleScreen(container, handlers);
    expect(container.innerHTML).toContain('New Game');
  });

  it('calls onNewGame handler on New Game button click', () => {
    let called = false;
    const handlers = { hasSave: false, onNewGame: () => { called = true; }, onContinue: () => {}, onHighScores: () => {}, onHelp: () => {} };
    renderTitleScreen(container, handlers);
    const btn = container.querySelector('#btn-new-game') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    btn?.click();
    expect(called).toBe(true);
  });
});

describe('renderMarket', () => {
  it('renders a row per drug', () => {
    const state = createTestState();
    const handlers = { onBuy: () => {}, onSell: () => {} };
    renderMarket(container, state, handlers);
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(12);
  });

  it('shows buy and sell buttons', () => {
    const state = createTestState();
    const handlers = { onBuy: () => {}, onSell: () => {} };
    renderMarket(container, state, handlers);
    expect(container.innerHTML).toContain('Buy');
    expect(container.innerHTML).toContain('Sell');
  });
});

describe('renderHUD', () => {
  it('displays cash amount', () => {
    const state = createTestState();
    renderHUD(container, state);
    expect(container.innerHTML).toContain('2,000');
  });

  it('displays health', () => {
    const state = createTestState();
    renderHUD(container, state);
    expect(container.innerHTML).toContain('100');
  });

  it('displays day', () => {
    const state = createTestState();
    renderHUD(container, state);
    expect(container.innerHTML).toContain('1');
  });

  it('displays location name', () => {
    const state = createTestState();
    renderHUD(container, state);
    expect(container.innerHTML).toContain('Atlanta');
  });
});

describe('renderTravel', () => {
  it('renders location cards', () => {
    const state = createTestState();
    const handlers = { onTravel: () => {}, onStayNight: () => {} };
    renderTravel(container, state, handlers);
    const cards = container.querySelectorAll('.location-card');
    expect(cards.length).toBeGreaterThan(0);
  });
});

describe('renderFinance', () => {
  it('shows debt amount', () => {
    const state = createTestState();
    const handlers = { onDeposit: () => {}, onWithdraw: () => {}, onPayDebt: () => {}, onBorrowLoan: () => {} };
    renderFinance(container, state, handlers);
    expect(container.innerHTML).toContain('5,500');
  });

  it('shows bank amount', () => {
    const state = createTestState({ bank: 10000 });
    const handlers = { onDeposit: () => {}, onWithdraw: () => {}, onPayDebt: () => {}, onBorrowLoan: () => {} };
    renderFinance(container, state, handlers);
    expect(container.innerHTML).toContain('10,000');
  });
});

describe('renderStats', () => {
  it('renders without throwing', () => {
    const state = createTestState();
    expect(() => renderStats(container, state)).not.toThrow();
  });
});

describe('renderGameNav', () => {
  it('highlights active tab', () => {
    const handlers = { onTabChange: () => {} };
    renderGameNav(container, 'market', handlers);
    const activeBtn = container.querySelector('.nav-btn.active');
    expect(activeBtn).toBeTruthy();
  });
});

describe('trade sheet', () => {
  it('opens on buy with max affordable and confirms that quantity', async () => {
    const { renderTradeSheet, getMaxBuy } = await import('../../js/ui.ts');
    const state = createTestState({ cash: 7000 });
    let got = null as [string, number] | null;
    renderTradeSheet(container, state, 'weed', 'buy', { onConfirm: (s, q) => { got = [s, q]; }, onClose: () => {} });
    expect(getMaxBuy(state, 'weed')).toBe(10);
    (container.querySelector('#ts-confirm') as HTMLButtonElement).click();
    expect(got).toEqual(['buy', 10]);
  });

  it('presets and steppers change the quantity without rebuilding inputs', async () => {
    const { renderTradeSheet } = await import('../../js/ui.ts');
    const state = createTestState({ cash: 7000 });
    renderTradeSheet(container, state, 'weed', 'buy', { onConfirm: () => {}, onClose: () => {} });
    const input = container.querySelector('#ts-qty') as HTMLInputElement;
    (container.querySelector('[data-set="5"]') as HTMLButtonElement).click();
    expect(input.value).toBe('5');
    (container.querySelector('[data-step="-1"]') as HTMLButtonElement).click();
    expect(container.querySelector('#ts-qty')).toBe(input);
    expect(input.value).toBe('4');
    expect(container.querySelector('#ts-confirm')!.textContent).toBe('Buy 4');
  });

  it('opens on sell for drugs you hold', async () => {
    const { renderTradeSheet } = await import('../../js/ui.ts');
    const state = createTestState({ inventory: { weed: 6 } });
    renderTradeSheet(container, state, 'weed', 'sell', { onConfirm: () => {}, onClose: () => {} });
    expect(container.querySelector('#ts-confirm')!.textContent).toBe('Sell 6');
  });
});

describe('market', () => {
  it('row tap opens the trade sheet on the right side', () => {
    const state = createTestState({ inventory: { acid: 2 } });
    const calls: [string, string][] = [];
    renderMarket(container, state, { onOpenTrade: (d: string, side: string) => calls.push([d, side]) });
    (container.querySelector('tr[data-drug="acid"] .drug-name') as HTMLElement).click();
    (container.querySelector('tr[data-drug="weed"] .drug-name') as HTMLElement).click();
    expect(calls).toEqual([['acid', 'sell'], ['weed', 'buy']]);
  });

  it('held drugs are listed first', () => {
    const state = createTestState({ inventory: { weed: 2 } });
    renderMarket(container, state, {});
    expect(container.querySelector('tbody tr')!.getAttribute('data-drug')).toBe('weed');
  });
});

describe('plugs tab', () => {
  it('allied plug in your city offers bulk, front, buyout and betray', async () => {
    const { renderDealers } = await import('../../js/ui.ts');
    const { LOCATIONS } = await import('../../js/data.ts');
    const state = createTestState({ location: LOCATIONS.find(l => l.id === 'medellin'), cash: 1_000_000 });
    state.dealers.escobar = { status: 'allied', lastInteraction: 0, trust: 60 };
    renderDealers(container, state, {});
    expect(container.querySelector('[data-dealer-bulk="escobar"]')).toBeTruthy();
    expect(container.querySelector('[data-dealer-consign="escobar"]')).toBeTruthy();
    expect((container.querySelector('[data-dealer-buyout="escobar"]') as HTMLButtonElement).disabled).toBe(false);
    expect(container.querySelector('[data-dealer-confront="escobar"]')!.textContent).toContain('Betray');
  });

  it('hostile plugs can be offered peace from anywhere', async () => {
    const { renderDealers } = await import('../../js/ui.ts');
    const state = createTestState({ cash: 100_000 });
    state.dealers.ghost.status = 'hostile';
    renderDealers(container, state, {});
    expect(container.querySelector('[data-dealer-peace="ghost"]')).toBeTruthy();
  });

  it('shows territory with an expand button', async () => {
    const { renderDealers } = await import('../../js/ui.ts');
    const { claimTerritory } = await import('../../js/game.ts');
    const state = createTestState({ cash: 1_000_000 });
    claimTerritory(state, 'professor');
    renderDealers(container, state, {});
    expect(container.querySelector('[data-territory-upgrade="portland"]')).toBeTruthy();
    expect(container.innerHTML).toContain('1/8 plug cities');
  });
});

describe('combat screen', () => {
  it('offers surrender and shows escape odds', async () => {
    const { renderCombat } = await import('../../js/ui.ts');
    const { ENCOUNTER_TYPES } = await import('../../js/data.ts');
    const overlay = document.createElement('div');
    overlay.innerHTML = '<div class="event-modal"></div>';
    const enc = ENCOUNTER_TYPES.find(e => e.id === 'police_chase')!;
    const state = createTestState();
    state.combat = { encounter: enc, enemyHP: 35, enemyMaxHP: 35, playerTurn: true, log: [], resolved: false, result: null, fleeAttempts: 0 };
    renderCombat(overlay, state);
    expect(overlay.querySelector('#combat-surrender')).toBeTruthy();
    expect(overlay.querySelector('#combat-run')!.textContent).toContain('85%');
  });
});

describe('crew tab', () => {
  it('warns about uncollected cash and flight risk', async () => {
    const { renderTeammates } = await import('../../js/ui.ts');
    const state = createTestState();
    state.teammates = [{ id: 'a', type: 'runner', name: 'Rico', location: 'atlanta', drugId: 'weed', drugQty: 5, earnings: 20000, daysActive: 2, status: 'working', tenure: 2, unpaidDays: 0 }];
    renderTeammates(container, state, {});
    expect(container.querySelector('.flight-risk')!.textContent).toContain('uncollected');
  });
});

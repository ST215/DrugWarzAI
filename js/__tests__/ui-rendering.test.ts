// @vitest-environment happy-dom

import { describe, it, expect, beforeEach } from 'vitest';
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

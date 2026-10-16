import { describe, it, expect } from 'bun:test';
import {
  payDebt,
  borrowLoan,
  depositBank,
  withdrawBank,
} from '../../js/game.ts';
import { createTestState } from './helpers/state-factory.ts';

// Default test state: cash=2000, debt=5500, bank=0

describe('payDebt', () => {
  it('reduces debt and cash by the payment amount', () => {
    const state = createTestState();
    const result = payDebt(state, 1000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(1000);
    expect(state.debt).toBe(4500);
  });

  it('fully pays off debt, increments loansRepaid, and clears interest rate', () => {
    const state = createTestState({ debt: 500, currentInterestRate: 0.10 });
    const result = payDebt(state, 500);
    expect(result.success).toBe(true);
    expect(state.debt).toBe(0);
    expect(state.loansRepaid).toBe(1);
    expect(state.currentInterestRate).toBeNull();
  });

  it('caps payment at available cash when cash < amount', () => {
    const state = createTestState(); // cash=2000, debt=5500
    const result = payDebt(state, 9999);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(0);
    expect(state.debt).toBe(3500); // 5500 - 2000
  });

  it('caps payment at remaining debt when debt < amount and cash', () => {
    const state = createTestState({ cash: 10000, debt: 3000 });
    const result = payDebt(state, 5000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(7000); // 10000 - 3000
    expect(state.debt).toBe(0);
    expect(state.loansRepaid).toBe(1);
  });

  it('returns failure when cash is 0 and debt is 0', () => {
    const state = createTestState({ cash: 0, debt: 0 });
    const result = payDebt(state, 1000);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(0);
    expect(state.debt).toBe(0);
  });
});

describe('borrowLoan', () => {
  it('fails when the player already has existing debt', () => {
    const state = createTestState(); // debt=5500
    const result = borrowLoan(state, 10000);
    expect(result.success).toBe(false);
  });

  it('rejects loan below $5K minimum', () => {
    const state = createTestState({ debt: 0, cash: 50000 });
    const result = borrowLoan(state, 3000);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/minimum/i);
  });

  it('rejects loan exceeding max based on net worth', () => {
    // net worth = cash(10000) + bank(0) + inventoryValue(0) - debt(0) = 10000
    // max loan = max(5000, 10000*0.5) = 5000
    const state = createTestState({ debt: 0, cash: 10000 });
    const result = borrowLoan(state, 10000);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/max loan/i);
  });

  it('successfully borrows and sets debt with dynamic interest rate', () => {
    const state = createTestState({ debt: 0, cash: 100000 });
    // net worth = 100000, max loan = 50000
    const result = borrowLoan(state, 20000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(120000); // 100000 + 20000
    expect(state.debt).toBe(20000);
    // Only Vinnie lends at $100K net worth: 10% a day, due in 10 days
    expect(state.currentInterestRate).toBeCloseTo(0.10, 2);
    expect(state.loan.lenderId).toBe('vinnie');
    expect(state.loan.dueDay).toBe(state.day + 10);
  });

  it('bigger lenders unlock with net worth', () => {
    const state = createTestState({ debt: 0, cash: 5000000 });
    // $5M net worth reaches Meridian Holdings (3.5%/day), the cheapest that covers $1M
    const result = borrowLoan(state, 1000000);
    expect(result.success).toBe(true);
    expect(state.debt).toBe(1000000);
    expect(state.loan.lenderId).toBe('meridian');
  });
});

describe('depositBank', () => {
  it('moves cash to bank with 20% laundering fee', () => {
    const state = createTestState(); // cash=2000, bank=0
    const result = depositBank(state, 800);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(1200); // 2000 - 800
    // fee = round(800 * 0.2) = 160, net = 640
    expect(state.bank).toBe(640);
    expect(result.message).toMatch(/laundering fee/);
  });

  it('caps deposit at available cash', () => {
    const state = createTestState(); // cash=2000
    const result = depositBank(state, 5000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(0);
    // fee = round(2000 * 0.2) = 400, net = 1600
    expect(state.bank).toBe(1600);
  });

  it('fails when player has no cash', () => {
    const state = createTestState({ cash: 0 });
    const result = depositBank(state, 1000);
    expect(result.success).toBe(false);
    expect(state.bank).toBe(0);
  });
});

describe('withdrawBank', () => {
  it('moves bank to cash', () => {
    const state = createTestState({ bank: 3000 }); // cash=2000
    const result = withdrawBank(state, 1500);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(3500);
    expect(state.bank).toBe(1500);
  });

  it('fails when bank is empty', () => {
    const state = createTestState(); // bank=0
    const result = withdrawBank(state, 500);
    expect(result.success).toBe(false);
    expect(state.cash).toBe(2000);
    expect(state.bank).toBe(0);
  });
});

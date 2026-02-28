import { describe, it, expect } from 'vitest';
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

  it('tier 0 ($10K) requires loansRepaid >= 1', () => {
    const state = createTestState({ debt: 0, loansRepaid: 0 });
    const result = borrowLoan(state, 10000);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/repay/i);
  });

  it('tier 1 ($25K) requires netWorth >= 20000', () => {
    // net worth = cash + bank + inventoryValue - debt
    // With debt=0, cash=10000, bank=0 → netWorth=10000 < 20000
    const state = createTestState({ debt: 0, loansRepaid: 1, cash: 10000 });
    const result = borrowLoan(state, 25000);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/20K/);
  });

  it('successfully borrows tier 0 loan and sets debt, loanTier, and interest rate', () => {
    const state = createTestState({ debt: 0, loansRepaid: 1, cash: 500 });
    const result = borrowLoan(state, 10000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(10500); // 500 + 10000
    expect(state.debt).toBe(10000);
    expect(state.loanTier).toBe(1); // tierIndex 0 + 1
    expect(state.currentInterestRate).toBe(0.12);
  });

  it('returns failure for an invalid loan amount', () => {
    const state = createTestState({ debt: 0, loansRepaid: 1 });
    const result = borrowLoan(state, 7777);
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/invalid/i);
  });
});

describe('depositBank', () => {
  it('moves cash to bank with 30% laundering fee', () => {
    const state = createTestState(); // cash=2000, bank=0
    const result = depositBank(state, 800);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(1200); // 2000 - 800
    // fee = round(800 * 0.3) = 240, net = 560
    expect(state.bank).toBe(560);
    expect(result.message).toMatch(/laundering fee/);
  });

  it('caps deposit at available cash', () => {
    const state = createTestState(); // cash=2000
    const result = depositBank(state, 5000);
    expect(result.success).toBe(true);
    expect(state.cash).toBe(0);
    // fee = round(2000 * 0.3) = 600, net = 1400
    expect(state.bank).toBe(1400);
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

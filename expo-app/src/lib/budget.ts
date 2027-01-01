import { cents } from './basket.ts';

export type BudgetState = {
  /** Rand left, negative when over. */
  left: number;
  /** Share of the budget that is used, from 0 to 1. */
  used: number;
  level: 'ok' | 'near' | 'over';
};

const NEAR = 0.9;

export function budgetState(total: number, budget: number): BudgetState {
  const left = (cents(budget) - cents(total)) / 100;
  const used = total / budget;
  return {
    left,
    used: Math.min(used, 1),
    level: left < 0 ? 'over' : used >= NEAR ? 'near' : 'ok',
  };
}

/** How much more the till charged than the shelf prices, by receipt. Negative means less. */
export function tillDifference(receiptTotal: number, tillTotal: number) {
  return (cents(tillTotal) - cents(receiptTotal)) / 100;
}

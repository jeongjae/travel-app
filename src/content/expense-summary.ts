import type { ExpenseCost, ExpenseCurrency, FieldRecord } from '../contracts/v2/index';
import { actualChains } from './field-rules';

export const EXPENSE_CURRENCIES: readonly ExpenseCurrency[] = ['KRW', 'JPY', 'USD', 'EUR', 'CNY'];

export type CurrencyTotal = {
  currency: ExpenseCurrency;
  amount: number;
};

export type ExpenseSummary = {
  /** 날짜('YYYY-MM-DD' 또는 'unknown')별 통화별 합계. */
  byDate: Map<string, CurrencyTotal[]>;
  /** 여행 전체 통화별 합계(환율 환산 없음). */
  total: CurrencyTotal[];
  /** 경비가 입력된 최신 대표 기록 건수. */
  count: number;
};

/**
 * 금액 입력 문자열을 파싱한다. 빈 문자열이면 경비 삭제(`null`)로 본다.
 * 쉼표·공백은 제거하고 0보다 큰 유한 숫자만 허용한다.
 */
export function parseExpenseInput(
  rawAmount: string,
  currency: ExpenseCurrency,
): { ok: true; cost: ExpenseCost | null } | { ok: false; error: string } {
  const cleaned = rawAmount.replace(/[,\s]+/g, '');
  if (!cleaned) {
    return { ok: true, cost: null };
  }
  // 숫자와 소수점만 받는다(`1e3`, `0x10` 같은 표기는 오타로 본다). 반올림한 뒤에 0보다 큰지 본다.
  const amount = /^\d+(\.\d*)?$|^\.\d+$/.test(cleaned) ? Math.round(Number(cleaned) * 100) / 100 : Number.NaN;
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: '금액은 0보다 큰 숫자로 입력하세요.' };
  }
  return { ok: true, cost: { amount, currency } };
}

export function formatExpenseCost(cost: ExpenseCost): string {
  const formatted = cost.amount.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  return `${formatted} ${cost.currency}`;
}

export function formatCurrencyTotals(totals: readonly CurrencyTotal[]): string {
  return totals.map((item) => formatExpenseCost(item)).join(' · ');
}

function toOrderedTotals(map: Map<ExpenseCurrency, number>): CurrencyTotal[] {
  const result: CurrencyTotal[] = [];
  for (const currency of EXPENSE_CURRENCIES) {
    const sum = map.get(currency);
    if (sum !== undefined && sum > 0) {
      result.push({ currency, amount: Math.round(sum * 100) / 100 });
    }
  }
  return result;
}

/**
 * 실제 기록 목록에서 정정 체인의 최신본만 사용해 날짜별·통화별 합계와 전체 합계를 계산한다.
 * 환율 환산·예산·정산은 하지 않으며 통화별로 분리해 합산한다.
 */
export function summarizeExpenses(records: readonly FieldRecord[]): ExpenseSummary {
  const byDateMaps = new Map<string, Map<ExpenseCurrency, number>>();
  const totalMap = new Map<ExpenseCurrency, number>();
  let count = 0;

  for (const chain of actualChains([...records])) {
    const latest = chain.at(-1);
    if (!latest || latest.payload.outcome === 'skipped' || !latest.payload.cost) {
      continue;
    }
    count += 1;
    const { amount, currency } = latest.payload.cost;
    const dateKey = latest.payload.time.start.date ?? 'unknown';
    const dayMap = byDateMaps.get(dateKey) ?? new Map<ExpenseCurrency, number>();
    dayMap.set(currency, (dayMap.get(currency) ?? 0) + amount);
    byDateMaps.set(dateKey, dayMap);
    totalMap.set(currency, (totalMap.get(currency) ?? 0) + amount);
  }

  const byDate = new Map<string, CurrencyTotal[]>();
  for (const [dateKey, dayMap] of byDateMaps.entries()) {
    byDate.set(dateKey, toOrderedTotals(dayMap));
  }

  return {
    byDate,
    total: toOrderedTotals(totalMap),
    count,
  };
}

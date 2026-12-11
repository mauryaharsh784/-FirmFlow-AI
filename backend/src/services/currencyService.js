const { query } = require('../config/db');

async function findDirectRate(fromCurrency, toCurrency, firmId) {
  // 1. Firm-specific override first
  if (firmId) {
    const firmRates = await query(
      `SELECT rate, is_demo_rate FROM exchange_rates
       WHERE firm_id = ? AND from_currency = ? AND to_currency = ?
       ORDER BY effective_date DESC, id DESC LIMIT 1`,
      [firmId, fromCurrency, toCurrency]
    );
    if (firmRates.length) {
      return { rate: Number(firmRates[0].rate), isDemoRate: Boolean(firmRates[0].is_demo_rate) };
    }
  }

  // 2. Global rate fallback
  const globalRates = await query(
    `SELECT rate, is_demo_rate FROM exchange_rates
     WHERE firm_id IS NULL AND from_currency = ? AND to_currency = ?
     ORDER BY effective_date DESC, id DESC LIMIT 1`,
    [fromCurrency, toCurrency]
  );
  if (globalRates.length) {
    return { rate: Number(globalRates[0].rate), isDemoRate: Boolean(globalRates[0].is_demo_rate) };
  }

  return null;
}

async function getExchangeRate(fromCurrency, toCurrency, firmId = null) {
  const from = String(fromCurrency).toUpperCase();
  const to = String(toCurrency).toUpperCase();

  if (from === to) {
    return { rate: 1.0, isDemoRate: false };
  }

  const direct = await findDirectRate(from, to, firmId);
  if (direct) return direct;

  const inverse = await findDirectRate(to, from, firmId);
  if (inverse && inverse.rate > 0) {
    return {
      rate: Number((1 / inverse.rate).toFixed(6)),
      isDemoRate: inverse.isDemoRate,
    };
  }

  // Triangulate via USD
  if (from !== 'USD' && to !== 'USD') {
    const toUsd = await findDirectRate(from, 'USD', firmId)
      || (await findDirectRate('USD', from, firmId).then((r) => (r ? { rate: 1 / r.rate, isDemoRate: r.isDemoRate } : null)));
    const usdToTarget = await findDirectRate('USD', to, firmId)
      || (await findDirectRate(to, 'USD', firmId).then((r) => (r ? { rate: 1 / r.rate, isDemoRate: r.isDemoRate } : null)));

    if (toUsd && usdToTarget) {
      return {
        rate: Number((toUsd.rate * usdToTarget.rate).toFixed(6)),
        isDemoRate: toUsd.isDemoRate || usdToTarget.isDemoRate,
      };
    }
  }

  const err = new Error(`No exchange rate configured from ${from} to ${to}`);
  err.statusCode = 400;
  throw err;
}

async function convertToBaseCurrency(amount, fromCurrency, toCurrency, firmId = null) {
  const numericAmount = Number(amount) || 0;
  const { rate, isDemoRate } = await getExchangeRate(fromCurrency, toCurrency, firmId);
  const baseAmount = Number((numericAmount * rate).toFixed(2));
  return {
    amount: Number(numericAmount.toFixed(2)),
    exchangeRate: Number(rate.toFixed(6)),
    baseAmount,
    isDemoRate,
  };
}

async function getFirmBaseCurrency(firmId) {
  const rows = await query('SELECT base_currency_code FROM firms WHERE id = ? LIMIT 1', [firmId]);
  if (!rows.length) {
    const err = new Error('Firm not found');
    err.statusCode = 404;
    throw err;
  }
  return rows[0].base_currency_code;
}

module.exports = {
  getExchangeRate,
  convertToBaseCurrency,
  getFirmBaseCurrency,
};

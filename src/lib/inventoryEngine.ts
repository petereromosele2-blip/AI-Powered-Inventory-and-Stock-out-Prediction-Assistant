import {
  DailySeriesPoint,
  InventorySummary,
  ProductRecord,
  RiskLevel,
  SalesRecord,
  ScenarioParams,
  SERVICE_LEVEL_OPTIONS,
  SkuMetrics,
  StockProjectionPoint,
  SupplierSummary,
} from '../types/inventory';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FORECAST_WINDOW_DAYS = 56;
const FUTURE_CHART_DAYS = 28;
const STOCKOUT_SIM_DAYS = 60;

function parseIsoUtc(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00Z`);
}

function addDaysIso(dateStr: string, days: number): string {
  const dt = parseIsoUtc(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function shortDateLabel(dateStr: string): string {
  const dt = parseIsoUtc(dateStr);
  return dt.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

function weekdayIndex(dateStr: string): number {
  return parseIsoUtc(dateStr).getUTCDay(); // 0=Sun..6=Sat
}

function sampleStdDev(values: number[]): number {
  if (values.length <= 1) return 0;
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;
  const sumSq = values.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  return Math.sqrt(sumSq / (values.length - 1));
}

export function parseProductsCsv(csvText: string): ProductRecord[] {
  const lines = csvText
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    return {
      sku: cols[0],
      product: cols[1],
      category: cols[2],
      supplier: cols[3],
      unitCostGbp: Number(cols[4]),
      sellPriceGbp: Number(cols[5]),
      leadTimeDays: Number(cols[6]),
      packSize: Number(cols[7]),
      stockOnHand: Number(cols[8]),
      onOrderUnits: Number(cols[9]),
      orderDueInDays: Number(cols[10]),
    };
  });
}

export function parseSalesCsv(csvText: string): SalesRecord[] {
  const lines = csvText
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];

  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    return {
      date: cols[0],
      sku: cols[1],
      unitsSold: Number(cols[2]),
    };
  });
}

export function getZScore(serviceLevel: ScenarioParams['serviceLevel']): number {
  const found = SERVICE_LEVEL_OPTIONS.find((opt) => opt.key === serviceLevel);
  return found ? found.z : 1.65;
}

/**
 * Deterministic inventory forecasting and replenishment engine.
 * Implements exact formulas specified by the business requirements:
 * - forecast = mean units sold per weekday over the last 56 days (scaled by demand change slider)
 * - safety_stock = z * std dev of daily forecast error * sqrt(lead_time)
 * - reorder_point = forecast demand over lead time + safety_stock
 * - order_qty = max(0, demand over (lead time + 7) + safety_stock - stock_on_hand - on_order),
 *               rounded up to pack_size, only when stock_on_hand + on_order <= demand over (lead time + 7) + safety_stock
 * - risk: High (stockout within lead time counting open orders on due day),
 *         Medium (stock_on_hand + on_order <= reorder_point),
 *         Overstock (days_of_cover > 45),
 *         otherwise OK
 */
export function calculateInventory(
  products: ProductRecord[],
  sales: SalesRecord[],
  scenario: ScenarioParams
): InventorySummary {
  const salesBySku = new Map<string, SalesRecord[]>();
  for (const row of sales) {
    const bucket = salesBySku.get(row.sku);
    if (bucket) {
      bucket.push(row);
    } else {
      salesBySku.set(row.sku, [row]);
    }
  }

  for (const list of salesBySku.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date));
  }

  const allDates = [...new Set(sales.map((s) => s.date))].sort();
  const historyStartDate = allDates[0] ?? '2026-07-03';
  const historyEndDate = allDates[allDates.length - 1] ?? '2026-12-29';
  const zScore = getZScore(scenario.serviceLevel);
  const demandMultiplier = Math.max(0.1, 1 + scenario.demandChangePct / 100);

  const items: SkuMetrics[] = products.map((product) => {
    const skuSales = salesBySku.get(product.sku) ?? [];
    const last56 = skuSales.slice(-FORECAST_WINDOW_DAYS);
    const prev56 = skuSales.slice(-FORECAST_WINDOW_DAYS * 2, -FORECAST_WINDOW_DAYS);

    // 1. Mean units sold per weekday (0=Sun..6=Sat) over last 56 days
    const weekdaySums = new Array<number>(7).fill(0);
    const weekdayCounts = new Array<number>(7).fill(0);
    for (const row of last56) {
      const wd = weekdayIndex(row.date);
      weekdaySums[wd] += row.unitsSold;
      weekdayCounts[wd] += 1;
    }

    const weekdayMeansBaseline = weekdaySums.map((sum, idx) =>
      weekdayCounts[idx] > 0 ? sum / weekdayCounts[idx] : 0
    );
    const weekdayMeansScenario = weekdayMeansBaseline.map(
      (mean) => mean * demandMultiplier
    );

    // 2. Daily forecast error over last 56 days (actual - weekday mean)
    const dailyErrors = last56.map(
      (row) => row.unitsSold - weekdayMeansBaseline[weekdayIndex(row.date)]
    );
    const errorStdDev = sampleStdDev(dailyErrors);

    // 3. Effective lead time and due date with supplier delay slider
    const effectiveLeadTimeDays = Math.max(
      1,
      Math.round(product.leadTimeDays + scenario.supplierDelayDays)
    );
    const effectiveOrderDueInDays =
      product.onOrderUnits > 0
        ? Math.max(1, Math.round(product.orderDueInDays + scenario.supplierDelayDays))
        : 0;

    // 4. Safety stock = z * std dev of daily forecast error * sqrt(lead_time)
    const safetyStock = zScore * errorStdDev * Math.sqrt(effectiveLeadTimeDays);

    // 5. Forecast demand over upcoming lead time and lead time + 7 days
    let demandOverLeadTime = 0;
    let demandOverLeadTimePlus7 = 0;
    for (let day = 1; day <= effectiveLeadTimeDays + 7; day++) {
      const futureDate = addDaysIso(historyEndDate, day);
      const dayForecast = weekdayMeansScenario[weekdayIndex(futureDate)];
      if (day <= effectiveLeadTimeDays) {
        demandOverLeadTime += dayForecast;
      }
      demandOverLeadTimePlus7 += dayForecast;
    }

    const avgDailyForecast =
      weekdayMeansScenario.reduce((sum, v) => sum + v, 0) / 7;

    // 6. Reorder point = forecast demand over lead time + safety_stock
    const reorderPoint = demandOverLeadTime + safetyStock;

    // 7. Order qty calculation
    const targetOrderUpTo = demandOverLeadTimePlus7 + safetyStock;
    const inventoryPosition = product.stockOnHand + product.onOrderUnits;
    const shouldOrder = inventoryPosition <= targetOrderUpTo;
    const rawOrderQty = shouldOrder ? Math.max(0, targetOrderUpTo - inventoryPosition) : 0;
    const orderPacks = rawOrderQty > 0 ? Math.ceil(rawOrderQty / product.packSize) : 0;
    const orderQty = orderPacks * product.packSize;
    const orderCostGbp = orderQty * product.unitCostGbp;

    // 8. Day-by-day stock simulation (counting open orders on their due day)
    let runningStock = product.stockOnHand;
    let stockoutDayInHorizon: number | null = null;
    let runsOutInLeadTime = false;
    let lostUnitsInLeadTime = 0;

    const projectionHorizon = Math.max(FUTURE_CHART_DAYS, effectiveLeadTimeDays + 14);
    const stockProjection: StockProjectionPoint[] = [
      {
        day: 0,
        date: historyEndDate,
        label: shortDateLabel(historyEndDate),
        projectedStock: Number(runningStock.toFixed(1)),
        forecastDemand: 0,
        orderArrival: 0,
        reorderPoint: Number(reorderPoint.toFixed(1)),
        safetyStock: Number(safetyStock.toFixed(1)),
      },
    ];

    const maxSim = Math.max(STOCKOUT_SIM_DAYS, projectionHorizon);
    for (let day = 1; day <= maxSim; day++) {
      const dateStr = addDaysIso(historyEndDate, day);
      const arrival =
        product.onOrderUnits > 0 && day === effectiveOrderDueInDays
          ? product.onOrderUnits
          : 0;
      const demand = weekdayMeansScenario[weekdayIndex(dateStr)];

      runningStock += arrival;
      const preDemand = runningStock;
      runningStock -= demand;

      if (runningStock <= 0) {
        if (stockoutDayInHorizon === null) {
          stockoutDayInHorizon = day;
        }
        if (day <= effectiveLeadTimeDays) {
          runsOutInLeadTime = true;
          const shortfall = preDemand > 0 ? demand - preDemand : demand;
          lostUnitsInLeadTime += shortfall;
        }
        runningStock = 0;
      }

      if (day <= projectionHorizon) {
        stockProjection.push({
          day,
          date: dateStr,
          label: shortDateLabel(dateStr),
          projectedStock: Number(runningStock.toFixed(1)),
          forecastDemand: Number(demand.toFixed(1)),
          orderArrival: arrival,
          reorderPoint: Number(reorderPoint.toFixed(1)),
          safetyStock: Number(safetyStock.toFixed(1)),
        });
      }
    }

    const daysOfCover =
      avgDailyForecast > 0 ? product.stockOnHand / avgDailyForecast : Number.POSITIVE_INFINITY;
    const totalDaysOfCover =
      avgDailyForecast > 0
        ? inventoryPosition / avgDailyForecast
        : Number.POSITIVE_INFINITY;

    // 9. Risk classification
    let risk: RiskLevel = 'OK';
    let riskRank = 3;
    if (runsOutInLeadTime) {
      risk = 'High';
      riskRank = 0;
    } else if (inventoryPosition <= reorderPoint) {
      risk = 'Medium';
      riskRank = 1;
    } else if (daysOfCover > 45) {
      risk = 'Overstock';
      riskRank = 2;
    }

    // 10. Historical + future daily chart series
    const dailyHistory: DailySeriesPoint[] = skuSales.map((row) => ({
      date: row.date,
      label: shortDateLabel(row.date),
      weekday: DAY_NAMES[weekdayIndex(row.date)],
      actual: row.unitsSold,
      forecast: Number(weekdayMeansBaseline[weekdayIndex(row.date)].toFixed(1)),
      isForecast: false,
    }));

    for (let day = 1; day <= FUTURE_CHART_DAYS; day++) {
      const dateStr = addDaysIso(historyEndDate, day);
      dailyHistory.push({
        date: dateStr,
        label: shortDateLabel(dateStr),
        weekday: DAY_NAMES[weekdayIndex(dateStr)],
        actual: null,
        forecast: Number(weekdayMeansScenario[weekdayIndex(dateStr)].toFixed(1)),
        isForecast: true,
      });
    }

    const unitsSoldLast56Days = last56.reduce((sum, r) => sum + r.unitsSold, 0);
    const unitsSoldPrev56Days = prev56.reduce((sum, r) => sum + r.unitsSold, 0);
    const trendPct =
      unitsSoldPrev56Days > 0
        ? ((unitsSoldLast56Days - unitsSoldPrev56Days) / unitsSoldPrev56Days) * 100
        : 0;

    const unitMarginGbp = product.sellPriceGbp - product.unitCostGbp;
    const marginPct =
      product.sellPriceGbp > 0 ? (unitMarginGbp / product.sellPriceGbp) * 100 : 0;

    return {
      sku: product.sku,
      product: product.product,
      category: product.category,
      supplier: product.supplier,
      unitCostGbp: product.unitCostGbp,
      sellPriceGbp: product.sellPriceGbp,
      unitMarginGbp,
      marginPct,
      baseLeadTimeDays: product.leadTimeDays,
      effectiveLeadTimeDays,
      packSize: product.packSize,
      stockOnHand: product.stockOnHand,
      onOrderUnits: product.onOrderUnits,
      baseOrderDueInDays: product.orderDueInDays,
      effectiveOrderDueInDays,
      inventoryPosition,
      weekdayMeansBaseline,
      weekdayMeansScenario,
      avgDailyForecast,
      errorStdDev,
      zScore,
      safetyStock,
      demandOverLeadTime,
      demandOverLeadTimePlus7,
      reorderPoint,
      targetOrderUpTo,
      rawOrderQty,
      orderQty,
      orderPacks,
      orderCostGbp,
      daysOfCover,
      totalDaysOfCover,
      runsOutInLeadTime,
      stockoutDayInHorizon,
      stockoutDate: stockoutDayInHorizon ? addDaysIso(historyEndDate, stockoutDayInHorizon) : null,
      risk,
      riskRank,
      stockValueGbp: product.stockOnHand * product.unitCostGbp,
      onOrderValueGbp: product.onOrderUnits * product.unitCostGbp,
      potentialLostRevenueGbp: lostUnitsInLeadTime * product.sellPriceGbp,
      unitsSoldLast56Days,
      unitsSoldPrev56Days,
      trendPct,
      dailyHistory,
      stockProjection,
    };
  });

  // Sort default by risk severity then lowest days of cover
  items.sort((a, b) => {
    if (a.riskRank !== b.riskRank) return a.riskRank - b.riskRank;
    return a.daysOfCover - b.daysOfCover;
  });

  // Supplier rollups
  const supplierMap = new Map<string, SupplierSummary>();
  for (const item of items) {
    const existing = supplierMap.get(item.supplier) ?? {
      supplier: item.supplier,
      skuCount: 0,
      highRiskCount: 0,
      mediumRiskCount: 0,
      overstockCount: 0,
      okCount: 0,
      recommendedUnits: 0,
      recommendedSpendGbp: 0,
      stockValueGbp: 0,
      avgLeadTimeDays: 0,
    };
    existing.skuCount += 1;
    if (item.risk === 'High') existing.highRiskCount += 1;
    if (item.risk === 'Medium') existing.mediumRiskCount += 1;
    if (item.risk === 'Overstock') existing.overstockCount += 1;
    if (item.risk === 'OK') existing.okCount += 1;
    existing.recommendedUnits += item.orderQty;
    existing.recommendedSpendGbp += item.orderCostGbp;
    existing.stockValueGbp += item.stockValueGbp;
    existing.avgLeadTimeDays += item.effectiveLeadTimeDays;
    supplierMap.set(item.supplier, existing);
  }

  const suppliers: SupplierSummary[] = [...supplierMap.values()]
    .map((s) => ({
      ...s,
      avgLeadTimeDays: s.skuCount > 0 ? s.avgLeadTimeDays / s.skuCount : 0,
    }))
    .sort((a, b) => b.recommendedSpendGbp - a.recommendedSpendGbp);

  const highRiskItems = items.filter((i) => i.risk === 'High');
  const mediumRiskItems = items.filter((i) => i.risk === 'Medium');
  const okItems = items.filter((i) => i.risk === 'OK');
  const overstockItems = items.filter((i) => i.risk === 'Overstock');
  const orderItems = items.filter((i) => i.orderQty > 0);

  const finiteCovers = items
    .map((i) => i.daysOfCover)
    .filter((d) => Number.isFinite(d));
  const avgDaysOfCover =
    finiteCovers.length > 0
      ? finiteCovers.reduce((sum, d) => sum + d, 0) / finiteCovers.length
      : 0;

  return {
    asOfDate: historyEndDate,
    historyStartDate,
    historyEndDate,
    historyDays: allDates.length,
    forecastWindowDays: FORECAST_WINDOW_DAYS,
    scenario,
    totalSkus: items.length,
    highRiskCount: highRiskItems.length,
    mediumRiskCount: mediumRiskItems.length,
    okCount: okItems.length,
    overstockCount: overstockItems.length,
    skusToOrderCount: orderItems.length,
    totalOrderUnits: orderItems.reduce((sum, i) => sum + i.orderQty, 0),
    totalOrderSpendGbp: orderItems.reduce((sum, i) => sum + i.orderCostGbp, 0),
    totalStockValueGbp: items.reduce((sum, i) => sum + i.stockValueGbp, 0),
    totalOnOrderValueGbp: items.reduce((sum, i) => sum + i.onOrderValueGbp, 0),
    overstockCapitalGbp: overstockItems.reduce((sum, i) => sum + i.stockValueGbp, 0),
    highRiskRevenueAtRiskGbp: highRiskItems.reduce(
      (sum, i) => sum + i.potentialLostRevenueGbp,
      0
    ),
    avgDaysOfCover,
    suppliers,
    items,
  };
}

/**
 * Strips bulky daily time-series arrays before sending calculated results to Gemini.
 * Guarantees the language model receives ONLY deterministic calculated outputs.
 */
export function buildCompactChatPayload(summary: InventorySummary) {
  return {
    as_of_date: summary.asOfDate,
    history_window: `${summary.historyStartDate} to ${summary.historyEndDate} (${summary.historyDays} days)`,
    forecast_basis: `Weekday mean over the last ${summary.forecastWindowDays} days`,
    scenario: {
      demand_change_pct: summary.scenario.demandChangePct,
      supplier_delay_days: summary.scenario.supplierDelayDays,
      service_level_pct: Number(summary.scenario.serviceLevel),
      z_score: getZScore(summary.scenario.serviceLevel),
    },
    kpis: {
      total_skus: summary.totalSkus,
      high_risk_count: summary.highRiskCount,
      medium_risk_count: summary.mediumRiskCount,
      overstock_count: summary.overstockCount,
      ok_count: summary.okCount,
      skus_needing_order: summary.skusToOrderCount,
      total_recommended_order_units: summary.totalOrderUnits,
      total_recommended_order_spend_gbp: Number(summary.totalOrderSpendGbp.toFixed(2)),
      total_stock_value_gbp: Number(summary.totalStockValueGbp.toFixed(2)),
      total_on_order_value_gbp: Number(summary.totalOnOrderValueGbp.toFixed(2)),
      overstock_capital_gbp: Number(summary.overstockCapitalGbp.toFixed(2)),
      high_risk_revenue_at_risk_gbp: Number(summary.highRiskRevenueAtRiskGbp.toFixed(2)),
      avg_days_of_cover: Number(summary.avgDaysOfCover.toFixed(1)),
    },
    suppliers: summary.suppliers.map((s) => ({
      supplier: s.supplier,
      sku_count: s.skuCount,
      high_risk: s.highRiskCount,
      medium_risk: s.mediumRiskCount,
      overstock: s.overstockCount,
      ok: s.okCount,
      recommended_units: s.recommendedUnits,
      recommended_spend_gbp: Number(s.recommendedSpendGbp.toFixed(2)),
      stock_value_gbp: Number(s.stockValueGbp.toFixed(2)),
      avg_lead_time_days: Number(s.avgLeadTimeDays.toFixed(1)),
    })),
    skus: summary.items.map((item) => ({
      sku: item.sku,
      product: item.product,
      category: item.category,
      supplier: item.supplier,
      risk: item.risk,
      stock_on_hand: item.stockOnHand,
      on_order_units: item.onOrderUnits,
      order_due_in_days: item.effectiveOrderDueInDays,
      lead_time_days: item.effectiveLeadTimeDays,
      base_lead_time_days: item.baseLeadTimeDays,
      pack_size: item.packSize,
      unit_cost_gbp: item.unitCostGbp,
      sell_price_gbp: item.sellPriceGbp,
      margin_pct: Number(item.marginPct.toFixed(1)),
      avg_daily_forecast: Number(item.avgDailyForecast.toFixed(2)),
      weekday_forecast_sun_to_sat: item.weekdayMeansScenario.map((v) =>
        Number(v.toFixed(1))
      ),
      error_std_dev: Number(item.errorStdDev.toFixed(2)),
      safety_stock: Number(item.safetyStock.toFixed(1)),
      demand_over_lead_time: Number(item.demandOverLeadTime.toFixed(1)),
      demand_over_lead_time_plus_7: Number(item.demandOverLeadTimePlus7.toFixed(1)),
      reorder_point: Number(item.reorderPoint.toFixed(1)),
      recommended_order_qty: item.orderQty,
      recommended_order_packs: item.orderPacks,
      order_cost_gbp: Number(item.orderCostGbp.toFixed(2)),
      days_of_cover: Number.isFinite(item.daysOfCover)
        ? Number(item.daysOfCover.toFixed(1))
        : null,
      stockout_day_in_horizon: item.stockoutDayInHorizon,
      stockout_date: item.stockoutDate,
      stock_value_gbp: Number(item.stockValueGbp.toFixed(2)),
      revenue_at_risk_in_lead_time_gbp: Number(
        item.potentialLostRevenueGbp.toFixed(2)
      ),
      units_sold_last_56d: item.unitsSoldLast56Days,
      units_sold_prev_56d: item.unitsSoldPrev56Days,
      trend_56d_pct: Number(item.trendPct.toFixed(1)),
    })),
  };
}

export function exportActionListCsv(items: SkuMetrics[]): string {
  const headers = [
    'SKU',
    'Product',
    'Category',
    'Supplier',
    'Risk',
    'Stock on Hand',
    'On Order',
    'Order Due (days)',
    'Lead Time (days)',
    'Avg Daily Forecast',
    'Error Std Dev',
    'Safety Stock',
    'Reorder Point',
    'Days of Cover',
    'Stockout Day',
    'Pack Size',
    'Recommended Order Qty',
    'Packs',
    'Order Cost (GBP)',
  ];
  const rows = items.map((i) => [
    i.sku,
    `"${i.product.replace(/"/g, '""')}"`,
    i.category,
    i.supplier,
    i.risk,
    i.stockOnHand,
    i.onOrderUnits,
    i.effectiveOrderDueInDays,
    i.effectiveLeadTimeDays,
    i.avgDailyForecast.toFixed(2),
    i.errorStdDev.toFixed(2),
    i.safetyStock.toFixed(1),
    i.reorderPoint.toFixed(1),
    Number.isFinite(i.daysOfCover) ? i.daysOfCover.toFixed(1) : '',
    i.stockoutDayInHorizon ?? '',
    i.packSize,
    i.orderQty,
    i.orderPacks,
    i.orderCostGbp.toFixed(2),
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

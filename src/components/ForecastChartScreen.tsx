import { useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { InventorySummary } from '../types/inventory';
import {
  formatDaysCover,
  formatGbp,
  formatNumber,
  formatShortDate,
  formatSignedPct,
} from '../lib/formatters';
import { RiskBadge } from './RiskBadge';

interface ForecastChartScreenProps {
  summary: InventorySummary;
  selectedSku: string;
  onSelectSku: (sku: string) => void;
}

const WEEKDAY_ORDER = [
  { idx: 1, name: 'Mon' },
  { idx: 2, name: 'Tue' },
  { idx: 3, name: 'Wed' },
  { idx: 4, name: 'Thu' },
  { idx: 5, name: 'Fri' },
  { idx: 6, name: 'Sat' },
  { idx: 0, name: 'Sun' },
];

export function ForecastChartScreen({
  summary,
  selectedSku,
  onSelectSku,
}: ForecastChartScreenProps) {
  const [historyRange, setHistoryRange] = useState<'56' | '180'>('56');

  const item =
    summary.items.find((i) => i.sku === selectedSku) ?? summary.items[0];

  if (!item) return null;

  const historySlice =
    historyRange === '56'
      ? item.dailyHistory.slice(-(56 + 28))
      : item.dailyHistory;

  const firstForecastPoint = historySlice.find((p) => p.isForecast);
  const lastForecastPoint = historySlice[historySlice.length - 1];

  const weekdayData = WEEKDAY_ORDER.map((wd) => ({
    day: wd.name,
    baseline: Number(item.weekdayMeansBaseline[wd.idx].toFixed(1)),
    scenario: Number(item.weekdayMeansScenario[wd.idx].toFixed(1)),
  }));

  const orderArrivalPoint = item.stockProjection.find((p) => p.orderArrival > 0);

  return (
    <div className="space-y-6">
      {/* SKU header & selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[260px]">
            <label
              htmlFor="sku-select"
              className="block text-[11px] font-medium text-slate-500 mb-1"
            >
              Select product
            </label>
            <select
              id="sku-select"
              value={item.sku}
              onChange={(e) => onSelectSku(e.target.value)}
              className="w-full px-3 py-2 text-sm font-semibold bg-[#F4F6F8] border border-slate-200 rounded-lg text-[#14263F] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 cursor-pointer"
            >
              {summary.items.map((skuItem) => (
                <option key={skuItem.sku} value={skuItem.sku}>
                  {skuItem.sku} — {skuItem.product} ({skuItem.risk})
                </option>
              ))}
            </select>
          </div>
          <div className="pt-4 flex flex-wrap items-center gap-3">
            <RiskBadge risk={item.risk} />
            <span className="text-xs text-slate-500">
              {item.category} · {item.supplier} · Margin{' '}
              <span className="font-mono tabular-nums text-[#14263F]">
                {item.marginPct.toFixed(1)}%
              </span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F4F6F8] rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setHistoryRange('56')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              historyRange === '56'
                ? 'bg-[#14263F] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#14263F]'
            }`}
          >
            Last 56 days + forecast
          </button>
          <button
            type="button"
            onClick={() => setHistoryRange('180')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              historyRange === '180'
                ? 'bg-[#14263F] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#14263F]'
            }`}
          >
            Full 180 days + forecast
          </button>
        </div>
      </div>

      {/* Key metrics strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Stock on hand</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#14263F]">
            {formatNumber(item.stockOnHand)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {item.onOrderUnits > 0
              ? `+${item.onOrderUnits} due ${item.effectiveOrderDueInDays}d`
              : 'No open order'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Days of cover</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
              item.runsOutInLeadTime
                ? 'text-[#B42318]'
                : item.daysOfCover > 45
                ? 'text-[#5B4B9E]'
                : 'text-[#14263F]'
            }`}
          >
            {formatDaysCover(item.daysOfCover)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {item.stockoutDayInHorizon
              ? `Out ${formatShortDate(item.stockoutDate!)} (d${item.stockoutDayInHorizon})`
              : 'No stockout in 60d'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Mean forecast / day</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#eb6834]">
            {item.avgDailyForecast.toFixed(1)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            56d trend {formatSignedPct(item.trendPct)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Safety stock</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#14263F]">
            {item.safetyStock.toFixed(1)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            z={item.zScore.toFixed(2)} · σ={item.errorStdDev.toFixed(1)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Reorder point</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#14263F]">
            {item.reorderPoint.toFixed(1)}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            LT {item.effectiveLeadTimeDays}d demand: {item.demandOverLeadTime.toFixed(0)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-medium text-slate-500">Suggested order</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0F766E]">
            {item.orderQty > 0 ? formatNumber(item.orderQty) : '0'}
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
            {item.orderQty > 0
              ? `${formatGbp(item.orderCostGbp)} (${item.orderPacks}×${item.packSize})`
              : `Pack size ${item.packSize}`}
          </div>
        </div>
      </div>

      {/* Main Actual vs Forecast line chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#14263F]">
              Actual sales vs. weekday-mean forecast
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Historical actuals fitted against last 56-day weekday means, followed by a 28-day scenario forecast
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[#14263F]">
              <span className="w-4 h-0.5 bg-[#2a78d6] inline-block" aria-hidden="true" />
              Actual units sold
            </span>
            <span className="inline-flex items-center gap-2 font-medium text-[#14263F]">
              <span className="w-4 h-0.5 bg-[#eb6834] inline-block" aria-hidden="true" />
              Forecast units
            </span>
          </div>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={historySlice}
              margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              {firstForecastPoint && lastForecastPoint && (
                <ReferenceArea
                  x1={firstForecastPoint.date}
                  x2={lastForecastPoint.date}
                  fill="#eb6834"
                  fillOpacity={0.06}
                />
              )}
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => formatShortDate(d)}
                minTickGap={28}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
                width={38}
              />
              <Tooltip
                labelFormatter={(d) => {
                  const dateKey = String(d ?? '');
                  const pt = historySlice.find((p) => p.date === dateKey);
                  return `${pt ? pt.weekday + ' ' : ''}${formatShortDate(dateKey)}${
                    pt?.isForecast ? ' (forecast)' : ''
                  }`;
                }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(20,38,63,0.08)',
                }}
              />
              <ReferenceLine
                x={summary.asOfDate}
                stroke="#14263F"
                strokeDasharray="4 4"
                strokeWidth={1.25}
                label={{
                  value: 'Today',
                  position: 'top',
                  fill: '#14263F',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              />
              <Line
                type="monotone"
                dataKey="actual"
                name="Actual"
                stroke="#2a78d6"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                activeDot={{ r: 4, fill: '#2a78d6' }}
              />
              <Line
                type="monotone"
                dataKey="forecast"
                name="Forecast"
                stroke="#eb6834"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={false}
                activeDot={{ r: 4, fill: '#eb6834' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Secondary row: Projected Stock Level + Weekday Demand Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#14263F]">
              Projected stock balance (open orders counted on due day)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Lead time: {item.effectiveLeadTimeDays} days
              {orderArrivalPoint
                ? ` · Open order of ${orderArrivalPoint.orderArrival} units arrives on ${orderArrivalPoint.label} (day ${orderArrivalPoint.day})`
                : ' · No open orders scheduled'}
            </p>
          </div>
          <div className="flex-1 min-h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={item.stockProjection}
                margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  minTickGap={22}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  formatter={(value, name) => [
                    `${Number(value ?? 0).toFixed(1)} units`,
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={item.reorderPoint}
                  stroke="#B45309"
                  strokeDasharray="4 4"
                  label={{
                    value: `ROP ${item.reorderPoint.toFixed(0)}`,
                    position: 'insideTopRight',
                    fill: '#B45309',
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  y={item.safetyStock}
                  stroke="#B42318"
                  strokeDasharray="2 3"
                  label={{
                    value: `Safety ${item.safetyStock.toFixed(0)}`,
                    position: 'insideBottomRight',
                    fill: '#B42318',
                    fontSize: 11,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="projectedStock"
                  name="Projected stock"
                  stroke="#14263F"
                  strokeWidth={2}
                  fill="#0F766E"
                  fillOpacity={0.12}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#14263F]">
              Weekday demand profile
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Mean units sold per weekday over the last 56 days (8 weeks)
            </p>
          </div>
          <div className="flex-1 min-h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={weekdayData}
                margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 12, fill: '#14263F', fontWeight: 500 }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  formatter={(value, name) => [
                    `${Number(value ?? 0).toFixed(1)} units`,
                    String(name ?? ''),
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="baseline"
                  name="Baseline mean"
                  fill="#2a78d6"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="scenario"
                  name="Scenario forecast"
                  fill="#eb6834"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Deterministic formula audit card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-[#14263F] mb-3">
          Calculation audit for {item.sku} ({item.product})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-[#F4F6F8] rounded-lg p-3.5 border border-slate-200">
            <div className="text-slate-500 font-medium">Safety stock</div>
            <div className="font-mono tabular-nums text-[#14263F] font-semibold mt-1">
              {item.zScore.toFixed(2)} × {item.errorStdDev.toFixed(2)} × √{item.effectiveLeadTimeDays} ={' '}
              {item.safetyStock.toFixed(1)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              z × σ(56d error) × √(lead time)
            </div>
          </div>

          <div className="bg-[#F4F6F8] rounded-lg p-3.5 border border-slate-200">
            <div className="text-slate-500 font-medium">Reorder point</div>
            <div className="font-mono tabular-nums text-[#14263F] font-semibold mt-1">
              {item.demandOverLeadTime.toFixed(1)} + {item.safetyStock.toFixed(1)} ={' '}
              {item.reorderPoint.toFixed(1)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Lead-time demand + safety stock
            </div>
          </div>

          <div className="bg-[#F4F6F8] rounded-lg p-3.5 border border-slate-200">
            <div className="text-slate-500 font-medium">Order-up-to target (LT + 7d)</div>
            <div className="font-mono tabular-nums text-[#14263F] font-semibold mt-1">
              {item.demandOverLeadTimePlus7.toFixed(1)} + {item.safetyStock.toFixed(1)} ={' '}
              {item.targetOrderUpTo.toFixed(1)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Inventory position: {item.stockOnHand} + {item.onOrderUnits} ={' '}
              {item.inventoryPosition}
            </div>
          </div>

          <div className="bg-[#F4F6F8] rounded-lg p-3.5 border border-slate-200">
            <div className="text-slate-500 font-medium">Recommended order qty</div>
            <div className="font-mono tabular-nums text-[#0F766E] font-semibold mt-1">
              {item.orderQty > 0
                ? `${item.orderQty} units (${item.orderPacks} × ${item.packSize})`
                : '0 units (above target)'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Raw shortfall {item.rawOrderQty.toFixed(1)} · Unit cost{' '}
              {formatGbp(item.unitCostGbp, 2)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

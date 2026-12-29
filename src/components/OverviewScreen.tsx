import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, MessageSquare } from 'lucide-react';
import { InventorySummary, ScenarioParams } from '../types/inventory';
import {
  formatDaysCover,
  formatGbp,
  formatNumber,
  formatShortDate,
} from '../lib/formatters';
import { RiskBadge } from './RiskBadge';
import { WhatIfControls } from './WhatIfControls';

interface OverviewScreenProps {
  summary: InventorySummary;
  scenario: ScenarioParams;
  onScenarioChange: (next: ScenarioParams) => void;
  onScenarioReset: () => void;
  onSelectSkuForecast: (sku: string) => void;
  onNavigate: (tab: 'action' | 'forecast' | 'whatif' | 'assistant') => void;
}

export function OverviewScreen({
  summary,
  scenario,
  onScenarioChange,
  onScenarioReset,
  onSelectSkuForecast,
  onNavigate,
}: OverviewScreenProps) {
  const urgentItems = summary.items
    .filter((i) => i.risk === 'High' || i.risk === 'Medium' || i.orderQty > 0)
    .slice(0, 7);

  const riskSegments = [
    {
      key: 'High',
      label: 'High risk',
      count: summary.highRiskCount,
      color: '#B42318',
    },
    {
      key: 'Medium',
      label: 'Medium risk',
      count: summary.mediumRiskCount,
      color: '#B45309',
    },
    {
      key: 'OK',
      label: 'OK',
      count: summary.okCount,
      color: '#1E7B3C',
    },
    {
      key: 'Overstock',
      label: 'Overstock',
      count: summary.overstockCount,
      color: '#5B4B9E',
    },
  ];

  const supplierChartData = summary.suppliers.map((s) => ({
    supplier: s.supplier,
    spend: Number(s.recommendedSpendGbp.toFixed(0)),
    stockValue: Number(s.stockValueGbp.toFixed(0)),
    highRisk: s.highRiskCount,
    units: s.recommendedUnits,
  }));

  return (
    <div className="space-y-6">
      {/* Inline quick scenario controls */}
      <WhatIfControls
        scenario={scenario}
        onChange={onScenarioChange}
        onReset={onScenarioReset}
        compact
      />

      {/* Executive KPI row */}
      <section
        aria-label="Executive summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">High risk SKUs</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#B42318]">
              {summary.highRiskCount}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              of {summary.totalSkus}
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {summary.highRiskRevenueAtRiskGbp > 0
              ? `${formatGbp(summary.highRiskRevenueAtRiskGbp)} revenue at risk`
              : 'No lead-time stock-outs'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Medium risk SKUs</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-[#B45309]">
              {summary.mediumRiskCount}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              at/below ROP
            </span>
          </div>
          <div className="mt-2 text-xs text-slate-500">
            Count includes open orders
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Recommended order spend
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14263F]">
            {formatGbp(summary.totalOrderSpendGbp)}
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            {formatNumber(summary.totalOrderUnits)} units · {summary.skusToOrderCount} SKUs
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Overstock capital</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#5B4B9E]">
            {formatGbp(summary.overstockCapitalGbp)}
          </div>
          <div className="mt-2 text-xs text-slate-500">
            {summary.overstockCount} SKUs &gt; 45 days cover
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Total stock value</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#14263F]">
            {formatGbp(summary.totalStockValueGbp)}
          </div>
          <div className="mt-2 text-xs text-slate-500 font-mono tabular-nums">
            {formatGbp(summary.totalOnOrderValueGbp)} on order
          </div>
        </div>
      </section>

      {/* Portfolio risk distribution strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#14263F]">
              Portfolio risk distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              As of {formatShortDate(summary.asOfDate)} · Average cover{' '}
              <span className="font-mono tabular-nums text-[#14263F]">
                {formatDaysCover(summary.avgDaysOfCover)}
              </span>{' '}
              · Forecast window {summary.forecastWindowDays} days
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('assistant')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:text-[#14263F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
            Ask assistant about this snapshot
          </button>
        </div>

        <div
          className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100"
          role="img"
          aria-label={`Risk split: ${summary.highRiskCount} high risk, ${summary.mediumRiskCount} medium risk, ${summary.okCount} OK, ${summary.overstockCount} overstock`}
        >
          {riskSegments.map((seg) =>
            seg.count > 0 ? (
              <div
                key={seg.key}
                style={{
                  width: `${(seg.count / summary.totalSkus) * 100}%`,
                  backgroundColor: seg.color,
                }}
                title={`${seg.label}: ${seg.count} SKUs`}
              />
            ) : null
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {riskSegments.map((seg) => {
            const pct = (seg.count / summary.totalSkus) * 100;
            return (
              <div key={seg.key} className="flex items-center justify-between border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-slate-700">{seg.label}</span>
                </div>
                <div className="font-mono text-xs tabular-nums text-[#14263F]">
                  <span className="font-semibold">{seg.count}</span>
                  <span className="text-slate-400 ml-1">({pct.toFixed(0)}%)</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Priority action list + Supplier spend chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#14263F]">
                Priority replenishment actions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by risk severity and lowest days of cover
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('action')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:text-[#14263F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all {summary.totalSkus} SKUs
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F4F6F8]/60 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-3">Risk</th>
                  <th className="py-2.5 px-3 text-right">Cover</th>
                  <th className="py-2.5 px-3 text-right">Stock / OO</th>
                  <th className="py-2.5 px-3 text-right">Order qty</th>
                  <th className="py-2.5 px-4 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {urgentItems.map((item) => (
                  <tr
                    key={item.sku}
                    onClick={() => onSelectSkuForecast(item.sku)}
                    className="hover:bg-[#F4F6F8]/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#14263F] truncate max-w-[200px]">
                        {item.product}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {item.sku} · {item.supplier}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <RiskBadge risk={item.risk} compact />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#14263F]">
                      {formatDaysCover(item.daysOfCover)}
                      {item.runsOutInLeadTime && item.stockoutDayInHorizon && (
                        <div className="text-[11px] text-[#B42318]">
                          out d{item.stockoutDayInHorizon}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {item.stockOnHand}
                      <span className="text-slate-400"> / {item.onOrderUnits}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-[#14263F]">
                      {item.orderQty > 0 ? formatNumber(item.orderQty) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#14263F]">
                      {item.orderCostGbp > 0 ? formatGbp(item.orderCostGbp) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#14263F]">
              Recommended spend by supplier
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Purchase order value required under active scenario (GBP)
            </p>
          </div>
          <div className="flex-1 min-h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={supplierChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => `£${(v / 1000).toFixed(1)}k`}
                  tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="supplier"
                  width={84}
                  tick={{ fontSize: 12, fill: '#14263F', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value) => [
                    formatGbp(Number(value ?? 0)),
                    'Recommended spend',
                  ]}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8F0',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(20,38,63,0.08)',
                  }}
                />
                <Bar dataKey="spend" radius={[0, 4, 4, 0]} maxBarSize={26}>
                  {supplierChartData.map((entry) => (
                    <Cell
                      key={entry.supplier}
                      fill={entry.highRisk > 0 ? '#14263F' : '#0F766E'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Navy bars include at least 1 High risk SKU</span>
            <button
              type="button"
              onClick={() => onNavigate('whatif')}
              className="font-semibold text-[#0F766E] hover:text-[#14263F] transition-colors cursor-pointer whitespace-nowrap"
            >
              Compare scenarios
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

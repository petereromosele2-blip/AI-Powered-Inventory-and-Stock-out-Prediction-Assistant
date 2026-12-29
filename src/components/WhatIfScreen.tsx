import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { InventorySummary, ScenarioParams } from '../types/inventory';
import { formatDaysCover, formatGbp, formatNumber } from '../lib/formatters';
import { RiskBadge } from './RiskBadge';
import { WhatIfControls } from './WhatIfControls';

interface WhatIfScreenProps {
  baseline: InventorySummary;
  summary: InventorySummary;
  scenario: ScenarioParams;
  onScenarioChange: (next: ScenarioParams) => void;
  onScenarioReset: () => void;
  onSelectSkuForecast: (sku: string) => void;
}

export function WhatIfScreen({
  baseline,
  summary,
  scenario,
  onScenarioChange,
  onScenarioReset,
  onSelectSkuForecast,
}: WhatIfScreenProps) {
  const baselineBySku = new Map(baseline.items.map((item) => [item.sku, item]));

  const deltaHigh = summary.highRiskCount - baseline.highRiskCount;
  const deltaMed = summary.mediumRiskCount - baseline.mediumRiskCount;
  const deltaSpend = summary.totalOrderSpendGbp - baseline.totalOrderSpendGbp;
  const deltaUnits = summary.totalOrderUnits - baseline.totalOrderUnits;
  const deltaRevRisk =
    summary.highRiskRevenueAtRiskGbp - baseline.highRiskRevenueAtRiskGbp;

  const changedSkus = summary.items
    .map((curr) => {
      const prev = baselineBySku.get(curr.sku)!;
      return {
        curr,
        prev,
        riskChanged: curr.risk !== prev.risk,
        orderDelta: curr.orderQty - prev.orderQty,
        costDelta: curr.orderCostGbp - prev.orderCostGbp,
      };
    })
    .filter((entry) => entry.riskChanged || entry.orderDelta !== 0);

  const supplierComparisonData = summary.suppliers.map((sup) => {
    const baseSup = baseline.suppliers.find((b) => b.supplier === sup.supplier);
    return {
      supplier: sup.supplier,
      baseline: Number((baseSup?.recommendedSpendGbp ?? 0).toFixed(0)),
      scenario: Number(sup.recommendedSpendGbp.toFixed(0)),
    };
  });

  function formatDelta(val: number, suffix = ''): string {
    if (val === 0) return 'No change';
    return `${val > 0 ? '+' : ''}${val}${suffix}`;
  }

  return (
    <div className="space-y-6">
      <WhatIfControls
        scenario={scenario}
        onChange={onScenarioChange}
        onReset={onScenarioReset}
      />

      {/* Preset stress-test scenarios */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500 font-medium mr-1">Quick presets:</span>
        <button
          type="button"
          onClick={() =>
            onScenarioChange({
              demandChangePct: 20,
              supplierDelayDays: 0,
              serviceLevel: '95',
            })
          }
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#14263F] font-medium hover:border-[#0F766E] hover:text-[#0F766E] transition-colors cursor-pointer whitespace-nowrap"
        >
          Demand surge (+20%)
        </button>
        <button
          type="button"
          onClick={() =>
            onScenarioChange({
              demandChangePct: 0,
              supplierDelayDays: 5,
              serviceLevel: '95',
            })
          }
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#14263F] font-medium hover:border-[#0F766E] hover:text-[#0F766E] transition-colors cursor-pointer whitespace-nowrap"
        >
          Supplier delay (+5 days)
        </button>
        <button
          type="button"
          onClick={() =>
            onScenarioChange({
              demandChangePct: 15,
              supplierDelayDays: 4,
              serviceLevel: '99',
            })
          }
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#14263F] font-medium hover:border-[#0F766E] hover:text-[#0F766E] transition-colors cursor-pointer whitespace-nowrap"
        >
          Peak season + delay (99%)
        </button>
        <button
          type="button"
          onClick={() =>
            onScenarioChange({
              demandChangePct: -15,
              supplierDelayDays: 0,
              serviceLevel: '90',
            })
          }
          className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#14263F] font-medium hover:border-[#0F766E] hover:text-[#0F766E] transition-colors cursor-pointer whitespace-nowrap"
        >
          Soft demand (-15%, 90%)
        </button>
      </div>

      {/* Baseline vs Scenario KPI comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">High risk SKUs</div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-sm text-slate-400">{baseline.highRiskCount}</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="text-2xl font-semibold text-[#B42318]">
              {summary.highRiskCount}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
            {formatDelta(deltaHigh, ' SKUs')} vs baseline
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Medium risk SKUs</div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-sm text-slate-400">{baseline.mediumRiskCount}</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="text-2xl font-semibold text-[#B45309]">
              {summary.mediumRiskCount}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
            {formatDelta(deltaMed, ' SKUs')} vs baseline
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Recommended order spend
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#14263F]">
              {formatGbp(summary.totalOrderSpendGbp)}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
            {deltaSpend === 0
              ? 'Matches baseline'
              : `${deltaSpend > 0 ? '+' : ''}${formatGbp(deltaSpend)} (${
                  deltaUnits > 0 ? '+' : ''
                }${formatNumber(deltaUnits)} units)`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">
            Lead-time revenue at risk
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#14263F]">
              {formatGbp(summary.highRiskRevenueAtRiskGbp)}
            </span>
          </div>
          <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
            {deltaRevRisk === 0
              ? 'Matches baseline'
              : `${deltaRevRisk > 0 ? '+' : ''}${formatGbp(deltaRevRisk)} vs baseline`}
          </div>
        </div>
      </div>

      {/* Supplier spend comparison chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#14263F]">
          Order spend impact by supplier
        </h2>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">
          Baseline (0% demand change, 0d delay, 95% service level) compared to active scenario
        </p>
        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={supplierComparisonData}
              margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="supplier"
                tick={{ fontSize: 12, fill: '#14263F', fontWeight: 500 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v: number) => `£${(v / 1000).toFixed(1)}k`}
                tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
                axisLine={false}
                tickLine={false}
                width={52}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatGbp(Number(value ?? 0)),
                  String(name ?? ''),
                ]}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="baseline"
                name="Baseline spend"
                fill="#94A3B8"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
              <Bar
                dataKey="scenario"
                name="Scenario spend"
                fill="#0F766E"
                radius={[4, 4, 0, 0]}
                maxBarSize={32}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Changed SKUs table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#14263F]">
            SKUs impacted by active scenario
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {changedSkus.length === 0
              ? 'Move any slider or choose a preset above to inspect risk transitions and order deltas.'
              : `${changedSkus.length} SKUs show a risk classification change or order quantity adjustment.`}
          </p>
        </div>

        {changedSkus.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F4F6F8]/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Product</th>
                  <th className="py-2.5 px-3">Baseline risk</th>
                  <th className="py-2.5 px-3">Scenario risk</th>
                  <th className="py-2.5 px-3 text-right">Cover (base → new)</th>
                  <th className="py-2.5 px-3 text-right">Order qty delta</th>
                  <th className="py-2.5 px-4 text-right">Cost delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {changedSkus.map(({ curr, prev, orderDelta, costDelta }) => (
                  <tr
                    key={curr.sku}
                    onClick={() => onSelectSkuForecast(curr.sku)}
                    className="hover:bg-[#F4F6F8]/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#14263F]">{curr.product}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {curr.sku} · {curr.supplier}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <RiskBadge risk={prev.risk} compact />
                    </td>
                    <td className="py-3 px-3">
                      <RiskBadge risk={curr.risk} compact />
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {formatDaysCover(prev.daysOfCover)} →{' '}
                      <strong className="text-[#14263F]">
                        {formatDaysCover(curr.daysOfCover)}
                      </strong>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold ${
                        orderDelta > 0
                          ? 'text-[#B42318]'
                          : orderDelta < 0
                          ? 'text-[#1E7B3C]'
                          : 'text-slate-400'
                      }`}
                    >
                      {orderDelta === 0
                        ? '—'
                        : `${orderDelta > 0 ? '+' : ''}${formatNumber(orderDelta)}`}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${
                        costDelta > 0
                          ? 'text-[#B42318]'
                          : costDelta < 0
                          ? 'text-[#1E7B3C]'
                          : 'text-slate-400'
                      }`}
                    >
                      {costDelta === 0
                        ? '—'
                        : `${costDelta > 0 ? '+' : ''}${formatGbp(costDelta)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

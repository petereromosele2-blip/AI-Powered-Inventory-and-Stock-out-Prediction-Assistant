import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  LineChart,
  Search,
} from 'lucide-react';
import { InventorySummary, RiskLevel, SkuMetrics } from '../types/inventory';
import { exportActionListCsv } from '../lib/inventoryEngine';
import {
  formatDaysCover,
  formatGbp,
  formatNumber,
} from '../lib/formatters';
import { RiskBadge } from './RiskBadge';

interface ActionListScreenProps {
  summary: InventorySummary;
  onSelectSkuForecast: (sku: string) => void;
}

type SortKey =
  | 'sku'
  | 'product'
  | 'riskRank'
  | 'stockOnHand'
  | 'onOrderUnits'
  | 'effectiveLeadTimeDays'
  | 'avgDailyForecast'
  | 'safetyStock'
  | 'reorderPoint'
  | 'daysOfCover'
  | 'orderQty'
  | 'orderCostGbp';

const RISK_FILTERS: Array<{ key: 'ALL' | RiskLevel; label: string }> = [
  { key: 'ALL', label: 'All SKUs' },
  { key: 'High', label: 'High risk' },
  { key: 'Medium', label: 'Medium risk' },
  { key: 'Overstock', label: 'Overstock' },
  { key: 'OK', label: 'OK' },
];

export function ActionListScreen({
  summary,
  onSelectSkuForecast,
}: ActionListScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState<'ALL' | RiskLevel>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [onlyNeedsOrder, setOnlyNeedsOrder] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('riskRank');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const categories = useMemo(
    () => [...new Set(summary.items.map((i) => i.category))].sort(),
    [summary.items]
  );
  const suppliers = useMemo(
    () => [...new Set(summary.items.map((i) => i.supplier))].sort(),
    [summary.items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = summary.items.filter((item) => {
      if (riskFilter !== 'ALL' && item.risk !== riskFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (supplierFilter !== 'ALL' && item.supplier !== supplierFilter) return false;
      if (onlyNeedsOrder && item.orderQty <= 0) return false;
      if (
        q &&
        !item.sku.toLowerCase().includes(q) &&
        !item.product.toLowerCase().includes(q) &&
        !item.supplier.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp = 0;
      if (typeof av === 'string' && typeof bv === 'string') {
        cmp = av.localeCompare(bv);
      } else {
        cmp = Number(av) - Number(bv);
      }
      if (cmp === 0) {
        cmp = a.daysOfCover - b.daysOfCover;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [
    summary.items,
    searchQuery,
    riskFilter,
    categoryFilter,
    supplierFilter,
    onlyNeedsOrder,
    sortKey,
    sortDir,
  ]);

  const filteredSpend = useMemo(
    () => filteredItems.reduce((sum, i) => sum + i.orderCostGbp, 0),
    [filteredItems]
  );
  const filteredUnits = useMemo(
    () => filteredItems.reduce((sum, i) => sum + i.orderQty, 0),
    [filteredItems]
  );

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(
        key === 'riskRank' || key === 'sku' || key === 'product' || key === 'daysOfCover'
          ? 'asc'
          : 'desc'
      );
    }
  }

  function renderSortIcon(key: SortKey) {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#0F766E] shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#0F766E] shrink-0" aria-hidden="true" />
    );
  }

  function handleExportCsv() {
    const csv = exportActionListCsv(filteredItems);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-action-list-${summary.asOfDate}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function getRiskCount(key: 'ALL' | RiskLevel): number {
    if (key === 'ALL') return summary.totalSkus;
    if (key === 'High') return summary.highRiskCount;
    if (key === 'Medium') return summary.mediumRiskCount;
    if (key === 'Overstock') return summary.overstockCount;
    return summary.okCount;
  }

  const columns: Array<{ key: SortKey; label: string; align: 'left' | 'right' }> = [
    { key: 'product', label: 'Product / SKU', align: 'left' },
    { key: 'riskRank', label: 'Risk', align: 'left' },
    { key: 'stockOnHand', label: 'On hand', align: 'right' },
    { key: 'onOrderUnits', label: 'On order', align: 'right' },
    { key: 'effectiveLeadTimeDays', label: 'Lead time', align: 'right' },
    { key: 'avgDailyForecast', label: 'Forecast/d', align: 'right' },
    { key: 'safetyStock', label: 'Safety', align: 'right' },
    { key: 'reorderPoint', label: 'ROP', align: 'right' },
    { key: 'daysOfCover', label: 'Cover', align: 'right' },
    { key: 'orderQty', label: 'Order qty', align: 'right' },
    { key: 'orderCostGbp', label: 'Order cost', align: 'right' },
  ];

  function renderOrderNote(item: SkuMetrics): string {
    if (item.orderQty <= 0) return 'No order needed';
    return `${item.orderPacks} ${item.orderPacks === 1 ? 'pack' : 'packs'} × ${item.packSize}`;
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1 p-1 bg-[#F4F6F8] rounded-lg border border-slate-200"
            role="tablist"
            aria-label="Filter by risk status"
          >
            {RISK_FILTERS.map((f) => {
              const active = riskFilter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRiskFilter(f.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#14263F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#14263F] hover:bg-white'
                  }`}
                >
                  {f.label}{' '}
                  <span
                    className={`font-mono tabular-nums ml-1 ${
                      active ? 'text-white/80' : 'text-slate-400'
                    }`}
                  >
                    {getRiskCount(f.key)}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SKU, product, supplier, or category..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#F4F6F8] border border-slate-200 rounded-lg text-[#14263F] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 focus:border-[#0F766E]"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F4F6F8] border border-slate-200 rounded-lg text-[#14263F] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 cursor-pointer"
          >
            <option value="ALL">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by supplier"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-[#F4F6F8] border border-slate-200 rounded-lg text-[#14263F] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/30 cursor-pointer"
          >
            <option value="ALL">All suppliers</option>
            {suppliers.map((sup) => (
              <option key={sup} value={sup}>
                {sup}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyNeedsOrder}
              onChange={(e) => setOnlyNeedsOrder(e.target.checked)}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
            Orders only
          </label>
        </div>
      </div>

      {/* Table summary bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
        <span>
          Showing{' '}
          <strong className="font-mono tabular-nums text-[#14263F]">
            {filteredItems.length}
          </strong>{' '}
          of {summary.totalSkus} SKUs · Click any row to open its forecast chart
        </span>
        <span className="font-mono tabular-nums text-[#14263F]">
          Filtered order total: <strong>{formatNumber(filteredUnits)}</strong> units ·{' '}
          <strong>{formatGbp(filteredSpend)}</strong>
        </span>
      </div>

      {/* Sortable table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F4F6F8]/80">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-3 text-[11px] font-semibold text-slate-600 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.key === 'product' ? 'pl-4' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className={`inline-flex items-center gap-1 hover:text-[#14263F] transition-colors cursor-pointer ${
                        col.align === 'right' ? 'ml-auto' : ''
                      }`}
                    >
                      <span>{col.label}</span>
                      {renderSortIcon(col.key)}
                    </button>
                  </th>
                ))}
                <th className="py-3 pr-4 pl-2 text-[11px] font-semibold text-slate-600 text-right whitespace-nowrap">
                  Chart
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-12 px-4 text-center text-slate-500">
                    No SKUs match the active filters. Try clearing your search or selecting All SKUs.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr
                    key={item.sku}
                    onClick={() => onSelectSkuForecast(item.sku)}
                    className="hover:bg-[#F4F6F8]/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-semibold text-[#14263F] whitespace-nowrap">
                        {item.product}
                      </div>
                      <div className="text-[11px] text-slate-500 whitespace-nowrap">
                        <span className="font-mono">{item.sku}</span> · {item.category} ·{' '}
                        {item.supplier}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <RiskBadge risk={item.risk} compact />
                      {item.runsOutInLeadTime && item.stockoutDayInHorizon && (
                        <div className="text-[11px] text-[#B42318] font-mono tabular-nums mt-0.5">
                          Out in {item.stockoutDayInHorizon}d
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#14263F]">
                      {formatNumber(item.stockOnHand)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {item.onOrderUnits > 0 ? (
                        <div>
                          <div>{formatNumber(item.onOrderUnits)}</div>
                          <div className="text-[11px] text-slate-400">
                            due {item.effectiveOrderDueInDays}d
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-300">0</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {item.effectiveLeadTimeDays}d
                      {item.effectiveLeadTimeDays !== item.baseLeadTimeDays && (
                        <div className="text-[10px] text-[#0F766E]">
                          base {item.baseLeadTimeDays}d
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#14263F]">
                      {item.avgDailyForecast.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                      {item.safetyStock.toFixed(1)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#14263F]">
                      {item.reorderPoint.toFixed(1)}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-medium ${
                        item.daysOfCover > 45
                          ? 'text-[#5B4B9E]'
                          : item.runsOutInLeadTime
                          ? 'text-[#B42318]'
                          : 'text-[#14263F]'
                      }`}
                    >
                      {formatDaysCover(item.daysOfCover)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <div
                        className={
                          item.orderQty > 0
                            ? 'font-semibold text-[#14263F]'
                            : 'text-slate-300'
                        }
                      >
                        {item.orderQty > 0 ? formatNumber(item.orderQty) : '0'}
                      </div>
                      {item.orderQty > 0 && (
                        <div className="text-[10px] text-slate-500">
                          {renderOrderNote(item)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#14263F]">
                      {item.orderCostGbp > 0 ? formatGbp(item.orderCostGbp) : '—'}
                    </td>
                    <td className="py-3 pr-4 pl-2 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectSkuForecast(item.sku);
                        }}
                        aria-label={`View forecast chart for ${item.product}`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[#0F766E] hover:bg-[#0F766E]/10 transition-colors cursor-pointer"
                      >
                        <LineChart className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  LineChart,
  ListChecks,
  MessageSquare,
  SlidersHorizontal,
} from 'lucide-react';
import productsCsv from './data/products_stock.csv?raw';
import salesCsv from './data/sales_history.csv?raw';
import {
  calculateInventory,
  getZScore,
  parseProductsCsv,
  parseSalesCsv,
} from './lib/inventoryEngine';
import { ChatMessage, ScenarioParams } from './types/inventory';
import { formatShortDate } from './lib/formatters';
import { OverviewScreen } from './components/OverviewScreen';
import { ActionListScreen } from './components/ActionListScreen';
import { ForecastChartScreen } from './components/ForecastChartScreen';
import { WhatIfScreen } from './components/WhatIfScreen';
import { ChatAssistantScreen } from './components/ChatAssistantScreen';

type TabKey = 'overview' | 'action' | 'forecast' | 'whatif' | 'assistant';

const BASELINE_SCENARIO: ScenarioParams = {
  demandChangePct: 0,
  supplierDelayDays: 0,
  serviceLevel: '95',
};

const NAV_ITEMS: Array<{
  key: TabKey;
  label: string;
  title: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    key: 'overview',
    label: 'Overview',
    title: 'Executive summary',
    icon: LayoutDashboard,
  },
  {
    key: 'action',
    label: 'Action list',
    title: 'Replenishment action list',
    icon: ListChecks,
  },
  {
    key: 'forecast',
    label: 'Forecast chart',
    title: 'Product forecast & stock projection',
    icon: LineChart,
  },
  {
    key: 'whatif',
    label: 'What-if simulator',
    title: 'What-if scenario simulator',
    icon: SlidersHorizontal,
  },
  {
    key: 'assistant',
    label: 'Assistant',
    title: 'AI decision assistant',
    icon: MessageSquare,
  },
];

const parsedProducts = parseProductsCsv(productsCsv);
const parsedSales = parseSalesCsv(salesCsv);

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [scenario, setScenario] = useState<ScenarioParams>(BASELINE_SCENARIO);
  const [selectedSku, setSelectedSku] = useState<string>('SKU011');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);

  const baselineSummary = useMemo(
    () => calculateInventory(parsedProducts, parsedSales, BASELINE_SCENARIO),
    []
  );

  const activeSummary = useMemo(
    () => calculateInventory(parsedProducts, parsedSales, scenario),
    [scenario]
  );

  const activeNav = NAV_ITEMS.find((n) => n.key === activeTab) ?? NAV_ITEMS[0];
  const isScenarioModified =
    scenario.demandChangePct !== 0 ||
    scenario.supplierDelayDays !== 0 ||
    scenario.serviceLevel !== '95';

  function handleSelectSkuForecast(sku: string) {
    setSelectedSku(sku);
    setActiveTab('forecast');
  }

  function handleResetScenario() {
    setScenario(BASELINE_SCENARIO);
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#14263F] flex flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#14263F] text-white sticky top-0 h-screen">
        <div className="px-6 py-6 border-b border-white/10">
          <div className="text-base font-bold leading-snug tracking-tight">
            Inventory and Stock-out Prediction Assistant
          </div>
          <div className="mt-2 text-[11px] text-white/60 font-mono tabular-nums">
            As of {formatShortDate(activeSummary.asOfDate)} · {activeSummary.totalSkus} SKUs
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0F766E] text-white'
                    : 'text-white/75 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.key === 'action' && activeSummary.highRiskCount > 0 && (
                  <span
                    className={`ml-auto font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded ${
                      active ? 'bg-white/20 text-white' : 'bg-[#B42318] text-white'
                    }`}
                  >
                    {activeSummary.highRiskCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-6 py-4 border-t border-white/10 text-[11px] text-white/65 space-y-1">
          <div className="font-medium text-white/90">Model basis</div>
          <div>56-day weekday mean forecast</div>
          <div className="font-mono tabular-nums">
            {activeSummary.historyDays}d sales · z ={' '}
            {getZScore(scenario.serviceLevel).toFixed(2)}
          </div>
        </div>
      </aside>

      {/* Mobile compact sticky header + nav */}
      <div className="lg:hidden bg-[#14263F] text-white sticky top-0 z-20">
        <div className="px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="text-sm font-bold truncate">
            Inventory Prediction Assistant
          </div>
          <div className="text-[11px] text-white/70 font-mono tabular-nums whitespace-nowrap shrink-0">
            {activeSummary.highRiskCount} high risk
          </div>
        </div>
        <nav
          className="flex overflow-x-auto px-2 pb-2 gap-1"
          aria-label="Mobile navigation"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F766E] text-white'
                    : 'text-white/75 hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="hidden lg:flex items-center justify-between gap-6 px-8 py-4 bg-white border-b border-slate-200 sticky top-0 z-10">
          <h1 className="text-lg font-bold tracking-tight text-[#14263F] whitespace-nowrap shrink-0">
            {activeNav.title}
          </h1>

          <div className="flex items-center gap-5 text-xs text-slate-600 whitespace-nowrap shrink-0">
            <span className="font-mono tabular-nums">
              Demand {scenario.demandChangePct > 0 ? '+' : ''}
              {scenario.demandChangePct}%
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Delay {scenario.supplierDelayDays > 0 ? '+' : ''}
              {scenario.supplierDelayDays}d
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Service {scenario.serviceLevel}%
            </span>
            {isScenarioModified && (
              <button
                type="button"
                onClick={handleResetScenario}
                className="text-xs font-semibold text-[#0F766E] hover:text-[#14263F] transition-colors cursor-pointer ml-1"
              >
                Reset
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 py-5 lg:px-8 lg:py-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewScreen
              summary={activeSummary}
              scenario={scenario}
              onScenarioChange={setScenario}
              onScenarioReset={handleResetScenario}
              onSelectSkuForecast={handleSelectSkuForecast}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'action' && (
            <ActionListScreen
              summary={activeSummary}
              onSelectSkuForecast={handleSelectSkuForecast}
            />
          )}

          {activeTab === 'forecast' && (
            <ForecastChartScreen
              summary={activeSummary}
              selectedSku={selectedSku}
              onSelectSku={setSelectedSku}
            />
          )}

          {activeTab === 'whatif' && (
            <WhatIfScreen
              baseline={baselineSummary}
              summary={activeSummary}
              scenario={scenario}
              onScenarioChange={setScenario}
              onScenarioReset={handleResetScenario}
              onSelectSkuForecast={handleSelectSkuForecast}
            />
          )}

          {activeTab === 'assistant' && (
            <ChatAssistantScreen
              summary={activeSummary}
              messages={chatMessages}
              onMessagesChange={setChatMessages}
            />
          )}
        </main>
      </div>
    </div>
  );
}

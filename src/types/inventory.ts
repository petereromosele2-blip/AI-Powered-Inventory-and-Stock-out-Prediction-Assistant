export interface ProductRecord {
  sku: string;
  product: string;
  category: string;
  supplier: string;
  unitCostGbp: number;
  sellPriceGbp: number;
  leadTimeDays: number;
  packSize: number;
  stockOnHand: number;
  onOrderUnits: number;
  orderDueInDays: number;
}

export interface SalesRecord {
  date: string; // YYYY-MM-DD
  sku: string;
  unitsSold: number;
}

export type RiskLevel = 'High' | 'Medium' | 'OK' | 'Overstock';

export type ServiceLevelKey = '90' | '95' | '99';

export interface ServiceLevelOption {
  key: ServiceLevelKey;
  label: string;
  z: number;
}

export const SERVICE_LEVEL_OPTIONS: ServiceLevelOption[] = [
  { key: '90', label: '90%', z: 1.28 },
  { key: '95', label: '95%', z: 1.65 },
  { key: '99', label: '99%', z: 2.33 },
];

export interface ScenarioParams {
  demandChangePct: number; // e.g., -30 to +50
  supplierDelayDays: number; // e.g., -2 to +14
  serviceLevel: ServiceLevelKey; // '90' | '95' | '99'
}

export interface DailySeriesPoint {
  date: string;
  label: string;
  weekday: string;
  actual: number | null;
  forecast: number;
  isForecast: boolean;
}

export interface StockProjectionPoint {
  day: number;
  date: string;
  label: string;
  projectedStock: number;
  forecastDemand: number;
  orderArrival: number;
  reorderPoint: number;
  safetyStock: number;
}

export interface SkuMetrics {
  sku: string;
  product: string;
  category: string;
  supplier: string;
  unitCostGbp: number;
  sellPriceGbp: number;
  unitMarginGbp: number;
  marginPct: number;
  baseLeadTimeDays: number;
  effectiveLeadTimeDays: number;
  packSize: number;
  stockOnHand: number;
  onOrderUnits: number;
  baseOrderDueInDays: number;
  effectiveOrderDueInDays: number;
  inventoryPosition: number;

  // Forecast parameters (last 56 days)
  weekdayMeansBaseline: number[]; // index 0=Sun..6=Sat
  weekdayMeansScenario: number[]; // adjusted for demandChangePct
  avgDailyForecast: number; // mean across 7 weekdays (scenario-adjusted)
  errorStdDev: number; // sample std dev of daily forecast error over last 56 days
  zScore: number;

  // Calculated inventory targets
  safetyStock: number;
  demandOverLeadTime: number;
  demandOverLeadTimePlus7: number;
  reorderPoint: number;
  targetOrderUpTo: number;
  rawOrderQty: number;
  orderQty: number; // rounded up to packSize, 0 if position > target
  orderPacks: number;
  orderCostGbp: number;

  // Risk & cover metrics
  daysOfCover: number; // stockOnHand / avgDailyForecast
  totalDaysOfCover: number; // (stockOnHand + onOrderUnits) / avgDailyForecast
  runsOutInLeadTime: boolean;
  stockoutDayInHorizon: number | null; // 1-indexed day from tomorrow, null if > 60 days
  stockoutDate: string | null;
  risk: RiskLevel;
  riskRank: number; // 0=High, 1=Medium, 2=Overstock, 3=OK

  // Financial metrics
  stockValueGbp: number;
  onOrderValueGbp: number;
  potentialLostRevenueGbp: number; // estimated lost revenue within lead time if stockout
  unitsSoldLast56Days: number;
  unitsSoldPrev56Days: number;
  trendPct: number;

  // Time series for charting
  dailyHistory: DailySeriesPoint[]; // 180 historical + 28 future days
  stockProjection: StockProjectionPoint[]; // day 0..horizon
}

export interface SupplierSummary {
  supplier: string;
  skuCount: number;
  highRiskCount: number;
  mediumRiskCount: number;
  overstockCount: number;
  okCount: number;
  recommendedUnits: number;
  recommendedSpendGbp: number;
  stockValueGbp: number;
  avgLeadTimeDays: number;
}

export interface InventorySummary {
  asOfDate: string;
  historyStartDate: string;
  historyEndDate: string;
  historyDays: number;
  forecastWindowDays: number;
  scenario: ScenarioParams;
  totalSkus: number;
  highRiskCount: number;
  mediumRiskCount: number;
  okCount: number;
  overstockCount: number;
  skusToOrderCount: number;
  totalOrderUnits: number;
  totalOrderSpendGbp: number;
  totalStockValueGbp: number;
  totalOnOrderValueGbp: number;
  overstockCapitalGbp: number;
  highRiskRevenueAtRiskGbp: number;
  avgDaysOfCover: number;
  suppliers: SupplierSummary[];
  items: SkuMetrics[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  error?: boolean;
}

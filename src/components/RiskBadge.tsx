import { AlertTriangle, CheckCircle2, Clock, Layers } from 'lucide-react';
import { RiskLevel } from '../types/inventory';
import { RISK_STYLES } from '../lib/formatters';

interface RiskBadgeProps {
  risk: RiskLevel;
  compact?: boolean;
}

export function RiskBadge({ risk, compact = false }: RiskBadgeProps) {
  const style = RISK_STYLES[risk];

  const Icon =
    risk === 'High'
      ? AlertTriangle
      : risk === 'Medium'
      ? Clock
      : risk === 'Overstock'
      ? Layers
      : CheckCircle2;

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 font-semibold rounded-md border ${style.textClass} ${style.bgClass} ${style.borderClass} ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

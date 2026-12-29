import { RotateCcw } from 'lucide-react';
import { ScenarioParams, SERVICE_LEVEL_OPTIONS } from '../types/inventory';

interface WhatIfControlsProps {
  scenario: ScenarioParams;
  onChange: (next: ScenarioParams) => void;
  onReset: () => void;
  compact?: boolean;
}

export function WhatIfControls({
  scenario,
  onChange,
  onReset,
  compact = false,
}: WhatIfControlsProps) {
  const isModified =
    scenario.demandChangePct !== 0 ||
    scenario.supplierDelayDays !== 0 ||
    scenario.serviceLevel !== '95';

  const activeServiceOpt =
    SERVICE_LEVEL_OPTIONS.find((o) => o.key === scenario.serviceLevel) ??
    SERVICE_LEVEL_OPTIONS[1];

  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl ${
        compact ? 'px-5 py-4' : 'p-6'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <h2 className="text-sm font-semibold text-[#14263F]">
            What-if scenario controls
          </h2>
          {isModified && (
            <span className="text-xs font-medium text-[#0F766E]">
              Active override
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={!isModified}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 text-[#14263F] hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset baseline
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Demand change slider */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label
              htmlFor={compact ? 'demand-slider-compact' : 'demand-slider-full'}
              className="text-xs font-medium text-slate-600"
            >
              Demand change
            </label>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#14263F]">
              {scenario.demandChangePct > 0 ? '+' : ''}
              {scenario.demandChangePct}%
            </span>
          </div>
          <input
            id={compact ? 'demand-slider-compact' : 'demand-slider-full'}
            type="range"
            min={-30}
            max={50}
            step={5}
            value={scenario.demandChangePct}
            onChange={(e) =>
              onChange({ ...scenario, demandChangePct: Number(e.target.value) })
            }
            className="scenario-slider w-full"
          />
          <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
            <span>-30%</span>
            <span>0%</span>
            <span>+50%</span>
          </div>
        </div>

        {/* Supplier delay slider */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <label
              htmlFor={compact ? 'delay-slider-compact' : 'delay-slider-full'}
              className="text-xs font-medium text-slate-600"
            >
              Supplier delay
            </label>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#14263F]">
              {scenario.supplierDelayDays > 0 ? '+' : ''}
              {scenario.supplierDelayDays}{' '}
              {Math.abs(scenario.supplierDelayDays) === 1 ? 'day' : 'days'}
            </span>
          </div>
          <input
            id={compact ? 'delay-slider-compact' : 'delay-slider-full'}
            type="range"
            min={-2}
            max={14}
            step={1}
            value={scenario.supplierDelayDays}
            onChange={(e) =>
              onChange({ ...scenario, supplierDelayDays: Number(e.target.value) })
            }
            className="scenario-slider w-full"
          />
          <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1">
            <span>-2d</span>
            <span>0d</span>
            <span>+14d</span>
          </div>
        </div>

        {/* Service level segmented control */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-medium text-slate-600">
              Service level
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#14263F]">
              {activeServiceOpt.label} (z = {activeServiceOpt.z.toFixed(2)})
            </span>
          </div>
          <div
            className="grid grid-cols-3 gap-1 p-1 bg-[#F4F6F8] rounded-lg border border-slate-200"
            role="radiogroup"
            aria-label="Service level"
          >
            {SERVICE_LEVEL_OPTIONS.map((opt) => {
              const active = scenario.serviceLevel === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ ...scenario, serviceLevel: opt.key })}
                  className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#14263F] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#14263F] hover:bg-white/70'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums mt-1 px-2">
            <span>z 1.28</span>
            <span>z 1.65</span>
            <span>z 2.33</span>
          </div>
        </div>
      </div>
    </div>
  );
}

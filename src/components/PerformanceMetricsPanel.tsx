import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Gauge,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Target,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { ModelSpec, NormalizedSolveResult, SolveRun } from '../shared/types.ts';
import { downloadTextFile, fmtNum } from '../utils/format.ts';
import {
  computePerformanceMetrics,
  deriveDefaultMetricInputs,
  type PerformanceMetricInputs,
} from '../utils/performanceMetrics.ts';

export type MetricFocusTab = 'all' | 'kpi' | 'kpg' | 'kp' | 'atr' | 'mar';

interface PerformanceMetricsPanelProps {
  spec: ModelSpec | null;
  activeRun: SolveRun | null;
  runs: SolveRun[];
  initialFocus?: MetricFocusTab;
}

export function PerformanceMetricsPanel({
  spec,
  activeRun,
  runs,
  initialFocus = 'all',
}: PerformanceMetricsPanelProps) {
  const { lang, currency, currencySymbol } = useLanguage();
  const result: NormalizedSolveResult | null = activeRun?.result ?? null;

  const activeCurrency = spec?.currency ?? currency;
  const sym = activeCurrency === 'USD' ? '$' : activeCurrency === 'BDT' ? '৳' : currencySymbol;

  const defaultInputs = useMemo(
    () => deriveDefaultMetricInputs(spec, result, runs),
    [spec, result, runs],
  );

  const [inputs, setInputs] = useState<PerformanceMetricInputs>(defaultInputs);
  const [focusTab, setFocusTab] = useState<MetricFocusTab>(initialFocus);

  useEffect(() => {
    setInputs(defaultInputs);
  }, [defaultInputs]);

  useEffect(() => {
    setFocusTab(initialFocus);
  }, [initialFocus]);

  const metrics = useMemo(
    () => computePerformanceMetrics(spec, result, runs, inputs),
    [spec, result, runs, inputs],
  );

  const showSection = (id: Exclude<MetricFocusTab, 'all'>) =>
    focusTab === 'all' || focusTab === id;

  const handleExportCsv = () => {
    const rows = [
      'Metric,Indicator,Value,UnitOrContext,StatusOrNote',
      `KPI,KPI Index Score,${metrics.kpi.indexScorePct},%,${metrics.kpi.statusLabel}`,
      `KPI,Optimal Objective,${metrics.kpi.actualObjective},${activeCurrency},${metrics.sense.toUpperCase()}`,
      `KPI,Avg Constraint Utilization,${metrics.kpi.avgUtilizationPct.toFixed(2)},%,${metrics.kpi.bindingCount}/${metrics.kpi.totalConstraints} binding`,
      `KPI,Active Variable Ratio,${metrics.kpi.activeVarRatioPct.toFixed(2)},%,${metrics.kpi.activeVars}/${metrics.kpi.totalVars} active`,
      `KPG,Goal Target,${metrics.kpg.targetValue},${activeCurrency},Target`,
      `KPG,Goal Attainment,${metrics.kpg.attainmentPct.toFixed(2)},%,${metrics.kpg.status}`,
      `KPG,Performance Gap,${metrics.kpg.gapDelta.toFixed(4)},${activeCurrency},${metrics.kpg.gapPct.toFixed(2)}%`,
      `KP,Parameter Stability Score,${metrics.kp.stabilityScorePct},%,${metrics.kp.totalDriversCount} parameters`,
      `KP,Top Variable Driver,${metrics.kp.topVariable?.name ?? 'N/A'},${metrics.kp.topVariable?.impact.toFixed(4) ?? 0},${metrics.kp.topVariable ? `${metrics.kp.topVariable.sharePct.toFixed(1)}% share` : ''}`,
      `KP,Top Constraint Parameter,${metrics.kp.topConstraint?.name ?? 'N/A'},${metrics.kp.topConstraint?.impact.toFixed(4) ?? 0},${metrics.kp.topConstraint?.marginNote ?? ''}`,
      `ATR,Asset Turnover Ratio,${metrics.atr.assetTurnoverRatio.toFixed(4)},x,Capital Base ${metrics.atr.capitalBase}`,
      `ATR,Average True Range,${metrics.atr.averageTrueRange.toFixed(4)},${activeCurrency},${metrics.atr.atrPctOfOutput.toFixed(2)}% of output`,
      `MAR,Realized Return,${metrics.mar.realizedReturnPct.toFixed(2)},%,${metrics.mar.returnFormulaNote}`,
      `MAR,MAR Hurdle,${metrics.mar.marHurdlePct.toFixed(2)},%,${metrics.mar.verdict}`,
      `MAR,Excess Over MAR,${metrics.mar.excessOverMarPct.toFixed(2)},%,Spread`,
      `MAR,MAR Ratio,${metrics.mar.marRatio.toFixed(2)},x,Max Drawdown ${metrics.mar.effectiveDrawdownPct.toFixed(2)}%`,
    ];
    const slug = (spec?.name ?? 'systonic_metrics').replace(/\s+/g, '_');
    downloadTextFile(`${slug}_KPI_KPG_KP_ATR_MAR.csv`, rows.join('\n'), 'text/csv');
  };

  // SVG Geometry for ATR & Objective Trajectory Sparkline
  const series = metrics.atr.seriesPoints;
  const chartW = 540;
  const chartH = 160;
  const padL = 54;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const objValues = series.map((p) => p.objective);
  const minSeries = objValues.length > 0 ? Math.min(...objValues) : 0;
  const maxSeries = objValues.length > 0 ? Math.max(...objValues) : 1;
  const spanSeries = Math.max(1e-6, maxSeries - minSeries);

  const svgPoints = series.map((pt, idx) => {
    const xRatio = series.length <= 1 ? 0.5 : idx / (series.length - 1);
    const yRatio = spanSeries < 1e-5 ? 0.5 : (pt.objective - minSeries) / spanSeries;
    return {
      x: padL + xRatio * (chartW - padL - padR),
      y: chartH - padB - yRatio * (chartH - padT - padB),
      ...pt,
    };
  });
  const polylinePts = svgPoints.map((p) => `${p.x},${p.y}`).join(' ');

  const tabItems: Array<{ id: MetricFocusTab; label: string }> = [
    { id: 'all', label: lang === 'bn' ? 'সব ৫টি' : 'All 5' },
    { id: 'kpi', label: 'KPI' },
    { id: 'kpg', label: 'KPG' },
    { id: 'kp', label: 'KP' },
    { id: 'atr', label: 'ATR' },
    { id: 'mar', label: 'MAR' },
  ];

  const marMaxBar = Math.max(
    1,
    Math.abs(metrics.mar.realizedReturnPct),
    Math.abs(metrics.mar.marHurdlePct),
    20,
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header & Interactive Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-4 transition-colors duration-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{metrics.mode === 'model' ? spec?.name : lang === 'bn' ? 'স্ট্যান্ডঅ্যালোন বিশ্লেষণ মোড' : 'Standalone Benchmark Mode'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{activeCurrency} ({sym})</span>
              <span aria-hidden="true">·</span>
              <span>{metrics.mode === 'model' ? (lang === 'bn' ? 'HiGHS সলভার ডাটা' : 'Solved HiGHS Data') : (lang === 'bn' ? 'কাস্টম ইনপুট' : 'Custom Inputs')}</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
              {lang === 'bn'
                ? 'KPI, KPG, KP, ATR ও MAR পারফরম্যান্স স্টুডিও'
                : 'KPI, KPG, KP, ATR & MAR Analytics Studio'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-3xl">
              {lang === 'bn'
                ? 'অপটিমাল সমাধান, লক্ষ্যমাত্রা অর্জনের ব্যবধান, মূল নিয়ামক (KP), সম্পদ আবর্তন ও ভোলাটিলিটি (ATR) এবং ঝুঁকি-সমন্বিত ন্যূনতম রিটার্ন (MAR) একসাথে বিশ্লেষণ করুন।'
                : 'Track Key Performance Indicators (KPI), Goal Attainment & Gap (KPG), Key Parameter Drivers (KP), Asset Turnover & Range (ATR), and Minimum Acceptable Return Ratio (MAR).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setInputs(defaultInputs)}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] sm:min-h-[34px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] sm:min-h-[34px] text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-teal-400 dark:text-white" />
              <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
            </button>
          </div>
        </div>

        {/* Interactive Metric Focus Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto no-scrollbar w-full sm:w-fit">
          {tabItems.map((tab) => {
            const active = focusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFocusTab(tab.id)}
                className={`px-3 py-1.5 min-h-[36px] sm:min-h-0 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-white dark:bg-teal-600 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Live Calibration Parameters */}
        <div className="grid grid-cols-1 min-[440px]:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {lang === 'bn' ? `KPG লক্ষ্যমাত্রা (${sym})` : `KPG Goal Target (${sym})`}
            </span>
            <input
              type="number"
              step="any"
              value={inputs.goalTarget}
              onChange={(e) =>
                setInputs((prev) => ({ ...prev, goalTarget: Number(e.target.value) || 0 }))
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {lang === 'bn' ? `ATR মূলধন / সম্পদ ভিত্তি (${sym})` : `ATR Asset / Capital Base (${sym})`}
            </span>
            <input
              type="number"
              step="any"
              min="0.01"
              value={inputs.capitalBase}
              onChange={(e) =>
                setInputs((prev) => ({
                  ...prev,
                  capitalBase: Math.max(0.01, Number(e.target.value) || 0.01),
                }))
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {lang === 'bn' ? 'MAR ন্যূনতম হার্ডল (%)' : 'MAR Hurdle Rate (%)'}
            </span>
            <input
              type="number"
              step="0.1"
              value={inputs.marHurdlePct}
              onChange={(e) =>
                setInputs((prev) => ({ ...prev, marHurdlePct: Number(e.target.value) || 0 }))
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400"
            />
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">
              {lang === 'bn' ? 'সর্বোচ্চ ড্রডাউন ঝুঁকি ফ্লোর (%)' : 'Max Drawdown Floor (%)'}
            </span>
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={inputs.downsideRiskPct}
              onChange={(e) =>
                setInputs((prev) => ({
                  ...prev,
                  downsideRiskPct: Math.max(0.1, Number(e.target.value) || 0.1),
                }))
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600 dark:focus:border-teal-400"
            />
          </label>
        </div>

        {/* Standalone Benchmark Inputs when no active solved model */}
        {metrics.mode === 'standalone' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'বর্তমান আউটপুট' : 'Actual Output'}
              </span>
              <input
                type="number"
                step="any"
                value={inputs.standaloneActualOutput}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, standaloneActualOutput: Number(e.target.value) || 0 }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'পূর্ববর্তী আউটপুট' : 'Prev Period'}
              </span>
              <input
                type="number"
                step="any"
                value={inputs.standalonePrevOutput}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, standalonePrevOutput: Number(e.target.value) || 0 }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'সর্বোচ্চ (High)' : 'Period High'}
              </span>
              <input
                type="number"
                step="any"
                value={inputs.standaloneHighOutput}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, standaloneHighOutput: Number(e.target.value) || 0 }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'সর্বনিম্ন (Low)' : 'Period Low'}
              </span>
              <input
                type="number"
                step="any"
                value={inputs.standaloneLowOutput}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, standaloneLowOutput: Number(e.target.value) || 0 }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'ব্যবহার (%)' : 'Utilization (%)'}
              </span>
              <input
                type="number"
                min="0"
                max="100"
                value={inputs.standaloneUtilPct}
                onChange={(e) =>
                  setInputs((p) => ({
                    ...p,
                    standaloneUtilPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                {lang === 'bn' ? 'সক্রিয় হার (%)' : 'Active Ratio (%)'}
              </span>
              <input
                type="number"
                min="0"
                max="100"
                value={inputs.standaloneActiveRatioPct}
                onChange={(e) =>
                  setInputs((p) => ({
                    ...p,
                    standaloneActiveRatioPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                  }))
                }
                className="mt-1 w-full px-2.5 py-1.5 min-h-[38px] sm:min-h-0 font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
        )}
      </div>

      {/* 5-Metric Executive Snapshot Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setFocusTab(focusTab === 'kpi' ? 'all' : 'kpi')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-3 sm:p-4 transition-colors ${
            focusTab === 'kpi'
              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>KPI · {lang === 'bn' ? 'সূচক' : 'Index'}</span>
            <Gauge className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.kpi.indexScorePct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {lang === 'bn'
              ? `ব্যবহার ${Math.round(metrics.kpi.avgUtilizationPct)}% · ${metrics.kpi.bindingCount}/${metrics.kpi.totalConstraints} সীমা`
              : `Util ${Math.round(metrics.kpi.avgUtilizationPct)}% · ${metrics.kpi.bindingCount}/${metrics.kpi.totalConstraints} binding`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusTab(focusTab === 'kpg' ? 'all' : 'kpg')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-3 sm:p-4 transition-colors ${
            focusTab === 'kpg'
              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>KPG · {lang === 'bn' ? 'লক্ষ্য' : 'Goal'}</span>
            <Target className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.kpg.attainmentPct.toFixed(1)}%
          </div>
          <div
            className={`mt-1 text-[11px] font-mono tabular-nums truncate ${
              metrics.kpg.gapDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {metrics.kpg.gapDelta >= 0 ? '+' : ''}
            {sym}
            {fmtNum(metrics.kpg.gapDelta, 2)} {lang === 'bn' ? 'ব্যবধান' : 'gap'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusTab(focusTab === 'kp' ? 'all' : 'kp')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-3 sm:p-4 transition-colors ${
            focusTab === 'kp'
              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>KP · {lang === 'bn' ? 'স্থিতি' : 'Stability'}</span>
            <Sliders className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.kp.stabilityScorePct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {metrics.kp.topVariable
              ? `${metrics.kp.topVariable.name} (${metrics.kp.topVariable.sharePct.toFixed(0)}%)`
              : lang === 'bn'
                ? 'মূল নিয়ামক বিশ্লেষণ'
                : 'Parameter sensitivity'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusTab(focusTab === 'atr' ? 'all' : 'atr')}
          className={`text-left bg-white dark:bg-slate-900 border rounded-xl p-3 sm:p-4 transition-colors ${
            focusTab === 'atr'
              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>ATR · {lang === 'bn' ? 'আবর্তন' : 'Turnover'}</span>
            <TrendingUp className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.atr.assetTurnoverRatio.toFixed(2)}x
          </div>
          <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            TR {sym}
            {fmtNum(metrics.atr.averageTrueRange, 2)} ({metrics.atr.atrPctOfOutput.toFixed(1)}%)
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFocusTab(focusTab === 'mar' ? 'all' : 'mar')}
          className={`col-span-2 sm:col-span-1 text-left bg-white dark:bg-slate-900 border rounded-xl p-3 sm:p-4 transition-colors ${
            focusTab === 'mar'
              ? 'border-teal-600 dark:border-teal-500 ring-1 ring-teal-600/20'
              : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span>MAR · {lang === 'bn' ? 'অনুপাত' : 'Ratio'}</span>
            <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <div className="mt-1.5 text-xl sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {metrics.mar.marRatio.toFixed(2)}x
          </div>
          <div
            className={`mt-1 text-[11px] font-medium truncate ${
              metrics.mar.verdict === 'above_mar'
                ? 'text-emerald-700 dark:text-emerald-400'
                : metrics.mar.verdict === 'at_mar'
                  ? 'text-slate-700 dark:text-slate-300'
                  : 'text-red-700 dark:text-red-400'
            }`}
          >
            {metrics.mar.realizedReturnPct.toFixed(1)}% vs {metrics.mar.marHurdlePct.toFixed(1)}% MAR
          </div>
        </button>
      </div>

      {/* SECTION 1: KPI & KPG */}
      {(showSection('kpi') || showSection('kpg')) && (
        <div
          className={`grid grid-cols-1 ${
            showSection('kpi') && showSection('kpg') ? 'lg:grid-cols-2' : ''
          } gap-4 sm:gap-5`}
        >
          {showSection('kpi') && (
            <motion.section
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'KPI — মূল কর্মক্ষমতা সূচক বিশ্লেষণ' : 'KPI — Key Performance Indicators'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'অপটিমাল আউটপুট, সম্পদ ব্যবহার এবং সক্রিয় ভেরিয়েবল দক্ষতার সম্মিলিত সূচক।'
                      : 'Composite operational efficiency derived from optimality, constraint utilization, and active allocation.'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                    metrics.kpi.statusLabel === 'strong'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : metrics.kpi.statusLabel === 'moderate'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {metrics.kpi.statusLabel === 'strong' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {metrics.kpi.statusLabel === 'strong'
                      ? lang === 'bn'
                        ? 'উচ্চ দক্ষতা'
                        : 'High Efficiency'
                      : metrics.kpi.statusLabel === 'moderate'
                        ? lang === 'bn'
                          ? 'মাঝারি'
                          : 'Moderate'
                        : lang === 'bn'
                          ? 'পর্যালোচনা প্রয়োজন'
                          : 'Needs Review'}
                  </span>
                </span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    label: lang === 'bn' ? 'সামগ্রিক KPI সূচক' : 'Composite KPI Index',
                    value: `${metrics.kpi.indexScorePct}%`,
                    pct: metrics.kpi.indexScorePct,
                    barClass: 'bg-teal-600 dark:bg-teal-500',
                  },
                  {
                    label: lang === 'bn' ? 'গড় কনস্ট্রেইন্ট ব্যবহার' : 'Average Constraint Utilization',
                    value: `${metrics.kpi.avgUtilizationPct.toFixed(1)}%`,
                    pct: metrics.kpi.avgUtilizationPct,
                    barClass: 'bg-slate-800 dark:bg-slate-300',
                  },
                  {
                    label: lang === 'bn' ? 'সক্রিয় ডিসিশন ভেরিয়েবল' : 'Active Variable Allocation Rate',
                    value: `${metrics.kpi.activeVarRatioPct.toFixed(1)}% (${metrics.kpi.activeVars}/${metrics.kpi.totalVars})`,
                    pct: metrics.kpi.activeVarRatioPct,
                    barClass: 'bg-emerald-600 dark:bg-emerald-500',
                  },
                  {
                    label: lang === 'bn' ? 'সক্রিয় সীমাবদ্ধতা (Bottlenecks)' : 'Binding Constraint Ratio',
                    value: `${metrics.kpi.bottleneckRatioPct.toFixed(1)}% (${metrics.kpi.bindingCount}/${metrics.kpi.totalConstraints})`,
                    pct: metrics.kpi.bottleneckRatioPct,
                    barClass: 'bg-amber-600 dark:bg-amber-500',
                  },
                ].map((row) => (
                  <div key={row.label} className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">{row.label}</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {row.value}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                        style={{ width: `${Math.min(100, Math.max(0, row.pct))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'প্রতি ইউনিট ভেরিয়েবল ইল্ড' : 'Objective Yield per Allocated Unit'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {sym}
                  {fmtNum(metrics.kpi.unitYield, 3)} / unit
                </span>
              </div>
            </motion.section>
          )}

          {showSection('kpg') && (
            <motion.section
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'KPG — লক্ষ্যমাত্রা ও ব্যবধান বিশ্লেষণ' : 'KPG — Key Performance Goal & Gap'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'নির্ধারিত লক্ষ্যমাত্রার বিপরীতে প্রকৃত অর্জন এবং ঘাটতি পূরণের পথ।'
                      : 'Compares achieved optimum against target goal and identifies shadow-price leverage to close any gap.'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                    metrics.kpg.status === 'exceeded'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : metrics.kpg.status === 'on_track'
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {metrics.kpg.status === 'exceeded' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {metrics.kpg.status === 'exceeded'
                      ? lang === 'bn'
                        ? 'লক্ষ্য অর্জিত'
                        : 'Goal Achieved'
                      : metrics.kpg.status === 'on_track'
                        ? lang === 'bn'
                          ? 'লক্ষ্যের কাছাকাছি'
                          : 'Near Target'
                        : lang === 'bn'
                          ? 'ঘাটতি রয়েছে'
                          : 'Gap Detected'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'লক্ষ্য (Goal)' : 'Target Goal'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {sym}
                    {fmtNum(metrics.kpg.targetValue, 2)}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'অর্জিত (Actual)' : 'Actual Result'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {sym}
                    {fmtNum(metrics.kpg.actualValue, 2)}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'ব্যবধান (Gap)' : 'Gap Delta'}</div>
                  <div
                    className={`mt-1 font-mono tabular-nums font-semibold truncate ${
                      metrics.kpg.gapDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {metrics.kpg.gapDelta >= 0 ? '+' : ''}
                    {sym}
                    {fmtNum(metrics.kpg.gapDelta, 2)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-400 font-medium">
                    {lang === 'bn' ? 'লক্ষ্যমাত্রা অর্জনের হার' : 'Goal Attainment Progress'}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {metrics.kpg.attainmentPct.toFixed(1)}% ({metrics.kpg.gapPct >= 0 ? '+' : ''}
                    {metrics.kpg.gapPct.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      metrics.kpg.status === 'exceeded'
                        ? 'bg-emerald-600 dark:bg-emerald-500'
                        : metrics.kpg.status === 'on_track'
                          ? 'bg-teal-600 dark:bg-teal-500'
                          : 'bg-amber-600 dark:bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, metrics.kpg.attainmentPct))}%` }}
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {metrics.kpg.closingAction ? (
                  <>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {lang === 'bn' ? 'শ্যাডো প্রাইস সমাধান পথ: ' : 'Shadow-Price Gap Closure: '}
                    </span>
                    {lang === 'bn'
                      ? `${metrics.kpg.closingAction.constraintName} সীমা +${fmtNum(metrics.kpg.closingAction.requiredDeltaRhs, 2)} ইউনিট বাড়ালে (শ্যাডো প্রাইস ${fmtNum(metrics.kpg.closingAction.shadowPrice, 2)}) লক্ষ্যমাত্রার ঘাটতি পূরণ হতে পারে।`
                      : `Expanding ${metrics.kpg.closingAction.constraintName} by +${fmtNum(metrics.kpg.closingAction.requiredDeltaRhs, 2)} units (shadow price ${fmtNum(metrics.kpg.closingAction.shadowPrice, 2)}) closes the remaining KPG gap.`}
                  </>
                ) : metrics.kpg.gapDelta >= 0 ? (
                  <span>
                    {lang === 'bn'
                      ? 'বর্তমান সমাধান নির্ধারিত লক্ষ্যমাত্রা অতিক্রম করেছে। চাইলে উপরের লক্ষ্যমাত্রা বাড়িয়ে স্ট্রেচ টার্গেট পরীক্ষা করুন।'
                      : 'Current solution meets or exceeds the configured target goal. Raise KPG Target above to test stretch scenarios.'}
                  </span>
                ) : (
                  <span>
                    {lang === 'bn'
                      ? 'লক্ষ্যমাত্রা ও প্রকৃত ফলাফলের মধ্যে ব্যবধান রয়েছে; উপরের ইনপুট বা সীমা সমন্বয় করে পুনরায় সমাধান চালান।'
                      : 'A performance shortfall remains against the target goal; adjust resource capacity or objective pricing to bridge the gap.'}
                  </span>
                )}
              </div>
            </motion.section>
          )}
        </div>
      )}

      {/* SECTION 2: ATR & MAR */}
      {(showSection('atr') || showSection('mar')) && (
        <div
          className={`grid grid-cols-1 ${
            showSection('atr') && showSection('mar') ? 'lg:grid-cols-2' : ''
          } gap-4 sm:gap-5`}
        >
          {showSection('atr') && (
            <motion.section
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn'
                      ? 'ATR — সম্পদ আবর্তন অনুপাত ও ভোলাটিলিটি রেঞ্জ'
                      : 'ATR — Asset Turnover Ratio & Average True Range'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'প্রতি ইউনিট মূলধনে কত গুণ আউটপুট তৈরি হচ্ছে এবং রান জুড়ে স্থিতিশীলতার পরিসর।'
                      : 'Measures output generated per unit of capital deployed and objective dispersion across solve runs.'}
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-teal-800 dark:text-teal-400 shrink-0">
                  {metrics.atr.assetTurnoverRatio.toFixed(2)}x ATR
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'অ্যাসেট টার্নওভার' : 'Asset Turnover'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {metrics.atr.assetTurnoverRatio.toFixed(3)}x
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'গড় ট্রু রেঞ্জ (ATR)' : 'Avg True Range'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {sym}
                    {fmtNum(metrics.atr.averageTrueRange, 2)}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'রেঞ্জ শতাংশ' : 'Range % of Output'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {metrics.atr.atrPctOfOutput.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Clean Responsive SVG Trajectory & ATR Chart */}
              <div className="border border-slate-200/80 dark:border-slate-800 rounded-lg bg-slate-50/50 dark:bg-slate-950/60 p-2">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-36 sm:h-40 overflow-visible"
                  role="img"
                  aria-label="ATR and Objective Trajectory"
                >
                  {[0, 0.5, 1].map((frac) => {
                    const y = chartH - padB - frac * (chartH - padT - padB);
                    const val = minSeries + frac * spanSeries;
                    return (
                      <g key={frac}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={chartW - padR}
                          y2={y}
                          className="stroke-slate-200 dark:stroke-slate-800"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                        >
                          {fmtNum(val, 0)}
                        </text>
                      </g>
                    );
                  })}

                  {svgPoints.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke="#0f766e"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polylinePts}
                    />
                  )}

                  {svgPoints.map((pt, idx) => (
                    <g key={`${pt.label}-${idx}`}>
                      <circle cx={pt.x} cy={pt.y} r="4.5" className="fill-teal-700 dark:fill-teal-400 stroke-white dark:stroke-slate-900" strokeWidth="2" />
                      <text
                        x={pt.x}
                        y={chartH - 8}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            </motion.section>
          )}

          {showSection('mar') && (
            <motion.section
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {lang === 'bn'
                      ? 'MAR — ন্যূনতম গ্রহণযোগ্য রিটার্ন ও ঝুঁকি অনুপাত'
                      : 'MAR — Minimum Acceptable Return & MAR Ratio'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'bn'
                      ? 'কাঙ্ক্ষিত হার্ডল রেট বনাম অর্জিত রিটার্ন এবং সর্বোচ্চ ড্রডাউনের বিপরীতে ঝুঁকি-সমন্বিত অনুপাত।'
                      : 'Evaluates realized return against your MAR hurdle and computes return-to-drawdown efficiency.'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                    metrics.mar.verdict === 'above_mar'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : metrics.mar.verdict === 'at_mar'
                        ? 'text-slate-700 dark:text-slate-300'
                        : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {metrics.mar.verdict === 'above_mar' ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {metrics.mar.verdict === 'above_mar'
                      ? lang === 'bn'
                        ? 'MAR-এর ওপরে'
                        : 'Above MAR'
                      : metrics.mar.verdict === 'at_mar'
                        ? lang === 'bn'
                          ? 'সীমানায়'
                          : 'At MAR'
                        : lang === 'bn'
                          ? 'MAR-এর নিচে'
                          : 'Below MAR'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'অর্জিত রিটার্ন' : 'Realized Return'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {metrics.mar.realizedReturnPct.toFixed(2)}%
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'MAR ব্যবধান' : 'Excess vs MAR'}</div>
                  <div
                    className={`mt-1 font-mono tabular-nums font-semibold ${
                      metrics.mar.excessOverMarPct >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {metrics.mar.excessOverMarPct >= 0 ? '+' : ''}
                    {metrics.mar.excessOverMarPct.toFixed(2)}%
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 rounded-lg">
                  <div className="text-slate-500 dark:text-slate-400">{lang === 'bn' ? 'MAR অনুপাত' : 'MAR Ratio'}</div>
                  <div className="mt-1 font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-400">
                    {metrics.mar.marRatio.toFixed(2)}x
                  </div>
                </div>
              </div>

              {/* Visual Hurdle Comparison Bars */}
              <div className="space-y-3 text-xs pt-1">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      {lang === 'bn' ? 'অর্জিত রিটার্ন (%)' : 'Realized Model Return (%)'}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {metrics.mar.realizedReturnPct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        metrics.mar.verdict === 'below_mar' ? 'bg-red-600 dark:bg-red-500' : 'bg-teal-600 dark:bg-teal-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.max(2, (Math.abs(metrics.mar.realizedReturnPct) / marMaxBar) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      {lang === 'bn' ? 'ন্যূনতম গ্রহণযোগ্য হার্ডল (MAR %)' : 'MAR Hurdle Benchmark (%)'}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {metrics.mar.marHurdlePct.toFixed(2)}%
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-700 dark:bg-slate-400 transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(2, (Math.abs(metrics.mar.marHurdlePct) / marMaxBar) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{metrics.mar.returnFormulaNote}</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {lang === 'bn' ? 'ড্রডাউন:' : 'Max DD:'} {metrics.mar.effectiveDrawdownPct.toFixed(2)}%
                </span>
              </div>
            </motion.section>
          )}
        </div>
      )}

      {/* SECTION 3: KP (KEY PARAMETERS & VALUE DRIVERS) */}
      {showSection('kp') && (
        <motion.section
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {lang === 'bn'
                  ? 'KP — মূল নিয়ামক (Key Parameters) ও অবদান র‍্যাঙ্কিং'
                  : 'KP — Key Parameters & Sensitivity Drivers'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {lang === 'bn'
                  ? 'কোন ভেরিয়েবল এবং কনস্ট্রেইন্ট অপটিমাল ফলাফলকে সবচেয়ে বেশি প্রভাবিত করছে তার তালিকা।'
                  : 'Top decision variables ranked by objective contribution alongside critical binding constraints by shadow price.'}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0">
              <Activity className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
              <span className="font-mono tabular-nums font-semibold">
                {lang === 'bn' ? 'স্থিতিশীলতা:' : 'Stability:'} {metrics.kp.stabilityScorePct}%
              </span>
            </div>
          </div>

          {metrics.kp.drivers.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn'
                ? 'কোনো প্রজেক্ট সমাধান করলে প্রতিটি ভেরিয়েবল ও কনস্ট্রেইন্টের KP প্রভাব এখানে স্বয়ংক্রিয়ভাবে দেখাবে।'
                : 'Solve an optimization model to inspect variable contribution shares, shadow price drivers, and parameter sensitivity margins.'}
            </div>
          ) : (
            <>
              {/* Mobile Driver Cards */}
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {metrics.kp.drivers.map((d) => (
                  <div key={`${d.kind}-${d.name}`} className="p-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">{d.name}</span>
                      <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-400 shrink-0">
                        {d.sharePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{d.kind === 'variable' ? 'Variable KP' : 'Constraint KP'}</span>
                      <span className="font-mono tabular-nums">
                        {d.kind === 'variable' ? 'Contrib:' : 'Shadow:'} {fmtNum(d.impact, 3)}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${d.kind === 'variable' ? 'bg-teal-600 dark:bg-teal-500' : 'bg-amber-600 dark:bg-amber-500'}`}
                        style={{ width: `${Math.min(100, Math.max(2, d.sharePct))}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{d.marginNote}</div>
                  </div>
                ))}
              </div>

              {/* Desktop Drivers Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Parameter (KP)</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4 text-right">Activity / Value</th>
                      <th className="py-2.5 px-4 text-right">Impact (Obj / Shadow)</th>
                      <th className="py-2.5 px-4 w-40">Relative Weight</th>
                      <th className="py-2.5 px-4">Sensitivity Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {metrics.kp.drivers.map((d) => (
                      <tr key={`${d.kind}-${d.name}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-mono font-medium text-slate-900 dark:text-slate-100">{d.name}</td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                          {d.kind === 'variable'
                            ? lang === 'bn'
                              ? 'ডিসিশন ভেরিয়েবল'
                              : 'Decision Variable'
                            : lang === 'bn'
                              ? 'কনস্ট্রেইন্ট সীমা'
                              : 'Constraint Limit'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {fmtNum(d.value, 3)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {fmtNum(d.impact, 3)}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  d.kind === 'variable' ? 'bg-teal-600 dark:bg-teal-500' : 'bg-amber-600 dark:bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(2, d.sharePct))}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 w-11 text-right">
                              {d.sharePct.toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{d.marginNote}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </motion.section>
      )}
    </div>
  );
}

import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FileText, Layers, Play, Share2, SlidersHorizontal, Sparkles, XCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { ModelSpec, SolveRun, SolverParams } from '../shared/types.ts';
import { downloadTextFile, fmtBound, fmtDate, fmtNum } from '../utils/format.ts';
import { exportSolveResultPdf } from '../utils/pdfExport.ts';
import {
  computePerformanceMetrics,
  deriveDefaultMetricInputs,
} from '../utils/performanceMetrics.ts';
import { GraphicalCornerView } from './GraphicalCornerView.tsx';
import {
  AllocationAndContributionChart,
  ConstraintUtilizationChart,
  FeasibleRegion2DChart,
} from './OptimizationCharts.tsx';
import {
  PerformanceMetricsPanel,
  type MetricFocusTab,
} from './PerformanceMetricsPanel.tsx';
import { AiTextSkeleton, SolveWorkspaceSkeleton } from './SkeletonLoaders.tsx';

interface SolveWorkspaceProps {
  spec: ModelSpec;
  activeRun: SolveRun | null;
  runs: SolveRun[];
  onSelectRun: (runId: string) => void;
  solverParams: SolverParams;
  onChangeParams: (next: SolverParams) => void;
  onExecuteSolve: () => Promise<void>;
  solving: boolean;
  isDirty: boolean;
  onJumpToIis: () => void;
  onExplainRun: (runId: string, lang: 'en' | 'bn') => Promise<string>;
  onOpenShare?: () => void;
  canSolveRun?: boolean;
  canExcelIo?: boolean;
  canShareExport?: boolean;
  canPerformanceMetrics?: boolean;
  canAiAssistant?: boolean;
}

export function SolveWorkspace({
  spec,
  activeRun,
  runs,
  onSelectRun,
  solverParams,
  onChangeParams,
  onExecuteSolve,
  solving,
  isDirty,
  onJumpToIis,
  onExplainRun,
  onOpenShare,
  canSolveRun = true,
  canExcelIo = true,
  canShareExport = true,
  canPerformanceMetrics = true,
  canAiAssistant = true,
}: SolveWorkspaceProps) {
  const { lang, currency, currencySymbol, t } = useLanguage();
  const [explainLang, setExplainLang] = useState<'en' | 'bn'>(lang);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'overview' | 'metrics' | 'graphical'>('overview');
  const [metricFocus, setMetricFocus] = useState<MetricFocusTab>('all');

  useEffect(() => {
    if (!canPerformanceMetrics && viewMode === 'metrics') {
      setViewMode('overview');
    }
  }, [canPerformanceMetrics, viewMode]);

  const activeCurrency = spec.currency ?? currency;
  const activeSymbol = activeCurrency === 'USD' ? '$' : '৳';

  useEffect(() => {
    setExplainLang(lang);
  }, [lang]);

  const result = activeRun?.result ?? null;

  const exportCsvSolution = () => {
    if (!result) return;
    const rows: string[] = ['Section,Name,TypeOrSense,ValueOrLHS,RHSOrLower,UpperOrSlack,ShadowPriceOrReducedCost,Status'];
    for (const v of result.variableDetails) {
      rows.push(
        `Variable,"${v.name}",${v.type},${v.value},${v.lb ?? '-inf'},${v.ub ?? '+inf'},${v.reducedCost ?? ''},"${v.basisStatus ?? v.atBound}"`,
      );
    }
    for (const c of result.constraintDetails) {
      rows.push(
        `Constraint,"${c.name}",${c.sense},${c.activity},${c.rhs},${c.slack},${c.shadowPrice ?? ''},"${c.binding ? 'Binding' : 'Slack'}"`,
      );
    }
    downloadTextFile(`${spec.name.replace(/\s+/g, '_')}_solution.csv`, rows.join('\n'), 'text/csv');
  };

  const handleExplain = async () => {
    if (!activeRun) return;
    setExplaining(true);
    setExplainError(null);
    try {
      await onExplainRun(activeRun.id, explainLang);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'AI explanation failed');
    } finally {
      setExplaining(false);
    }
  };

  const maxAbsVar = result
    ? Math.max(1e-9, ...result.variableDetails.map((v) => Math.abs(v.value)))
    : 1;

  const bindingCount = result ? result.constraintDetails.filter((c) => c.binding).length : 0;

  const quickMetrics = useMemo(() => {
    if (!result || result.objective === null) return null;
    const defaults = deriveDefaultMetricInputs(spec, result, runs);
    return computePerformanceMetrics(spec, result, runs, defaults);
  }, [spec, result, runs]);

  const openMetricStudio = (focus: MetricFocusTab) => {
    setMetricFocus(focus);
    setViewMode('metrics');
  };

  return (
    <div className="space-y-5">
      {/* Solver Configuration Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start sm:items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-0 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.solve.engineTitle}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.solve.engineDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 w-full sm:w-auto min-w-0">
            {runs.length > 0 && (
              <select
                value={activeRun?.id ?? ''}
                onChange={(e) => onSelectRun(e.target.value)}
                className="w-full sm:w-auto max-w-full min-w-0 px-3 py-1.5 min-h-[38px] sm:min-h-0 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 truncate"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    Run {r.id.slice(-6)} · v{r.versionNumber} · {r.result.status.toUpperCase()} ({fmtDate(r.createdAt)})
                  </option>
                ))}
              </select>
            )}
            {canSolveRun && (
              <motion.button
                whileTap={{ scale: 0.98 }}
                type="button"
                disabled={solving || isDirty}
                title={isDirty ? 'Commit draft edits first to maintain version auditability' : 'Run HiGHS optimization'}
                onClick={onExecuteSolve}
                className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                {solving ? t.actions.solving : t.actions.executeSolve}
              </motion.button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4 pt-3.5 sm:pt-4 text-xs">
          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Solver Adapter</span>
            <select
              value={solverParams.solverId}
              onChange={(e) =>
                onChangeParams({ ...solverParams, solverId: e.target.value as SolverParams['solverId'] })
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="highs-wasm">HiGHS WASM (Default)</option>
              <option value="gurobi-byol" disabled>Gurobi BYOL (Enterprise License)</option>
              <option value="cplex-byol" disabled>IBM CPLEX BYOL (Enterprise)</option>
            </select>
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Time Limit (sec)</span>
            <input
              type="number"
              min={1}
              max={3600}
              value={solverParams.timeLimitSec}
              onChange={(e) =>
                onChangeParams({ ...solverParams, timeLimitSec: Math.max(1, Number(e.target.value) || 60) })
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">MIP Rel Gap</span>
            <input
              type="number"
              step="0.0001"
              min={0}
              max={1}
              value={solverParams.mipRelGap}
              onChange={(e) =>
                onChangeParams({ ...solverParams, mipRelGap: Math.max(0, Number(e.target.value) || 0) })
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Presolve</span>
            <select
              value={solverParams.presolve}
              onChange={(e) =>
                onChangeParams({ ...solverParams, presolve: e.target.value as SolverParams['presolve'] })
              }
              className="mt-1 w-full px-2.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
            >
              <option value="on">On (Recommended)</option>
              <option value="choose">Auto Choose</option>
              <option value="off">Off (Raw Diagnostics)</option>
            </select>
          </label>

          <div className="flex flex-col justify-end pb-1 min-h-[38px] sm:min-h-0">
            <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
              <input
                type="checkbox"
                checked={solverParams.autoScale}
                onChange={(e) => onChangeParams({ ...solverParams, autoScale: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-700 focus:ring-teal-600"
              />
              Equilibration Scaling
            </label>
          </div>
        </div>
      </div>

      {/* Shimmer Loading Skeleton State */}
      {solving && <SolveWorkspaceSkeleton />}

      {/* Empty State */}
      {!solving && !result && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.solve.emptyTitle}</div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t.solve.emptyDesc}
          </p>
          {canSolveRun && (
            <button
              type="button"
              disabled={isDirty}
              onClick={onExecuteSolve}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
            >
              <Play className="w-3.5 h-3.5" />
              {t.solve.runFirst}
            </button>
          )}
        </div>
      )}

      {/* Populated Results */}
      {!solving && result && (
        <>
          {/* Staggered Animated 2x2 Mobile / 4-Column Desktop KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.0, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 sm:hover:-translate-y-0.5 transition-transform duration-150"
            >
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">{t.solve.kpiStatus}</div>
              <div className="mt-1 sm:mt-1.5 flex items-center gap-1.5 sm:gap-2 min-w-0">
                {result.status === 'optimal' || result.status === 'feasible' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                )}
                <span
                  className={`text-base sm:text-lg font-semibold truncate ${
                    result.status === 'optimal'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : result.status === 'infeasible' || result.status === 'unbounded'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {result.rawStatus}
                </span>
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                {result.problemClass} · {result.solverVersion}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 sm:hover:-translate-y-0.5 transition-transform duration-150"
            >
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-1.5">
                <span className="truncate">
                  {t.solve.kpiObjective} ({spec.objective.sense.toUpperCase()})
                </span>
                <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                  {activeCurrency}
                </span>
              </div>
              <div className="mt-1 sm:mt-1.5 text-lg sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {result.objective !== null ? `${activeSymbol}${fmtNum(result.objective, 4)}` : '—'}
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {result.mipGap !== null ? `Gap: ${(result.mipGap * 100).toFixed(3)}%` : `${activeCurrency} (${activeSymbol || currencySymbol})`}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 sm:hover:-translate-y-0.5 transition-transform duration-150"
            >
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">{t.solve.kpiExecution}</div>
              <div className="mt-1 sm:mt-1.5 text-lg sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {fmtNum(result.solveTimeMs, 2)} ms
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {result.iterations} iters · {result.mipNodes} nodes
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 sm:hover:-translate-y-0.5 transition-transform duration-150"
            >
              <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">{t.solve.kpiBottlenecks}</div>
              <div className="mt-1 sm:mt-1.5 text-lg sm:text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white truncate">
                {bindingCount} / {result.constraintDetails.length}
              </div>
              <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {t.solve.bindingAtOptimum}
              </div>
            </motion.div>
          </div>

          {/* Interactive 5-Metric Executive Strip: KPI · KPG · KP · ATR · MAR */}
          {canPerformanceMetrics && quickMetrics && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-3.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-3">
                {[
                  {
                    id: 'kpi' as const,
                    code: 'KPI',
                    sub: lang === 'bn' ? 'কর্মক্ষমতা' : 'Index',
                    value: `${quickMetrics.kpi.indexScorePct}%`,
                    note: `${Math.round(quickMetrics.kpi.avgUtilizationPct)}% util`,
                  },
                  {
                    id: 'kpg' as const,
                    code: 'KPG',
                    sub: lang === 'bn' ? 'লক্ষ্যমাত্রা' : 'Goal',
                    value: `${quickMetrics.kpg.attainmentPct.toFixed(1)}%`,
                    note: `${quickMetrics.kpg.gapDelta >= 0 ? '+' : ''}${activeSymbol}${fmtNum(quickMetrics.kpg.gapDelta, 1)}`,
                  },
                  {
                    id: 'kp' as const,
                    code: 'KP',
                    sub: lang === 'bn' ? 'স্থিতিশীলতা' : 'Stability',
                    value: `${quickMetrics.kp.stabilityScorePct}%`,
                    note: quickMetrics.kp.topVariable?.name ?? `${quickMetrics.kp.totalDriversCount} params`,
                  },
                  {
                    id: 'atr' as const,
                    code: 'ATR',
                    sub: lang === 'bn' ? 'টার্নওভার' : 'Turnover',
                    value: `${quickMetrics.atr.assetTurnoverRatio.toFixed(2)}x`,
                    note: `TR ${activeSymbol}${fmtNum(quickMetrics.atr.averageTrueRange, 1)}`,
                  },
                  {
                    id: 'mar' as const,
                    code: 'MAR',
                    sub: lang === 'bn' ? 'রিটার্ন/ঝুঁকি' : 'Ratio',
                    value: `${quickMetrics.mar.marRatio.toFixed(2)}x`,
                    note: `${quickMetrics.mar.realizedReturnPct.toFixed(1)}% vs ${quickMetrics.mar.marHurdlePct.toFixed(1)}%`,
                  },
                ].map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openMetricStudio(item.id)}
                    className={`text-left px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-800/70 hover:bg-teal-50/60 dark:hover:bg-teal-950/60 hover:border-teal-300 dark:hover:border-teal-700 transition-colors ${
                      idx === 4 ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{item.code}</span>
                      <span className="truncate ml-1">{item.sub}</span>
                    </div>
                    <div className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-teal-800 dark:text-teal-300 truncate">
                      {item.value}
                    </div>
                    <div className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                      {item.note}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Multiple Optimal Solutions Alert Banner (Capability #5) */}
          {result.multipleOptimal?.detected && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Layers className="w-5 h-5 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                    {t.solve.multipleOptTitle}
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5">
                    {result.multipleOptimal.note}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewMode('graphical')}
                className="px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-white dark:bg-amber-950/80 hover:bg-amber-100 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-700 rounded-lg whitespace-nowrap"
              >
                {t.solve.multipleOptAction}
              </button>
            </div>
          )}

          {/* Infeasible / Unbounded Alert Banner */}
          {(result.status === 'infeasible' || result.status === 'unbounded') && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/70 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-red-900 dark:text-red-200">
                    {result.status === 'infeasible'
                      ? 'No Feasible Solution Exists — IIS Conflict Detected'
                      : 'Model Is Unbounded — Primal Ray Detected'}
                  </div>
                  <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
                    {result.iis?.summary || result.unboundedDiagnosis?.summary}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onJumpToIis}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap"
              >
                Inspect Conflict &amp; Relaxations
              </button>
            </div>
          )}

          {/* Export Strip & AI Explainer */}
          {(result.status === 'optimal' || result.status === 'feasible') &&
            (canAiAssistant || canShareExport || canExcelIo || (onOpenShare && canShareExport)) && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.solve.explainerTitle}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t.solve.explainerDesc}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                  {canAiAssistant && (
                    <>
                      <div className="col-span-2 sm:col-span-1 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setExplainLang('en')}
                          className={`flex-1 sm:flex-initial px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md ${
                            explainLang === 'en' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          English
                        </button>
                        <button
                          type="button"
                          onClick={() => setExplainLang('bn')}
                          className={`flex-1 sm:flex-initial px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-md ${
                            explainLang === 'bn' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          বাংলা
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={explaining}
                        onClick={handleExplain}
                        className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 disabled:opacity-50 rounded-lg whitespace-nowrap transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-teal-400 dark:text-teal-100" />
                        {explaining ? t.solve.explainingBtn : t.solve.explainBtn}
                      </button>
                    </>
                  )}

                  {canShareExport && (
                    <button
                      type="button"
                      onClick={() => exportSolveResultPdf(spec, result, activeRun?.versionNumber)}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                    >
                      <FileText className="w-3.5 h-3.5 text-red-700 dark:text-red-400" />
                      {t.actions.exportPdf}
                    </button>
                  )}

                  {canExcelIo && (
                    <a
                      href={`/api/runs/${activeRun!.id}/export/xlsx`}
                      className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      {t.actions.exportExcel}
                    </a>
                  )}

                  {canShareExport && (
                    <>
                      <button
                        type="button"
                        onClick={exportCsvSolution}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        {t.actions.exportCsv}
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadTextFile(`${spec.name.replace(/\s+/g, '_')}.lp`, result.lpText)}
                        className="flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        {t.actions.exportLp}
                      </button>
                    </>
                  )}

                  {onOpenShare && canShareExport && (
                    <button
                      type="button"
                      onClick={onOpenShare}
                      className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg whitespace-nowrap"
                    >
                      <Share2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      {t.actions.share}
                    </button>
                  )}
                </div>
              </div>

              {explainError && (
                <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
                  {explainError}
                </div>
              )}

              {explaining && <AiTextSkeleton />}

              {!explaining && activeRun?.aiExplanation && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap"
                >
                  {activeRun.aiExplanation}
                </motion.div>
              )}
            </div>
          )}

          {/* Workspace View Mode Switch: Executive Charts vs KPI/KPG/KP/ATR/MAR vs Corner Point / Steps / LHS=RHS */}
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg w-full sm:w-fit overflow-x-auto no-scrollbar text-xs">
            <button
              type="button"
              onClick={() => setViewMode('overview')}
              className={`relative flex-1 sm:flex-initial px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-100 ${
                viewMode === 'overview' ? 'text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {viewMode === 'overview' && (
                <motion.span
                  layoutId="solve-viewmode-pill"
                  transition={{ type: 'spring', stiffness: 720, damping: 40, mass: 0.45 }}
                  className="absolute inset-0 bg-slate-900 dark:bg-teal-700 rounded-md"
                />
              )}
              <span className="relative z-10">{t.solve.viewOverview}</span>
            </button>
            {canPerformanceMetrics && (
              <button
                type="button"
                onClick={() => openMetricStudio('all')}
                className={`relative flex-1 sm:flex-initial px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-100 ${
                  viewMode === 'metrics' ? 'text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {viewMode === 'metrics' && (
                  <motion.span
                    layoutId="solve-viewmode-pill"
                    transition={{ type: 'spring', stiffness: 720, damping: 40, mass: 0.45 }}
                    className="absolute inset-0 bg-slate-900 dark:bg-teal-700 rounded-md"
                  />
                )}
                <span className="relative z-10">{t.solve.viewMetrics}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setViewMode('graphical')}
              className={`relative flex-1 sm:flex-initial px-3 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 rounded-md font-medium whitespace-nowrap shrink-0 transition-colors duration-100 ${
                viewMode === 'graphical' ? 'text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {viewMode === 'graphical' && (
                <motion.span
                  layoutId="solve-viewmode-pill"
                  transition={{ type: 'spring', stiffness: 720, damping: 40, mass: 0.45 }}
                  className="absolute inset-0 bg-slate-900 dark:bg-teal-700 rounded-md"
                />
              )}
              <span className="relative z-10">{t.solve.viewGraphical}</span>
            </button>
          </div>

          {viewMode === 'graphical' ? (
            <GraphicalCornerView spec={spec} result={result} />
          ) : viewMode === 'metrics' ? (
            <PerformanceMetricsPanel
              spec={spec}
              activeRun={activeRun}
              runs={runs}
              initialFocus={metricFocus}
            />
          ) : (
            <>
              {/* Visual Analytics & Feasible Region Graphs */}
              {(result.status === 'optimal' || result.status === 'feasible') && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <AllocationAndContributionChart
                      variables={result.variableDetails}
                      sense={spec.objective.sense}
                    />
                    <ConstraintUtilizationChart constraints={result.constraintDetails} />
                  </div>
                  <FeasibleRegion2DChart spec={spec} result={result} />
                </div>
              )}

              {result.status === 'infeasible' && spec.variables.length >= 2 && (
                <FeasibleRegion2DChart spec={spec} result={result} />
              )}

          {/* Decision Variables Allocation Table + Mobile Cards */}
          {result.variableDetails.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.solve.varsTableTitle}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Primal allocations, objective contributions, and reduced costs.</p>
                </div>
                <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">{result.variableDetails.length} vars</span>
              </div>

              {/* Mobile Card List */}
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {result.variableDetails.map((v) => {
                  const pct = Math.min(100, Math.round((Math.abs(v.value) / maxAbsVar) * 100));
                  return (
                    <div key={v.name} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{v.name}</span>
                          {v.unit ? <span className="ml-1 text-slate-400 dark:text-slate-500">({v.unit})</span> : null}
                          <span className="ml-2 text-[11px] capitalize text-slate-500 dark:text-slate-400">{v.type}</span>
                        </div>
                        <span className="font-mono text-sm font-bold tabular-nums text-teal-800 dark:text-teal-300 shrink-0">
                          {fmtNum(v.value, 4)}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${v.value >= 0 ? 'bg-teal-600' : 'bg-amber-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        <div>
                          <span className="text-slate-400 dark:text-slate-500 block">Obj Coef</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">{fmtNum(v.objCoef, 3)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 dark:text-slate-500 block">Red. Cost</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                            {v.reducedCost !== null ? fmtNum(v.reducedCost, 3) : '—'}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400 dark:text-slate-500 block">Bounds</span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            [{fmtBound(v.lb, '-∞')}, {fmtBound(v.ub, '+∞')}]
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Variable</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Optimal Value</th>
                      <th className="py-2.5 px-3 w-44">Allocation Magnitude</th>
                      <th className="py-2.5 px-3 text-right">Bounds [LB, UB]</th>
                      <th className="py-2.5 px-3 text-right">Obj Coef</th>
                      <th className="py-2.5 px-3 text-right">Reduced Cost</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.variableDetails.map((v, idx) => {
                      const pct = Math.min(100, Math.round((Math.abs(v.value) / maxAbsVar) * 100));
                      return (
                        <tr key={v.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100">
                            {v.name}
                            {v.unit ? <span className="ml-1.5 text-slate-400 dark:text-slate-500 font-sans">({v.unit})</span> : null}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400 capitalize">{v.type}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {fmtNum(v.value, 4)}
                          </td>
                          <td className="py-2 px-3">
                            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${pct}%` }}
                                transition={{ duration: 0.4, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                                className={`h-full rounded-full ${v.value >= 0 ? 'bg-teal-600' : 'bg-amber-600'}`}
                              />
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            [{fmtBound(v.lb, '-∞')}, {fmtBound(v.ub, '+∞')}]
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {fmtNum(v.objCoef, 4)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {v.reducedCost !== null ? fmtNum(v.reducedCost, 4) : '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">
                            {v.basisStatus ?? (v.atBound === 'interior' ? 'Interior' : `At ${v.atBound}`)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Constraints Activity & Shadow Price Table + Mobile Cards */}
          {result.constraintDetails.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.solve.consTableTitle}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Binding constraints limit the objective; Shadow Price shows objective change per +1 unit relaxation of RHS.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">{result.constraintDetails.length} rows</span>
              </div>

              {/* Mobile Card List */}
              <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-800">
                {result.constraintDetails.map((c) => {
                  const util = c.utilizationPct !== null ? Math.min(100, Math.max(0, c.utilizationPct)) : 0;
                  return (
                    <div key={c.name} className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">{c.name}</div>
                          {c.description && <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{c.description}</div>}
                        </div>
                        <span className={`shrink-0 font-semibold ${c.binding ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                          {c.binding ? 'Binding' : 'Slack'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${c.binding ? 'bg-amber-600' : 'bg-slate-400 dark:bg-slate-500'}`}
                            style={{ width: `${util}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 w-10 text-right">
                          {c.utilizationPct !== null ? `${Math.round(c.utilizationPct)}%` : '—'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div>
                          <span className="text-slate-400 dark:text-slate-500 block">LHS {c.sense} RHS</span>
                          <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                            {fmtNum(c.activity, 2)} / {fmtNum(c.rhs, 2)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 dark:text-slate-500 block">Slack</span>
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{fmtNum(c.slack, 3)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-400 dark:text-slate-500 block">Shadow Price</span>
                          <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-300">
                            {c.shadowPrice !== null ? fmtNum(c.shadowPrice, 4) : '—'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Constraint</th>
                      <th className="py-2.5 px-3 text-right">Activity (LHS)</th>
                      <th className="py-2.5 px-3 text-center">Sense</th>
                      <th className="py-2.5 px-3 text-right">Limit (RHS)</th>
                      <th className="py-2.5 px-3 text-right">Slack</th>
                      <th className="py-2.5 px-3 w-32">Utilization</th>
                      <th className="py-2.5 px-3 text-right">Shadow Price</th>
                      <th className="py-2.5 px-3">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.constraintDetails.map((c) => {
                      const util = c.utilizationPct !== null ? Math.min(100, Math.max(0, c.utilizationPct)) : 0;
                      return (
                        <tr key={c.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2 px-3">
                            <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{c.name}</div>
                            {c.description && <div className="text-slate-500 dark:text-slate-400 truncate max-w-xs">{c.description}</div>}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {fmtNum(c.activity, 4)}
                          </td>
                          <td className="py-2 px-3 text-center font-mono text-slate-600 dark:text-slate-400">{c.sense}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {fmtNum(c.rhs, 4)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {fmtNum(c.slack, 4)}
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${c.binding ? 'bg-amber-600' : 'bg-slate-400 dark:bg-slate-500'}`}
                                  style={{ width: `${util}%` }}
                                />
                              </div>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 w-10 text-right">
                                {c.utilizationPct !== null ? `${Math.round(c.utilizationPct)}%` : '—'}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-teal-800 dark:text-teal-300">
                            {c.shadowPrice !== null ? fmtNum(c.shadowPrice, 4) : '—'}
                          </td>
                          <td className="py-2 px-3">
                            <span className={`font-medium ${c.binding ? 'text-amber-700 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400'}`}>
                              {c.binding ? 'Binding' : 'Slack'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
            </>
          )}
        </>
      )}
    </div>
  );
}

import { AlertTriangle, CheckCircle2, Info, Sparkles, Wand2 } from 'lucide-react';
import { useState } from 'react';
import type { ModelSpec, SolveRun } from '../shared/types.ts';
import { fmtBound, fmtNum } from '../utils/format.ts';
import { SensitivityRhsChart } from './OptimizationCharts.tsx';

interface SensitivityAndIisProps {
  spec: ModelSpec;
  activeRun: SolveRun | null;
  onApplyMinimalRelaxation: (nextSpec: ModelSpec, commitMsg: string) => Promise<void>;
  onDebugInfeasible: (runId: string, lang: 'en' | 'bn') => Promise<string>;
}

export function SensitivityAndIis({
  spec,
  activeRun,
  onApplyMinimalRelaxation,
  onDebugInfeasible,
}: SensitivityAndIisProps) {
  const [debugLang, setDebugLang] = useState<'en' | 'bn'>('en');
  const [debugging, setDebugging] = useState(false);
  const [debugNotes, setDebugNotes] = useState<string | null>(null);
  const [debugErr, setDebugErr] = useState<string | null>(null);
  const [applyingRelax, setApplyingRelax] = useState(false);

  const result = activeRun?.result ?? null;

  if (!result) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">No Solve Run Selected</div>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Execute a solve first to inspect LP sensitivity ranging, shadow prices, or IIS conflict diagnostics.
        </p>
      </div>
    );
  }

  const handleAiDebug = async () => {
    if (!activeRun) return;
    setDebugging(true);
    setDebugErr(null);
    try {
      const text = await onDebugInfeasible(activeRun.id, debugLang);
      setDebugNotes(text);
    } catch (err) {
      setDebugErr(err instanceof Error ? err.message : 'AI diagnosis failed');
    } finally {
      setDebugging(false);
    }
  };

  const handleApplyRelaxation = async () => {
    if (!result.iis || result.iis.minimalRelaxations.length === 0) return;
    setApplyingRelax(true);
    try {
      const cloned: ModelSpec = JSON.parse(JSON.stringify(spec));
      for (const rel of result.iis.minimalRelaxations) {
        if (rel.targetType === 'constraint') {
          const con = cloned.constraints.find((c) => c.name === rel.target);
          if (con) {
            if (con.sense === '<=') con.rhs = Math.ceil((con.rhs + rel.violationAmount) * 1000) / 1000;
            else if (con.sense === '>=') con.rhs = Math.floor((con.rhs - rel.violationAmount) * 1000) / 1000;
          }
        } else if (rel.targetType === 'variable_lb') {
          const v = cloned.variables.find((x) => x.name === rel.target);
          if (v && v.lb !== null) v.lb = Math.floor((v.lb - rel.violationAmount) * 1000) / 1000;
        } else if (rel.targetType === 'variable_ub') {
          const v = cloned.variables.find((x) => x.name === rel.target);
          if (v && v.ub !== null) v.ub = Math.ceil((v.ub + rel.violationAmount) * 1000) / 1000;
        }
      }
      await onApplyMinimalRelaxation(cloned, 'Applied HiGHS minimal feasibility relaxation');
    } finally {
      setApplyingRelax(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* INFEASIBILITY EXPLORER (IIS) */}
      {result.status === 'infeasible' && (
        <div className="space-y-4">
          <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl p-3.5 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400 mt-0.5 shrink-0" />
                <div>
                  <h2 className="text-sm font-semibold text-red-950 dark:text-red-200">
                    Irreducible Infeasible Subsystem (IIS) Conflict Explorer
                  </h2>
                  <p className="text-xs text-red-800 dark:text-red-300 mt-1">
                    {result.iis?.summary ?? 'This constraint system has no feasible intersection.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <div className="flex items-center gap-1 p-1 bg-white/80 dark:bg-slate-900/90 border border-red-200 dark:border-red-900 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setDebugLang('en')}
                    className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded ${
                      debugLang === 'en' ? 'bg-red-700 text-white' : 'text-red-900 dark:text-red-200'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setDebugLang('bn')}
                    className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded ${
                      debugLang === 'bn' ? 'bg-red-700 text-white' : 'text-red-900 dark:text-red-200'
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
                <button
                  type="button"
                  disabled={debugging}
                  onClick={handleAiDebug}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 rounded-lg whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-400 dark:text-white" />
                  {debugging ? 'Diagnosing IIS...' : 'AI Debug Assistant'}
                </button>
              </div>
            </div>

            {debugErr && <div className="text-xs text-red-700 dark:text-red-400">{debugErr}</div>}
            {debugNotes && (
              <div className="p-3.5 sm:p-4 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-lg text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {debugNotes}
              </div>
            )}
          </div>

          {/* Conflicting Constraints Table */}
          {result.iis && result.iis.conflictingConstraints.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conflicting Constraints in IIS ({result.iis.conflictingConstraints.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Removing or relaxing any constraint in this minimal subsystem resolves the algebraic contradiction.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Constraint Name</th>
                      <th className="py-2.5 px-3">Expression</th>
                      <th className="py-2.5 px-3 text-center">Sense</th>
                      <th className="py-2.5 px-3 text-right">RHS</th>
                      <th className="py-2.5 px-3">Conflict Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.iis.conflictingConstraints.map((c) => {
                      const expr = Object.entries(c.terms)
                        .map(([k, v], i) => `${i > 0 && v >= 0 ? '+ ' : v < 0 ? '- ' : ''}${Math.abs(v)}·${k}`)
                        .join(' ');
                      return (
                        <tr key={c.name} className="bg-red-50/30 dark:bg-red-950/25">
                          <td className="py-2 px-3 font-mono font-semibold text-red-900 dark:text-red-300">{c.name}</td>
                          <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">{expr}</td>
                          <td className="py-2 px-3 text-center font-mono text-red-800 dark:text-red-300">{c.sense}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-red-900 dark:text-red-300">
                            {fmtNum(c.rhs, 4)}
                          </td>
                          <td className="py-2 px-3 text-red-700 dark:text-red-400 font-medium">{c.boundStatus}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Minimal Feasibility Relaxation Table */}
          {result.iis && result.iis.minimalRelaxations.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Minimal Feasibility Relaxation Suggestions
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Minimum L1 bound perturbation computed by HiGHS to restore feasibility.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={applyingRelax}
                  onClick={handleApplyRelaxation}
                  className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[38px] sm:min-h-0 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {applyingRelax ? 'Saving New Version...' : 'Apply Relaxation as New Version'}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 font-mono">Current Bound</th>
                      <th className="py-2.5 px-3 font-mono">Minimal Relaxed Bound</th>
                      <th className="py-2.5 px-3 text-right">Delta Required</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.iis.minimalRelaxations.map((r, i) => (
                      <tr key={`${r.target}_${i}`}>
                        <td className="py-2 px-3 font-mono font-semibold text-slate-900 dark:text-slate-100">{r.target}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 capitalize">{r.targetType.replace('_', ' ')}</td>
                        <td className="py-2 px-3 font-mono text-red-700 dark:text-red-400">{r.originalBound}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">{r.suggestedBound}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {fmtNum(r.violationAmount, 4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNBOUNDED DIAGNOSIS */}
      {result.status === 'unbounded' && result.unboundedDiagnosis && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5 sm:p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">Unbounded Ray Diagnosis</h2>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-1">{result.unboundedDiagnosis.summary}</p>
            </div>
          </div>
          {result.unboundedDiagnosis.variablesInRay.length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-amber-50/50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                    <th className="py-2 px-3">Variable</th>
                    <th className="py-2 px-3 text-right">Primal Ray Direction</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100 dark:divide-amber-900/50">
                  {result.unboundedDiagnosis.variablesInRay.map((r) => (
                    <tr key={r.name}>
                      <td className="py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100">{r.name}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-800 dark:text-amber-300">
                        {r.rayDirection > 0 ? `+${r.rayDirection}` : r.rayDirection} → ∞
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LP SENSITIVITY & RANGING REPORT */}
      {(result.status === 'optimal' || result.status === 'feasible') && (
        <>
          {result.problemClass !== 'LP' && (
            <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300">
              <Info className="w-4 h-4 text-slate-500 dark:text-slate-400 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {result.problemClass} Sensitivity Note:
                </span>{' '}
                Continuous simplex shadow prices and allowable ranging intervals are mathematically defined for pure Linear Programs (LP). For {result.problemClass} models, use the <strong>What-If &amp; Compare</strong> tab to sweep constraint capacities and measure discrete objective transitions.
              </div>
            </div>
          )}

          <SensitivityRhsChart constraints={result.constraintDetails} />

          {/* Constraint RHS Sensitivity Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Constraint Shadow Prices &amp; Allowable RHS Ranges
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shadow Price holds valid while the constraint RHS stays within [Allowable Min, Allowable Max].
                </p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3 sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">Constraint</th>
                    <th className="py-2.5 px-3 text-right">Shadow Price</th>
                    <th className="py-2.5 px-3 text-right">Allowable Min RHS</th>
                    <th className="py-2.5 px-3 text-right">Current RHS</th>
                    <th className="py-2.5 px-3 text-right">Allowable Max RHS</th>
                    <th className="py-2.5 px-3 text-right">Slack</th>
                    <th className="py-2.5 px-3">Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.constraintDetails.map((c) => (
                    <tr key={c.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 sticky left-0 bg-white dark:bg-slate-900 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">{c.name}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-teal-800 dark:text-teal-300">
                        {c.shadowPrice !== null ? fmtNum(c.shadowPrice, 4) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {fmtBound(c.allowableRhsMin, '-∞')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {fmtNum(c.rhs, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {fmtBound(c.allowableRhsMax, '+∞')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {fmtNum(c.slack, 4)}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{c.basisStatus ?? (c.binding ? 'Binding' : 'Slack')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Objective Coefficient Sensitivity Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Variable Reduced Costs &amp; Allowable Objective Coefficient Ranges
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Current primal allocation remains optimal while objective coefficient stays within [Allowable Min, Allowable Max].
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3 sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">Variable</th>
                    <th className="py-2.5 px-3 text-right">Optimal Value</th>
                    <th className="py-2.5 px-3 text-right">Reduced Cost</th>
                    <th className="py-2.5 px-3 text-right">Allowable Min Coef</th>
                    <th className="py-2.5 px-3 text-right">Current Obj Coef</th>
                    <th className="py-2.5 px-3 text-right">Allowable Max Coef</th>
                    <th className="py-2.5 px-3">Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {result.variableDetails.map((v) => (
                    <tr key={v.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 sticky left-0 bg-white dark:bg-slate-900 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">{v.name}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {fmtNum(v.value, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-amber-800 dark:text-amber-300">
                        {v.reducedCost !== null ? fmtNum(v.reducedCost, 4) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {fmtBound(v.allowableObjMin, '-∞')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {fmtNum(v.objCoef, 4)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {fmtBound(v.allowableObjMax, '+∞')}
                      </td>
                      <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{v.basisStatus ?? v.atBound}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

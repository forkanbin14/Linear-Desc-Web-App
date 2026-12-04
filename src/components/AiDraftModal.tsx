import { AlertTriangle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { authFetch } from '../context/AuthContext.tsx';
import type { ModelSpec, ValidationReport } from '../shared/types.ts';
import { AiTextSkeleton } from './SkeletonLoaders.tsx';

interface AiDraftModalProps {
  open: boolean;
  onClose: () => void;
  hasActiveProject: boolean;
  onConfirmAsNewProject: (spec: ModelSpec) => Promise<void>;
  onConfirmAsNewVersion: (spec: ModelSpec, msg: string) => Promise<void>;
}

const EXAMPLE_PROMPTS = [
  'Budget 10 lakh taka, 3ta project (Solar, Logistics, Fintech) er majhe max return: Solar returns 18% (cost 4L, risk 12%), Logistics returns 14% (cost 3.5L, risk 8%), Fintech returns 24% (cost 5L, risk 28%). Weighted average portfolio risk <= 18% and at least 2 projects must be selected.',
  'Allocate $25M treasury liquidity across 4 instruments: T-Bills (4.1% yield, 0% risk weight), IG Bonds (5.8% yield, 20% risk weight), Senior Loans (8.2% yield, 50% risk weight), and Mezzanine (12.5% yield, 100% risk weight). Maximize annual yield while keeping weighted risk <= 35%, T-Bills >= $6M, and Mezzanine <= $4M.',
  'Minimize production + shipping cost for 2 factories (North cap 500, cost $12/unit; South cap 700, cost $10/unit) supplying 3 depots with demand 300, 400, 350. Shipping costs from North: $4, $6, $8; from South: $7, $3, $5.',
];

export function AiDraftModal({
  open,
  onClose,
  hasActiveProject,
  onConfirmAsNewProject,
  onConfirmAsNewVersion,
}: AiDraftModalProps) {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPTS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{
    spec: ModelSpec;
    validation: ValidationReport;
    modelingNotes: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const generateDraft = async () => {
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);
    setDraft(null);
    try {
      const res = await authFetch('/api/ai/nl-to-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate model spec');
      setDraft(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 sm:backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl sm:rounded-xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Natural Language → Validated Model Spec
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                AI drafts are schema-validated and require explicit human confirmation before entering the solver.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="group p-2 sm:p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg shrink-0"
          >
            <X className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Describe Problem (English, Bengali, or Banglish)
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {EXAMPLE_PROMPTS.map((ex, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setPrompt(ex)}
                    className="px-2.5 py-1.5 sm:py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md"
                  >
                    Example {idx + 1}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Budget 10 lakh, 3ta project-er majhe max return, risk limit 20%..."
              className="w-full p-3 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:border-teal-600"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={loading || !prompt.trim()}
                onClick={generateDraft}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 disabled:opacity-50 rounded-lg transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-400 dark:text-teal-100" />
                {loading ? 'Formulating & Validating Spec...' : 'Generate Draft Spec'}
              </button>
            </div>
          </div>

          {loading && <AiTextSkeleton />}

          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!loading && draft && (
            <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{draft.spec.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{draft.spec.description}</div>
                </div>
                {draft.validation.valid ? (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    Schema Valid ({draft.validation.problemClass})
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                    <AlertTriangle className="w-4 h-4" />
                    Schema Issues ({draft.validation.issues.length})
                  </span>
                )}
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">Modeling Assumptions: </strong>
                {draft.modelingNotes}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 dark:bg-slate-800/80 px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    Variables ({draft.spec.variables.length})
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                    {draft.spec.variables.map((v) => (
                      <div key={v.name} className="px-3 py-1.5 flex items-center justify-between font-mono">
                        <span className="text-slate-900 dark:text-slate-100">{v.name} ({v.type})</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          obj: {draft.spec.objective.terms[v.name] ?? 0} · [{v.lb ?? '-∞'}, {v.ub ?? '+∞'}]
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                  <div className="bg-slate-50 dark:bg-slate-800/80 px-3 py-2 font-semibold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    Constraints ({draft.spec.constraints.length})
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                    {draft.spec.constraints.map((c) => {
                      const expr = Object.entries(c.terms)
                        .map(([k, val], idx) => `${idx > 0 && val >= 0 ? '+ ' : val < 0 ? '- ' : ''}${Math.abs(val)}·${k}`)
                        .join(' ');
                      return (
                        <div key={c.name} className="px-3 py-1.5 font-mono text-slate-800 dark:text-slate-200">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{c.name}</div>
                          <div className="text-slate-600 dark:text-slate-400">{expr} {c.sense} {c.rhs}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {draft && (
          <div className="px-3.5 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              Discard Draft
            </button>
            {hasActiveProject && (
              <button
                type="button"
                disabled={saving || !draft.validation.valid}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onConfirmAsNewVersion(draft.spec, 'Confirmed AI-generated model specification');
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                }}
                className="px-3.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 disabled:opacity-50 rounded-lg"
              >
                Commit to Current Project
              </button>
            )}
            <button
              type="button"
              disabled={saving || !draft.validation.valid}
              onClick={async () => {
                setSaving(true);
                try {
                  await onConfirmAsNewProject(draft.spec);
                  onClose();
                } finally {
                  setSaving(false);
                }
              }}
              className="px-4 py-2 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg"
            >
              {saving ? 'Saving...' : 'Confirm & Create New Project'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

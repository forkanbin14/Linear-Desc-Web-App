import { ArrowRight, BookOpen, X } from 'lucide-react';
import { MODEL_TEMPLATES, type ModelTemplate } from '../shared/templates.ts';

interface TemplatesModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: ModelTemplate) => Promise<void>;
}

export function TemplatesModal({ open, onClose, onSelectTemplate }: TemplatesModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 sm:backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl sm:rounded-xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">Industrial Optimization Template Library</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Launch production-calibrated LP, MIP, and Convex QP financial and supply chain formulations.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="group p-2 sm:p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg shrink-0">
            <X className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 divide-y divide-slate-100 dark:divide-slate-800">
          {MODEL_TEMPLATES.map((tpl) => (
            <div key={tpl.id} className="py-3.5 sm:py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
              <div className="space-y-1 max-w-xl">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>{tpl.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-slate-700 dark:text-teal-400">{tpl.problemClass}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {tpl.spec.variables.length} vars / {tpl.spec.constraints.length} constraints
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{tpl.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tpl.summary}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSelectTemplate(tpl);
                  onClose();
                }}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[40px] sm:min-h-0 text-xs font-semibold text-white bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 dark:hover:bg-teal-600 rounded-lg whitespace-nowrap shrink-0 transition-colors"
              >
                Clone Project
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  Calculator as CalculatorIcon,
  Check,
  Copy,
  Delete,
  History,
  Minimize2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import {
  evaluateMathExpression,
  formatCalcNumber,
  type AngleUnit,
} from '../utils/mathEvaluator.ts';

type CalcMode = 'scientific' | 'standard';

interface CalcHistoryEntry {
  id: string;
  expression: string;
  result: string;
  angleUnit: AngleUnit;
}

interface ScientificCalculatorModalProps {
  open: boolean;
  onClose: () => void;
}

interface Point {
  x: number;
  y: number;
}

const BUBBLE_SIZE = 54;
const EDGE_MARGIN = 10;

function autoCloseParentheses(expr: string): string {
  let balance = 0;
  for (const ch of expr) {
    if (ch === '(') balance++;
    else if (ch === ')') balance--;
  }
  if (balance > 0) {
    return expr + ')'.repeat(balance);
  }
  return expr;
}

function clampToViewport(pos: Point, width: number, height: number): Point {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - height - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, pos.y), maxY),
  };
}

export function ScientificCalculatorModal({
  open,
  onClose,
}: ScientificCalculatorModalProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';

  const [mode, setMode] = useState<CalcMode>('scientific');
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('DEG');
  const [secondFn, setSecondFn] = useState(false);

  const [expression, setExpression] = useState('');
  const [displayValue, setDisplayValue] = useState('0');
  const [lastAns, setLastAns] = useState<number>(0);
  const [memory, setMemory] = useState<number>(0);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<CalcHistoryEntry[]>([]);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const bubbleRef = useRef<HTMLButtonElement | null>(null);

  const getEstimatedWidth = useCallback(
    (calcMode: CalcMode, minimized: boolean) => {
      if (minimized) return BUBBLE_SIZE;
      if (typeof window === 'undefined') return calcMode === 'scientific' ? 356 : 316;
      const vw = window.innerWidth;
      if (vw >= 1024) return calcMode === 'scientific' ? 356 : 316;
      if (vw >= 640) return Math.min(vw - 24, calcMode === 'scientific' ? 356 : 316);
      return Math.min(vw - 16, calcMode === 'scientific' ? 344 : 308);
    },
    [],
  );

  const getDefaultPosition = useCallback(
    (calcMode: CalcMode): Point => {
      if (typeof window === 'undefined') return { x: 16, y: 68 };
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const panelW = getEstimatedWidth(calcMode, false);
      const approxH = Math.min(vh - 16, calcMode === 'scientific' ? 430 : 335);

      if (vw >= 1024 && vh >= 520) {
        return clampToViewport({ x: 16, y: 68 }, panelW, approxH);
      }
      return clampToViewport(
        {
          x: Math.round((vw - panelW) / 2),
          y: Math.max(8, Math.round((vh - approxH) / 2)),
        },
        panelW,
        approxH,
      );
    },
    [getEstimatedWidth],
  );

  const [pos, setPos] = useState<Point>(() => getDefaultPosition('scientific'));

  // Reset minimized state and ensure good initial placement whenever opened
  useEffect(() => {
    if (open) {
      setIsMinimized(false);
      setPos(getDefaultPosition(mode));
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-clamp whenever size/mode/minimized/viewport changes so nothing ever clips off-screen
  const syncClamp = useCallback(() => {
    const el = isMinimized ? bubbleRef.current : panelRef.current;
    const width = el?.offsetWidth ?? getEstimatedWidth(mode, isMinimized);
    const height =
      el?.offsetHeight ?? (isMinimized ? BUBBLE_SIZE : mode === 'scientific' ? 430 : 335);
    setPos((prev) => clampToViewport(prev, width, height));
  }, [getEstimatedWidth, isMinimized, mode]);

  useLayoutEffect(() => {
    if (!open) return;
    syncClamp();
  }, [open, mode, isMinimized, showHistory, syncClamp]);

  useEffect(() => {
    if (!open) return;
    let orientTimer: number | null = null;
    const handleOrientation = () => {
      syncClamp();
      if (orientTimer) window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(syncClamp, 140);
    };
    window.addEventListener('resize', syncClamp, { passive: true });
    window.addEventListener('orientationchange', handleOrientation);
    return () => {
      if (orientTimer) window.clearTimeout(orientTimer);
      window.removeEventListener('resize', syncClamp);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, [open, syncClamp]);

  // Smooth pointer dragging for both the full calculator header and the minimized bubble
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    moved: false,
  });

  const startDrag = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      dragStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: pos.x,
        originY: pos.y,
        moved: false,
      };
      setIsDragging(true);
    },
    [pos.x, pos.y],
  );

  useEffect(() => {
    if (!open) return;

    const handlePointerMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st.active || e.pointerId !== st.pointerId) return;

      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.moved && Math.hypot(dx, dy) > 4) {
        st.moved = true;
      }

      const el = isMinimized ? bubbleRef.current : panelRef.current;
      const width = el?.offsetWidth ?? getEstimatedWidth(mode, isMinimized);
      const height =
        el?.offsetHeight ?? (isMinimized ? BUBBLE_SIZE : mode === 'scientific' ? 430 : 335);

      setPos(
        clampToViewport(
          { x: st.originX + dx, y: st.originY + dy },
          width,
          height,
        ),
      );
    };

    const handlePointerEnd = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st.active || e.pointerId !== st.pointerId) return;
      st.active = false;
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, [getEstimatedWidth, isMinimized, mode, open]);

  const handleClearAll = useCallback(() => {
    setExpression('');
    setDisplayValue('0');
    setJustEvaluated(false);
    setErrorText(null);
  }, []);

  const handleBackspace = useCallback(() => {
    setErrorText(null);
    if (justEvaluated) {
      setExpression('');
      setDisplayValue('0');
      setJustEvaluated(false);
      return;
    }
    setExpression((prev) => {
      if (!prev) return '';
      const fnMatch = prev.match(
        /(asin\(|acos\(|atan\(|sinh\(|cosh\(|tanh\(|sqrt\(|cbrt\(|log10\(|sin\(|cos\(|tan\(|log\(|ln\(|abs\(|exp\(|Ans)$/,
      );
      const next = fnMatch
        ? prev.slice(0, prev.length - fnMatch[0].length)
        : prev.slice(0, -1);
      setDisplayValue(next || '0');
      return next;
    });
  }, [justEvaluated]);

  const appendToken = useCallback(
    (token: string, opts?: { replaceIfEvaluated?: boolean }) => {
      setErrorText(null);
      const isOperator = ['+', '−', '×', '÷', '^', '%', '!', ' mod '].includes(token);

      setExpression((prev) => {
        let base = prev;
        if (justEvaluated) {
          if (opts?.replaceIfEvaluated && !isOperator) {
            base = '';
          } else if (isOperator) {
            base = formatCalcNumber(lastAns);
          } else {
            base = '';
          }
          setJustEvaluated(false);
        }

        if (isOperator && !base && token !== '−') {
          base = displayValue !== '0' ? displayValue : '0';
        }

        const next = `${base}${token}`;
        setDisplayValue(next || '0');
        return next;
      });
    },
    [displayValue, justEvaluated, lastAns],
  );

  const appendDigitOrDot = useCallback(
    (ch: string) => {
      setErrorText(null);
      setExpression((prev) => {
        let base = prev;
        if (justEvaluated) {
          base = ch === '.' ? '0' : '';
          setJustEvaluated(false);
        } else if (ch === '.' && !base) {
          base = '0';
        }
        const next = `${base}${ch}`;
        setDisplayValue(next);
        return next;
      });
    },
    [justEvaluated],
  );

  const handleToggleSign = useCallback(() => {
    setErrorText(null);
    if (justEvaluated) {
      const flipped = -lastAns;
      const formatted = formatCalcNumber(flipped);
      setLastAns(flipped);
      setDisplayValue(formatted);
      setExpression(formatted);
      return;
    }
    setExpression((prev) => {
      if (!prev) {
        setDisplayValue('-');
        return '-';
      }
      const next = prev.startsWith('-') ? prev.slice(1) : `-${prev}`;
      setDisplayValue(next || '0');
      return next;
    });
  }, [justEvaluated, lastAns]);

  const handleEvaluate = useCallback(() => {
    const raw = (expression || displayValue).trim();
    if (!raw || raw === 'Error') return;

    const balanced = autoCloseParentheses(raw);
    try {
      const value = evaluateMathExpression(balanced, angleUnit, lastAns);
      const formatted = formatCalcNumber(value);
      setLastAns(value);
      setDisplayValue(formatted);
      setExpression(balanced);
      setJustEvaluated(true);
      setErrorText(null);
      setHistory((prev) => [
        {
          id: `calc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          expression: balanced,
          result: formatted,
          angleUnit,
        },
        ...prev.slice(0, 24),
      ]);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Invalid calculation');
    }
  }, [angleUnit, displayValue, expression, lastAns]);

  const handleReciprocal = useCallback(() => {
    setErrorText(null);
    const raw = (expression || displayValue).trim();
    if (!raw) return;
    try {
      const currentVal = evaluateMathExpression(autoCloseParentheses(raw), angleUnit, lastAns);
      if (currentVal === 0) {
        setErrorText(isBn ? 'শূন্য দিয়ে ভাগ করা যায় না' : 'Cannot divide by zero');
        return;
      }
      const res = 1 / currentVal;
      const formatted = formatCalcNumber(res);
      setLastAns(res);
      setDisplayValue(formatted);
      setExpression(`1/(${raw})`);
      setJustEvaluated(true);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Invalid operation');
    }
  }, [angleUnit, displayValue, expression, isBn, lastAns]);

  const getCurrentNumeric = (): number | null => {
    try {
      const src = justEvaluated ? String(lastAns) : expression || displayValue;
      return evaluateMathExpression(autoCloseParentheses(src), angleUnit, lastAns);
    } catch {
      return null;
    }
  };

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(displayValue);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  useEffect(() => {
    if (!open || isMinimized) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (/^[0-9.]$/.test(e.key)) {
        e.preventDefault();
        appendDigitOrDot(e.key);
        return;
      }
      if (e.key === '+') {
        e.preventDefault();
        appendToken('+');
      } else if (e.key === '-') {
        e.preventDefault();
        appendToken('−');
      } else if (e.key === '*') {
        e.preventDefault();
        appendToken('×');
      } else if (e.key === '/') {
        e.preventDefault();
        appendToken('÷');
      } else if (e.key === '^') {
        e.preventDefault();
        appendToken('^');
      } else if (e.key === '%') {
        e.preventDefault();
        appendToken('%');
      } else if (e.key === '(' || e.key === ')') {
        e.preventDefault();
        appendToken(e.key, { replaceIfEvaluated: e.key === '(' });
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEvaluate();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Delete') {
        e.preventDefault();
        handleClearAll();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    appendDigitOrDot,
    appendToken,
    handleBackspace,
    handleClearAll,
    handleEvaluate,
    isMinimized,
    onClose,
    open,
  ]);

  const sciGridItems: Array<{
    id: string;
    label: string;
    altLabel?: string;
    token?: string;
    altToken?: string;
    kind: 'shift' | 'reciprocal' | 'fn' | 'const' | 'op';
  }> = [
    { id: 'shift', label: '2nd', kind: 'shift' },
    { id: 'sin', label: 'sin', altLabel: 'sin⁻¹', token: 'sin(', altToken: 'asin(', kind: 'fn' },
    { id: 'cos', label: 'cos', altLabel: 'cos⁻¹', token: 'cos(', altToken: 'acos(', kind: 'fn' },
    { id: 'tan', label: 'tan', altLabel: 'tan⁻¹', token: 'tan(', altToken: 'atan(', kind: 'fn' },
    { id: 'ln', label: 'ln', altLabel: 'eˣ', token: 'ln(', altToken: 'exp(', kind: 'fn' },
    { id: 'log', label: 'log', altLabel: '10ˣ', token: 'log(', altToken: '10^(', kind: 'fn' },

    { id: 'sqrt', label: '√x', altLabel: '∛x', token: 'sqrt(', altToken: 'cbrt(', kind: 'fn' },
    { id: 'sq', label: 'x²', altLabel: 'x³', token: '^2', altToken: '^3', kind: 'op' },
    { id: 'pow', label: 'xʸ', altLabel: 'y√x', token: '^', altToken: '^(1/', kind: 'op' },
    { id: 'inv', label: '1/x', kind: 'reciprocal' },
    { id: 'fact', label: 'n!', token: '!', kind: 'op' },
    { id: 'mod', label: 'mod', token: ' mod ', kind: 'op' },

    { id: 'sinh', label: 'sinh', altLabel: 'tanh', token: 'sinh(', altToken: 'tanh(', kind: 'fn' },
    { id: 'abs', label: '|x|', altLabel: 'cosh', token: 'abs(', altToken: 'cosh(', kind: 'fn' },
    { id: 'lp', label: '(', token: '(', kind: 'const' },
    { id: 'rp', label: ')', token: ')', kind: 'const' },
    { id: 'pi', label: 'π', token: 'π', kind: 'const' },
    { id: 'e', label: 'e', token: 'e', kind: 'const' },
  ];

  // Compact heights engineered so ALL rows (down to ± 0 . =) fit simultaneously without vertical scrolling
  const numKeyClass =
    'h-[34px] sm:h-[36px] rounded-lg font-semibold text-sm transition-transform active:scale-[0.95] flex items-center justify-center select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 touch-manipulation';

  const sciKeyClass =
    'h-[27px] sm:h-[28px] rounded-md font-mono font-semibold text-[11px] transition-transform active:scale-[0.95] flex items-center justify-center select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 touch-manipulation';

  const cardWidth = getEstimatedWidth(mode, false);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[70] pointer-events-none"
          role="region"
          aria-label={
            isBn ? 'সায়েন্টিফিক ও ম্যানুয়াল ক্যালকুলেটর' : 'Scientific & Standard Calculator'
          }
        >
          {/* Floating Anchor Container moved via GPU translate3d */}
          <div
            style={{
              transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
              willChange: isDragging ? 'transform' : 'auto',
            }}
            className="fixed top-0 left-0 pointer-events-auto"
          >
            <AnimatePresence mode="wait" initial={false}>
              {isMinimized ? (
                /* Draggable Floating Bubble State */
                <motion.button
                  key="calc-floating-bubble"
                  ref={bubbleRef}
                  type="button"
                  initial={{ opacity: 0, scale: 0.72 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.72 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  onPointerDown={startDrag}
                  onClick={() => {
                    if (dragStateRef.current.moved) return;
                    setIsMinimized(false);
                  }}
                  title={isBn ? 'টেনে নিন অথবা খুলতে ট্যাপ করুন' : 'Drag bubble or click to open'}
                  aria-label={isBn ? 'ক্যালকুলেটর খুলুন' : 'Expand calculator'}
                  className="group relative w-[54px] h-[54px] rounded-full bg-slate-950 text-white border-2 border-teal-400/80 shadow-2xl shadow-slate-950/40 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none hover:scale-105 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                >
                  <CalculatorIcon className="w-5 h-5 text-teal-300 group-hover:text-teal-200 transition-colors" />
                  {displayValue !== '0' && (
                    <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 max-w-[68px] truncate px-1.5 py-0.5 rounded-full bg-teal-600 text-[9px] font-mono font-bold text-white border border-slate-950 shadow-sm tabular-nums">
                      {displayValue}
                    </span>
                  )}
                </motion.button>
              ) : (
                /* Compact, Zero-Scroll Floating Calculator Shell */
                <motion.div
                  key="calc-floating-panel"
                  ref={panelRef}
                  initial={{ opacity: 0, x: -24, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: -18, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  style={{ width: `${cardWidth}px` }}
                  className="max-h-[calc(100dvh-16px)] flex flex-col bg-white dark:bg-slate-900 border border-slate-200/95 dark:border-slate-700/90 rounded-2xl shadow-2xl shadow-slate-950/25 dark:shadow-black/60 overflow-hidden transition-[width] duration-200 ease-out"
                >
                  {/* Clean Light/Dark Draggable Top Controls */}
                  <div
                    onPointerDown={startDrag}
                    title={isBn ? 'যেকোনো জায়গায় টেনে নিয়ে যান' : 'Drag anywhere'}
                    className="flex items-center justify-end gap-2 px-2.5 pt-2.5 pb-1 bg-slate-50/90 dark:bg-slate-900 text-slate-700 dark:text-slate-300 shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
                  >

                    <div
                      className="flex items-center gap-1.5 shrink-0"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      {/* Mode Switch */}
                      <div className="flex items-center p-0.5 bg-slate-200/80 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[10.5px]">
                        <button
                          type="button"
                          onClick={() => setMode('standard')}
                          className={`px-2 py-0.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                            mode === 'standard'
                              ? 'bg-white dark:bg-slate-700 text-slate-950 dark:text-white shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {isBn ? 'ম্যানুয়াল' : 'Manual'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setMode('scientific')}
                          className={`px-2 py-0.5 rounded-md font-semibold transition-colors whitespace-nowrap ${
                            mode === 'scientific'
                              ? 'bg-teal-600 text-white shadow-2xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {isBn ? 'সায়েন্টিফিক' : 'Sci'}
                        </button>
                      </div>

                      {/* History View Toggle */}
                      <button
                        type="button"
                        onClick={() => setShowHistory((v) => !v)}
                        title={isBn ? 'হিসাবের ইতিহাস' : 'History'}
                        aria-label={isBn ? 'হিসাবের ইতিহাস' : 'Calculation History'}
                        className={`p-1.5 rounded-lg border transition-colors ${
                          showHistory
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>

                      {/* Minimize to Floating Bubble */}
                      <button
                        type="button"
                        onClick={() => setIsMinimized(true)}
                        title={isBn ? 'বাবল হিসেবে ছোট করুন' : 'Minimize to bubble'}
                        aria-label={isBn ? 'বাবল হিসেবে ছোট করুন' : 'Minimize to bubble'}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 transition-colors"
                      >
                        <Minimize2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Animated Cross Button (matches Navbar X hover rotation) */}
                      <button
                        type="button"
                        onClick={onClose}
                        title={isBn ? 'বন্ধ করুন' : 'Close'}
                        aria-label={isBn ? 'বন্ধ করুন' : 'Close calculator'}
                        className="group p-1.5 rounded-full bg-white dark:bg-slate-800 hover:bg-teal-500 dark:hover:bg-teal-500 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-600 dark:text-slate-300 hover:text-slate-950 transition-colors duration-150 active:scale-95"
                      >
                        <X className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
                      </button>
                    </div>
                  </div>

                  {/* Instrument Body (fits cleanly without scrollbar on normal screens; fallback auto-scroll only on ultra-short viewports) */}
                  <div className="flex-1 overflow-y-auto px-2.5 pb-2.5 pt-1.5 space-y-1.5 bg-slate-50/90 dark:bg-slate-900">
                    {/* Compact Dark LCD Display */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 shadow-inner space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {mode === 'scientific' && (
                            <button
                              type="button"
                              onClick={() =>
                                setAngleUnit((prev) => (prev === 'DEG' ? 'RAD' : 'DEG'))
                              }
                              className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-teal-300 hover:border-teal-400 font-semibold transition-colors leading-none"
                            >
                              {angleUnit}
                            </button>
                          )}
                          {memory !== 0 && (
                            <span className="text-amber-300 font-semibold tabular-nums truncate">
                              M:{formatCalcNumber(memory)}
                            </span>
                          )}
                          {lastAns !== 0 && (
                            <span className="text-slate-400 tabular-nums truncate">
                              Ans:{formatCalcNumber(lastAns)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleCopyResult()}
                          className="inline-flex items-center gap-1 text-slate-400 hover:text-teal-300 transition-colors shrink-0"
                          title={isBn ? 'ফলাফল কপি করুন' : 'Copy result'}
                        >
                          {copied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">{isBn ? 'কপি' : 'Copied'}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{isBn ? 'কপি' : 'Copy'}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="min-h-[14px] text-right font-mono text-[11px] text-slate-400 truncate">
                        {expression ? (justEvaluated ? `${expression} =` : expression) : ' '}
                      </div>

                      <div className="text-right font-mono tabular-nums text-[22px] sm:text-2xl leading-tight font-bold text-white tracking-tight overflow-x-auto no-scrollbar">
                        {displayValue}
                      </div>

                      {errorText && (
                        <p className="text-right text-[10px] font-medium text-red-400 truncate">
                          {errorText}
                        </p>
                      )}
                    </div>

                    {/* Crossfade between Keypad & History Tape */}
                    <AnimatePresence mode="wait" initial={false}>
                      {showHistory ? (
                        <motion.div
                          key="calc-history-view"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.14 }}
                          className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 space-y-1.5 min-h-[260px] flex flex-col"
                        >
                          <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => setShowHistory(false)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300"
                            >
                              <ArrowLeft className="w-3.5 h-3.5" />
                              <span>{isBn ? 'কীপ্যাডে ফিরুন' : 'Back to Keypad'}</span>
                            </button>

                            {history.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setHistory([])}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{isBn ? 'সব মুছুন' : 'Clear'}</span>
                              </button>
                            )}
                          </div>

                          <div className="flex-1 max-h-[240px] overflow-y-auto space-y-1">
                            {history.length === 0 ? (
                              <div className="h-44 flex flex-col items-center justify-center text-center px-3 text-xs text-slate-400 dark:text-slate-500 space-y-1">
                                <RotateCcw className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                                <p>
                                  {isBn
                                    ? 'এখনো কোনো হিসাব নেই। মান ক্লিক করলে পুনরায় ব্যবহার করা যাবে।'
                                    : 'No calculations yet. Tap any past result to reuse it.'}
                                </p>
                              </div>
                            ) : (
                              history.map((item) => (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => {
                                    setExpression(item.expression);
                                    setDisplayValue(item.result);
                                    setJustEvaluated(true);
                                    setErrorText(null);
                                    setShowHistory(false);
                                  }}
                                  className="w-full text-right p-1.5 rounded-lg border border-slate-100 dark:border-slate-800 hover:border-teal-200 dark:hover:border-teal-700 hover:bg-teal-50/50 dark:hover:bg-teal-950/50 transition-colors group"
                                >
                                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                    {item.expression} =
                                  </p>
                                  <p className="text-sm font-mono font-bold text-slate-900 dark:text-white tabular-nums group-hover:text-teal-800 dark:group-hover:text-teal-300">
                                    {item.result}
                                  </p>
                                </button>
                              ))
                            )}
                          </div>
                        </motion.div>
                      ) : (
                        <motion.div
                          key="calc-keypad-view"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.14 }}
                          className="space-y-1.5"
                        >
                          {/* Memory + Ans Row */}
                          <div className="grid grid-cols-5 gap-1 text-[10.5px]">
                            <button
                              type="button"
                              onClick={() => setMemory(0)}
                              disabled={memory === 0}
                              className="h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-45 font-mono font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                            >
                              MC
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                appendToken(formatCalcNumber(memory), { replaceIfEvaluated: true })
                              }
                              className="h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                            >
                              MR
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const val = getCurrentNumeric();
                                if (val !== null) setMemory((m) => m + val);
                              }}
                              className="h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                            >
                              M+
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const val = getCurrentNumeric();
                                if (val !== null) setMemory((m) => m - val);
                              }}
                              className="h-6 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                            >
                              M−
                            </button>
                            <button
                              type="button"
                              onClick={() => appendToken('Ans', { replaceIfEvaluated: true })}
                              className="h-6 rounded-md bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-mono font-semibold text-teal-800 dark:text-teal-300 transition-colors"
                            >
                              Ans
                            </button>
                          </div>

                          {/* Scientific Function Cluster (Compact 6x3) */}
                          <AnimatePresence initial={false}>
                            {mode === 'scientific' && (
                              <motion.div
                                key="sci-cluster"
                                initial={{ opacity: 0, scaleY: 0.92 }}
                                animate={{ opacity: 1, scaleY: 1 }}
                                exit={{ opacity: 0, scaleY: 0.92 }}
                                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                                style={{ transformOrigin: 'top center' }}
                                className="grid grid-cols-6 gap-1"
                              >
                                {sciGridItems.map((item) => {
                                  if (item.kind === 'shift') {
                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setSecondFn((v) => !v)}
                                        className={`${sciKeyClass} border ${
                                          secondFn
                                            ? 'bg-teal-700 border-teal-700 text-white'
                                            : 'bg-slate-900 dark:bg-slate-950 border-slate-800 dark:border-slate-700 text-teal-300 hover:bg-slate-800'
                                        }`}
                                      >
                                        2nd
                                      </button>
                                    );
                                  }
                                  if (item.kind === 'reciprocal') {
                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={handleReciprocal}
                                        className={`${sciKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700`}
                                      >
                                        1/x
                                      </button>
                                    );
                                  }

                                  const label =
                                    secondFn && item.altLabel ? item.altLabel : item.label;
                                  const token =
                                    secondFn && item.altToken ? item.altToken : (item.token ?? '');

                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() =>
                                        appendToken(token, {
                                          replaceIfEvaluated: item.kind !== 'op',
                                        })
                                      }
                                      className={`${sciKeyClass} border ${
                                        item.kind === 'const'
                                          ? 'bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-teal-300 dark:hover:border-teal-600 hover:bg-teal-50/70 dark:hover:bg-teal-950/60'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </motion.div>
                            )}
                          </AnimatePresence>

                          {/* Manual Numeric & Arithmetic Keypad (4x5) */}
                          <div className="grid grid-cols-4 gap-1">
                            <button
                              type="button"
                              onClick={handleClearAll}
                              className={`${numKeyClass} bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/80`}
                            >
                              AC
                            </button>
                            <button
                              type="button"
                              onClick={handleBackspace}
                              aria-label={isBn ? 'একটি অক্ষর মুছুন' : 'Backspace'}
                              className={`${numKeyClass} bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700`}
                            >
                              <Delete className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => appendToken('%')}
                              className={`${numKeyClass} bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono`}
                            >
                              %
                            </button>
                            <button
                              type="button"
                              onClick={() => appendToken('÷')}
                              className={`${numKeyClass} bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-mono text-base`}
                            >
                              ÷
                            </button>

                            {['7', '8', '9'].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => appendDigitOrDot(d)}
                                className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono tabular-nums text-[15px]`}
                              >
                                {d}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => appendToken('×')}
                              className={`${numKeyClass} bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-mono text-base`}
                            >
                              ×
                            </button>

                            {['4', '5', '6'].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => appendDigitOrDot(d)}
                                className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono tabular-nums text-[15px]`}
                              >
                                {d}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => appendToken('−')}
                              className={`${numKeyClass} bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-mono text-base`}
                            >
                              −
                            </button>

                            {['1', '2', '3'].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => appendDigitOrDot(d)}
                                className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono tabular-nums text-[15px]`}
                              >
                                {d}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => appendToken('+')}
                              className={`${numKeyClass} bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800/70 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 font-mono text-base`}
                            >
                              +
                            </button>

                            <button
                              type="button"
                              onClick={handleToggleSign}
                              className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono`}
                            >
                              ±
                            </button>
                            <button
                              type="button"
                              onClick={() => appendDigitOrDot('0')}
                              className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono tabular-nums text-[15px]`}
                            >
                              0
                            </button>
                            <button
                              type="button"
                              onClick={() => appendDigitOrDot('.')}
                              className={`${numKeyClass} bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-950 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 font-mono text-[15px]`}
                            >
                              .
                            </button>
                            <button
                              type="button"
                              onClick={handleEvaluate}
                              className={`${numKeyClass} bg-teal-700 border border-teal-700 text-white hover:bg-teal-800 font-mono text-lg shadow-xs`}
                            >
                              =
                            </button>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
}

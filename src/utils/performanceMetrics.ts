import type { ModelSpec, NormalizedSolveResult, SolveRun } from '../shared/types.ts';

export interface PerformanceMetricInputs {
  goalTarget: number;
  capitalBase: number;
  marHurdlePct: number;
  downsideRiskPct: number;
  standaloneActualOutput: number;
  standalonePrevOutput: number;
  standaloneHighOutput: number;
  standaloneLowOutput: number;
  standaloneUtilPct: number;
  standaloneActiveRatioPct: number;
}

export interface KeyParameterDriver {
  name: string;
  kind: 'variable' | 'constraint';
  value: number;
  impact: number;
  sharePct: number;
  marginNote: string;
  utilizationPct: number | null;
  binding: boolean;
}

export interface PerformanceMetricsBundle {
  mode: 'model' | 'standalone';
  sense: 'max' | 'min';
  kpi: {
    indexScorePct: number;
    actualObjective: number;
    avgUtilizationPct: number;
    bottleneckRatioPct: number;
    activeVarRatioPct: number;
    unitYield: number;
    bindingCount: number;
    totalConstraints: number;
    activeVars: number;
    totalVars: number;
    statusLabel: 'strong' | 'moderate' | 'watch';
  };
  kpg: {
    targetValue: number;
    actualValue: number;
    gapDelta: number;
    gapPct: number;
    attainmentPct: number;
    status: 'exceeded' | 'on_track' | 'gap';
    closingAction: {
      constraintName: string;
      shadowPrice: number;
      requiredDeltaRhs: number;
    } | null;
  };
  kp: {
    stabilityScorePct: number;
    topVariable: KeyParameterDriver | null;
    topConstraint: KeyParameterDriver | null;
    drivers: KeyParameterDriver[];
    totalDriversCount: number;
  };
  atr: {
    assetTurnoverRatio: number;
    capitalBase: number;
    outputPerCapitalUnit: number;
    averageTrueRange: number;
    atrPctOfOutput: number;
    runSeriesCount: number;
    seriesPoints: Array<{ label: string; objective: number; trueRange: number }>;
  };
  mar: {
    realizedReturnPct: number;
    marHurdlePct: number;
    excessOverMarPct: number;
    effectiveDrawdownPct: number;
    drawdownSource: 'history' | 'sensitivity' | 'configured';
    marRatio: number;
    verdict: 'above_mar' | 'at_mar' | 'below_mar';
    returnFormulaNote: string;
  };
}

export function deriveDefaultMetricInputs(
  spec: ModelSpec | null,
  result: NormalizedSolveResult | null,
  runs: SolveRun[],
): PerformanceMetricInputs {
  if (!spec || !result || result.objective === null) {
    return {
      goalTarget: 120000,
      capitalBase: 85000,
      marHurdlePct: 8.5,
      downsideRiskPct: 5.0,
      standaloneActualOutput: 112500,
      standalonePrevOutput: 104000,
      standaloneHighOutput: 118000,
      standaloneLowOutput: 99500,
      standaloneUtilPct: 84,
      standaloneActiveRatioPct: 78,
    };
  }

  const obj = result.objective;
  const sense = spec.objective.sense;

  // Smart Goal Target (8% stretch vs solved optimum, or previous run baseline if meaningfully different)
  const goalTarget =
    sense === 'max'
      ? Math.round((obj >= 0 ? obj * 1.08 : obj * 0.92) * 100) / 100
      : Math.round((obj >= 0 ? obj * 0.92 : obj * 1.08) * 100) / 100;

  // Smart Capital / Asset Base from budget/capex/cash/asset constraints or total allocation
  const capitalConstraint = result.constraintDetails.find((c) =>
    /budget|capex|capital|cash|fund|asset|invest|outlay|rwa|cost/i.test(
      `${c.name} ${c.description ?? ''}`,
    ) && c.rhs > 0,
  );

  const sumVarValues = result.variableDetails.reduce((acc, v) => acc + Math.abs(v.value), 0);
  let capitalBase = 100;
  if (capitalConstraint) {
    capitalBase = capitalConstraint.rhs;
  } else if (Math.abs(sumVarValues - 1) < 0.05 && spec.domain === 'Portfolio') {
    capitalBase = 1;
  } else if (sense === 'min' && obj > 0) {
    capitalBase = Math.round(obj * 100) / 100;
  } else if (Math.abs(obj) > 1e-6) {
    capitalBase = Math.round(Math.abs(obj) * 0.72 * 100) / 100;
  } else if (sumVarValues > 0) {
    capitalBase = Math.round(sumVarValues * 100) / 100;
  }

  // Detect portfolio return constraint if present
  const returnConstraint = result.constraintDetails.find((c) =>
    /return|yield|roi/i.test(`${c.name} ${c.description ?? ''}`),
  );
  const marHurdlePct =
    returnConstraint && returnConstraint.rhs > 0 && returnConstraint.rhs < 1
      ? Math.round(returnConstraint.rhs * 1000) / 10
      : 8.5;

  // Estimate downside sensitivity risk % from runs or allowable ranging
  const feasibleRuns = runs
    .filter((r) => (r.result.status === 'optimal' || r.result.status === 'feasible') && r.result.objective !== null)
    .slice()
    .reverse();

  let downsideRiskPct = 5.0;
  if (feasibleRuns.length >= 2) {
    let peak = -Infinity;
    let maxDd = 0;
    for (const r of feasibleRuns) {
      const val = r.result.objective ?? 0;
      if (val > peak) peak = val;
      if (peak > 1e-9) {
        const dd = ((peak - val) / Math.abs(peak)) * 100;
        if (dd > maxDd) maxDd = dd;
      }
    }
    if (maxDd > 0.05) {
      downsideRiskPct = Math.round(maxDd * 100) / 100;
    }
  }

  return {
    goalTarget: goalTarget === 0 ? 100 : goalTarget,
    capitalBase: Math.max(0.01, capitalBase),
    marHurdlePct,
    downsideRiskPct,
    standaloneActualOutput: Math.abs(obj),
    standalonePrevOutput: Math.abs(obj) * 0.94,
    standaloneHighOutput: Math.abs(obj) * 1.05,
    standaloneLowOutput: Math.abs(obj) * 0.9,
    standaloneUtilPct: 82,
    standaloneActiveRatioPct: 75,
  };
}

export function computePerformanceMetrics(
  spec: ModelSpec | null,
  result: NormalizedSolveResult | null,
  runs: SolveRun[],
  inputs: PerformanceMetricInputs,
): PerformanceMetricsBundle {
  const isModelMode = Boolean(spec && result && result.objective !== null);
  const sense: 'max' | 'min' = spec?.objective.sense ?? 'max';
  const actualObjective = isModelMode ? (result!.objective ?? 0) : inputs.standaloneActualOutput;

  // 1. KPI Calculation
  let avgUtilizationPct = inputs.standaloneUtilPct;
  let bindingCount = 0;
  let totalConstraints = 0;
  let activeVars = 0;
  let totalVars = 0;
  let sumAbsVars = 0;

  if (isModelMode && result) {
    const utils = result.constraintDetails
      .map((c) => c.utilizationPct)
      .filter((u): u is number => u !== null && Number.isFinite(u));
    avgUtilizationPct =
      utils.length > 0
        ? utils.reduce((a, b) => a + Math.min(100, Math.max(0, b)), 0) / utils.length
        : 0;
    bindingCount = result.constraintDetails.filter((c) => c.binding).length;
    totalConstraints = result.constraintDetails.length;
    activeVars = result.variableDetails.filter((v) => Math.abs(v.value) > 1e-6).length;
    totalVars = result.variableDetails.length;
    sumAbsVars = result.variableDetails.reduce((acc, v) => acc + Math.abs(v.value), 0);
  } else {
    bindingCount = Math.round((inputs.standaloneUtilPct / 100) * 5);
    totalConstraints = 5;
    activeVars = Math.round((inputs.standaloneActiveRatioPct / 100) * 6);
    totalVars = 6;
    sumAbsVars = Math.max(1, inputs.capitalBase);
  }

  const bottleneckRatioPct = totalConstraints > 0 ? (bindingCount / totalConstraints) * 100 : 0;
  const activeVarRatioPct = totalVars > 0 ? (activeVars / totalVars) * 100 : inputs.standaloneActiveRatioPct;
  const unitYield = sumAbsVars > 1e-9 ? actualObjective / sumAbsVars : 0;

  // 2. KPG (Key Performance Goal & Gap)
  const targetValue = inputs.goalTarget;
  const gapDelta =
    sense === 'max' ? actualObjective - targetValue : targetValue - actualObjective;

  let attainmentPct = 100;
  if (sense === 'max') {
    if (Math.abs(targetValue) > 1e-9) {
      attainmentPct = (actualObjective / targetValue) * 100;
    }
  } else {
    if (Math.abs(actualObjective) > 1e-9) {
      attainmentPct = (targetValue / actualObjective) * 100;
    }
  }
  attainmentPct = Math.max(0, Math.min(250, attainmentPct));

  const gapPct =
    Math.abs(targetValue) > 1e-9 ? (gapDelta / Math.abs(targetValue)) * 100 : 0;

  const kpgStatus: 'exceeded' | 'on_track' | 'gap' =
    attainmentPct >= 100 ? 'exceeded' : attainmentPct >= 90 ? 'on_track' : 'gap';

  let closingAction: PerformanceMetricsBundle['kpg']['closingAction'] = null;
  if (isModelMode && result && gapDelta < 0) {
    const candidates = result.constraintDetails
      .filter((c) => c.binding && c.shadowPrice !== null && Math.abs(c.shadowPrice) > 1e-6)
      .sort((a, b) => Math.abs(b.shadowPrice ?? 0) - Math.abs(a.shadowPrice ?? 0));
    if (candidates.length > 0) {
      const top = candidates[0];
      const sp = Math.abs(top.shadowPrice ?? 0);
      closingAction = {
        constraintName: top.name,
        shadowPrice: top.shadowPrice ?? 0,
        requiredDeltaRhs: Math.abs(gapDelta) / sp,
      };
    }
  }

  // 3. KP (Key Parameters & Value Drivers + Stability Score)
  const drivers: KeyParameterDriver[] = [];
  let stableCount = 0;
  let rangedCount = 0;

  if (isModelMode && result) {
    const totalVarImpact = Math.max(
      1e-9,
      result.variableDetails.reduce((acc, v) => acc + Math.abs(v.objCoef * v.value), 0),
    );
    for (const v of result.variableDetails) {
      const contribution = v.objCoef * v.value;
      const sharePct = (Math.abs(contribution) / totalVarImpact) * 100;

      let marginNote = 'Interior / Fixed';
      if (v.allowableObjMin !== null || v.allowableObjMax !== null) {
        rangedCount += 1;
        const lowDiff =
          v.allowableObjMin !== null && Number.isFinite(v.allowableObjMin)
            ? Math.abs(v.objCoef - v.allowableObjMin)
            : Infinity;
        const highDiff =
          v.allowableObjMax !== null && Number.isFinite(v.allowableObjMax)
            ? Math.abs(v.allowableObjMax - v.objCoef)
            : Infinity;
        const minMargin = Math.min(lowDiff, highDiff);
        const relMargin = Math.abs(v.objCoef) > 1e-9 ? minMargin / Math.abs(v.objCoef) : 1;
        if (relMargin >= 0.05) stableCount += 1;
        marginNote = Number.isFinite(minMargin)
          ? `±${minMargin.toFixed(2)} obj margin`
          : 'Wide margin';
      }

      drivers.push({
        name: v.name,
        kind: 'variable',
        value: v.value,
        impact: contribution,
        sharePct,
        marginNote,
        utilizationPct: null,
        binding: v.atBound !== 'interior',
      });
    }

    const totalShadow = Math.max(
      1e-9,
      result.constraintDetails.reduce((acc, c) => acc + Math.abs(c.shadowPrice ?? 0), 0),
    );
    for (const c of result.constraintDetails) {
      const sp = c.shadowPrice ?? 0;
      const sharePct = (Math.abs(sp) / totalShadow) * 100;
      if (c.allowableRhsMin !== null || c.allowableRhsMax !== null) {
        rangedCount += 1;
        const lowDiff =
          c.allowableRhsMin !== null && Number.isFinite(c.allowableRhsMin)
            ? Math.abs(c.rhs - c.allowableRhsMin)
            : Infinity;
        const highDiff =
          c.allowableRhsMax !== null && Number.isFinite(c.allowableRhsMax)
            ? Math.abs(c.allowableRhsMax - c.rhs)
            : Infinity;
        const minMargin = Math.min(lowDiff, highDiff);
        const relMargin = Math.abs(c.rhs) > 1e-9 ? minMargin / Math.abs(c.rhs) : 1;
        if (relMargin >= 0.05) stableCount += 1;
      }

      drivers.push({
        name: c.name,
        kind: 'constraint',
        value: c.activity,
        impact: sp,
        sharePct,
        marginNote: c.binding ? 'Binding shadow leverage' : `Slack ${c.slack.toFixed(2)}`,
        utilizationPct: c.utilizationPct,
        binding: c.binding,
      });
    }
  }

  const varDrivers = drivers
    .filter((d) => d.kind === 'variable')
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
  const consDrivers = drivers
    .filter((d) => d.kind === 'constraint')
    .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const combinedDrivers = [...varDrivers.slice(0, 6), ...consDrivers.slice(0, 6)].sort(
    (a, b) => b.sharePct - a.sharePct,
  );

  const stabilityScorePct =
    rangedCount > 0 ? Math.round((stableCount / rangedCount) * 100) : isModelMode ? 82 : 76;

  // Composite KPI Score (grounded in optimality + goal attainment + utilization + activity)
  const optimalityComponent =
    !isModelMode || result?.status === 'optimal'
      ? 100
      : result?.status === 'feasible'
        ? 85
        : 35;
  const kpiIndexScorePct = Math.round(
    Math.min(
      100,
      Math.max(
        0,
        0.35 * optimalityComponent +
          0.3 * Math.min(100, attainmentPct) +
          0.2 * Math.min(100, avgUtilizationPct) +
          0.15 * Math.min(100, activeVarRatioPct),
      ),
    ),
  );
  const kpiStatusLabel: 'strong' | 'moderate' | 'watch' =
    kpiIndexScorePct >= 80 ? 'strong' : kpiIndexScorePct >= 60 ? 'moderate' : 'watch';

  // 4. ATR (Asset Turnover Ratio + Average True Range volatility across runs)
  const capitalBase = Math.max(0.01, inputs.capitalBase);
  const assetTurnoverRatio = Math.abs(actualObjective) / capitalBase;
  const outputPerCapitalUnit = actualObjective / capitalBase;

  const seriesPoints: Array<{ label: string; objective: number; trueRange: number }> = [];
  let averageTrueRange = 0;

  if (isModelMode) {
    const feasibleRuns = runs
      .filter((r) => (r.result.status === 'optimal' || r.result.status === 'feasible') && r.result.objective !== null)
      .slice()
      .reverse();

    if (feasibleRuns.length >= 2) {
      let trSum = 0;
      for (let i = 0; i < feasibleRuns.length; i += 1) {
        const cur = feasibleRuns[i];
        const objVal = cur.result.objective ?? 0;
        const prevVal = i > 0 ? (feasibleRuns[i - 1].result.objective ?? objVal) : objVal;
        const boundGap =
          cur.result.bestBound !== null ? Math.abs(objVal - cur.result.bestBound) : 0;
        const tr = i === 0 ? boundGap : Math.max(Math.abs(objVal - prevVal), boundGap);
        if (i > 0) trSum += tr;
        seriesPoints.push({
          label: `v${cur.versionNumber} #${i + 1}`,
          objective: objVal,
          trueRange: tr,
        });
      }
      averageTrueRange = trSum / Math.max(1, feasibleRuns.length - 1);
    } else {
      // Single run: use objective sensitivity span or allocation spread
      const span = result!.constraintDetails
        .filter((c) => c.shadowPrice !== null && Math.abs(c.shadowPrice) > 1e-6)
        .reduce((acc, c) => acc + Math.abs(c.shadowPrice ?? 0), 0);
      averageTrueRange =
        span > 0
          ? Math.min(Math.abs(actualObjective) * 0.25, span)
          : Math.abs(actualObjective) * 0.045;
      seriesPoints.push({
        label: 'Run #1',
        objective: actualObjective,
        trueRange: averageTrueRange,
      });
    }
  } else {
    const tr = Math.max(
      inputs.standaloneHighOutput - inputs.standaloneLowOutput,
      Math.abs(inputs.standaloneHighOutput - inputs.standalonePrevOutput),
      Math.abs(inputs.standaloneLowOutput - inputs.standalonePrevOutput),
    );
    averageTrueRange = tr;
    seriesPoints.push(
      { label: 'Prev', objective: inputs.standalonePrevOutput, trueRange: tr * 0.8 },
      { label: 'Low', objective: inputs.standaloneLowOutput, trueRange: tr },
      { label: 'High', objective: inputs.standaloneHighOutput, trueRange: tr },
      { label: 'Current', objective: inputs.standaloneActualOutput, trueRange: tr },
    );
  }

  const atrPctOfOutput =
    Math.abs(actualObjective) > 1e-9 ? (averageTrueRange / Math.abs(actualObjective)) * 100 : 0;

  // 5. MAR (Minimum Acceptable Return & MAR Ratio)
  let realizedReturnPct = 0;
  let returnFormulaNote = 'Objective Output ÷ Capital Base × 100';

  if (isModelMode && spec && result) {
    // Check if portfolio return constraint is active (weights summing near 1)
    const weightSum = result.variableDetails
      .filter((v) => v.unit === 'weight' || /^w_/.test(v.name))
      .reduce((acc, v) => acc + v.value, 0);
    const retCons = result.constraintDetails.find((c) =>
      /return|yield|roi/i.test(`${c.name} ${c.description ?? ''}`),
    );
    if (Math.abs(weightSum - 1) < 0.05 && retCons && retCons.activity > 0 && retCons.activity < 1.5) {
      realizedReturnPct = retCons.activity * 100;
      returnFormulaNote = 'Portfolio Expected Return Activity × 100';
    } else if (sense === 'min') {
      if (actualObjective < capitalBase) {
        realizedReturnPct = ((capitalBase - actualObjective) / capitalBase) * 100;
        returnFormulaNote = '(Capital Budget − Min Cost) ÷ Capital Budget × 100';
      } else {
        realizedReturnPct = (capitalBase / Math.max(1e-9, actualObjective)) * 10;
        returnFormulaNote = 'Cost Efficiency Margin vs Capital Base';
      }
    } else {
      realizedReturnPct = (actualObjective / capitalBase) * 100;
      returnFormulaNote = 'Optimal Return (Z*) ÷ Capital Base × 100';
    }
  } else {
    realizedReturnPct = (actualObjective / capitalBase) * 100;
  }

  let effectiveDrawdownPct = Math.max(0.1, inputs.downsideRiskPct);
  let drawdownSource: 'history' | 'sensitivity' | 'configured' = 'configured';

  if (isModelMode && runs.length >= 2) {
    const feasibleRuns = runs
      .filter((r) => (r.result.status === 'optimal' || r.result.status === 'feasible') && r.result.objective !== null)
      .slice()
      .reverse();
    let peak = -Infinity;
    let maxDd = 0;
    for (const r of feasibleRuns) {
      const val = r.result.objective ?? 0;
      if (val > peak) peak = val;
      if (peak > 1e-9) {
        const dd = ((peak - val) / Math.abs(peak)) * 100;
        if (dd > maxDd) maxDd = dd;
      }
    }
    if (maxDd > 0.1) {
      effectiveDrawdownPct = Math.max(maxDd, inputs.downsideRiskPct);
      drawdownSource = 'history';
    }
  }

  const excessOverMarPct = realizedReturnPct - inputs.marHurdlePct;
  const marRatio = realizedReturnPct / Math.max(0.1, effectiveDrawdownPct);
  const verdict: 'above_mar' | 'at_mar' | 'below_mar' =
    excessOverMarPct > 0.25 ? 'above_mar' : excessOverMarPct >= -0.25 ? 'at_mar' : 'below_mar';

  return {
    mode: isModelMode ? 'model' : 'standalone',
    sense,
    kpi: {
      indexScorePct: kpiIndexScorePct,
      actualObjective,
      avgUtilizationPct,
      bottleneckRatioPct,
      activeVarRatioPct,
      unitYield,
      bindingCount,
      totalConstraints,
      activeVars,
      totalVars,
      statusLabel: kpiStatusLabel,
    },
    kpg: {
      targetValue,
      actualValue: actualObjective,
      gapDelta,
      gapPct,
      attainmentPct,
      status: kpgStatus,
      closingAction,
    },
    kp: {
      stabilityScorePct,
      topVariable: varDrivers[0] ?? null,
      topConstraint: consDrivers[0] ?? null,
      drivers: combinedDrivers,
      totalDriversCount: drivers.length,
    },
    atr: {
      assetTurnoverRatio,
      capitalBase,
      outputPerCapitalUnit,
      averageTrueRange,
      atrPctOfOutput,
      runSeriesCount: seriesPoints.length,
      seriesPoints,
    },
    mar: {
      realizedReturnPct,
      marHurdlePct: inputs.marHurdlePct,
      excessOverMarPct,
      effectiveDrawdownPct,
      drawdownSource,
      marRatio,
      verdict,
      returnFormulaNote,
    },
  };
}

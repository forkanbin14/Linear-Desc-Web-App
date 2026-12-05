import type { AuthUser } from './types.ts';

export type NavMenuTab = 'builder' | 'solve' | 'sensitivity' | 'transport' | 'compare';

export type MenuAccessKey =
  | 'menu:builder'
  | 'menu:solve'
  | 'menu:sensitivity'
  | 'menu:transport'
  | 'menu:compare';

export type FeatureOnlyAccessKey =
  | 'feature:ai_assistant'
  | 'feature:ai_draft'
  | 'feature:calculator'
  | 'feature:templates'
  | 'feature:create_project'
  | 'feature:solve_run'
  | 'feature:share_export'
  | 'feature:excel_io'
  | 'feature:whatif'
  | 'feature:performance_metrics'
  | 'feature:batch_api';

export type FeatureAccessKey = MenuAccessKey | FeatureOnlyAccessKey;

export interface FeatureAccessItem {
  key: FeatureAccessKey;
  kind: 'menu' | 'feature';
  menuTab?: NavMenuTab;
  labelEn: string;
  labelBn: string;
  descEn: string;
  descBn: string;
}

export const FEATURE_ACCESS_ITEMS: readonly FeatureAccessItem[] = [
  // 5 Top-Level Menus
  {
    key: 'menu:builder',
    kind: 'menu',
    menuTab: 'builder',
    labelEn: 'Model Studio',
    labelBn: 'মডেল স্টুডিও',
    descEn: 'Variables, constraints, equation parser, matrix & code editor',
    descBn: 'ভ্যারিয়েবল, সীমাবদ্ধতা, সমীকরণ পার্সার, ম্যাট্রিক্স ও কোড এডিটর',
  },
  {
    key: 'menu:solve',
    kind: 'menu',
    menuTab: 'solve',
    labelEn: 'Solve & Analytics',
    labelBn: 'সমাধান ও গ্রাফ',
    descEn: 'Solver results, 2D feasible region, allocation & corner-point views',
    descBn: 'সমাধান ফলাফল, ২ডি ফিজিবল রিজিয়ন, অ্যালোকেশন ও গ্রাফ',
  },
  {
    key: 'menu:sensitivity',
    kind: 'menu',
    menuTab: 'sensitivity',
    labelEn: 'Sensitivity & IIS',
    labelBn: 'সেন্সিটিভিটি ও IIS',
    descEn: 'Shadow prices, ranging tables, and IIS conflict relaxation',
    descBn: 'শ্যাডো প্রাইস, রেঞ্জিং টেবিল ও IIS কনফ্লিক্ট ডায়াগনসিস',
  },
  {
    key: 'menu:transport',
    kind: 'menu',
    menuTab: 'transport',
    labelEn: 'Transportation & Assignment',
    labelBn: 'ট্রান্সপোর্টেশন ও অ্যাসাইনমেন্ট',
    descEn: 'VAM / MODI transportation and Hungarian assignment studios',
    descBn: 'VAM / MODI ট্রান্সপোর্টেশন ও হাঙ্গেরিয়ান অ্যাসাইনমেন্ট স্টুডিও',
  },
  {
    key: 'menu:compare',
    kind: 'menu',
    menuTab: 'compare',
    labelEn: 'Compare & Batch',
    labelBn: 'তুলনা ও ব্যাচ',
    descEn: 'What-If scenario sweeps, performance metrics, and batch solving',
    descBn: 'What-If বিশ্লেষণ, পারফরম্যান্স মেট্রিক্স ও ব্যাচ সমাধান',
  },

  // 11 Workspace Features
  {
    key: 'feature:ai_assistant',
    kind: 'feature',
    labelEn: 'Syston AI Assistant',
    labelBn: 'Syston এআই অ্যাসিস্ট্যান্ট',
    descEn: 'Floating AI Autopilot bubble & natural language command center',
    descBn: 'ভাসমান এআই অটোপাইলট বাবল ও কমান্ড অ্যাসিস্ট্যান্ট',
  },
  {
    key: 'feature:ai_draft',
    kind: 'feature',
    labelEn: 'AI Model Draft',
    labelBn: 'এআই ড্রাফট',
    descEn: 'AI natural-language problem-to-model drafting modal & tab',
    descBn: 'স্বাভাবিক ভাষা থেকে এআই দিয়ে অপ্টিমাইজেশন মডেল ড্রাফট',
  },
  {
    key: 'feature:calculator',
    kind: 'feature',
    labelEn: 'Calculator',
    labelBn: 'ক্যালকুলেটর',
    descEn: 'Scientific & standard floating calculator studio',
    descBn: 'সায়েন্টিফিক ও ম্যানুয়াল ক্যালকুলেটর স্টুডিও',
  },
  {
    key: 'feature:templates',
    kind: 'feature',
    labelEn: 'Examples & Templates',
    labelBn: 'উদাহরণ টেমপ্লেট',
    descEn: 'Pre-built LP/MIP/QP case library and instant template cloning',
    descBn: 'রেডিমেড অপ্টিমাইজেশন উদাহরণ ও টেমপ্লেট লাইব্রেরি',
  },
  {
    key: 'feature:create_project',
    kind: 'feature',
    labelEn: 'Create New Project',
    labelBn: 'নতুন প্রজেক্ট তৈরি',
    descEn: 'Create Project Studio button & multi-mode project creator',
    descBn: 'নতুন প্রজেক্ট তৈরি করার বাটন ও প্রজেক্ট ক্রিয়েটর স্টুডিও',
  },
  {
    key: 'feature:solve_run',
    kind: 'feature',
    labelEn: 'Run Solver',
    labelBn: 'সমাধান পরিচালনা',
    descEn: 'Execute optimization solver runs across header & workspace controls',
    descBn: 'হেডার ও ওয়ার্কস্পেস থেকে অপ্টিমাইজেশন সলভার চালানো',
  },
  {
    key: 'feature:share_export',
    kind: 'feature',
    labelEn: 'Share & Export',
    labelBn: 'শেয়ার ও এক্সপোর্ট',
    descEn: 'Shareable project links, PDF, CSV & LP report exports',
    descBn: 'শেয়ার লিংক এবং PDF, CSV ও LP ফাইল এক্সপোর্ট সুবিধা',
  },
  {
    key: 'feature:excel_io',
    kind: 'feature',
    labelEn: 'Excel Import & Export',
    labelBn: 'এক্সেল ইমপোর্ট ও এক্সপোর্ট',
    descEn: 'Upload .xlsx/.csv model workbooks & download Excel templates/runs',
    descBn: 'এক্সেল ফাইল ইমপোর্ট এবং এক্সেল টেমপ্লেট ও ফলাফল ডাউনলোড',
  },
  {
    key: 'feature:whatif',
    kind: 'feature',
    labelEn: 'What-If Scenario Sweep',
    labelBn: 'What-If বিশ্লেষণ',
    descEn: 'Parametric RHS/objective sweeps & side-by-side run comparison',
    descBn: 'প্যারামেট্রিক What-If সুইপ ও রান তুলনা',
  },
  {
    key: 'feature:performance_metrics',
    kind: 'feature',
    labelEn: 'Performance Metrics',
    labelBn: 'পারফরম্যান্স মেট্রিক্স',
    descEn: 'KPI, KPG, KP, ATR & MAR executive performance suite',
    descBn: 'KPI, KPG, KP, ATR ও MAR পারফরম্যান্স অ্যানালিটিক্স',
  },
  {
    key: 'feature:batch_api',
    kind: 'feature',
    labelEn: 'Batch Solve & API',
    labelBn: 'ব্যাচ সমাধান ও API',
    descEn: 'Multi-model JSON batch execution & REST API reference panel',
    descBn: 'একাধিক মডেল একসাথে ব্যাচ সমাধান ও API প্যানেল',
  },
] as const;

export const MENU_ACCESS_ITEMS = FEATURE_ACCESS_ITEMS.filter((item) => item.kind === 'menu');
export const FEATURE_ONLY_ACCESS_ITEMS = FEATURE_ACCESS_ITEMS.filter((item) => item.kind === 'feature');
export const ALL_FEATURE_ACCESS_KEYS: readonly FeatureAccessKey[] = FEATURE_ACCESS_ITEMS.map((item) => item.key);

const VALID_ACCESS_KEY_SET = new Set<string>(ALL_FEATURE_ACCESS_KEYS);

export const MENU_KEY_BY_TAB: Record<NavMenuTab, MenuAccessKey> = {
  builder: 'menu:builder',
  solve: 'menu:solve',
  sensitivity: 'menu:sensitivity',
  transport: 'menu:transport',
  compare: 'menu:compare',
};

export function sanitizeDisabledFeatures(val: unknown): FeatureAccessKey[] {
  if (!Array.isArray(val)) return [];
  const rawSet = new Set<string>();
  for (const item of val) {
    if (typeof item === 'string' && VALID_ACCESS_KEY_SET.has(item)) {
      rawSet.add(item);
    }
  }
  return ALL_FEATURE_ACCESS_KEYS.filter((key) => rawSet.has(key));
}

export function areFeatureArraysEqual(
  a: readonly FeatureAccessKey[] | undefined,
  b: readonly FeatureAccessKey[] | undefined,
): boolean {
  const left = a ?? [];
  const right = b ?? [];
  if (left.length !== right.length) return false;
  return left.every((val, idx) => val === right[idx]);
}

export function isFeatureEnabled(
  user: Pick<AuthUser, 'isAdmin' | 'disabledFeatures'> | null | undefined,
  key: FeatureAccessKey,
): boolean {
  if (!user || user.isAdmin) return true;
  if (!Array.isArray(user.disabledFeatures) || user.disabledFeatures.length === 0) {
    return true;
  }
  return !user.disabledFeatures.includes(key);
}

export function isMenuEnabled(
  user: Pick<AuthUser, 'isAdmin' | 'disabledFeatures'> | null | undefined,
  tab: NavMenuTab,
): boolean {
  return isFeatureEnabled(user, MENU_KEY_BY_TAB[tab]);
}

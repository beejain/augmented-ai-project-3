export interface UIIssue {
  id: string;
  category: 'Visual' | 'UX' | 'System';
  title: string;
  description: string;
  severity: 'Low' | 'Medium' | 'High';
}

export interface FixStep {
  id: string;
  title: string;
  description: string;
  rationale: string;
  uxPrinciple: string;
  promptFix?: string;
  codeFix?: string;
  designFix?: string;
  status: 'pending' | 'applied' | 'skipped';
}

export type AppStage = 'idle' | 'analyzing' | 'planning' | 'reviewing';

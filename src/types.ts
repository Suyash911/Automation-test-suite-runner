export interface SpecFile {
  filename: string;
  relativePath: string;
  absolutePath: string;
}

export interface SpecsResponse {
  repoFolder: string;
  pattern: string;
  count: number;
  specs: SpecFile[];
}

export interface Tag {
  name: string;
  count: number;
}

export interface TagsResponse {
  specPath: string;
  repoFolder: string;
  tags: Tag[];
}

export interface RunResponse {
  runId: string;
  message: string;
}

export interface RunSummary {
  runId: string;
  specPath: string;
  automationTool: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startTime: string;
  endTime?: string;
  exitCode?: number;
  tags?: string[];
}

export interface RunsResponse {
  count: number;
  runs: RunSummary[];
}

export interface RunEvent {
  type: 'start' | 'log' | 'step' | 'complete' | 'error' | 'connected' | 'cancelled';
  runId?: string;
  level?: 'stdout' | 'stderr';
  message?: string;
  exitCode?: number;
  signal?: string;
  error?: string;
  timestamp?: string;
}

export type AutomationTool = 'playwright' | 'jest' | 'mocha';

export interface RunRequest {
  specPath: string;
  automationTool: AutomationTool;
  repoFolder: string;
  workingDirectory?: string;
  tags?: string[];
  browser?: string;
  headed?: boolean;
}

export interface Report {
  name: string;
  path: string;
  createdAt: string;
  modifiedAt: string;
}

export interface ReportsResponse {
  reports: Report[];
}

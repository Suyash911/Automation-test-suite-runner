import { useState, useEffect, useRef } from 'react';
import type { AutomationTool, SpecFile, SpecsResponse, RunResponse, RunEvent, Tag, TagsResponse, RunSummary, RunsResponse, Report, ReportsResponse } from './types';

const API_BASE_URL = 'http://localhost:3000/api';

interface PlaywrightConfigStatus {
  configFileFound: boolean;
  configFileName?: string;
  fullyParallel: {
    exists: boolean;
    value?: boolean;
  };
  workers: {
    exists: boolean;
    type?: 'static' | 'dynamic' | 'unsupportedExpression';
    value?: number;
    expression?: string;
  };
  error?: string;
}

function App() {
   const [isRunHistoryPinned, setIsRunHistoryPinned] = useState(true);
  const [isExecOutputPinned, setIsExecOutputPinned] = useState(true);
  const [isReportPinned, setIsReportPinned] = useState(true);

  // Theme settings
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Apply dark mode class to document
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const activeCount =
    (isRunHistoryPinned ? 1 : 0) +
    (isExecOutputPinned ? 1 : 0) +
    (isReportPinned ? 1 : 0);
  const isDoubleActive = activeCount === 2;

  //  Form inputs
  const [tool, setTool] = useState<AutomationTool>('playwright');
  const [browser, setBrowser] = useState<string>('chromium');
  const [browsers, setBrowsers] = useState<string[]>(['chromium', 'firefox', 'webkit']);
  const [headed, setHeaded] = useState(false);
  const [repoFolder, setRepoFolder] = useState('');
  const [pattern, setPattern] = useState('**/*.spec.ts');

  // Refs
  const consoleEndRef = useRef<HTMLDivElement>(null);

  // States
  const [specs, setSpecs] = useState<SpecFile[]>([]);
  const [selectedSpec, setSelectedSpec] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [runId, setRunId] = useState('');
  const [exitCode, setExitCode] = useState<number | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [selectedRunDetails, setSelectedRunDetails] = useState<RunSummary | null>(null);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [reports, setReports] = useState<Report[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [playwrightConfig, setPlaywrightConfig] = useState<PlaywrightConfigStatus | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [workersOverride, setWorkersOverride] = useState<number | null>(null);
  const [overrideWorkers, setOverrideWorkers] = useState(false);
  const [workersError, setWorkersError] = useState('');

  // Form states
  const [executionMode, setExecutionMode] = useState<'local' | 'snapshot'>('local');
  const [gitRepositoryUrl, setGitRepositoryUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('');
  const [gitPattern, setGitPattern] = useState('**/*.spec.ts');
  const [gitBranches, setGitBranches] = useState<string[]>([]);
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [branchError, setBranchError] = useState('');

  // Auto-scroll to bottom when logs update
  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Load runs on mount and refresh periodically
  useEffect(() => {
    fetchRuns();
    const interval = setInterval(fetchRuns, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, []);

  // Fetch all runs
  const fetchRuns = async () => {
    setLoadingRuns(true);
    try {
      const response = await fetch(`${API_BASE_URL}/runs`);
      if (response.ok) {
        const data: RunsResponse = await response.json();
        setRuns(data.runs);
      }
    } catch (err) {
      console.error('Failed to fetch runs:', err);
    } finally {
      setLoadingRuns(false);
    }
  };

  // Fetch Playwright config status when repoFolder changes and tool is Playwright
  useEffect(() => {
    if (tool === 'playwright' && repoFolder) {
      fetchPlaywrightConfig();
    } else {
      setPlaywrightConfig(null);
    }
  }, [tool, repoFolder]);

  // Fetch Playwright configuration from backend
  const fetchPlaywrightConfig = async () => {
    setLoadingConfig(true);
    try {
      const url = new URL(`${API_BASE_URL}/playwright/config`);
      url.searchParams.append('repoFolder', repoFolder);
      const response = await fetch(url.toString());
      if (response.ok) {
        const data: PlaywrightConfigStatus = await response.json();
        setPlaywrightConfig(data);
        console.log('[fetchPlaywrightConfig] Config data:', data);
      } else {
        console.warn('[fetchPlaywrightConfig] Failed to fetch config');
        setPlaywrightConfig(null);
      }
    } catch (err) {
      console.error('[fetchPlaywrightConfig] Error:', err);
      setPlaywrightConfig(null);
    } finally {
      setLoadingConfig(false);
    }
  };

  // Fetch browsers when tool is playwright and repoFolder changes
  useEffect(() => {
    if (tool === 'playwright' && repoFolder) {
      fetchBrowsers();
    } else {
      setBrowsers(['chromium', 'firefox', 'webkit']); // Default for other tools
    }
  }, [tool, repoFolder]);

  // Fetch browsers from Playwright config
  const fetchBrowsers = async () => {
    try {
      const url = new URL(`${API_BASE_URL}/browsers`);
      url.searchParams.append('repoFolder', repoFolder);
      const response = await fetch(url.toString());
      if (response.ok) {
        const data = await response.json();
        setBrowsers(data.browsers);
        if (!data.browsers.includes(browser)) {
          setBrowser(data.browsers[0] || 'chromium');
        }
      }
    } catch (err) {
      console.error('Failed to fetch browsers:', err);
    }
  };

  // Handle spec selection and fetch tags
  const handleSpecSelect = async (specPath: string) => {
    setSelectedSpec(specPath);
    setTags([]);
    setSelectedTags(new Set());

    if (!specPath) return;

    try {
      const url = new URL(`${API_BASE_URL}/tags`);
      url.searchParams.append('specPath', specPath);
      url.searchParams.append('repoFolder', repoFolder);

      const response = await fetch(url.toString());
      if (!response.ok) {
        console.warn('Failed to fetch tags');
        return;
      }

      const data: TagsResponse = await response.json();
      setTags(data.tags);
    } catch (err) {
      console.warn('Error fetching tags:', err);
    }
  };

  // Toggle tag selection
  const toggleTag = (tagName: string) => {
    const newSelection = new Set(selectedTags);
    if (newSelection.has(tagName)) {
      newSelection.delete(tagName);
    } else {
      newSelection.add(tagName);
    }
    setSelectedTags(newSelection);
  };

  // Fetch tags for selected spec
  const handleSelectSpec = async (specPath: string) => {
    setSelectedSpec(specPath);
    setTags([]);
    setSelectedTags(new Set());

    if (!specPath) return;

    try {
      const url = new URL(`${API_BASE_URL}/tags`);
      url.searchParams.append('specPath', specPath);
      url.searchParams.append('repoFolder', repoFolder);

      const response = await fetch(url.toString());
      if (response.ok) {
        const data: TagsResponse = await response.json();
        setTags(data.tags);
      }
    } catch (err) {
      console.error('Failed to fetch tags:', err);
      // Don't show error for tags - they're optional
    }
  };

  // Handle clicking on a run from history
  const handleSelectRun = (run: RunSummary) => {
    setSelectedRunDetails(run);
  };

  // Fetch specs from backend
  const handleFetchSpecs = async () => {
    setError('');
    setLoading(true);
    setSpecs([]);
    setSelectedSpec('');
    setTags([]);
    setSelectedTags(new Set());

    try {
      // Trim the repoFolder path to remove any leading/trailing whitespace
      const trimmedRepoFolder = repoFolder.trim();

      if (!trimmedRepoFolder) {
        setError('Please enter a repository folder path');
        setLoading(false);
        return;
      }

      const url = new URL(`${API_BASE_URL}/specs`);
      url.searchParams.append('repoFolder', trimmedRepoFolder);
      if (pattern) {
        url.searchParams.append('pattern', pattern);
      }

      console.log('[handleFetchSpecs] Fetching from:', url.toString());

      const response = await fetch(url.toString());
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch specs');
      }

      const data: SpecsResponse = await response.json();
      setSpecs(data.specs);
      if (data.specs.length === 0) {
        setError('No spec files found matching pattern: ' + (pattern || '**/*.spec.ts'));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error fetching specs');
    } finally {
      setLoading(false);
    }
  };

  // Handle workers override input change
  const handleWorkersOverrideChange = (value: string) => {
    setWorkersError('');
    if (value === '') {
      setWorkersOverride(null);
      return;
    }

    const numValue = parseInt(value, 10);
    if (isNaN(numValue) || numValue < 1) {
      setWorkersError('Workers must be an integer >= 1');
      return;
    }
    if (!Number.isInteger(numValue)) {
      setWorkersError('Workers must be an integer');
      return;
    }
    setWorkersOverride(numValue);
  };

  // Start a test run
  const handleRun = async () => {
    // Validate based on execution mode
    if (executionMode === 'local') {
      if (!selectedSpec) {
        setError('Please select a spec file');
        return;
      }
    } else if (executionMode === 'snapshot') {
      if (!gitRepositoryUrl) {
        setError('Please enter a Git repository URL');
        return;
      }
    }

    // If running full suite locally, show a helpful message
    if (executionMode === 'local' && selectedSpec === 'ALL') {
      setLogs(['🎯 Running complete suite']);
    } else {
      setLogs([]);
    }

    setError('');
    setRunning(true);
    setExitCode(null);

    try {
      const requestBody: any = {
        mode: executionMode,
        specPath: selectedSpec,
        tags: Array.from(selectedTags),
        browser,
        headed,
      };

      if (executionMode === 'local') {
        requestBody.repoFolder = repoFolder;
        requestBody.workingDirectory = repoFolder;
      } else {
        requestBody.gitRepositoryUrl = gitRepositoryUrl;
        if (gitBranch) {
          requestBody.branch = gitBranch;
        }
        if (gitPattern) {
          requestBody.pattern = gitPattern;
        }
      }

      if (overrideWorkers && workersOverride !== null) {
        requestBody.workersOverride = workersOverride;
      }

      const response = await fetch(`${API_BASE_URL}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to start run');
      }

      const data: RunResponse = await response.json();
      setRunId(data.runId);
      connectToStream(data.runId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error starting run');
      setRunning(false);
    }
  };

  // Stop a running test
  const handleStop = async () => {
    if (!runId) return;

    try {
      const response = await fetch(`${API_BASE_URL}/run/${runId}/cancel`, {
        method: 'POST',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to stop run');
      }

      // Update UI immediately
      setRunning(false);
      setLogs(prev => [...prev, '⏹️ Test run cancelled by user']);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error stopping run');
    }
  };

  // Connect to SSE stream and display logs
  const connectToStream = (id: string) => {
    const eventSource = new EventSource(`${API_BASE_URL}/run/${id}/stream`);
    let timeout: ReturnType<typeof setTimeout>;

    // Set a timeout to force close after 5 minutes
    timeout = setTimeout(() => {
      console.warn('Test run timeout after 5 minutes');
      setError('Test run timeout - taking too long to complete');
      setRunning(false);
      eventSource.close();
    }, 5 * 60 * 1000);

    eventSource.onmessage = (event) => {
      try {
        const runEvent: RunEvent = JSON.parse(event.data);

        if (runEvent.type === 'log' && runEvent.message) {
          // Display log message from STDOUT/STDERR
          setLogs(prev => [...prev, runEvent.message as string]);
        }
        // Handle snapshot executor step events
        else if (runEvent.type === 'step') {
          const stepMessage = runEvent.message || `Step: ${(runEvent as any).step}`;
          setLogs(prev => [...prev, `📍 ${stepMessage}`]);
        }
        else if (runEvent.type === 'connected') {
          // Connection established
          setLogs(prev => [...prev, '📡 Connected to test stream']);
        } else if (runEvent.type === 'start') {
          // Test started
          setLogs(prev => [...prev, '▶️  Test started']);
        } else if (runEvent.type === 'complete') {
          clearTimeout(timeout);
          setExitCode(runEvent.exitCode ?? 1);
          setRunning(false);

          if (runEvent.exitCode === 0) {
            setLogs((prev) => [
              ...prev,
              '✅ Test completed successfully',
            ]);
          } else {
            setLogs((prev) => [
              ...prev,
              `❌ Test failed with exit code: ${runEvent.exitCode}`,
            ]);
          }
          eventSource.close();
        } else if (runEvent.type === 'error') {
          clearTimeout(timeout);
          setError(runEvent.error || 'Stream error');
          setLogs((prev) => [
            ...prev,
            `⚠️  Error: ${runEvent.error}`,
          ]);
          setRunning(false);
          eventSource.close();
        } else if (runEvent.type === 'cancelled') {
          // Test cancelled
          clearTimeout(timeout);
          setRunning(false);
          setLogs((prev) => [
            ...prev,
            '⏹️ Test run cancelled',
          ]);
          eventSource.close();
        }
      } catch (parseError) {
        console.error('Failed to parse event:', parseError);
      }
    };

    eventSource.onerror = () => {
      clearTimeout(timeout);
      console.error('SSE connection error');
      setRunning(false);
      eventSource.close();
    };
  };

  // Fetch reports when repoFolder changes
  useEffect(() => {
    if (repoFolder) {
      fetchReports();
    }
  }, [repoFolder]);

  // Fetch reports from configured output folder
  const fetchReports = async () => {
    setLoadingReports(true);
    try {
      const url = new URL(`${API_BASE_URL}/reports`);
      url.searchParams.append('repoFolder', repoFolder);
      const response = await fetch(url.toString());
      if (response.ok) {
        const data: ReportsResponse = await response.json();
        setReports(data.reports);
        console.log(`[fetchReports] Found ${data.reports.length} reports`);
      }
    } catch (err) {
      console.error('Failed to fetch reports:', err);
    } finally {
      setLoadingReports(false);
    }
  };

  // Toggle folder expansion
  const toggleFolderExpansion = (folderPath: string) => {
    const newExpanded = new Set(expandedFolders);
    if (newExpanded.has(folderPath)) {
      newExpanded.delete(folderPath);
    } else {
      newExpanded.add(folderPath);
    }
    setExpandedFolders(newExpanded);
  };

  // Get parent folder from report path
  const getParentFolder = (reportPath: string): string => {
    const parts = reportPath.split('\\');
    return parts[parts.length - 2] || 'Reports';
  };

  // Group reports by full path hierarchy
  const getReportHierarchy = (reportPath: string) => {
    // Split path and remove empty parts
    const parts = reportPath.split('\\').filter(p => p);
    // Find index of 'playwright-report' or similar base folder
    const reportIndex = parts.findIndex(p => p.includes('report'));
    if (reportIndex === -1) return { base: 'Reports', path: parts };

    // Base folder (playwright-report-html, playwright-report-json, etc.)
    const baseName = parts[reportIndex];
    // Remaining path hierarchy after base folder
    let hierarchy = parts.slice(reportIndex + 1);

    // If hierarchy only contains 'index.html', it's a root-level report
    if (hierarchy.length === 1 && hierarchy[0] === 'index.html') {
      hierarchy = [];
    }

    return { base: baseName, path: hierarchy };
  };

  // Organize reports by base folder and their hierarchy
  const organizedReports = reports.reduce((acc, report) => {
    const { base, path: hierarchy } = getReportHierarchy(report.path);

    if (!acc[base]) {
      acc[base] = [];
    }

    acc[base].push({
      report,
      hierarchy: hierarchy,
    });

    return acc;
  }, {} as Record<string, Array<{ report: Report; hierarchy: string[] }>>);

  // Get direct reports (index.html at root level) and grouped reports
  const getDirectAndGroupedReports = () => {
    const result = {
      directReports: [] as Array<{ report: Report; hierarchy: string[] }>,
      groupedByFolder: {} as Record<string, Array<{ report: Report; hierarchy: string[] }>>
    };

    Object.entries(organizedReports).forEach(([baseName, reportsByFolder]) => {
      console.log(`[DEBUG] Base folder: ${baseName}, Reports:`, reportsByFolder);

      reportsByFolder.forEach((item) => {
        console.log(`[DEBUG] Report: ${item.report.name}, Hierarchy:`, item.hierarchy);

        // Direct reports: hierarchy is empty (index.html is directly under base folder)
        if (item.hierarchy.length === 0) {
          console.log(`[DEBUG] Adding as DIRECT report: ${item.report.name}`);
          result.directReports.push(item);
        }
        // Grouped reports: organize by first subfolder
        else {
          const folderName = item.hierarchy[0] || 'root';
          console.log(`[DEBUG] Adding to folder: ${folderName}, Report: ${item.report.name}`);
          if (!result.groupedByFolder[folderName]) {
            result.groupedByFolder[folderName] = [];
          }
          result.groupedByFolder[folderName].push(item);
        }
      });
    });

    console.log(`[DEBUG] Final direct reports:`, result.directReports);
    console.log(`[DEBUG] Final grouped folders:`, Object.keys(result.groupedByFolder));

    return result;
  };

  const { directReports, groupedByFolder } = getDirectAndGroupedReports();

  // Render fullyParallel status badge
  const renderFullyParallelStatus = () => {
    if (loadingConfig) {
      return <span className="config-status-loading">Loading...</span>;
    }

    if (!playwrightConfig) {
      return <span className="config-status-info">Playwright not selected or repo not configured</span>;
    }

    if (!playwrightConfig.configFileFound) {
      return (
        <div className="config-status-badge config-status-error">
          📋 Playwright config file not found in repository
        </div>
      );
    }

    if (!playwrightConfig.fullyParallel.exists) {
      return (
        <div className="config-status-badge config-status-info">
          ⚠️ Not defined in playwright.config
        </div>
      );
    }

    const isEnabled = playwrightConfig.fullyParallel.value === true;
    return (
      <div className={`config-status-badge ${isEnabled ? 'config-status-success' : 'config-status-warning'}`}>
        {isEnabled ? '✅ Enabled (true)' : '⏸️ Disabled (false)'}
      </div>
    );
  };

  // Render workers status badge
  const renderWorkersStatus = () => {
    if (loadingConfig) {
      return <span className="config-status-loading">Loading...</span>;
    }

    if (!playwrightConfig) {
      return <span className="config-status-info">Playwright not selected or repo not configured</span>;
    }

    if (!playwrightConfig.configFileFound) {
      return (
        <div className="config-status-badge config-status-error">
          📋 Playwright config file not found in repository
        </div>
      );
    }

    if (!playwrightConfig.workers.exists) {
      return (
        <div className="config-status-badge config-status-info">
          ℹ️ Not defined in playwright.config
        </div>
      );
    }

    if (playwrightConfig.workers.type === 'static') {
      return (
        <div className="config-status-badge config-status-success">
          ✅ Defined in config: {playwrightConfig.workers.value}
        </div>
      );
    }

    if (playwrightConfig.workers.type === 'dynamic') {
      return (
        <div className="config-status-badge config-status-warning">
          <div>🔄 Defined dynamically in config</div>
          <div className="expression-text">Expression: {playwrightConfig.workers.expression}</div>
        </div>
      );
    }

    return (
      <div className="config-status-badge config-status-warning">
        ⚠️ Expression: {playwrightConfig.workers.expression}
      </div>
    );
  };

  // Fetch available branches from Git repository
  const handleFetchBranches = async () => {
    console.log('[handleFetchBranches] button clicked');
    console.log('[handleFetchBranches] current repo URL:', gitRepositoryUrl);
    if (!gitRepositoryUrl) {
      setBranchError('Please enter a Git repository URL');
      return;
    }

    setLoadingBranches(true);
    setBranchError('');
    setGitBranches([]);

    try {
      const response = await fetch(`${API_BASE_URL}/git/branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gitRepositoryUrl }),
      });

      if (!response.ok) {
        // Try to parse JSON error, fallback to text
        let errText = 'Failed to fetch branches';
        try {
          const errJson = await response.json();
          errText = errJson?.error || JSON.stringify(errJson);
        } catch {
          try {
            errText = await response.text();
          } catch {
            /* ignore */
          }
        }
        throw new Error(errText);
      }

      const data = await response.json();
      setGitBranches(data.branches || []);

      if (data.branches && data.branches.length > 0 && !gitBranch) {
        setGitBranch(data.branches[0]); // Auto-select first branch
      }
    } catch (err) {
      console.error('[handleFetchBranches] error details:', err);
      const msg =
        err instanceof Error && err.message ? err.message : 'Failed to fetch branches';
      setBranchError(msg);
    } finally {
      setLoadingBranches(false);
    }
  };


  return (
    <div className="h-screen w-screen overflow-hidden bg-background pt-2 flex flex-col">
      <main className="max-w-[1500px] w-full mx-auto px-4 pb-2 flex-1 flex flex-col min-h-0">
        <header className="mb-2 px-2 flex items-center justify-between text-center w-full flex-shrink-0">
          <div className="flex-1 flex justify-start">
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="text-xs px-3 py-1.5 rounded-md flex items-center gap-1.5 transition-colors bg-secondary text-secondary-foreground hover:bg-secondary/80 border border-border shadow-sm font-medium"
              title="Toggle Dark Theme"
            >
              <span className="text-base">{isDarkMode ? '☀️' : '🌙'}</span>
              {isDarkMode ? 'Light Mode' : 'Dark Theme'}
            </button>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex-1">
            Automation Suite Runner
          </h1>
          <div className="flex-1 flex justify-end gap-2 pr-2">
            <button
              onClick={() => setIsRunHistoryPinned(!isRunHistoryPinned)}
              className={`text-xs px-2 py-1 rounded flex items-center gap-1 transition-colors ${isRunHistoryPinned
                ? "bg-primary/20 text-primary hover:bg-primary/30 font-medium"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80 opacity-50"
                }`}
              title="Toggle Run History"
            >
              <span className="text-base">📋</span> Run History
            </button>
            <button
              onClick={() => setIsExecOutputPinned(!isExecOutputPinned)}
              className={`text-xs px-2 py-1 rounded flex items-center gap-1 transition-colors ${isExecOutputPinned
                ? "bg-primary/20 text-primary hover:bg-primary/30 font-medium"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80 opacity-50"
                }`}
              title="Toggle Execution Output"
            >
              <span className="text-base">📟</span> Execution Output
            </button>
            <button
              onClick={() => setIsReportPinned(!isReportPinned)}
              className={`text-xs px-2 py-1 rounded flex items-center gap-1 transition-colors ${isReportPinned
                ? "bg-primary/20 text-primary hover:bg-primary/30 font-medium"
                : "bg-secondary text-secondary-foreground hover:bg-secondary/80 opacity-50"
                }`}
              title="Toggle Playwright Report"
            >
              <span className="text-base">📊</span> Playwright Report
            </button>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-3 flex-1 min-h-0 w-full justify-start">
          {/* Always Left: Config & Spec Selection */}
          <div className="w-full flex flex-col min-h-0 transition-all duration-300 h-full shrink-0 lg:w-1/3 lg:max-w-[450px] lg:min-w-[350px]">

            {/* Runner Configuration Component Start */}
            <div className="card-section">
              <div className="w-full flex items-center justify-between pointer-events-none select-none">
                <h2 className="section-title mb-0">
                  <span className="text-xl">⚙️</span>
                  Configuration & Spec Selection
                </h2>
              </div>

              <div className="mt-2 flex-1 flex flex-col min-h-0">
                <div className="flex flex-col h-full min-h-0">
                  <div className="flex-1 overflow-y-auto pl-1 pt-1 pr-1 pb-2 flex flex-col min-h-0">
                    {/* ConfigurationPanel Content */}
                    {error && (
                      <div className="mb-2 p-2 bg-[#ff6b6b]/10 text-[#ff6b6b] text-sm rounded border border-destructive/20">
                        {error}
                      </div>
                    )}
                    <div className="space-y-2 shrink-0">

                      <div>
                        <label className="text-sm font-medium text-foreground mb-1 block">
                          Execution Mode :
                        </label>
                        <div className="flex gap-0 rounded-lg overflow-hidden border w-full">
                          <button
                            onClick={() => setExecutionMode("local")}
                            className={`toggle-btn flex-1 flex items-center justify-center gap-2 py-1.5 rounded-none ${executionMode === "local" ? "toggle-btn-active" : "toggle-btn-inactive"}`}
                            disabled={running}
                          >
                            📁 Local Repository
                          </button>
                          <button
                            onClick={() => setExecutionMode("snapshot")}
                            className={`toggle-btn flex-1 flex items-center justify-center gap-2 py-1.5 rounded-none ${executionMode === "snapshot" ? "toggle-btn-active" : "toggle-btn-inactive"}`}
                            disabled={running}
                          >
                            🍪 Git Snapshot
                          </button>
                        </div>
                      </div>


                      {/* Local Mode Inputs */}
                      {executionMode === "local" && (
                        <div className="space-y-2">
                          <div>
                            <label htmlFor="repoFolder" className="text-sm font-medium text-foreground mb-1 block">
                              Repository Folder :
                            </label>
                            <input
                              id="repoFolder"
                              type="text"
                              value={repoFolder}
                              onChange={(e) => setRepoFolder(e.target.value)}
                              placeholder="e.g., E:\\AutomationSuitRunner"
                              disabled={running}
                              className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-sm"
                            />
                          </div>

                          <div>
                            <label htmlFor="pattern" className="text-sm font-medium text-foreground mb-1 block">
                              Spec Pattern (optional) :
                            </label>
                            <input
                              id="pattern"
                              type="text"
                              value={pattern}
                              onChange={(e) => setPattern(e.target.value)}
                              placeholder="e.g., **/*.spec.ts"
                              disabled={running}
                              className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-sm"
                            />
                          </div>

                          <button
                            onClick={handleFetchSpecs}
                            disabled={!repoFolder || loading || running}
                            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 w-full gradient-button text-primary-foreground font-semibold py-2"
                          >
                            {loading ? 'Fetching...' : '🔍 Fetch Specs'}
                          </button>
                        </div>
                      )}

                      {/* Snapshot Mode Inputs */}
                      {executionMode === 'snapshot' && (
                        <div className="space-y-4">
                          {/* Info banner */}
                          <div className="bg-primary/5 rounded-lg p-2.5 border border-primary/20 flex gap-2 items-start">
                            <span className="text-base shrink-0 mt-0.5">🍪</span>
                            <div>
                              <p className="text-xs font-semibold text-primary">Git Snapshot Mode</p>
                              <p className="text-xs text-muted-foreground mt-0.5">Fetch a read-only snapshot of a Git repository and execute tests without cloning </p>
                            </div>
                          </div>

                          {/* Git Repo URL */}
                          <div>
                            <label htmlFor="gitRepositoryUrl" className="text-sm font-medium text-foreground mb-2 flex items-center gap-1.5">
                              🔗 Git Repository URL :
                            </label>
                            <div className="flex gap-2">
                              <input
                                id="gitRepositoryUrl"
                                type="text"
                                value={gitRepositoryUrl}
                                onChange={(e) => {
                                  setGitRepositoryUrl(e.target.value);
                                  setGitBranches([]);
                                  setBranchError('');
                                }}
                                placeholder="e.g., https://github.com/user/"
                                disabled={running}
                                className="flex h-9 w-full rounded-md border border-input bg-muted/30 px-3 py-1 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-sm flex-1"
                              />
                              <button
                                onClick={handleFetchBranches}
                                disabled={!gitRepositoryUrl || running || loadingBranches}
                                className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-xs ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 gradient-button text-primary-foreground font-semibold px-4 h-9 gap-1.5 shrink-0"
                              >
                                {loadingBranches ? 'Loading...' : '🔄 Get Branches'}
                              </button>
                            </div>
                            <p className="text-xs text-muted-foreground italic mt-0.5">
                              Supports HTTPS URLs (SSH not supported in snapshot mode)
                            </p>
                            {branchError && (
                              <p className="text-xs text-destructive mt-1 flex items-center gap-1">❌ {branchError}</p>
                            )}
                          </div>

                          {/* Branch */}
                          <div>
                            <label htmlFor="gitBranch" className="text-sm font-medium text-foreground mb-1 block">
                              Branch :
                            </label>
                            {gitBranches.length > 0 ? (
                              <select
                                id="gitBranch"
                                value={gitBranch}
                                onChange={(e) => setGitBranch(e.target.value)}
                                disabled={running}
                                className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <option value="">-- Select a branch --</option>
                                {gitBranches.map((branch) => (
                                  <option key={branch} value={branch}>{branch}</option>
                                ))}
                              </select>
                            ) : (
                              <input
                                id="gitBranch"
                                type="text"
                                value={gitBranch}
                                onChange={(e) => setGitBranch(e.target.value)}
                                placeholder="e.g., main, develop (auto-detected if empty)"
                                disabled={running}
                                className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-sm"
                              />
                            )}
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {gitBranches.length > 0
                                ? `${gitBranches.length} branches available`
                                : 'Click "Get Branches" to fetch available branches'}
                            </p>
                          </div>

                          {/* Spec Pattern */}
                          <div>
                            <label htmlFor="gitPattern" className="text-sm font-medium text-foreground mb-1 block">
                              Spec Pattern (optional) :
                            </label>
                            <input
                              id="gitPattern"
                              type="text"
                              value={gitPattern}
                              onChange={(e) => setGitPattern(e.target.value)}
                              placeholder="e.g., **/*.spec.ts"
                              disabled={running}
                              className="flex h-8 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 font-mono text-sm"
                            />
                          </div>

                          {/* Run button */}
                          <button
                            onClick={handleRun}
                            disabled={!gitRepositoryUrl || running || loading}
                            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 w-full gradient-button text-primary-foreground font-semibold py-2"
                          >
                            {running ? (
                              <><span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin mr-1.5" /> Executing...</>
                            ) : (
                              '▶️ Start Snapshot Execution'
                            )}
                          </button>

                          {/* In-progress steps */}
                          {running && (
                            <div className="snapshot-execution-info">
                              <p className="step-indicator">
                                <strong>Snapshot Execution in Progress:</strong>
                              </p>
                              <ul className="step-list">
                                <li className="step pending">📦 Fetching Git snapshot...</li>
                                <li className="step pending">✓ Validating project structure</li>
                                <li className="step pending">📥 Installing dependencies</li>
                                <li className="step pending">🎭 Installing Playwright browsers</li>
                                <li className="step pending">▶️ Executing tests</li>
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                    </div>


                    <div className="border-t border-border mt-2 pt-2 shrink-0 space-y-2">


                      {/* SpecSelector Content */}
                      {executionMode === 'local' && specs.length > 0 && (
                        <div className="space-y-2 pb-2 border-b border-border">
                          <label className="text-sm font-medium text-foreground mb-1 block">
                            Select Spec File ({specs.length} found) :
                          </label>
                          <select
                            value={selectedSpec}
                            onChange={(e) => handleSelectSpec(e.target.value)}
                            disabled={running}
                            className="flex h-8 w-full mb-2 rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <option value="">-- Select a spec file --</option>
                            <option value="ALL">All specs (run full suite)</option>
                            {specs.map((spec) => (
                              <option key={spec.absolutePath} value={spec.relativePath}>
                                {spec.filename}
                              </option>
                            ))}
                          </select>

                          {tags.length > 0 && (
                            <div className="mb-2">
                              <label className="text-sm text-muted-foreground mb-1 block">
                                Filter by Tags:
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {tags.map((tag) => (
                                  <button
                                    key={tag.name}
                                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${selectedTags.has(tag.name) ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border hover:border-primary/40"}`}
                                    onClick={() => toggleTag(tag.name)}
                                    disabled={running}
                                  >
                                    @{tag.name} ({tag.count})
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}


                        </div>
                      )}

                      {executionMode === 'local' && (
                        <div className="space-y-2 pb-2 mb-2">
                          <div>
                            <label htmlFor="browser" className="text-sm font-medium text-foreground mb-1 block">
                              Browser :
                            </label>
                            <select
                              id="browser"
                              value={browser}
                              onChange={(e) => setBrowser(e.target.value)}
                              disabled={running}
                              className="flex h-8 w-full rounded-md border border-input bg-background px-3 py-1 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 capitalize"
                            >
                              {browsers.map((b) => (
                                <option key={b} value={b}>
                                  {b}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-3 mt-4 pt-4 border-t border-border/50">
                            {/* Headed Mode Toggle */}
                            <label className="flex items-center justify-between p-2.5 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors cursor-pointer group">
                              <div className="space-y-0.5">
                                <span className="text-sm font-medium text-foreground block group-hover:text-primary transition-colors">
                                  Headed Mode (show browser window) :
                                </span>
                              </div>
                              <input
                                type="checkbox"
                                id="headed"
                                checked={headed}
                                onChange={(e) => setHeaded(e.target.checked)}
                                disabled={running}
                                className="h-4 w-4 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0"
                              />
                            </label>

                            {/* Fully Parallel Execution Block */}
                            <div className="p-2.5 rounded-lg border border-border bg-card space-y-2 border-t-2 border-t-primary/20 shadow-sm mt-4">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-foreground block">
                                  Fully Parallel Execution :
                                </span>
                                <div className="mt-1 text-sm text-muted-foreground">
                                  {renderFullyParallelStatus()}
                                </div>
                              </div>
                            </div>

                            {/* Workers Block */}
                            <div className="p-2.5 rounded-lg border border-border bg-card space-y-3 border-t-2 border-t-primary/20 shadow-sm mt-4">
                              <div className="flex flex-col">
                                <span className="text-sm font-medium text-foreground block">
                                  Workers :
                                </span>
                                <div className="mt-1 text-sm text-muted-foreground">
                                  {renderWorkersStatus()}
                                </div>
                              </div>

                              <div>
                                {tool === 'playwright' && (
                                  <>
                                    <label htmlFor="override-workers" className="flex items-center gap-2 cursor-pointer group mt-2">
                                      <span className="text-sm font-medium text-muted-foreground group-hover:text-primary transition-colors">
                                        Do you want to override the workers?
                                      </span>
                                      <input
                                        id="override-workers"
                                        type="checkbox"
                                        checked={overrideWorkers}
                                        onChange={(e) => {
                                          setOverrideWorkers(e.target.checked);
                                          if (!e.target.checked) {
                                            setWorkersOverride(null);
                                            setWorkersError('');
                                          }
                                        }}
                                        disabled={running}
                                        className="h-5 w-5 rounded border-border text-primary focus:ring-primary cursor-pointer shrink-0"
                                      />
                                    </label>

                                    {/* Dynamic Worker Input */}
                                    {overrideWorkers && (
                                      <div className="pt-3 flex gap-3 items-center animate-in slide-in-from-top-1 fade-in duration-200">
                                        <div className="relative w-[140px] shrink-0">
                                          <input
                                            type="number"
                                            min="1"
                                            value={workersOverride ?? ''}
                                            onChange={(e) => handleWorkersOverrideChange(e.target.value)}
                                            placeholder="Enter Number"
                                            disabled={running}
                                            className="flex h-10 w-full rounded-md border border-primary/50 bg-background/50 pl-3 pr-2 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 font-mono text-primary placeholder:font-sans placeholder:text-muted-foreground transition-all focus:border-primary"
                                          />
                                        </div>
                                        <p className="text-xs text-muted-foreground leading-tight flex-1 border-l border-border/50 pl-3">
                                          <span className={`font-medium flex items-center gap-1 transition-colors ${workersOverride === 1 ? 'text-[#ff6b6b]' : 'text-muted-foreground/80'}`}>
                                            Setting workers to 1 disables parallel execution
                                          </span>
                                          {workersError && <span className="workers-error text-[#ff6b6b] block mt-1">{workersError}</span>}
                                        </p>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>

                            </div>
                          </div>
                        </div>
                      )}

                    </div>

                  </div>

                  <div className="mt-auto pt-2 shrink-0 border-t border-border">
                    <button
                      onClick={handleRun}
                      disabled={!selectedSpec || running}
                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 w-full gradient-button text-primary-foreground font-semibold py-2">
                      {running ? 'Running...' : '▶️ Run Test'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            {/* end of RunnerConfigurationcomponent */}

          </div>

          {/* If all 3 are active (Screenshot Layout) */}
          {activeCount === 3 && (
            <div className="flex-1 flex flex-col gap-3 min-h-0 min-w-0 h-full">
              {/* Top Row: History & Report side-by-side */}
              <div className="flex flex-row gap-3 h-[45%] min-h-0 w-full shrink-0">
                <div className="flex-1 flex flex-col min-w-0 min-h-0">

                  {/* Run History Component Start */}
                  <div className="card-section">
                    <div className="w-full flex items-center justify-between pointer-events-none select-none">
                      <h2 className="section-title mb-0">
                        <span className="text-xl">📋</span>
                        Run History
                      </h2>
                    </div>
                    {loadingRuns && <p className="loading">Loading runs...</p>}
                    {runs.length === 0 && !loadingRuns && (
                      <div className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                        <div className="text-4xl mb-3 opacity-50">🕓</div>
                        <p className="text-sm text-muted-foreground font-medium">No Runs Yet</p>
                        <p className="text-xs text-muted-foreground/70 mt-1">Run a test to see history here</p>
                      </div>
                    )}
                    {runs.length > 0 && (
                      <div className="mt-2 flex-1 flex flex-col min-h-0">
                        <div className="flex-1 overflow-y-auto pr-1 pb-2 scrollbar-thin scrollbar-thumb-primary/20 hover:scrollbar-thumb-primary/40 min-h-0">
                          <div className="space-y-1.5">
                            {runs.map((run) => (
                              <button
                                key={run.runId}
                                onClick={() => handleSelectRun(run)}
                                className={`w-full flex items-center justify-between p-2 rounded-lg border text-left transition-all ${selectedRunDetails?.runId === run.runId ? "border-primary/40 bg-secondary shadow-sm" : "border-border hover:bg-muted/50"}`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="run-status" data-status={run.status}>
                                    {run.status === 'completed' && '✅'}
                                    {run.status === 'failed' && '❌'}
                                    {run.status === 'running' && '▶️'}
                                    {run.status === 'pending' && '⏳'}
                                    {run.status === 'cancelled' && '⏹️'}
                                  </span>
                                  <div>
                                    <span className="text-sm font-medium text-foreground">
                                      {run.specPath.split('/').pop()}
                                    </span>
                                    <p className="text-xs text-muted-foreground">{run.specPath}</p>
                                  </div>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  <small>{run.automationTool}</small>
                                  <small>{new Date(run.startTime).toLocaleTimeString()}</small>
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                        {selectedRunDetails && (
                          <div className="border-t border-border pt-2 mt-2 shrink-0">
                            <h3 className="text-sm font-medium text-foreground mb-2 flex items-center gap-1.5">
                              <span className="text-base">📌</span> Run Details
                            </h3>
                            <div className="space-y-1.5 text-xs">
                              {/* Row 1: Run ID full width */}
                              <div className="flex gap-2 items-center">
                                <span className="text-muted-foreground shrink-0">Run ID:</span>
                                <code className="bg-[#ff6b6b]/10 text-[#ff6b6b] px-2 py-0.5 rounded font-mono text-sm truncate flex-1">
                                  {selectedRunDetails.runId}
                                </code>
                              </div>
                              {/* Row 2: Mode + Spec + Tool side by side */}
                              <div className="flex gap-4 items-center flex-wrap">
                                <div className="flex gap-1.5 items-center shrink-0">
                                  <span className="text-muted-foreground">Execution Mode :</span>
                                  <span>{(selectedRunDetails as any).executionMode === 'snapshot' ? '📦 Git Snapshot' : '📁 Local Repository'}</span>
                                </div>
                                <div className="flex gap-1.5 items-center min-w-0">
                                  <span className="text-muted-foreground shrink-0">Spec:</span>
                                  <span className="truncate">{selectedRunDetails.specPath}</span>
                                </div>
                                <div className="flex gap-1.5 items-center shrink-0">
                                  <span className="text-muted-foreground">Tool:</span>
                                  <span>{selectedRunDetails.automationTool}</span>
                                </div>
                              </div>
                              {/* Row 3: Status + Started + Ended + Exit */}
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                <span><strong>Status:</strong> <span className={`status-badge ${selectedRunDetails.status}`}>{selectedRunDetails.status}</span></span>
                                <span><strong>Started:</strong> {new Date(selectedRunDetails.startTime).toLocaleString()}</span>
                                {selectedRunDetails.endTime && <span><strong>Ended:</strong> {new Date(selectedRunDetails.endTime).toLocaleString()}</span>}
                                {selectedRunDetails.exitCode !== undefined && <span><strong>Exit Code:</strong> {selectedRunDetails.exitCode}</span>}
                                {selectedRunDetails.tags && selectedRunDetails.tags.length > 0 && (
                                  <span><strong>Tags:</strong> {selectedRunDetails.tags.join(', ')}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {/* Run History Component End  */}

                </div>
                <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-y-auto overflow-x-hidden">

                  {/* Playwright Report Component Start */}
                  <div className="card-section overflow-hidden">
                    <div className="w-full flex items-center justify-between pointer-events-none select-none">
                      <h2 className="section-title mb-0">
                        <span className="text-xl">📊</span>
                        Playwright Report
                      </h2>
                    </div>
                    {reports.length > 0 && (
                      <section className="mt-2 flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden pr-1 pb-2 scrollbar-thin scrollbar-thumb-primary/20 hover:scrollbar-thumb-primary/40">
                        <h2 className="text-sm font-medium text-foreground mb-3 px-1 flex items-center gap-1.5 opacity-90"><span className="text-lg">📂</span> {Object.keys(organizedReports)[0]} /</h2>
                        <div className="space-y-3 px-1">
                          {/* Direct reports (root level) */}
                          {directReports.length > 0 && (
                            <div className="space-y-1.5 animate-in fade-in duration-300">
                              {directReports.map(({ report }) => (
                                <div key={report.name} className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-card hover:bg-muted/30 transition-all hover:border-primary/30 group min-w-0">
                                  <div className="flex flex-col min-w-0 mr-3">
                                    <span className="text-sm font-medium text-foreground break-all group-hover:text-primary transition-colors flex items-center gap-2">
                                      <span className="text-muted-foreground group-hover:text-primary/70">📄</span>
                                      {report.name}
                                    </span>
                                    <small className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5 ml-6">
                                      <span className="opacity-70">🕒</span> {new Date(report.modifiedAt).toLocaleString()}
                                    </small>
                                  </div>
                                  <button
                                    onClick={() => setSelectedReport(report)}
                                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-primary text-primary-foreground text-[0.7rem] font-semibold px-3 py-1 shadow hover:shadow-md hover:bg-primary/90 transition-all hover:scale-105 active:scale-95"
                                    style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
                                  >
                                    View
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Grouped reports (in subfolders) */}
                          {Object.entries(groupedByFolder).map(([folderName, items]) => (
                            <div key={folderName} className="border border-border/60 rounded-xl overflow-hidden bg-card shadow-sm animate-in slide-in-from-bottom-2 fade-in">
                              <div className="flex items-center p-2.5 bg-secondary/30 hover:bg-secondary/60 transition-colors border-b border-transparent hover:border-border/30 group">
                                <button
                                  className={`w-6 h-6 flex items-center justify-center rounded hover:bg-background/80 text-muted-foreground hover:text-foreground shrink-0 transition-all ${expandedFolders.has(folderName) ? 'rotate-90 text-primary' : ''}`}
                                  onClick={() => toggleFolderExpansion(folderName)}
                                  title={expandedFolders.has(folderName) ? 'Collapse' : 'Expand'}
                                >
                                  ▶
                                </button>
                                <span className={`ml-1.5 text-base transition-transform ${expandedFolders.has(folderName) ? 'scale-110' : ''}`}>📁</span>
                                <span className="ml-2 text-sm font-medium text-foreground truncate flex-1 group-hover:text-primary transition-colors">{folderName}</span>
                                <span className="text-xs font-medium text-muted-foreground bg-background/80 px-2 py-0.5 rounded-full border border-border/50 shrink-0">{items.length} file{items.length !== 1 ? 's' : ''}</span>
                              </div>

                              {expandedFolders.has(folderName) && (
                                <div className="p-2 space-y-1.5 bg-background/30 animate-in fade-in zoom-in-95 duration-200 origin-top">
                                  {items.map(({ report }) => (
                                    <div key={`${folderName}-${report.path}`} className="flex items-center justify-between p-2 pl-3 rounded-lg border border-transparent hover:border-border hover:bg-card transition-all group/item">
                                      <div className="flex flex-col min-w-0 mr-2">
                                        <span className="text-sm text-foreground break-all group-hover/item:text-primary transition-colors flex items-center gap-1.5">
                                          <span className="text-xs text-muted-foreground">↳</span>
                                          <span className="text-muted-foreground group-hover/item:text-primary/70">📄</span>
                                          {report.name}
                                        </span>
                                        <small className="text-xs text-muted-foreground truncate ml-6 opacity-80">{new Date(report.modifiedAt).toLocaleString()}</small>
                                      </div>
                                      <button
                                        onClick={() => setSelectedReport(report)}
                                        className="inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-primary text-primary-foreground text-[0.7rem] font-semibold px-3 py-1 shadow hover:shadow-md hover:bg-primary/90 transition-all hover:scale-105 active:scale-95"
                                        style={{ padding: '0.35rem 0.7rem', fontSize: '0.7rem' }}
                                      >
                                        View
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                    {reports.length === 0 && (
                      <section className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                        <div className="text-4xl mb-3 opacity-50">📭</div>
                        <p className="text-sm text-muted-foreground font-medium">No Reports Available</p>
                        <p className="text-xs text-muted-foreground/70 mt-1">Run tests to generate reports here</p>
                      </section>
                    )}

                    {selectedReport && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-md p-4 sm:p-6 sm:py-10 animate-in fade-in duration-200" onClick={() => setSelectedReport(null)}>
                        <div className="w-full h-full max-w-7xl bg-card flex flex-col rounded-2xl border border-border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-row items-center justify-between p-3.5 px-5 border-b border-border bg-muted/40 shrink-0">
                            <h2 className="text-base font-semibold text-foreground truncate flex items-center gap-2.5">
                              <span className="bg-primary/10 text-primary p-1 rounded-md text-sm">📊</span>
                              {selectedReport.name}
                            </h2>
                            <button className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors text-lg shrink-0" onClick={() => setSelectedReport(null)}>
                              ✕
                            </button>
                          </div>
                          <div className="flex-1 w-full relative bg-white overflow-hidden">
                            <iframe
                              src={`${API_BASE_URL}/report-file/index.html?reportPath=${encodeURIComponent(selectedReport.path)}`}
                              title="Playwright Report"
                              className="absolute inset-0 w-full h-full border-0"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Playwright Report Component End */}

                </div>
              </div>

              {/* Bottom Row: Execution Output full width */}
              <div className="flex-1 flex flex-col min-h-0 w-full">

                {/* Execution Output Component Start */}
                <>
                  {/* Logs Console */}
                  <div className="card-section">
                    <div className="w-full flex items-center justify-between pointer-events-none select-none">
                      <h2 className="section-title mb-0">
                        <span className="text-xl">📟</span>
                        Execution Output
                      </h2>
                    </div>
                    <div className="mt-2 flex-1 flex flex-col min-h-0">
                      <div className="flex flex-col h-full w-full min-h-0">
                        {(!running && logs.length === 0) && (
                          <div className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                            <div className="text-4xl mb-3 opacity-50">📟</div>
                            <p className="text-sm text-muted-foreground font-medium">No Execution Output</p>
                            <p className="text-xs text-muted-foreground/70 mt-1">Start a test run to see execution output here</p>
                          </div>
                        )}
                        {(running || logs.length > 0) && (
                          <>
                            {runId && (
                              <div className="flex items-center gap-2 mb-2 text-sm flex-shrink-0">
                                <span className="text-muted-foreground">Run Id: </span>

                                <code className="bg-[#ff6b6b]/10 text-[#ff6b6b] px-2 py-0.5 rounded font-mono text-sm">
                                  run-id {runId}
                                </code>
                                {exitCode !== null && (
                                  <div className={exitCode === 0 ? "text-success" : "text-[#ff6b6b]"}>
                                    <span className={`status-badge ${exitCode === 0 ? "bg-success/15 text-success" : "bg-[#ff6b6b]/15 text-[#ff6b6b]"}`}>
                                      Exit Code: {exitCode}
                                    </span>
                                  </div>
                                )}
                                {running && (
                                  <button
                                    onClick={handleStop}
                                    className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-xs font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-destructive text-destructive-foreground hover:bg-destructive/90 h-8 px-3 ml-4"
                                  >
                                    ⏹️ Stop Execution
                                  </button>
                                )}
                              </div>
                            )}
                            <div className="terminal-output flex-1 overflow-y-auto min-h-0 relative">
                              <div className="absolute inset-0 p-4">
                                {logs.length === 0 ? (
                                  <p>Waiting for output...</p>
                                ) : (
                                  <>
                                    {logs.map((log, idx) => {
                                      let logColor = "text-white"; // Default color

                                      if (
                                        log.includes("Error") ||
                                        log.includes("FAIL") ||
                                        log.includes("❌")
                                      ) {
                                        logColor = "text-[#ff6b6b]";
                                      } else if (log.includes("PASS") || log.includes("✅")) {
                                        logColor = "text-[#51cf66]";
                                      } else if (log.includes("▶️")) {
                                        logColor = "text-[#4dabf7]";
                                      } else if (log.includes("📡")) {
                                        logColor = "text-[#a78bfa]";
                                      }
                                      return (
                                        <div key={idx} className={`log-line ${logColor}`}>
                                          {log}
                                        </div>
                                      );
                                    })}

                                    <div ref={consoleEndRef} />
                                  </>
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </>
                {/* Execution Output Component End */}

              </div>
            </div>
          )}

          {/* If 1 or 2 are active (2 columns: Config on left, others stacked on right) */}
          {activeCount > 0 && activeCount < 3 && (
            <div className="w-full h-full flex flex-col gap-3 min-h-0 shrink-0 transition-all duration-300 flex-1">
              {isRunHistoryPinned && (
                <div className={`flex flex-col min-h-0 order-first ${isDoubleActive ? 'h-1/2' : 'h-full'}`}>

                  {/* Run History Component Start */}
                  <div className="card-section">
                    <div className="w-full flex items-center justify-between pointer-events-none select-none">
                      <h2 className="section-title mb-0">
                        <span className="text-xl">📋</span>
                        Run History
                      </h2>
                    </div>
                    {loadingRuns && <p className="loading">Loading runs...</p>}
                    {runs.length === 0 && !loadingRuns && (
                      <div className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                        <div className="text-4xl mb-3 opacity-50">🕓</div>
                        <p className="text-sm text-muted-foreground font-medium">No Runs Yet</p>
                        <p className="text-xs text-muted-foreground/70 mt-1">Run a test to see history here</p>
                      </div>
                    )}
                    {runs.length > 0 && (
                      <div className="mt-2 flex-1 flex flex-col min-h-0">
                        <div className="flex-1 overflow-y-auto pr-1 pb-2 scrollbar-thin scrollbar-thumb-primary/20 hover:scrollbar-thumb-primary/40 min-h-0">
                          <div className="space-y-1.5">
                            {runs.map((run) => (
                              <button
                                key={run.runId}
                                onClick={() => handleSelectRun(run)}
                                className={`w-full flex items-center justify-between p-2 rounded-lg border text-left transition-all ${selectedRunDetails?.runId === run.runId ? "border-primary/40 bg-secondary shadow-sm" : "border-border hover:bg-muted/50"}`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="run-status" data-status={run.status}>
                                    {run.status === 'completed' && '✅'}
                                    {run.status === 'failed' && '❌'}
                                    {run.status === 'running' && '▶️'}
                                    {run.status === 'pending' && '⏳'}
                                    {run.status === 'cancelled' && '⏹️'}
                                  </span>
                                  <div>
                                    <span className="text-sm font-medium text-foreground">
                                      {run.specPath.split('/').pop()}
                                    </span>
                                    <p className="text-xs text-muted-foreground">{run.specPath}</p>
                                  </div>
                                </div>
                                <span className="text-xs text-muted-foreground">
                                  <small>{run.automationTool}</small>
                                  <small>{new Date(run.startTime).toLocaleTimeString()}</small>
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                        {selectedRunDetails && (
                          <div className="border-t border-border pt-2 mt-2 shrink-0">
                            <h3 className="text-sm font-medium text-foreground mb-2 flex items-center gap-1.5">
                              <span className="text-base">📌</span> Run Details
                            </h3>
                            <div className="space-y-1.5 text-xs">
                              {/* Row 1: Run ID full width */}
                              <div className="flex gap-2 items-center">
                                <span className="text-muted-foreground shrink-0">Run ID:</span>
                                <code className="bg-[#ff6b6b]/10 text-[#ff6b6b] px-2 py-0.5 rounded font-mono text-sm truncate flex-1">
                                  {selectedRunDetails.runId}
                                </code>
                              </div>
                              {/* Row 2: Mode + Spec + Tool + Exit side by side */}
                              <div className="flex gap-4 items-center flex-wrap">
                                <div className="flex gap-1.5 items-center shrink-0">
                                  <span className="text-muted-foreground">Execution Mode :</span>
                                  <span>{(selectedRunDetails as any).executionMode === 'snapshot' ? '📦 Git Snapshot' : '📁 Local Repository'}</span>
                                </div>
                                <div className="flex gap-1.5 items-center min-w-0">
                                  <span className="text-muted-foreground shrink-0">Spec:</span>
                                  <span className="truncate">{selectedRunDetails.specPath}</span>
                                </div>
                                <div className="flex gap-1.5 items-center shrink-0">
                                  <span className="text-muted-foreground">Tool:</span>
                                  <span>{selectedRunDetails.automationTool}</span>
                                </div>
                              </div>
                              {/* Row 3: Status + Started + Ended + Exit */}
                              <div className="flex flex-wrap gap-x-4 gap-y-1">
                                <span><strong>Status:</strong> <span className={`status-badge ${selectedRunDetails.status}`}>{selectedRunDetails.status}</span></span>
                                <span><strong>Started:</strong> {new Date(selectedRunDetails.startTime).toLocaleString()}</span>
                                {selectedRunDetails.endTime && <span><strong>Ended:</strong> {new Date(selectedRunDetails.endTime).toLocaleString()}</span>}
                                {selectedRunDetails.exitCode !== undefined && <span><strong>Exit Code:</strong> {selectedRunDetails.exitCode}</span>}
                                {selectedRunDetails.tags && selectedRunDetails.tags.length > 0 && (
                                  <span><strong>Tags:</strong> {selectedRunDetails.tags.join(', ')}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {/* Run History Component End  */}

                </div>
              )}
              {isReportPinned && (
                <div className={`flex flex-col min-h-0 ${!isRunHistoryPinned && !isExecOutputPinned ? 'order-first' : ''} ${isDoubleActive ? 'h-1/2' : 'h-full flex-1 overflow-y-auto overflow-x-hidden'}`}>

                  {/* Playwright Report Component Start */}
                  <div className="card-section">
                    <div className="w-full flex items-center justify-between pointer-events-none select-none">
                      <h2 className="section-title mb-0">
                        <span className="text-xl">📊</span>
                        Playwright Report
                      </h2>
                    </div>
                    {reports.length > 0 && (
                      <section className="mt-2 flex-1 flex flex-col min-h-0 overflow-y-auto pr-1 pb-2 scrollbar-thin scrollbar-thumb-primary/20 hover:scrollbar-thumb-primary/40">
                        <h2 className="text-sm font-medium text-foreground mb-3 px-1 flex items-center gap-1.5 opacity-90"><span className="text-lg">📂</span> {Object.keys(organizedReports)[0]} /</h2>
                        <div className="space-y-3 px-1">
                          {/* Direct reports (root level) */}
                          {directReports.length > 0 && (
                            <div className="space-y-1.5 animate-in fade-in duration-300">
                              {directReports.map(({ report }) => (
                                <div key={report.name} className="flex items-center justify-between p-2.5 rounded-lg border border-border/80 bg-card hover:bg-muted/30 transition-all hover:border-primary/30 group">
                                  <div className="flex flex-col min-w-0 mr-3">
                                    <span className="text-sm font-medium text-foreground break-all group-hover:text-primary transition-colors flex items-center gap-2">
                                      <span className="text-muted-foreground group-hover:text-primary/70">📄</span>
                                      {report.name}
                                    </span>
                                    <small className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5 ml-6">
                                      <span className="opacity-70">🕒</span> {new Date(report.modifiedAt).toLocaleString()}
                                    </small>
                                  </div>
                                  <button
                                    onClick={() => setSelectedReport(report)}
                                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-primary text-primary-foreground text-[0.7rem] font-semibold px-3 py-1 shadow hover:shadow-md hover:bg-primary/90 transition-all hover:scale-105 active:scale-95"
                                    style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
                                  >
                                    View Report
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Grouped reports (in subfolders) */}
                          {Object.entries(groupedByFolder).map(([folderName, items]) => (
                            <div key={folderName} className="border border-border/60 rounded-xl overflow-hidden bg-card shadow-sm animate-in slide-in-from-bottom-2 fade-in">
                              <div className="flex items-center p-2.5 bg-secondary/30 hover:bg-secondary/60 transition-colors border-b border-transparent hover:border-border/30 group">
                                <button
                                  className={`w-6 h-6 flex items-center justify-center rounded hover:bg-background/80 text-muted-foreground hover:text-foreground shrink-0 transition-all ${expandedFolders.has(folderName) ? 'rotate-90 text-primary' : ''}`}
                                  onClick={() => toggleFolderExpansion(folderName)}
                                  title={expandedFolders.has(folderName) ? 'Collapse' : 'Expand'}
                                >
                                  ▶
                                </button>
                                <span className={`ml-1.5 text-base transition-transform ${expandedFolders.has(folderName) ? 'scale-110' : ''}`}>📁</span>
                                <span className="ml-2 text-sm font-medium text-foreground truncate flex-1 group-hover:text-primary transition-colors">{folderName}</span>
                                <span className="text-xs font-medium text-muted-foreground bg-background/80 px-2 py-0.5 rounded-full border border-border/50 shrink-0">{items.length} file{items.length !== 1 ? 's' : ''}</span>
                              </div>

                              {expandedFolders.has(folderName) && (
                                <div className="p-2 space-y-1.5 bg-background/30 animate-in fade-in zoom-in-95 duration-200 origin-top">
                                  {items.map(({ report }) => (
                                    <div key={`${folderName}-${report.path}`} className="flex items-center justify-between p-2 pl-3 rounded-lg border border-transparent hover:border-border hover:bg-card transition-all group/item">
                                      <div className="flex flex-col min-w-0 mr-2">
                                        <span className="text-sm text-foreground break-all group-hover/item:text-primary transition-colors flex items-center gap-1.5">
                                          <span className="text-xs text-muted-foreground">↳</span>
                                          <span className="text-muted-foreground group-hover/item:text-primary/70">📄</span>
                                          {report.name}
                                        </span>
                                        <small className="text-xs text-muted-foreground truncate ml-6 opacity-80">{new Date(report.modifiedAt).toLocaleString()}</small>
                                      </div>
                                      <button
                                        onClick={() => setSelectedReport(report)}
                                        className="inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 rounded-full bg-primary text-primary-foreground text-[0.7rem] font-semibold px-3 py-1 shadow hover:shadow-md hover:bg-primary/90 transition-all hover:scale-105 active:scale-95"
                                        style={{ padding: '0.35rem 0.7rem', fontSize: '0.7rem' }}
                                      >
                                        View
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}
                    {reports.length === 0 && (
                      <section className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                        <div className="text-4xl mb-3 opacity-50">📭</div>
                        <p className="text-sm text-muted-foreground font-medium">No Reports Available</p>
                        <p className="text-xs text-muted-foreground/70 mt-1">Run tests to generate reports here</p>
                      </section>
                    )}

                    {selectedReport && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-md p-4 sm:p-6 sm:py-10 animate-in fade-in duration-200" onClick={() => setSelectedReport(null)}>
                        <div className="w-full h-full max-w-7xl bg-card flex flex-col rounded-2xl border border-border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-row items-center justify-between p-3.5 px-5 border-b border-border bg-muted/40 shrink-0">
                            <h2 className="text-base font-semibold text-foreground truncate flex items-center gap-2.5">
                              <span className="bg-primary/10 text-primary p-1 rounded-md text-sm">📊</span>
                              {selectedReport.name}
                            </h2>
                            <button className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors text-lg shrink-0" onClick={() => setSelectedReport(null)}>
                              ✕
                            </button>
                          </div>
                          <div className="flex-1 w-full relative bg-white overflow-hidden">
                            <iframe
                              src={`${API_BASE_URL}/report-file/index.html?reportPath=${encodeURIComponent(selectedReport.path)}`}
                              title="Playwright Report"
                              className="absolute inset-0 w-full h-full border-0"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  {/* Playwright Report Component End */}

                </div>
              )}
              {isExecOutputPinned && (
                <div className={`flex flex-col min-h-0 order-last ${isDoubleActive ? 'h-1/2' : 'h-full'}`}>

                  {/* Execution Output Component Start */}
                  <>
                    {/* Logs Console */}
                    <div className="card-section">
                      <div className="w-full flex items-center justify-between pointer-events-none select-none">
                        <h2 className="section-title mb-0">
                          <span className="text-xl">📟</span>
                          Execution Output
                        </h2>
                      </div>
                      <div className="mt-2 flex-1 flex flex-col min-h-0">
                        <div className="flex flex-col h-full w-full min-h-0">
                          {(!running && logs.length === 0) && (
                            <div className="mt-2 flex-1 flex flex-col items-center justify-center min-h-0 opacity-70 bg-secondary/20 rounded-xl border border-dashed border-border/60">
                              <div className="text-4xl mb-3 opacity-50">📟</div>
                              <p className="text-sm text-muted-foreground font-medium">No Execution Output</p>
                              <p className="text-xs text-muted-foreground/70 mt-1">Start a test run to see execution output here</p>
                            </div>
                          )}
                          {(running || logs.length > 0) && (
                            <>
                              {runId && (
                                <div className="flex items-center gap-2 mb-2 text-sm flex-shrink-0">
                                  <span className="text-muted-foreground">Run Id: </span>

                                  <code className="bg-[#ff6b6b]/10 text-[#ff6b6b] px-2 py-0.5 rounded font-mono text-sm">
                                    run-id {runId}
                                  </code>
                                  {exitCode !== null && (
                                    <div className={exitCode === 0 ? "text-success" : "text-[#ff6b6b]"}>
                                      <span className={`status-badge ${exitCode === 0 ? "bg-success/15 text-success" : "bg-[#ff6b6b]/15 text-[#ff6b6b]"}`}>
                                        Exit Code: {exitCode}
                                      </span>
                                    </div>
                                  )}
                                  {running && (
                                    <button
                                      onClick={handleStop}
                                      className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-xs font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-destructive text-destructive-foreground hover:bg-destructive/90 h-8 px-3 ml-4"
                                    >
                                      ⏹️ Stop Execution
                                    </button>
                                  )}
                                </div>
                              )}
                              <div className="terminal-output flex-1 overflow-y-auto min-h-0 relative">
                                <div className="absolute inset-0 p-4">
                                  {logs.length === 0 ? (
                                    <p>Waiting for output...</p>
                                  ) : (
                                    <>
                                      {logs.map((log, idx) => {
                                        let logColor = "text-white"; // Default color

                                        if (
                                          log.includes("Error") ||
                                          log.includes("FAIL") ||
                                          log.includes("❌")
                                        ) {
                                          logColor = "text-[#ff6b6b]";
                                        } else if (log.includes("PASS") || log.includes("✅")) {
                                          logColor = "text-[#51cf66]";
                                        } else if (log.includes("▶️")) {
                                          logColor = "text-[#4dabf7]";
                                        } else if (log.includes("📡")) {
                                          logColor = "text-[#a78bfa]";
                                        }
                                        return (
                                          <div key={idx} className={`log-line ${logColor}`}>
                                            {log}
                                          </div>
                                        );
                                      })}

                                      <div ref={consoleEndRef} />
                                    </>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                  {/* Execution Output Component End */}

                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default App;

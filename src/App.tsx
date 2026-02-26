import { useState, useEffect, useRef } from 'react';
import './App.css';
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
  // Form inputs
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
    <div className="app">
      <header className="app-header">
        <h1>🚀 Automation Suite Runner</h1>
        <p>Run Playwright, Jest, and Mocha specs from your browser</p>
      </header>

      <main className="app-main">
        <div className="main-content">
          <div className="left-column">
            <section className="config-section">
              <h2>Configuration</h2>

              {/* Execution Mode Selector */}
              <div className="form-group">
                <label>Execution Mode:</label>
                <div className="mode-selector">
                  <button
                    className={`mode-btn ${executionMode === 'local' ? 'active' : ''}`}
                    onClick={() => setExecutionMode('local')}
                    disabled={running}
                  >
                    📁 Local Repository
                  </button>
                  <button
                    className={`mode-btn ${executionMode === 'snapshot' ? 'active' : ''}`}
                    onClick={() => setExecutionMode('snapshot')}
                    disabled={running}
                  >
                    📦 Git Snapshot
                  </button>
                </div>
              </div>

              {/* Local Mode Inputs */}
              {executionMode === 'local' && (
                <>
                  <div className="form-group">
                    <label htmlFor="repoFolder">Repository Folder:</label>
                    <input
                      id="repoFolder"
                      type="text"
                      value={repoFolder}
                      onChange={(e) => setRepoFolder(e.target.value)}
                      placeholder="e.g., E:\\AutomationSuitRunner"
                      disabled={running}
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="pattern">Spec Pattern (optional):</label>
                    <input
                      id="pattern"
                      type="text"
                      value={pattern}
                      onChange={(e) => setPattern(e.target.value)}
                      placeholder="e.g., **/*.spec.ts"
                      disabled={running}
                    />
                  </div>

                  <button
                    onClick={handleFetchSpecs}
                    disabled={!repoFolder || loading || running}
                    className="btn btn-primary"
                  >
                    {loading ? 'Fetching...' : 'Fetch Specs'}
                  </button>
                </>
              )}

              {/* Snapshot Mode Inputs */}
              {executionMode === 'snapshot' && (
                <>
                  <div className="snapshot-info-banner">
                    <p>📦 <strong>Git Snapshot Mode</strong></p>
                    <p>Fetch a read-only snapshot of a Git repository and execute tests without cloning</p>
                  </div>

                  <div className="form-group">
                    <label htmlFor="gitRepositoryUrl">Git Repository URL:</label>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <input
                        id="gitRepositoryUrl"
                        type="text"
                        value={gitRepositoryUrl}
                        onChange={(e) => {
                          setGitRepositoryUrl(e.target.value);
                          setGitBranches([]);
                          setBranchError('');
                        }}
                        placeholder="e.g., https://github.com/user/repo.git"
                        disabled={running}
                        style={{ flex: 1 }}
                      />
                      <button
                        onClick={handleFetchBranches}
                        disabled={!gitRepositoryUrl || running || loadingBranches}
                        className="btn btn-primary"
                        style={{ padding: '0.75rem 1rem', minWidth: '120px' }}
                      >
                        {loadingBranches ? (
                          <>
                            <span className="spinner"></span> Loading...
                          </>
                        ) : (
                          '🔄 Get Branches'
                        )}
                      </button>
                    </div>
                    <small className="input-hint">Supports HTTPS URLs (SSH not supported in snapshot mode)</small>
                    {branchError && <small style={{ color: '#f56565', marginTop: '0.25rem', display: 'block' }}>❌ {branchError}</small>}
                  </div>

                  <div className="form-group">
                    <label htmlFor="gitBranch">Branch:</label>
                    {gitBranches.length > 0 ? (
                      <select
                        id="gitBranch"
                        value={gitBranch}
                        onChange={(e) => setGitBranch(e.target.value)}
                        disabled={running}
                      >
                        <option value="">-- Select a branch --</option>
                        {gitBranches.map((branch) => (
                          <option key={branch} value={branch}>
                            {branch}
                          </option>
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
                      />
                    )}
                    <small className="input-hint">
                      {gitBranches.length > 0 
                        ? `${gitBranches.length} branches available` 
                        : 'Click "Get Branches" to fetch available branches'}
                    </small>
                  </div>

                  <div className="form-group">
                    <label htmlFor="gitPattern">Spec Pattern (optional):</label>
                    <input
                      id="gitPattern"
                      type="text"
                      value={gitPattern}
                      onChange={(e) => setGitPattern(e.target.value)}
                      placeholder="e.g., **/*.spec.ts"
                      disabled={running}
                    />
                  </div>

                  {/* Start Snapshot Execution Button */}
                  <button
                    onClick={handleRun}
                    disabled={!gitRepositoryUrl || running || loading}
                    className="btn btn-success btn-large"
                  >
                    {running ? (
                      <>
                        <span className="spinner"></span> Executing...
                      </>
                    ) : (
                      '▶️ Start Snapshot Execution'
                    )}
                  </button>

                  {/* Snapshot Execution Info */}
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
                </>
              )}

              {/* Common Configuration (for Local Mode) */}
              {executionMode === 'local' && (
                <>
                  <div className="form-group">
                    <label htmlFor="browser">Browser:</label>
                    <select
                      id="browser"
                      value={browser}
                      onChange={(e) => setBrowser(e.target.value)}
                      disabled={running}
                    >
                      {browsers.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="headed" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'space-between' }}>
                      Headed Mode (show browser window)
                      <input
                        type="checkbox"
                        id="headed"
                        checked={headed}
                        onChange={(e) => setHeaded(e.target.checked)}
                        disabled={running}
                      />
                    </label>
                  </div>

                  {/* Fully Parallel Execution Status */}
                  <div className="form-group">
                    <div className="form-group-inline">
                      <label>Fully Parallel Execution:</label>
                      {renderFullyParallelStatus()}
                    </div>
                  </div>

                  {/* Workers Configuration */}
                  <div className="form-group">
                    <div className="form-group-inline">
                      <label>Workers:</label>
                      {renderWorkersStatus()}
                    </div>
                  </div>

                  {/* Workers Override Controls */}
                  {tool === 'playwright' && (
                    <div className="form-group workers-override-section">
                      <label htmlFor="override-workers" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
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
                        />
                        Do you want to override the workers?
                      </label>

                      {overrideWorkers && (
                        <div className="workers-input-group">
                          <input
                            type="number"
                            min="1"
                            value={workersOverride ?? ''}
                            onChange={(e) => handleWorkersOverrideChange(e.target.value)}
                            placeholder="Enter number of workers (minimum 1)"
                            disabled={running}
                            className={`workers-input ${workersError ? 'error' : ''}`}
                          />
                          <span className="workers-helper-text">
                            Setting workers to 1 disables parallel execution
                          </span>
                          {workersError && <span className="workers-error">{workersError}</span>}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Error Display */}
            {error && (
              <div className="error-banner">
                <span>❌ {error}</span>
              </div>
            )}

            {/* Specs Selection (Local Mode Only) */}
            {executionMode === 'local' && specs.length > 0 && (
              <section className="specs-section">
                <h2>Select Spec File ({specs.length} found)</h2>
                <div className="form-group">
                  <select
                    value={selectedSpec}
                    onChange={(e) => handleSelectSpec(e.target.value)}
                    disabled={running}
                    className="spec-select"
                  >
                    <option value="">-- Select a spec file --</option>
                    <option value="ALL">All specs (run full suite)</option>
                    {specs.map((spec) => (
                      <option key={spec.absolutePath} value={spec.relativePath}>
                        {spec.filename}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tags Filter */}
                {tags.length > 0 && (
                  <div className="tags-section">
                    <label>Filter by Tags:</label>
                    <div className="tags-grid">
                      {tags.map((tag) => (
                        <button
                          key={tag.name}
                          className={`tag-button ${selectedTags.has(tag.name) ? 'selected' : ''}`}
                          onClick={() => toggleTag(tag.name)}
                          disabled={running}
                        >
                          @{tag.name} ({tag.count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  onClick={handleRun}
                  disabled={!selectedSpec || running}
                  className="btn btn-success"
                >
                  {running ? 'Running...' : '▶️ Run Test'}
                </button>
              </section>
            )}

            {/* Logs Console */}
            {(running || logs.length > 0) && (
              <section className="logs-section">
                <h2>📋 Execution Output</h2>
                {runId && (
                  <div className="run-info">
                    <div>
                      Run ID: <code>{runId}</code>
                    </div>
                    {exitCode !== null && (
                      <span className={exitCode === 0 ? 'success' : 'failure'}>
                        Exit Code: {exitCode}
                      </span>
                    )}
                    {running && (
                      <button
                        onClick={handleStop}
                        className="btn btn-danger"
                        style={{ marginLeft: '1rem' }}
                      >
                        ⏹️ Stop Execution
                      </button>
                    )}
                  </div>
                )}
                <div className="console">
                  {logs.length === 0 ? (
                    <p className="console-placeholder">Waiting for output...</p>
                  ) : (
                    <>
                      {logs.map((log, idx) => (
                        <div key={idx} className="log-line">
                          {log}
                        </div>
                      ))}
                      <div ref={consoleEndRef} />
                    </>
                  )}
                </div>
              </section>
            )}
          </div>

          {/* Middle column - Run history */}
          <div className="middle-column">
            <section className="runs-history">
              <h2>📋 Run History</h2>
              {loadingRuns && <p className="loading">Loading runs...</p>}
              {runs.length === 0 && !loadingRuns && <p className="empty-message">No runs yet</p>}
              <div className="runs-list">
                {runs.map((run) => (
                  <div
                    key={run.runId}
                    className={`run-item ${selectedRunDetails?.runId === run.runId ? 'selected' : ''}`}
                    onClick={() => handleSelectRun(run)}
                  >
                    <div className="run-item-header">
                      <span className="run-status" data-status={run.status}>
                        {run.status === 'completed' && '✅'}
                        {run.status === 'failed' && '❌'}
                        {run.status === 'running' && '▶️'}
                        {run.status === 'pending' && '⏳'}
                        {run.status === 'cancelled' && '⏹️'}
                      </span>
                      <span className="run-spec">{run.specPath.split('/').pop()}</span>
                    </div>
                    <div className="run-item-details">
                      <small>{run.automationTool}</small>
                      <small>{new Date(run.startTime).toLocaleTimeString()}</small>
                    </div>
                  </div>
                ))}
              </div>

              {selectedRunDetails && (
                <div className="run-details">
                  <h3>Run Details</h3>
                  <div className="details-content">
                    <p><strong>Run ID:</strong> <code>{selectedRunDetails.runId}</code></p>
                    <p><strong>Execution Mode:</strong> 
                      <span style={{ marginLeft: '0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                        {(selectedRunDetails as any).executionMode === 'snapshot' ? (
                          <>
                            <span>📦</span> Git Snapshot
                          </>
                        ) : (
                          <>
                            <span>📁</span> Local Repository
                          </>
                        )}
                      </span>
                    </p>
                    <p><strong>Spec:</strong> {selectedRunDetails.specPath}</p>
                    <p><strong>Tool:</strong> {selectedRunDetails.automationTool}</p>
                    <p><strong>Status:</strong> <span className={`status-badge ${selectedRunDetails.status}`}>{selectedRunDetails.status}</span></p>
                    <p><strong>Started:</strong> {new Date(selectedRunDetails.startTime).toLocaleString()}</p>
                    {selectedRunDetails.endTime && <p><strong>Ended:</strong> {new Date(selectedRunDetails.endTime).toLocaleString()}</p>}
                    {selectedRunDetails.exitCode !== undefined && <p><strong>Exit Code:</strong> {selectedRunDetails.exitCode}</p>}
                    {selectedRunDetails.tags && selectedRunDetails.tags.length > 0 && (
                      <p><strong>Tags:</strong> {selectedRunDetails.tags.join(', ')}</p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right column - Reports */}
          <div className="right-column">
            {reports.length > 0 && (
              <section className="reports-section">
                <h2>📊 {Object.keys(organizedReports)[0]}</h2>
                <div className="reports-list">
                  {/* Direct reports (root level) */}
                  {directReports.length > 0 && (
                    <>
                      {directReports.map(({ report }) => (
                        <div key={report.name} className="report-item-direct">
                          <div className="report-info">
                            <span className="report-name">{report.name}</span>
                            <small>{new Date(report.modifiedAt).toLocaleString()}</small>
                          </div>
                          <button
                            onClick={() => setSelectedReport(report)}
                            className="btn btn-primary"
                            style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
                          >
                            View
                          </button>
                        </div>
                      ))}
                    </>
                  )}

                  {/* Grouped reports (in subfolders) */}
                  {Object.entries(groupedByFolder).map(([folderName, items]) => (
                    <div key={folderName} className="report-folder-group">
                      <div className="report-folder-header">
                        <button
                          className="folder-toggle"
                          onClick={() => toggleFolderExpansion(folderName)}
                          title={expandedFolders.has(folderName) ? 'Collapse' : 'Expand'}
                        >
                          {expandedFolders.has(folderName) ? '▼' : '▶'}
                        </button>
                        <span className="folder-icon">📁</span>
                        <span className="folder-name">{folderName}</span>
                        <span className="folder-count">({items.length})</span>
                      </div>

                      {expandedFolders.has(folderName) && (
                        <div className="folder-contents">
                          {items.map(({ report }) => (
                            <div key={`${folderName}-${report.path}`} className="report-item">
                              <div className="report-info">
                                <span className="report-name">{report.name}</span>
                                <small>{new Date(report.modifiedAt).toLocaleString()}</small>
                              </div>
                              <button
                                onClick={() => setSelectedReport(report)}
                                className="btn btn-primary"
                                style={{ padding: '0.4rem 0.8rem', fontSize: '0.75rem' }}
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
              <section className="reports-section-empty">
                <p className="empty-message">No reports available</p>
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Report Modal */}
      {selectedReport && (
        <div className="modal-overlay" onClick={() => setSelectedReport(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selectedReport.name}</h2>
              <button className="modal-close" onClick={() => setSelectedReport(null)}>
                ✕
              </button>
            </div>
            <iframe
              src={`${API_BASE_URL}/report-file/index.html?reportPath=${encodeURIComponent(selectedReport.path)}`}
              title="Playwright Report"
              className="report-iframe"
            />
          </div>
        </div>
      )}

      <footer className="app-footer">
        <p>Backend running at: {API_BASE_URL}</p>
      </footer>
    </div>
  );
}

export default App;

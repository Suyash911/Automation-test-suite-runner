import { useState, useEffect, useRef } from 'react';
import './App.css';
import type { AutomationTool, SpecFile, SpecsResponse, RunResponse, RunEvent, Tag, TagsResponse, RunSummary, RunsResponse, Report, ReportsResponse } from './types';

const API_BASE_URL = 'http://localhost:3000/api';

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
      const url = new URL(`${API_BASE_URL}/specs`);
      url.searchParams.append('repoFolder', repoFolder);
      if (pattern) {
        url.searchParams.append('pattern', pattern);
      }

      const response = await fetch(url.toString());
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch specs');
      }

      const data: SpecsResponse = await response.json();
      setSpecs(data.specs);
      if (data.specs.length === 0) {
        setError('No spec files found');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error fetching specs');
    } finally {
      setLoading(false);
    }
  };

  // Start a test run
  const handleRun = async () => {
    if (!selectedSpec) {
      setError('Please select a spec file');
      return;
    }

    setError('');
    setRunning(true);
    setLogs([]);
    setExitCode(null);

    try {
      const response = await fetch(`${API_BASE_URL}/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          specPath: selectedSpec,
          automationTool: tool,
          repoFolder,
          workingDirectory: repoFolder,
          tags: Array.from(selectedTags),
          browser,
          headed, // <-- Pass headed option
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to start run');
      }

      const data: RunResponse = await response.json();
      setRunId(data.runId);

      // Connect to SSE stream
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
        } else if (runEvent.type === 'connected') {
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

  return (
    <div className="app">
      <header className="app-header">
        <h1> Automation Suite Runner</h1>
        <p>Run Playwright, Jest, and Mocha specs from your browser</p>
      </header>

      <main className="app-main">
        <div className="main-content">
          <div className="left-column">
            <section className="config-section">
              <h2>Configuration</h2>

              <div className="form-group">
                <label htmlFor="tool">Automation Tool:</label>
                <select
                  id="tool"
                  value={tool}
                  onChange={(e) => setTool(e.target.value as AutomationTool)}
                  disabled={running}
                >
                  <option value="playwright">Playwright</option>
                  <option value="jest">Jest</option>
                  <option value="mocha">Mocha</option>
                </select>
              </div>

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
            </section>

            {/* Error Display */}
            {error && (
              <div className="error-banner">
                <span> {error}</span>
              </div>
            )}

            {/* Specs Selection */}
            {specs.length > 0 && (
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
                  {running ? 'Running...' : ' Run Test'}
                </button>
              </section>
            )}

            {/* Logs Console */}
            {(running || logs.length > 0) && (
              <section className="logs-section">
                <h2>Test Output</h2>
                {runId && (
                  <div className="run-info">
                    Run ID: <code>{runId}</code>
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
                        Stop Test
                      </button>
                    )}
                  </div>
                )}
                <div className="console">
                  {logs.length === 0 ? (
                    <p className="console-placeholder">Waiting for logs...</p>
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

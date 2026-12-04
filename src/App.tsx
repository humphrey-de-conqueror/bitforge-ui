import { useCallback, useEffect, useMemo, useState } from 'react';
import { Cpu, HardDrive, Play, RefreshCw, Server, Terminal } from 'lucide-react';
import {
  BitForgeClient,
  loadEngineUrl,
  saveEngineUrl,
  type ArtifactManifest,
  type BoardSpec,
  type BuildJob,
  type EnvironmentReport,
  type HostProfile,
  type ProjectProfile,
  type SecretMetadata,
  type SessionInfo,
  type StackPlugin,
} from './api/client';
import { EnvironmentView } from './views/EnvironmentView';
import { ProjectView } from './views/ProjectView';
import { BuildView } from './views/BuildView';
import { TargetView } from './views/TargetView';

type TabId = 'environment' | 'project' | 'build' | 'target';

const DEFAULT_PROJECT: ProjectProfile = {
  id: 'proj-default',
  name: 'default-embedded-image',
  board_id: 'rpi4b',
  stack_plugin_id: 'linux',
  stack_version: '6.6',
  source: { uri: '', ref: 'v6.6' },
  kconfig_overrides: [
    { symbol: 'CONFIG_PREEMPT_RT', value: 'y', default_val: 'n' },
  ],
  out_of_tree_modules: [],
  dts_overlay_content: '',
  bootloader: 'u-boot',
  kernel_cmdline: 'console=ttyAMA0,115200 root=/dev/mmcblk0p2 rw rootwait',
  secure_boot_enabled: false,
};

export default function App() {
  const [engineUrl, setEngineUrl] = useState(loadEngineUrl);
  const [urlDraft, setUrlDraft] = useState(engineUrl);
  const client = useMemo(() => new BitForgeClient(engineUrl), [engineUrl]);

  const [connected, setConnected] = useState(false);
  const [tab, setTab] = useState<TabId>('environment');

  // Environment & Secrets
  const [hosts, setHosts] = useState<HostProfile[]>([]);
  const [selectedHostId, setSelectedHostId] = useState('localhost');
  const [report, setReport] = useState<EnvironmentReport | null>(null);
  const [probing, setProbing] = useState(false);
  const [secrets, setSecrets] = useState<SecretMetadata[]>([]);

  // Catalog & Project
  const [boards, setBoards] = useState<BoardSpec[]>([]);
  const [plugins, setPlugins] = useState<StackPlugin[]>([]);
  const [project, setProject] = useState<ProjectProfile>(DEFAULT_PROJECT);
  const [savingProject, setSavingProject] = useState(false);

  // Build
  const [activeJob, setActiveJob] = useState<BuildJob | null>(null);
  const [buildLogs, setBuildLogs] = useState<string[]>([]);
  const [triggeringBuild, setTriggeringBuild] = useState(false);

  // Target, Artifacts & Flashing
  const [artifacts, setArtifacts] = useState<ArtifactManifest[]>([]);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [consoleLines, setConsoleLines] = useState<string[]>([]);
  const [flashStatus, setFlashStatus] = useState('');

  const checkAndLoad = useCallback(async () => {
    const ok = await client.ping();
    setConnected(ok);
    if (!ok) return;

    setProbing(true);
    try {
      const [hList, rep, bList, pList, aList, sList] = await Promise.all([
        client.listHosts(),
        client.probeEnvironment(selectedHostId),
        client.listBoards(),
        client.listPlugins(),
        client.listArtifacts(),
        client.listSecrets(),
      ]);
      setHosts(hList || []);
      setReport(rep);
      setBoards(bList || []);
      setPlugins(pList || []);
      setArtifacts(aList || []);
      setSecrets(sList || []);
    } finally {
      setProbing(false);
    }
  }, [client, selectedHostId]);

  useEffect(() => {
    void checkAndLoad();
  }, [checkAndLoad]);

  // Global SSE stream subscription
  useEffect(() => {
    if (!connected) return;
    return client.subscribeEvents((evt) => {
      if (evt.topic === 'BuildLogChunk' && typeof evt.payload === 'string') {
        setBuildLogs((prev) => [...prev, evt.payload as string]);
      } else if (evt.topic === 'BuildCompleted' || evt.topic === 'BuildFailed') {
        setActiveJob(evt.payload as BuildJob);
        void client.listArtifacts().then((list) => setArtifacts(list || []));
      } else if (evt.topic === 'SessionOutputChunk' && typeof evt.payload === 'string') {
        setConsoleLines((prev) => [...prev, evt.payload as string]);
      } else if (evt.topic === 'SessionClosed') {
        setSession(null);
      } else if (evt.topic === 'FlashProgress' || evt.topic === 'FlashCompleted') {
        const j = evt.payload as { status: string; progress_pct: number; message: string };
        setFlashStatus(`[${j.status.toUpperCase()} ${j.progress_pct}%] ${j.message}`);
      }
    });
  }, [client, connected]);

  const handleSaveProject = async () => {
    setSavingProject(true);
    try {
      const saved = await client.saveProject(project);
      setProject(saved);
    } finally {
      setSavingProject(false);
    }
  };

  const handleStartBuild = async () => {
    setTriggeringBuild(true);
    setBuildLogs([]);
    try {
      const saved = await client.saveProject(project);
      setProject(saved);
      const job = await client.startBuild(saved.id, selectedHostId);
      setActiveJob(job);
    } finally {
      setTriggeringBuild(false);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <Terminal size={18} />
          <strong>BitForge</strong>
          <span className={`badge ${connected ? 'ok' : 'danger'}`}>
            {connected ? 'Engine Connected' : 'Engine Offline'}
          </span>
        </div>

        <form
          className="row gap-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const next = saveEngineUrl(urlDraft);
            setUrlDraft(next);
            setEngineUrl(next);
          }}
        >
          <input
            className="input mono small"
            style={{ width: 240 }}
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            aria-label="BitForge Engine URL"
          />
          <button type="submit" className="btn sm">
            Connect
          </button>
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => void checkAndLoad()}
            title="Ping engine"
          >
            <RefreshCw size={13} />
          </button>
        </form>
      </header>

      <nav className="tabs">
        <button
          type="button"
          className={`tab ${tab === 'environment' ? 'active' : ''}`}
          onClick={() => setTab('environment')}
        >
          <Server size={14} /> 1. Environment & Secrets
        </button>
        <button
          type="button"
          className={`tab ${tab === 'project' ? 'active' : ''}`}
          onClick={() => setTab('project')}
        >
          <Cpu size={14} /> 2. Project & Config
        </button>
        <button
          type="button"
          className={`tab ${tab === 'build' ? 'active' : ''}`}
          onClick={() => setTab('build')}
        >
          <Play size={14} /> 3. Build Pipeline
        </button>
        <button
          type="button"
          className={`tab ${tab === 'target' ? 'active' : ''}`}
          onClick={() => setTab('target')}
        >
          <HardDrive size={14} /> 4. Target, Flash & Console ({artifacts.length})
        </button>
      </nav>

      <main className="main">
        {tab === 'environment' ? (
          <EnvironmentView
            client={client}
            connected={connected}
            hosts={hosts}
            selectedHostId={selectedHostId}
            onSelectHost={setSelectedHostId}
            report={report}
            probing={probing}
            onRefresh={() => void checkAndLoad()}
            secrets={secrets}
            onRefreshSecrets={() =>
              void client.listSecrets().then((s) => setSecrets(s || []))
            }
          />
        ) : null}

        {tab === 'project' ? (
          <ProjectView
            boards={boards}
            plugins={plugins}
            project={project}
            onChange={setProject}
            onSave={handleSaveProject}
            saving={savingProject}
            connected={connected}
          />
        ) : null}

        {tab === 'build' ? (
          <BuildView
            project={project}
            hostId={selectedHostId}
            activeJob={activeJob}
            logs={buildLogs}
            triggering={triggeringBuild}
            connected={connected}
            onStartBuild={() => void handleStartBuild()}
            onClearLogs={() => setBuildLogs([])}
          />
        ) : null}

        {tab === 'target' ? (
          <TargetView
            client={client}
            connected={connected}
            boardId={project.board_id}
            artifacts={artifacts}
            onRefreshArtifacts={() =>
              void client.listArtifacts().then((a) => setArtifacts(a || []))
            }
            session={session}
            consoleLines={consoleLines}
            onClearConsole={() => setConsoleLines([])}
            onSessionStarted={setSession}
            onSessionStopped={() => setSession(null)}
            flashStatus={flashStatus}
            onFlashStatus={setFlashStatus}
          />
        ) : null}
      </main>
    </div>
  );
}
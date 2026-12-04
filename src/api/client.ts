export interface ToolProbe {
  id: string;
  name: string;
  category: string;
  available: boolean;
  version: string;
  location: string;
}

export interface EnvironmentReport {
  host_id: string;
  host_kind: 'localhost' | 'cloud_ssh';
  reachable: boolean;
  container_ready: boolean;
  probes: ToolProbe[];
  probed_at: string;
}

export interface HostProfile {
  id: string;
  name: string;
  kind: 'localhost' | 'cloud_ssh';
  address: string;
  ssh_port?: number;
  ssh_user?: string;
  ssh_key_ref?: string;
  container_image?: string;
}

export interface SecretMetadata {
  ref: string;
  kind: 'ssh_private_key' | 'signing_key' | 'api_token';
  label: string;
  created_at: string;
}

export interface BoardSpec {
  id: string;
  name: string;
  arch: string;
  target_triple: string;
  cpu: string;
  flash: string;
  ram: string;
  default_bootloader: string;
  default_flasher: string;
  qemu_command: string;
}

export interface StackPlugin {
  id: string;
  name: string;
  family: string;
  tagline: string;
  versions: string[];
  default_version: string;
  config_format: string;
}

export interface KconfigOverride {
  symbol: string;
  value: string;
  default_val: string;
}

export interface ProjectProfile {
  id: string;
  name: string;
  board_id: string;
  stack_plugin_id: string;
  stack_version: string;
  source: {
    uri: string;
    ref: string;
  };
  kconfig_overrides: KconfigOverride[];
  out_of_tree_modules?: string[];
  dts_overlay_content?: string;
  bootloader?: string;
  kernel_cmdline?: string;
  secure_boot_enabled?: boolean;
  signing_key_ref?: string;
  enabled_addon_ids?: string[];
}

export interface BuildJob {
  id: string;
  project_id: string;
  board_id: string;
  host_id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed' | 'canceled';
  current_stage: string;
  summary_msg?: string;
  error_msg?: string;
  created_at: string;
  finished_at?: string;
}

export interface ArtifactManifest {
  id: string;
  build_id: string;
  board_id: string;
  board_name: string;
  arch: string;
  kernel_label: string;
  bootloader: string;
  file_name: string;
  size_bytes: number;
  sha256: string;
  signed: boolean;
  sbom_format: string;
  created_at: string;
}

export interface SessionConnection {
  kind: 'qemu' | 'serial' | 'gdb';
  board_id: string;
  artifact_id?: string;
  serial_port?: string;
  baud_rate?: number;
  gdb_port?: number;
}

export interface SessionInfo {
  id: string;
  connection: SessionConnection;
  active: boolean;
  started_at: string;
}

export interface EngineEvent {
  id: string;
  topic:
    | 'BuildLogChunk'
    | 'BuildCompleted'
    | 'BuildFailed'
    | 'SessionOutputChunk'
    | 'SessionClosed'
    | 'FlashProgress'
    | 'FlashCompleted';
  aggregate_id: string;
  occurred_at: string;
  payload: unknown;
}

const URL_KEY = 'bitforge.engine.url';
export const DEFAULT_ENGINE_URL = 'http://localhost:8080';

export function loadEngineUrl(): string {
  return localStorage.getItem(URL_KEY) || DEFAULT_ENGINE_URL;
}

export function saveEngineUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '') || DEFAULT_ENGINE_URL;
  localStorage.setItem(URL_KEY, clean);
  return clean;
}

export class BitForgeClient {
  readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async json<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      mode: 'cors',
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
    });
    if (!res.ok) {
      const msg = await res.text();
      throw new Error(msg.trim() || `HTTP ${res.status}`);
    }
    return res.json() as Promise<T>;
  }

  async ping(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/healthz`, {
        mode: 'cors',
        signal: AbortSignal.timeout(2500),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // Environment & Secrets
  listHosts() {
    return this.json<HostProfile[]>('/api/v1/hosts');
  }
  registerHost(cmd: Omit<HostProfile, 'id'>) {
    return this.json<HostProfile>('/api/v1/hosts', {
      method: 'POST',
      body: JSON.stringify(cmd),
    });
  }
  probeEnvironment(hostId = 'localhost') {
    return this.json<EnvironmentReport>(
      `/api/v1/environment/probe?host_id=${encodeURIComponent(hostId)}`
    );
  }
  listSecrets() {
    return this.json<SecretMetadata[]>('/api/v1/secrets');
  }
  storeSecret(cmd: {
    ref: string;
    kind: SecretMetadata['kind'];
    label: string;
    value: string;
  }) {
    return this.json<SecretMetadata>('/api/v1/secrets', {
      method: 'POST',
      body: JSON.stringify(cmd),
    });
  }
  deleteSecret(ref: string) {
    return this.json<{ deleted: boolean }>(
      `/api/v1/secrets?ref=${encodeURIComponent(ref)}`,
      { method: 'DELETE' }
    );
  }

  // Catalog & Projects
  listBoards() {
    return this.json<BoardSpec[]>('/api/v1/boards');
  }
  listPlugins() {
    return this.json<StackPlugin[]>('/api/v1/plugins');
  }
  listProjects() {
    return this.json<ProjectProfile[]>('/api/v1/projects');
  }
  saveProject(profile: ProjectProfile) {
    return this.json<ProjectProfile>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(profile),
    });
  }

  // Builds
  startBuild(projectId: string, hostId = 'localhost') {
    return this.json<BuildJob>('/api/v1/builds', {
      method: 'POST',
      body: JSON.stringify({ project_id: projectId, host_id: hostId }),
    });
  }
  getBuild(buildId: string) {
    return this.json<BuildJob>(`/api/v1/builds/${encodeURIComponent(buildId)}`);
  }

  // Artifacts, Sessions & Flashing
  listArtifacts() {
    return this.json<ArtifactManifest[]>('/api/v1/artifacts');
  }
  artifactDownloadUrl(artifactId: string): string {
    return `${this.baseUrl}/api/v1/artifacts/${encodeURIComponent(artifactId)}/download`;
  }
  listSerialPorts() {
    return this.json<string[]>('/api/v1/sessions/serial-ports');
  }
  startSession(conn: SessionConnection) {
    return this.json<SessionInfo>('/api/v1/sessions', {
      method: 'POST',
      body: JSON.stringify(conn),
    });
  }
  sendSessionInput(sessionId: string, data: string) {
    return this.json<{ ok: boolean }>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}/input`,
      {
        method: 'POST',
        body: JSON.stringify({ data }),
      }
    );
  }
  stopSession(sessionId: string) {
    return this.json<{ stopped: boolean }>(
      `/api/v1/sessions/${encodeURIComponent(sessionId)}`,
      { method: 'DELETE' }
    );
  }
  startFlash(cmd: {
    artifact_id: string;
    board_id: string;
    transport: string;
    target_uri: string;
    offset_hex?: string;
    verify: boolean;
  }) {
    return this.json<{ id: string; status: string; message: string }>(
      '/api/v1/flashing',
      {
        method: 'POST',
        body: JSON.stringify(cmd),
      }
    );
  }

  subscribeEvents(onEvent: (evt: EngineEvent) => void): () => void {
    const es = new EventSource(`${this.baseUrl}/api/v1/events/stream`);
    es.onmessage = (msg) => {
      try {
        onEvent(JSON.parse(msg.data) as EngineEvent);
      } catch {
        // Ignore malformed SSE frames
      }
    };
    return () => es.close();
  }
}
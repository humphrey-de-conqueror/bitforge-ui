import { useState, type FormEvent } from 'react';
import { KeyRound, Plus, RefreshCw, Server, Trash2 } from 'lucide-react';
import type {
  BitForgeClient,
  EnvironmentReport,
  HostProfile,
  SecretMetadata,
} from '../api/client';

interface Props {
  client: BitForgeClient;
  connected: boolean;
  hosts: HostProfile[];
  selectedHostId: string;
  onSelectHost: (id: string) => void;
  report: EnvironmentReport | null;
  probing: boolean;
  onRefresh: () => void;
  secrets: SecretMetadata[];
  onRefreshSecrets: () => void;
}

export function EnvironmentView({
  client,
  connected,
  hosts,
  selectedHostId,
  onSelectHost,
  report,
  probing,
  onRefresh,
  secrets,
  onRefreshSecrets,
}: Props) {
  const [error, setError] = useState('');

  // Cloud SSH host registration state
  const [hostName, setHostName] = useState('');
  const [hostAddr, setHostAddr] = useState('');
  const [sshUser, setSshUser] = useState('ubuntu');
  const [sshKeyRef, setSshKeyRef] = useState('');
  const [containerImage, setContainerImage] = useState('');

  // Secret vault state
  const [secRef, setSecRef] = useState('secret://ssh/build-host');
  const [secKind, setSecKind] = useState<SecretMetadata['kind']>('ssh_private_key');
  const [secLabel, setSecLabel] = useState('');
  const [secValue, setSecValue] = useState('');

  const handleAddHost = async (e: FormEvent) => {
    e.preventDefault();
    if (!hostName.trim() || !hostAddr.trim()) return;
    setError('');
    try {
      const created = await client.registerHost({
        name: hostName.trim(),
        kind: 'cloud_ssh',
        address: hostAddr.trim(),
        ssh_port: 22,
        ssh_user: sshUser.trim() || 'root',
        ssh_key_ref: sshKeyRef.trim() || undefined,
        container_image: containerImage.trim() || undefined,
      });
      setHostName('');
      setHostAddr('');
      onRefresh();
      onSelectHost(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleStoreSecret = async (e: FormEvent) => {
    e.preventDefault();
    if (!secRef.trim() || !secValue) return;
    setError('');
    try {
      await client.storeSecret({
        ref: secRef.trim(),
        kind: secKind,
        label: secLabel.trim() || secRef.trim(),
        value: secValue,
      });
      setSecValue('');
      setSecLabel('');
      onRefreshSecrets();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteSecret = async (ref: string) => {
    setError('');
    try {
      await client.deleteSecret(ref);
      onRefreshSecrets();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="stack-lg">
      {error ? <div className="alert danger">{error}</div> : null}

      <div className="grid-2">
        {/* Host & Toolchain Probes */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                <Server size={16} /> Build Host & Toolchain Probe
              </h2>
              <p className="muted">
                Inspect cross-compilers, QEMU, Docker, and hardware flashers on the active build host.
              </p>
            </div>
            <button
              type="button"
              className="btn"
              disabled={!connected || probing}
              onClick={onRefresh}
            >
              <RefreshCw size={14} className={probing ? 'spin' : ''} />
              {probing ? 'Probing...' : 'Re-probe'}
            </button>
          </div>

          <div className="row gap-sm mb">
            <label className="field grow">
              <span>Active Build Host</span>
              <select
                className="input"
                value={selectedHostId}
                onChange={(e) => onSelectHost(e.target.value)}
              >
                {hosts.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.kind === 'localhost' ? 'local' : h.address})
                  </option>
                ))}
              </select>
            </label>
          </div>

          {report ? (
            <>
              <div className="row gap-sm mb">
                <span className={`badge ${report.reachable ? 'ok' : 'danger'}`}>
                  {report.reachable ? 'Host Reachable' : 'Unreachable'}
                </span>
                <span className={`badge ${report.container_ready ? 'ok' : 'warn'}`}>
                  {report.container_ready ? 'Container Runtime Ready' : 'No Docker/Podman'}
                </span>
              </div>

              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tool</th>
                      <th>Category</th>
                      <th>Status</th>
                      <th>Version / Path</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.probes.map((p) => (
                      <tr key={p.id}>
                        <td className="mono">{p.name}</td>
                        <td className="muted">{p.category}</td>
                        <td>
                          <span className={`badge ${p.available ? 'ok' : 'muted'}`}>
                            {p.available ? 'installed' : 'missing'}
                          </span>
                        </td>
                        <td className="mono small muted">
                          {p.available ? `${p.version || 'ok'} · ${p.location}` : 'not in PATH'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="muted">Connect to BitForge Engine and click Re-probe.</p>
          )}
        </section>

        {/* Right Column: Remote SSH Hosts + Encrypted Secrets Vault */}
        <div className="stack-lg">
          <section className="card">
            <div className="card-head">
              <div>
                <h2>
                  <Plus size={16} /> Register Remote Cloud / SSH Build Host
                </h2>
                <p className="muted">Offload heavy kernel or Buildroot builds to a remote Linux box.</p>
              </div>
            </div>

            <form className="stack" onSubmit={handleAddHost}>
              <div className="grid-2">
                <label className="field">
                  <span>Host Label</span>
                  <input
                    className="input"
                    placeholder="e.g. Threadripper Runner"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>IP / Hostname</span>
                  <input
                    className="input mono"
                    placeholder="10.10.0.12"
                    value={hostAddr}
                    onChange={(e) => setHostAddr(e.target.value)}
                  />
                </label>
              </div>
              <div className="grid-3">
                <label className="field">
                  <span>SSH User</span>
                  <input
                    className="input mono"
                    value={sshUser}
                    onChange={(e) => setSshUser(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>SSH Key Secret Ref</span>
                  <input
                    className="input mono"
                    placeholder="secret://ssh/build-host"
                    value={sshKeyRef}
                    onChange={(e) => setSshKeyRef(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Docker Image (Optional)</span>
                  <input
                    className="input mono"
                    placeholder="ghcr.io/zephyrproject-rtos/ci"
                    value={containerImage}
                    onChange={(e) => setContainerImage(e.target.value)}
                  />
                </label>
              </div>
              <button type="submit" className="btn primary" disabled={!connected}>
                <Plus size={14} /> Add Build Host
              </button>
            </form>
          </section>

          <section className="card">
            <div className="card-head">
              <div>
                <h2>
                  <KeyRound size={16} /> Encrypted Secrets Vault
                </h2>
                <p className="muted">
                  Store SSH private keys or firmware signing keys (write-only; never returned in API reads).
                </p>
              </div>
            </div>

            <form className="stack mb" onSubmit={handleStoreSecret}>
              <div className="grid-2">
                <label className="field">
                  <span>Secret Ref URI</span>
                  <input
                    className="input mono"
                    value={secRef}
                    onChange={(e) => setSecRef(e.target.value)}
                  />
                </label>
                <label className="field">
                  <span>Kind</span>
                  <select
                    className="input"
                    value={secKind}
                    onChange={(e) => setSecKind(e.target.value as SecretMetadata['kind'])}
                  >
                    <option value="ssh_private_key">SSH Private Key</option>
                    <option value="signing_key">Firmware Signing Key</option>
                    <option value="api_token">API / Registry Token</option>
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Label</span>
                <input
                  className="input"
                  placeholder="Optional human description"
                  value={secLabel}
                  onChange={(e) => setSecLabel(e.target.value)}
                />
              </label>
              <label className="field">
                <span>Secret Material (PEM key / token)</span>
                <textarea
                  className="input mono"
                  rows={3}
                  placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                  value={secValue}
                  onChange={(e) => setSecValue(e.target.value)}
                />
              </label>
              <button type="submit" className="btn primary" disabled={!connected || !secValue}>
                Store Encrypted Secret
              </button>
            </form>

            {secrets.length > 0 ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Ref</th>
                      <th>Kind</th>
                      <th>Label</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {secrets.map((s) => (
                      <tr key={s.ref}>
                        <td className="mono small">{s.ref}</td>
                        <td>
                          <span className="badge">{s.kind}</span>
                        </td>
                        <td className="muted small">{s.label}</td>
                        <td>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => void handleDeleteSecret(s.ref)}
                            title="Delete secret"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="muted small">No secrets stored in vault yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
import { useEffect, useState } from 'react';
import {
  Cpu,
  Download,
  HardDrive,
  PowerOff,
  RefreshCw,
  Rocket,
  Usb,
} from 'lucide-react';
import type {
  ArtifactManifest,
  BitForgeClient,
  SessionInfo,
} from '../api/client';
import { TerminalPane } from '../components/TerminalPane';

interface Props {
  client: BitForgeClient;
  connected: boolean;
  boardId: string;
  artifacts: ArtifactManifest[];
  onRefreshArtifacts: () => void;
  session: SessionInfo | null;
  consoleLines: string[];
  onClearConsole: () => void;
  onSessionStarted: (s: SessionInfo) => void;
  onSessionStopped: () => void;
  flashStatus: string;
  onFlashStatus: (msg: string) => void;
}

export function TargetView({
  client,
  connected,
  boardId,
  artifacts,
  onRefreshArtifacts,
  session,
  consoleLines,
  onClearConsole,
  onSessionStarted,
  onSessionStopped,
  flashStatus,
  onFlashStatus,
}: Props) {
  const [selectedArtifactId, setSelectedArtifactId] = useState('');
  const [transport, setTransport] = useState('esptool');
  const [targetUri, setTargetUri] = useState('/dev/ttyUSB0');
  const [offsetHex, setOffsetHex] = useState('0x10000');

  const [sessionMode, setSessionMode] = useState<'serial' | 'qemu' | 'gdb'>('serial');
  const [serialPorts, setSerialPorts] = useState<string[]>([]);
  const [serialPort, setSerialPort] = useState('/dev/ttyUSB0');
  const [baudRate, setBaudRate] = useState(115200);
  const [gdbPort, setGdbPort] = useState(3333);
  const [error, setError] = useState('');

  const scanPorts = async () => {
    if (!connected) return;
    try {
      const list = await client.listSerialPorts();
      setSerialPorts(list || []);
      if (list && list.length > 0 && !list.includes(serialPort)) {
        setSerialPort(list[0]);
      }
    } catch {
      setSerialPorts([]);
    }
  };

  useEffect(() => {
    void scanPorts();
  }, [connected]);

  useEffect(() => {
    if (artifacts.length > 0 && !selectedArtifactId) {
      setSelectedArtifactId(artifacts[0].id);
    }
  }, [artifacts, selectedArtifactId]);

  const handleOpenSession = async () => {
    setError('');
    onClearConsole();
    try {
      if (sessionMode === 'serial') {
        const s = await client.startSession({
          kind: 'serial',
          board_id: boardId,
          serial_port: serialPort,
          baud_rate: baudRate,
        });
        onSessionStarted(s);
      } else if (sessionMode === 'qemu') {
        const s = await client.startSession({
          kind: 'qemu',
          board_id: boardId,
          artifact_id: selectedArtifactId || undefined,
        });
        onSessionStarted(s);
      } else {
        const s = await client.startSession({
          kind: 'gdb',
          board_id: boardId,
          gdb_port: gdbPort,
        });
        onSessionStarted(s);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleStopSession = async () => {
    if (!session) return;
    setError('');
    try {
      await client.stopSession(session.id);
    } finally {
      onSessionStopped();
    }
  };

  const handleSendInput = async (line: string) => {
    if (!session) return;
    try {
      await client.sendSessionInput(session.id, line + '\n');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFlash = async () => {
    if (!selectedArtifactId) return;
    setError('');
    try {
      const res = await client.startFlash({
        artifact_id: selectedArtifactId,
        board_id: boardId,
        transport,
        target_uri: targetUri,
        offset_hex: offsetHex || undefined,
        verify: true,
      });
      onFlashStatus(`Queued flash job ${res.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="stack-lg">
      {error ? <div className="alert danger">{error}</div> : null}

      <div className="grid-2">
        {/* Built Firmware Artifacts */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                <HardDrive size={16} /> Firmware Artifacts ({artifacts.length})
              </h2>
              <p className="muted">SHA-256 verified images persisted by the engine.</p>
            </div>
            <button type="button" className="btn" onClick={onRefreshArtifacts} disabled={!connected}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          {artifacts.length === 0 ? (
            <p className="muted">No artifacts published yet. Run a build first.</p>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Artifact</th>
                    <th>Arch / Stack</th>
                    <th>SHA-256</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {artifacts.map((a) => {
                    const selected = a.id === selectedArtifactId;
                    return (
                      <tr
                        key={a.id}
                        className={selected ? 'selected-row' : ''}
                        onClick={() => setSelectedArtifactId(a.id)}
                      >
                        <td>
                          <div className="mono">{a.file_name}</div>
                          <div className="muted small">
                            {(a.size_bytes / 1024).toFixed(1)} KB · {a.signed ? 'signed' : 'unsigned'}
                          </div>
                        </td>
                        <td className="small">
                          <div>{a.arch}</div>
                          <div className="muted">{a.kernel_label}</div>
                        </td>
                        <td className="mono small" title={a.sha256}>
                          {a.sha256.slice(0, 12)}...
                        </td>
                        <td>
                          <a
                            className="btn ghost sm"
                            href={client.artifactDownloadUrl(a.id)}
                            download={a.file_name}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Download size={13} />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Hardware Flasher */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                <Usb size={16} /> Hardware Programmer / Flasher
              </h2>
              <p className="muted">
                Executes the chosen transport directly—disconnect active UART sessions first if sharing a port.
              </p>
            </div>
          </div>

          <div className="stack">
            <label className="field">
              <span>Artifact</span>
              <select
                className="input mono"
                value={selectedArtifactId}
                onChange={(e) => setSelectedArtifactId(e.target.value)}
              >
                <option value="">Select artifact...</option>
                {artifacts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.file_name} ({a.arch})
                  </option>
                ))}
              </select>
            </label>

            <div className="grid-2">
              <label className="field">
                <span>Transport Driver</span>
                <select
                  className="input"
                  value={transport}
                  onChange={(e) => setTransport(e.target.value)}
                >
                  <option value="esptool">esptool (ESP32)</option>
                  <option value="stlink">ST-Link / OpenOCD</option>
                  <option value="jlink">SEGGER J-Link</option>
                  <option value="dfu-util">dfu-util (USB DFU)</option>
                  <option value="fastboot">Fastboot</option>
                  <option value="rpi-ssh">Raspberry Pi SSH/SFTP</option>
                  <option value="dd">Raw Block Device (dd)</option>
                </select>
              </label>

              <label className="field">
                <span>Flash Offset (Optional)</span>
                <input
                  className="input mono"
                  placeholder="0x10000"
                  value={offsetHex}
                  onChange={(e) => setOffsetHex(e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span>Target Port / URI</span>
              <input
                className="input mono"
                placeholder="/dev/ttyUSB0, pi@192.168.1.142, or /dev/sdb"
                value={targetUri}
                onChange={(e) => setTargetUri(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="btn primary"
              disabled={!connected || !selectedArtifactId}
              onClick={() => void handleFlash()}
            >
              <Rocket size={14} /> Flash Artifact
            </button>

            {flashStatus ? <div className="alert info">{flashStatus}</div> : null}
          </div>
        </section>
      </div>

      {/* Interactive Target Session (UART Serial / QEMU / OpenOCD GDB) */}
      <section className="card">
        <div className="card-head">
          <div>
            <h2>
              <Cpu size={16} /> Target Console & Debug Session
            </h2>
            <p className="muted">
              Attach to physical UART serial, boot in QEMU, or launch an OpenOCD JTAG/SWD GDB server.
            </p>
          </div>

          <div className="row gap-sm">
            <select
              className="input"
              value={sessionMode}
              onChange={(e) => setSessionMode(e.target.value as 'serial' | 'qemu' | 'gdb')}
              disabled={Boolean(session?.active)}
            >
              <option value="serial">Hardware UART Serial</option>
              <option value="qemu">QEMU Emulator</option>
              <option value="gdb">OpenOCD GDB Server</option>
            </select>

            {session?.active ? (
              <button type="button" className="btn danger" onClick={() => void handleStopSession()}>
                <PowerOff size={14} /> Disconnect
              </button>
            ) : (
              <button
                type="button"
                className="btn primary"
                disabled={!connected}
                onClick={() => void handleOpenSession()}
              >
                Connect
              </button>
            )}
          </div>
        </div>

        {sessionMode === 'serial' ? (
          <div className="row gap-sm mb">
            <label className="field grow">
              <span>
                Serial Device ({serialPorts.length > 0 ? `${serialPorts.length} detected` : 'none detected'})
              </span>
              <input
                list="serial-port-list"
                className="input mono"
                value={serialPort}
                onChange={(e) => setSerialPort(e.target.value)}
                placeholder="/dev/ttyUSB0 or /dev/ttyACM0"
              />
              <datalist id="serial-port-list">
                {serialPorts.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </label>

            <button type="button" className="btn" onClick={() => void scanPorts()}>
              <RefreshCw size={14} /> Scan
            </button>

            <label className="field" style={{ width: 130 }}>
              <span>Baud Rate</span>
              <select
                className="input mono"
                value={baudRate}
                onChange={(e) => setBaudRate(Number(e.target.value))}
              >
                <option value={9600}>9600</option>
                <option value={57600}>57600</option>
                <option value={115200}>115200</option>
                <option value={921600}>921600</option>
              </select>
            </label>
          </div>
        ) : null}

        {sessionMode === 'gdb' ? (
          <div className="row gap-sm mb">
            <label className="field" style={{ width: 160 }}>
              <span>GDB TCP Port</span>
              <input
                type="number"
                className="input mono"
                value={gdbPort}
                onChange={(e) => setGdbPort(Number(e.target.value))}
              />
            </label>
            <span className="muted small">
              Connect via <code>gdb-multiarch -ex "target extended-remote localhost:{gdbPort}"</code>
            </span>
          </div>
        ) : null}

        <TerminalPane
          title={
            session?.active
              ? `${session.connection.kind.toUpperCase()} · ${session.id}`
              : `${sessionMode.toUpperCase()} (disconnected)`
          }
          lines={consoleLines}
          active={Boolean(session?.active)}
          emptyMessage="Click Connect to attach to target console output."
          onClear={onClearConsole}
          onSendInput={(line) => void handleSendInput(line)}
          inputDisabled={!session?.active}
        />
      </section>
    </div>
  );
}
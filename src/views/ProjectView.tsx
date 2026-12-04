import { useState } from 'react';
import { Check, Cpu, FileCode2, Plus, Save, Trash2 } from 'lucide-react';
import type { BoardSpec, ProjectProfile, StackPlugin } from '../api/client';

interface Props {
  boards: BoardSpec[];
  plugins: StackPlugin[];
  project: ProjectProfile;
  onChange: (next: ProjectProfile) => void;
  onSave: () => Promise<void>;
  saving: boolean;
  connected: boolean;
}

export function ProjectView({
  boards,
  plugins,
  project,
  onChange,
  onSave,
  saving,
  connected,
}: Props) {
  const [newSym, setNewSym] = useState('');
  const [newVal, setNewVal] = useState('y');
  const [newModule, setNewModule] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const activeBoard = boards.find((b) => b.id === project.board_id);
  const activePlugin = plugins.find((p) => p.id === project.stack_plugin_id);

  const handleSave = async () => {
    await onSave();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const addKconfig = () => {
    const sym = newSym.trim().toUpperCase();
    if (!sym) return;
    const filtered = project.kconfig_overrides.filter((k) => k.symbol !== sym);
    onChange({
      ...project,
      kconfig_overrides: [
        ...filtered,
        { symbol: sym, value: newVal.trim() || 'y', default_val: 'n' },
      ],
    });
    setNewSym('');
  };

  const removeKconfig = (symbol: string) => {
    onChange({
      ...project,
      kconfig_overrides: project.kconfig_overrides.filter((k) => k.symbol !== symbol),
    });
  };

  const addModule = () => {
    const m = newModule.trim();
    if (!m) return;
    onChange({
      ...project,
      out_of_tree_modules: [...(project.out_of_tree_modules || []), m],
    });
    setNewModule('');
  };

  return (
    <div className="stack-lg">
      <div className="grid-2">
        {/* Target Board & Stack Selection */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                <Cpu size={16} /> Target Board & Firmware Stack
              </h2>
              <p className="muted">
                Select hardware architecture, OS/RTOS stack, and optional local source tree path.
              </p>
            </div>
            <button
              type="button"
              className="btn primary"
              disabled={!connected || saving}
              onClick={() => void handleSave()}
            >
              {savedNotice ? <Check size={14} /> : <Save size={14} />}
              {saving ? 'Saving...' : savedNotice ? 'Saved' : 'Save Profile'}
            </button>
          </div>

          <div className="stack">
            <label className="field">
              <span>Project Name</span>
              <input
                className="input"
                value={project.name}
                onChange={(e) => onChange({ ...project, name: e.target.value })}
              />
            </label>

            <div className="grid-2">
              <label className="field">
                <span>Target Board</span>
                <select
                  className="input"
                  value={project.board_id}
                  onChange={(e) => {
                    const b = boards.find((item) => item.id === e.target.value);
                    onChange({
                      ...project,
                      board_id: e.target.value,
                      bootloader: b?.default_bootloader || project.bootloader,
                    });
                  }}
                >
                  {boards.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.arch})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>OS / RTOS Stack</span>
                <select
                  className="input"
                  value={project.stack_plugin_id}
                  onChange={(e) => {
                    const p = plugins.find((item) => item.id === e.target.value);
                    onChange({
                      ...project,
                      stack_plugin_id: e.target.value,
                      stack_version: p?.default_version || project.stack_version,
                    });
                  }}
                >
                  {plugins.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.config_format})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {activeBoard ? (
              <div className="spec-strip">
                <span>
                  <strong>Arch:</strong> {activeBoard.arch}
                </span>
                <span>
                  <strong>Triple:</strong> <code>{activeBoard.target_triple}</code>
                </span>
                <span>
                  <strong>CPU:</strong> {activeBoard.cpu}
                </span>
                <span>
                  <strong>Mem:</strong> {activeBoard.flash} Flash / {activeBoard.ram} RAM
                </span>
              </div>
            ) : null}

            <div className="grid-2">
              <label className="field">
                <span>Stack Version</span>
                <select
                  className="input mono"
                  value={project.stack_version}
                  onChange={(e) => onChange({ ...project, stack_version: e.target.value })}
                >
                  {(activePlugin?.versions || [project.stack_version]).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Bootloader</span>
                <input
                  className="input mono"
                  value={project.bootloader || ''}
                  onChange={(e) => onChange({ ...project, bootloader: e.target.value })}
                />
              </label>
            </div>

            <div className="grid-2">
              <label className="field">
                <span>Local Source Tree Path (Optional)</span>
                <input
                  className="input mono"
                  placeholder="Leave blank for standalone workspace, or e.g. /opt/linux"
                  value={project.source.uri}
                  onChange={(e) =>
                    onChange({
                      ...project,
                      source: { ...project.source, uri: e.target.value },
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Git Ref / Tag</span>
                <input
                  className="input mono"
                  placeholder="v6.6"
                  value={project.source.ref}
                  onChange={(e) =>
                    onChange({
                      ...project,
                      source: { ...project.source, ref: e.target.value },
                    })
                  }
                />
              </label>
            </div>

            <label className="field">
              <span>Kernel Command Line</span>
              <input
                className="input mono"
                placeholder="console=ttyAMA0,115200 root=/dev/mmcblk0p2 rw rootwait"
                value={project.kernel_cmdline || ''}
                onChange={(e) => onChange({ ...project, kernel_cmdline: e.target.value })}
              />
            </label>

            <div className="row gap-md">
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={Boolean(project.secure_boot_enabled)}
                  onChange={(e) =>
                    onChange({ ...project, secure_boot_enabled: e.target.checked })
                  }
                />
                <span>Sign output artifact</span>
              </label>
              {project.secure_boot_enabled ? (
                <input
                  className="input mono grow"
                  placeholder="secret://signing/default"
                  value={project.signing_key_ref || ''}
                  onChange={(e) =>
                    onChange({ ...project, signing_key_ref: e.target.value })
                  }
                />
              ) : null}
            </div>
          </div>
        </section>

        {/* Synthesized Config (.config / prj.conf / sdkconfig) & DTS Overlay */}
        <section className="card">
          <div className="card-head">
            <div>
              <h2>
                <FileCode2 size={16} /> Config Overrides & Device Tree Overlay
              </h2>
              <p className="muted">
                Synthesizes <code>{activePlugin?.config_format || '.config'}</code> and{' '}
                <code>{project.board_id}-overlay.dts</code> automatically at build time.
              </p>
            </div>
          </div>

          <div className="stack">
            <div className="row gap-sm">
              <input
                className="input mono grow"
                placeholder="CONFIG_PREEMPT_RT or CONFIG_BT"
                value={newSym}
                onChange={(e) => setNewSym(e.target.value)}
              />
              <input
                className="input mono"
                style={{ width: 90 }}
                placeholder="y / m / n"
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
              />
              <button type="button" className="btn" onClick={addKconfig}>
                <Plus size={14} /> Add
              </button>
            </div>

            {project.kconfig_overrides.length > 0 ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th>Value</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {project.kconfig_overrides.map((item) => (
                      <tr key={item.symbol}>
                        <td className="mono">{item.symbol}</td>
                        <td>
                          <input
                            className="input mono small"
                            style={{ width: 110 }}
                            value={item.value}
                            onChange={(e) => {
                              const next = project.kconfig_overrides.map((k) =>
                                k.symbol === item.symbol
                                  ? { ...k, value: e.target.value }
                                  : k
                              );
                              onChange({ ...project, kconfig_overrides: next });
                            }}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => removeKconfig(item.symbol)}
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
              <p className="muted small">No Kconfig / prj.conf symbol overrides added yet.</p>
            )}

            <label className="field">
              <span>Out-of-Tree Kernel Modules (Optional)</span>
              <div className="row gap-sm">
                <input
                  className="input mono grow"
                  placeholder="/path/to/custom-driver-module"
                  value={newModule}
                  onChange={(e) => setNewModule(e.target.value)}
                />
                <button type="button" className="btn" onClick={addModule}>
                  <Plus size={14} /> Add Module
                </button>
              </div>
              {(project.out_of_tree_modules || []).length > 0 ? (
                <div className="chip-row">
                  {(project.out_of_tree_modules || []).map((mod) => (
                    <span key={mod} className="badge mono">
                      {mod}
                      <button
                        type="button"
                        className="chip-x"
                        onClick={() =>
                          onChange({
                            ...project,
                            out_of_tree_modules: (project.out_of_tree_modules || []).filter(
                              (m) => m !== mod
                            ),
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </label>

            <label className="field">
              <span>Device Tree Overlay (.dts)</span>
              <textarea
                className="input mono"
                rows={6}
                placeholder={`/dts-v1/;\n/plugin/;\n&uart0 {\n    status = "okay";\n};`}
                value={project.dts_overlay_content || ''}
                onChange={(e) =>
                  onChange({ ...project, dts_overlay_content: e.target.value })
                }
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
}
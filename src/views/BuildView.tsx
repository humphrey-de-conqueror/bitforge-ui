import { Play } from 'lucide-react';
import type { BuildJob, ProjectProfile } from '../api/client';
import { TerminalPane } from '../components/TerminalPane';

interface Props {
  project: ProjectProfile;
  hostId: string;
  activeJob: BuildJob | null;
  logs: string[];
  triggering: boolean;
  connected: boolean;
  onStartBuild: () => void;
  onClearLogs: () => void;
}

const STAGES = ['fetch', 'config', 'dtb', 'boot', 'link', 'done'];

export function BuildView({
  project,
  hostId,
  activeJob,
  logs,
  triggering,
  connected,
  onStartBuild,
  onClearLogs,
}: Props) {
  const running = activeJob?.status === 'running' || activeJob?.status === 'queued';

  return (
    <div className="stack-lg">
      <section className="card">
        <div className="card-head">
          <div>
            <h2>Firmware Build Pipeline</h2>
            <p className="muted">
              Target <strong>{project.board_id}</strong> · Stack{' '}
              <strong>
                {project.stack_plugin_id}@{project.stack_version}
              </strong>{' '}
              · Host <code>{hostId}</code>
            </p>
          </div>
          <button
            type="button"
            className="btn primary"
            disabled={!connected || triggering || running}
            onClick={onStartBuild}
          >
            <Play size={14} />
            {running ? 'Building...' : 'Start Build'}
          </button>
        </div>

        {/* Stage progress bar */}
        <div className="stage-bar">
          {STAGES.map((st) => {
            const isCurrent = activeJob?.current_stage === st;
            const badgeClass =
              activeJob?.status === 'failed' && isCurrent
                ? 'danger'
                : isCurrent
                  ? 'accent'
                  : activeJob?.status === 'succeeded'
                    ? 'ok'
                    : '';
            return (
              <span key={st} className={`badge mono ${badgeClass}`}>
                {st}
              </span>
            );
          })}
          {activeJob ? (
            <span
              className={`badge ${
                activeJob.status === 'succeeded'
                  ? 'ok'
                  : activeJob.status === 'failed'
                    ? 'danger'
                    : 'warn'
              }`}
              style={{ marginLeft: 'auto' }}
            >
              {activeJob.status.toUpperCase()}
            </span>
          ) : null}
        </div>

        {activeJob?.error_msg ? (
          <div className="alert danger mt">{activeJob.error_msg}</div>
        ) : null}
        {activeJob?.summary_msg ? (
          <div className="alert ok mt">{activeJob.summary_msg}</div>
        ) : null}
      </section>

      <TerminalPane
        title={activeJob ? `build-log · ${activeJob.id}` : 'build-log (idle)'}
        lines={logs}
        active={running}
        emptyMessage="Click Start Build to resolve the project spec, synthesize Kconfig/DTS, and stream compiler logs."
        onClear={onClearLogs}
      />
    </div>
  );
}
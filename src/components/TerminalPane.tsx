import { useEffect, useRef, type FormEvent, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';

interface Props {
  title: string;
  lines: string[];
  emptyMessage: string;
  active?: boolean;
  onClear?: () => void;
  onSendInput?: (line: string) => void;
  inputDisabled?: boolean;
  inputPlaceholder?: string;
}

export function TerminalPane({
  title,
  lines,
  emptyMessage,
  active = false,
  onClear,
  onSendInput,
  inputDisabled = false,
  inputPlaceholder = 'Send command to target stdin / UART...',
}: Props) {
  const [cmd, setCmd] = useState('');
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onSendInput || !cmd.trim()) return;
    onSendInput(cmd);
    setCmd('');
  };

  return (
    <div className="terminal">
      <div className="terminal-head">
        <div className="terminal-title">
          <span className={`dot ${active ? 'ok' : ''}`} />
          <span>{title}</span>
          <span className="muted">({lines.length} lines)</span>
        </div>
        {onClear && lines.length > 0 ? (
          <button type="button" className="btn ghost sm" onClick={onClear}>
            <Trash2 size={13} /> Clear
          </button>
        ) : null}
      </div>

      <div ref={bodyRef} className="terminal-body">
        {lines.length === 0 ? (
          <div className="terminal-empty">{emptyMessage}</div>
        ) : (
          lines.map((line, i) => (
            <div key={i} className="terminal-line">
              {line}
            </div>
          ))
        )}
      </div>

      {onSendInput ? (
        <form className="terminal-input" onSubmit={handleSubmit}>
          <input
            type="text"
            className="input mono"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            disabled={inputDisabled}
            placeholder={inputPlaceholder}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="submit"
            className="btn primary"
            disabled={inputDisabled || !cmd.trim()}
          >
            <Send size={13} /> Send
          </button>
        </form>
      ) : null}
    </div>
  );
}
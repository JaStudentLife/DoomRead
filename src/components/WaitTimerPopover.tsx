import React from 'react';
import { Clock, Play, Square, X } from 'lucide-react';

export interface WaitPreset {
  id: string;
  label: string;
  seconds: number;
  subtitle: string;
}

export const WAIT_PRESETS: WaitPreset[] = [
  {
    id: '47s',
    label: '47 sec',
    seconds: 47,
    subtitle: 'Gloria Mark’s 47s screen span · Quick compile / AI turn',
  },
  {
    id: '2m',
    label: '2 min',
    seconds: 120,
    subtitle: 'CI test run, package install, or kettle boil',
  },
  {
    id: '5m',
    label: '5 min',
    seconds: 300,
    subtitle: 'Build deploy, render export, or calendar buffer',
  },
  {
    id: '10m',
    label: '10 min',
    seconds: 600,
    subtitle: 'Intentional cognitive decompression break',
  },
];

interface WaitTimerPopoverProps {
  activeTotalSec: number | null;
  remainingSec: number;
  onStart: (seconds: number) => void;
  onCancel: () => void;
  onClose: () => void;
}

export function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const WaitTimerPopover: React.FC<WaitTimerPopoverProps> = ({
  activeTotalSec,
  remainingSec,
  onStart,
  onCancel,
  onClose,
}) => {
  return (
    <div
      className="popover-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="popover-panel glass-regular"
        role="dialog"
        aria-label="While-I-Wait Bounded Reading Timer"
      >
        <div className="popover-header">
          <span className="popover-title">While-I-Wait Timer</span>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={onClose}
            aria-label="Close Wait Timer"
          >
            <X size={15} />
          </button>
        </div>

        <p className="popover-lead">
          Waiting on a build or task? Start a bounded burst. DoomRead gives a
          calm stopping cue when time is up so ADHD time-blindness never pulls
          you off track.
        </p>

        {activeTotalSec !== null && (
          <div className="active-timer-banner">
            <div className="active-timer-info">
              <Clock size={16} />
              <strong>{formatTimer(remainingSec)} remaining</strong>
            </div>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={onCancel}
            >
              <Square size={13} />
              <span>Stop Timer</span>
            </button>
          </div>
        )}

        <div className="wait-preset-list">
          {WAIT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="wait-preset-btn"
              onClick={() => {
                onStart(preset.seconds);
                onClose();
              }}
            >
              <div className="wait-preset-text">
                <strong>{preset.label}</strong>
                <span>{preset.subtitle}</span>
              </div>
              <Play size={15} className="wait-play-icon" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

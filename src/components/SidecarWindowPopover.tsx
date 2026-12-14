import React from 'react';
import {
  EyeOff,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pin,
  Power,
  Square,
  X,
} from 'lucide-react';
import type { DesktopState, DockMode } from '../types';

interface SidecarWindowPopoverProps {
  desktop: DesktopState;
  onSetDock: (mode: DockMode) => void;
  onTogglePin: () => void;
  onHideToTray: () => void;
  onQuit: () => void;
  onClose: () => void;
}

const DOCK_OPTIONS: Array<{
  id: DockMode;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'right',
    label: 'Right Sidecar',
    desc: 'Flush to right screen edge (420 px)',
    icon: <PanelRight size={15} />,
  },
  {
    id: 'left',
    label: 'Left Sidecar',
    desc: 'Flush to left screen edge (420 px)',
    icon: <PanelLeft size={15} />,
  },
  {
    id: 'compact',
    label: 'Floating Widget',
    desc: 'Compact floating card beside your work',
    icon: <Square size={15} />,
  },
  {
    id: 'studio',
    label: 'Studio Window',
    desc: 'Centered spacious reading window',
    icon: <Maximize2 size={15} />,
  },
];

export const SidecarWindowPopover: React.FC<SidecarWindowPopoverProps> = ({
  desktop,
  onSetDock,
  onTogglePin,
  onHideToTray,
  onQuit,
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
        aria-label="Sidecar Window and Background Tray Controls"
      >
        <div className="popover-header">
          <span className="popover-title">Sidecar &amp; Background Tray</span>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={onClose}
            aria-label="Close Sidecar Controls"
          >
            <X size={15} />
          </button>
        </div>

        <section className="popover-section">
          <div className="section-label-row">
            <span className="section-eyebrow">Screen Position</span>
          </div>
          <div className="wait-preset-list">
            {DOCK_OPTIONS.map((opt) => {
              const active = desktop.dockMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`wait-preset-btn ${
                    active ? 'is-dock-active' : ''
                  }`}
                  onClick={() => {
                    onSetDock(opt.id);
                    onClose();
                  }}
                >
                  <div className="dock-opt-leading">
                    <span className="dock-opt-icon">{opt.icon}</span>
                    <div className="wait-preset-text">
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </div>
                  </div>
                  {active && <span className="status-pill">Active</span>}
                </button>
              );
            })}
          </div>
        </section>

        <section className="popover-section is-last">
          <label className="toggle-row">
            <span className="toggle-label-group">
              <Pin size={15} className="row-icon" />
              <span>
                <strong>Keep Always on Top</strong>
                <small>Stay visible beside your IDE or work (Ctrl+Shift+P)</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={desktop.alwaysOnTop}
              onChange={onTogglePin}
            />
          </label>

          <p className="popover-science-caption">
            Closing the window hides DoomRead to your Windows System Tray at near-zero memory. Press{' '}
            <strong>Alt + Shift + R</strong> from any app to summon or hide it instantly.
          </p>

          <div className="tray-action-row">
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                onClose();
                onHideToTray();
              }}
            >
              <EyeOff size={14} />
              <span>Hide to Tray</span>
            </button>
            <button
              type="button"
              className="btn-ghost-danger btn-sm"
              onClick={onQuit}
            >
              <Power size={14} />
              <span>Quit App</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

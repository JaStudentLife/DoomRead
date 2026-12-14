import React from 'react';
import {
  Minus,
  Plus,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Eye,
  Gauge,
  MoveHorizontal,
} from 'lucide-react';
import type {
  LadderRung,
  PaperStock,
  ReaderSettings,
  TypefaceChoice,
} from '../types';
import { LADDER_ORDER, RUNG_SPECS } from '../lib/attentionLadder';

interface TypographyPopoverProps {
  settings: ReaderSettings;
  onUpdate: (patch: Partial<ReaderSettings>) => void;
  onClose: () => void;
}

export const TypographyPopover: React.FC<TypographyPopoverProps> = ({
  settings,
  onUpdate,
  onClose,
}) => {
  const activeRungSpec = RUNG_SPECS[settings.rung];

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
        aria-label="Reading Appearance and Cognitive Scaffolding"
      >
        <div className="popover-header">
          <span className="popover-title">Reading &amp; Focus Controls</span>
          <button
            type="button"
            className="icon-btn-sm"
            onClick={onClose}
            aria-label="Close Reading Controls"
          >
            <X size={15} />
          </button>
        </div>

        {/* Section 1: Attention Ladder */}
        <section className="popover-section">
          <div className="section-label-row">
            <span className="section-eyebrow">Attention Ladder</span>
            <span className="section-meta">{activeRungSpec.shortDesc}</span>
          </div>
          <div
            className="segmented-control"
            role="radiogroup"
            aria-label="Attention Ladder Chunk Density"
          >
            {LADDER_ORDER.map((rung: LadderRung) => (
              <button
                key={rung}
                type="button"
                role="radio"
                aria-checked={settings.rung === rung}
                className={`segment-btn ${settings.rung === rung ? 'is-active' : ''}`}
                onClick={() => onUpdate({ rung })}
              >
                {RUNG_SPECS[rung].label}
              </button>
            ))}
          </div>
          <p className="popover-science-caption">{activeRungSpec.scienceNote}</p>

          <label className="toggle-row">
            <span className="toggle-label-group">
              <Sparkles size={15} className="row-icon" />
              <span>
                <strong>Auto-Wean Scaffolding</strong>
                <small>Gradually lengthen cards as sustained focus builds</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={settings.autoWean}
              onChange={(e) => onUpdate({ autoWean: e.target.checked })}
            />
          </label>
        </section>

        {/* Section 2: Typography & Paper */}
        <section className="popover-section">
          <div className="section-label-row">
            <span className="section-eyebrow">Type &amp; Paper Stock</span>
            <span className="section-meta">{settings.fontSizePx} px</span>
          </div>

          <div className="font-stepper-row">
            <button
              type="button"
              className="stepper-btn"
              onClick={() =>
                onUpdate({ fontSizePx: Math.max(15, settings.fontSizePx - 1) })
              }
              disabled={settings.fontSizePx <= 15}
              aria-label="Decrease Text Size"
            >
              <Minus size={15} />
              <span>A</span>
            </button>
            <div className="stepper-track" aria-hidden="true">
              <div
                className="stepper-fill"
                style={{
                  width: `${((settings.fontSizePx - 15) / (30 - 15)) * 100}%`,
                }}
              />
            </div>
            <button
              type="button"
              className="stepper-btn is-large"
              onClick={() =>
                onUpdate({ fontSizePx: Math.min(30, settings.fontSizePx + 1) })
              }
              disabled={settings.fontSizePx >= 30}
              aria-label="Increase Text Size"
            >
              <span>A</span>
              <Plus size={15} />
            </button>
          </div>

          <div
            className="segmented-control"
            role="radiogroup"
            aria-label="Typeface"
          >
            {(
              [
                { id: 'serif', label: 'New York' },
                { id: 'sans', label: 'SF Sans' },
                { id: 'rounded', label: 'Rounded' },
              ] as Array<{ id: TypefaceChoice; label: string }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={settings.typeface === f.id}
                className={`segment-btn ${settings.typeface === f.id ? 'is-active' : ''}`}
                onClick={() => onUpdate({ typeface: f.id })}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div
            className="paper-swatch-row"
            role="radiogroup"
            aria-label="Paper Stock"
          >
            {(
              [
                { id: 'auto', label: 'System' },
                { id: 'paper', label: 'Crisp' },
                { id: 'vellum', label: 'Vellum' },
                { id: 'quiet', label: 'Quiet' },
              ] as Array<{ id: PaperStock; label: string }>
            ).map((stock) => (
              <button
                key={stock.id}
                type="button"
                role="radio"
                aria-checked={settings.paperStock === stock.id}
                className={`paper-swatch swatch-${stock.id} ${
                  settings.paperStock === stock.id ? 'is-selected' : ''
                }`}
                onClick={() => onUpdate({ paperStock: stock.id })}
              >
                <span className="swatch-dot" aria-hidden="true" />
                <span>{stock.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Section 3: ADHD Visual & Cognitive Prosthetics */}
        <section className="popover-section is-last">
          <div className="section-label-row">
            <span className="section-eyebrow">ADHD Focus Supports</span>
          </div>

          <label className="toggle-row">
            <span className="toggle-label-group">
              <MoveHorizontal size={15} className="row-icon" />
              <span>
                <strong>Airy Crowding Relief</strong>
                <small>Expanded glyph &amp; line spacing (Zorzi et al., PNAS)</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={settings.airySpacing}
              onChange={(e) => onUpdate({ airySpacing: e.target.checked })}
            />
          </label>

          <label className="toggle-row">
            <span className="toggle-label-group">
              <Eye size={15} className="row-icon" />
              <span>
                <strong>Sentence Spotlight</strong>
                <small>Dim surrounding sentences to stop line-skipping</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={settings.sentenceSpotlight}
              onChange={(e) =>
                onUpdate({ sentenceSpotlight: e.target.checked })
              }
            />
          </label>

          <label className="toggle-row">
            <span className="toggle-label-group">
              <Gauge size={15} className="row-icon" />
              <span>
                <strong>Gentle Cadence Pacer</strong>
                <small>Calm ambient progress bar ({settings.pacerWpm} WPM)</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={settings.pacerEnabled}
              onChange={(e) => onUpdate({ pacerEnabled: e.target.checked })}
            />
          </label>

          {settings.pacerEnabled && (
            <div className="pacer-slider-row">
              <span>150</span>
              <input
                type="range"
                min={150}
                max={340}
                step={10}
                value={settings.pacerWpm}
                onChange={(e) =>
                  onUpdate({ pacerWpm: Number(e.target.value) })
                }
                aria-label="Reading Pacer Speed in Words Per Minute"
              />
              <span>340 WPM</span>
            </div>
          )}

          <label className="toggle-row">
            <span className="toggle-label-group">
              {settings.soundTicks ? (
                <Volume2 size={15} className="row-icon" />
              ) : (
                <VolumeX size={15} className="row-icon" />
              )}
              <span>
                <strong>Tactile Paper Ticks</strong>
                <small>Subtle audio cue on card step &amp; wait timer</small>
              </span>
            </span>
            <input
              type="checkbox"
              className="apple-switch"
              checked={settings.soundTicks}
              onChange={(e) => onUpdate({ soundTicks: e.target.checked })}
            />
          </label>
        </section>
      </div>
    </div>
  );
};

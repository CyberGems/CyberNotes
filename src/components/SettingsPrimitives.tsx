import { useId, type CSSProperties, type ReactNode } from 'react';
import type { SliderPeekHandlers } from '../utils/appearancePeek';

export type SettingsIconTone = 'accent' | 'warning' | 'danger' | 'success';

export function SettingsIcon({
  icon,
  tone = 'accent',
  variant = 'row',
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  variant?: 'row' | 'heading';
}) {
  return (
    <span
      className={`settings-icon settings-icon-${variant} settings-icon-${tone}`}
      aria-hidden="true"
    >
      {icon}
    </span>
  );
}

export function SettingsHeading({
  icon,
  tone = 'accent',
  children,
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  children: ReactNode;
}) {
  return (
    <h3 className="settings-section-heading">
      <SettingsIcon icon={icon} tone={tone} variant="heading" />
      <span>{children}</span>
    </h3>
  );
}

export function SettingsOptionCopy({
  icon,
  tone = 'accent',
  children,
}: {
  icon: ReactNode;
  tone?: SettingsIconTone;
  children: ReactNode;
}) {
  return (
    <div className="settings-option-copy">
      <SettingsIcon icon={icon} tone={tone} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>
        {children}
      </div>
    </div>
  );
}

/** Labelled row inside a card: optional icon, name, help copy and a trailing
 *  control. Keeps every data row on the same padding, gap and border. */
export function SettingsRow({
  icon,
  tone = 'accent',
  name,
  help,
  note,
  children,
  className,
  style,
}: {
  icon?: ReactNode;
  tone?: SettingsIconTone;
  name: ReactNode;
  help?: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const copy = (
    <>
      <span className="settings-row-name">{name}</span>
      {help != null && <span className="settings-row-help">{help}</span>}
      {note != null && <span className="settings-note settings-row-note">{note}</span>}
    </>
  );
  return (
    <div className={`settings-data-row${className ? ` ${className}` : ''}`} style={style}>
      {icon
        ? <SettingsOptionCopy icon={icon} tone={tone}>{copy}</SettingsOptionCopy>
        : <div className="settings-row-copy">{copy}</div>}
      {children}
    </div>
  );
}

/** Slider with its label and current value on the same line, so every range
 *  control in Settings shares typography, spacing and the value badge. */
export function SettingsSliderRow({
  icon,
  label,
  valueText,
  value,
  min,
  max,
  step,
  onChange,
  onCommit,
  peekHandlers,
  ariaLabel,
  minLabel,
  maxLabel,
  className,
  style,
}: {
  icon?: ReactNode;
  label: ReactNode;
  valueText: string | number;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Called when the drag, key press or focus ends, for sliders that preview locally. */
  onCommit?: (value: number) => void;
  /** Reveals the app behind the settings drawer while the slider is used. */
  peekHandlers?: SliderPeekHandlers;
  ariaLabel?: string;
  minLabel?: ReactNode;
  maxLabel?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  return (
    <div className={`settings-slider-row${className ? ` ${className}` : ''}`} style={style}>
      <div className="settings-slider-head">
        {icon
          ? (
            <SettingsOptionCopy icon={icon}>
              <span id={labelId} className="settings-row-name">{label}</span>
            </SettingsOptionCopy>
          )
          : <span id={labelId} className="settings-row-name">{label}</span>}
        <span className="settings-slider-value">{valueText}</span>
      </div>
      <input
        type="range"
        className="cfg-range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : labelId}
        aria-valuetext={String(valueText)}
        onChange={e => onChange(Number(e.target.value))}
        onPointerDown={peekHandlers?.onPointerDown}
        onKeyDown={peekHandlers?.onKeyDown}
        onPointerUp={onCommit ? e => onCommit(Number(e.currentTarget.value)) : undefined}
        onKeyUp={onCommit ? e => onCommit(Number(e.currentTarget.value)) : undefined}
        onBlur={e => {
          peekHandlers?.onBlur?.(e);
          onCommit?.(Number(e.currentTarget.value));
        }}
      />
      {(minLabel != null || maxLabel != null) && (
        <div className="settings-slider-scale" aria-hidden="true">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  );
}

/** Row that toggles a boolean setting. A real switch button so keyboard, screen
 *  readers and tests all see the same state; the visual pill stays inside. */
export function SettingsSwitchRow({
  icon,
  name,
  help,
  checked,
  onToggle,
  className = 'settings-switch-row settings-data-row',
  style,
  disabled,
  labelId: labelIdProp,
  helpId: helpIdProp,
}: {
  icon: ReactNode;
  name: ReactNode;
  help?: ReactNode;
  checked: boolean;
  onToggle: (next: boolean) => void;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
  labelId?: string;
  helpId?: string;
}) {
  const id = useId();
  const labelId = labelIdProp ?? `${id}-label`;
  const helpId = helpIdProp ?? `${id}-help`;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={help ? helpId : undefined}
      disabled={disabled}
      className={className}
      style={style}
      onClick={() => onToggle(!checked)}
    >
      <SettingsOptionCopy icon={icon}>
        <span id={labelId} className="settings-row-name">{name}</span>
        {help != null && <span id={helpId} className="settings-row-help">{help}</span>}
      </SettingsOptionCopy>
      <span className={`custom-switch${checked ? ' active' : ''}`} aria-hidden="true" />
    </button>
  );
}

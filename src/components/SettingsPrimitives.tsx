import { useId, type CSSProperties, type ReactNode } from 'react';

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

/** Row that toggles a boolean setting. A real switch button so keyboard, screen
 *  readers and tests all see the same state; the visual pill stays inside. */
export function SettingsSwitchRow({
  icon,
  name,
  help,
  checked,
  onToggle,
  className = 'settings-option-row',
  style,
}: {
  icon: ReactNode;
  name: ReactNode;
  help?: ReactNode;
  checked: boolean;
  onToggle: (next: boolean) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const helpId = `${id}-help`;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={help ? helpId : undefined}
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

import { BarChart3, Info, RotateCcw } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import type { UsageStats } from '../types';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsSwitchRow } from './SettingsPrimitives';
import { SettingsSearchGroup } from './SettingsSearch';
import { UsageTiles } from './SettingsCards';

export interface SettingsStatsTabProps {
  language: Language;
  usageStatsOn: boolean;
  handleToggleUsageStats: (val: boolean) => void;
  usageStats: UsageStats | null;
  usageLoading: boolean;
  usageError: boolean;
  handleLoadUsageStats: () => void;
  handleHideUsageStats: () => void;
  handleResetUsageStats: () => void;
}

/** Statistics tab: opt-in usage totals and reset. */
export function SettingsStatsTab({
  language, usageStatsOn, handleToggleUsageStats, usageStats, usageLoading, usageError,
  handleLoadUsageStats, handleHideUsageStats, handleResetUsageStats,
}: SettingsStatsTabProps) {
  return (
    <>
      <div className="settings-card">
        <SettingsHeading icon={<BarChart3 />}>
          {TRANSLATIONS[language].settings.usageStatistics}
          <Tooltip
            label={TRANSLATIONS[language].settings.yourStatsNeverLeaveThisAppNoAccounts}
            placement="top"
          >
            <span
              style={{ display: 'inline-flex', marginLeft: 7, color: 'var(--text-muted)', cursor: 'help', verticalAlign: '1px' }}
              onMouseEnter={e => { e.currentTarget.style.color = 'var(--accent-light)'; }}
              onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
            >
              <Info size={13} />
            </span>
          </Tooltip>
        </SettingsHeading>
        <SettingsSwitchRow
          icon={<BarChart3 />}
          name={TRANSLATIONS[language].settings.countStatistics}
          help={TRANSLATIONS[language].settings.opensAndActiveDays}
          checked={usageStatsOn}
          onToggle={(next) => handleToggleUsageStats(next)}
          className="settings-switch-row"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            background: 'var(--bg-surface)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border)',
            cursor: 'pointer',
            marginBottom: 10,
          }}
        />

        {usageStatsOn && (
          !usageStats ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={handleLoadUsageStats}
                disabled={usageLoading}
                style={{ gap: 6, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
              >
                <BarChart3 size={14} />
                {usageLoading
                  ? (TRANSLATIONS[language].settings.calculating)
                  : (TRANSLATIONS[language].settings.showStatistics)}
              </button>
              {usageError && (
                <div style={{
                  padding: '8px 12px', borderRadius: 'var(--radius-sm)',
                  background: 'var(--danger-dim)', color: 'var(--danger)', fontSize: 12,
                }}>
                  {TRANSLATIONS[language].settings.couldNotCalculate}
                </div>
              )}
            </div>
          ) : (
            <>
              <UsageTiles stats={usageStats} language={language} />
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleHideUsageStats}
                  style={{ gap: 6, fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
                >
                  {TRANSLATIONS[language].editor.hide}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleResetUsageStats}
                  style={{ gap: 6, fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
                >
                  <RotateCcw size={14} />
                  {TRANSLATIONS[language].settings.resetStatistics}
                </button>
              </div>
            </>
          )
        )}

        {!usageStatsOn && (
          <p className="settings-note" style={{ lineHeight: 1.5, margin: 0 }}>
            {TRANSLATIONS[language].settings.disabledNothingIsRecordedAndSavedHistoryWas}
          </p>
        )}
      </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsStatsTab.settingsCards = true;

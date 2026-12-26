import { BarChart3, Info, RotateCcw } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import type { UsageStats } from '../types';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsSwitchRow } from './SettingsPrimitives';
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
        <div className="settings-option-stack">
          <SettingsSwitchRow
            icon={<BarChart3 />}
            name={TRANSLATIONS[language].settings.countStatistics}
            help={TRANSLATIONS[language].settings.opensAndActiveDays}
            checked={usageStatsOn}
            onToggle={(next) => handleToggleUsageStats(next)}
            className="settings-switch-row settings-data-row"
          />

          {usageStatsOn && (
            !usageStats ? (
              <div className="settings-option-stack">
                <button
                  type="button"
                  className="btn btn-ghost settings-row-button"
                  onClick={handleLoadUsageStats}
                  disabled={usageLoading}
                >
                  <BarChart3 size={14} />
                  {usageLoading
                    ? (TRANSLATIONS[language].settings.calculating)
                    : (TRANSLATIONS[language].settings.showStatistics)}
                </button>
                {usageError && (
                  <div className="settings-error-note" role="alert">
                    {TRANSLATIONS[language].settings.couldNotCalculate}
                  </div>
                )}
              </div>
            ) : (
              <>
                <UsageTiles stats={usageStats} language={language} />
                <div className="settings-row-actions">
                  <button
                    type="button"
                    className="btn btn-ghost settings-row-button"
                    onClick={handleHideUsageStats}
                  >
                    {TRANSLATIONS[language].editor.hide}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost settings-row-button"
                    onClick={handleResetUsageStats}
                  >
                    <RotateCcw size={14} />
                    {TRANSLATIONS[language].settings.resetStatistics}
                  </button>
                </div>
              </>
            )
          )}
        </div>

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

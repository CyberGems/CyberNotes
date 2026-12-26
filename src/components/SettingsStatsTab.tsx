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
  handleResetUsageStats: () => void;
}

/** Statistics tab: all-time cumulative totals and reset. */
export function SettingsStatsTab({
  language, usageStatsOn, handleToggleUsageStats, usageStats, usageLoading, usageError,
  handleLoadUsageStats, handleResetUsageStats,
}: SettingsStatsTabProps) {
  const privacyTip = TRANSLATIONS[language].settings.yourStatsNeverLeaveThisAppNoAccounts;
  return (
    <div className="settings-card">
      <SettingsHeading icon={<BarChart3 />}>
        {TRANSLATIONS[language].settings.cumulativeRecord}
        <Tooltip label={privacyTip} placement="top">
          <button
            type="button"
            className="settings-info-button"
            aria-label={privacyTip}
          >
            <Info size={13} />
          </button>
        </Tooltip>
      </SettingsHeading>
      <div className="settings-option-stack">
        <SettingsSwitchRow
          icon={<BarChart3 />}
          name={TRANSLATIONS[language].settings.trackActivity}
          help={TRANSLATIONS[language].settings.trackActivityDescription}
          checked={usageStatsOn}
          onToggle={(next) => handleToggleUsageStats(next)}
          className="settings-switch-row settings-data-row"
        />

        {usageStatsOn && usageError && (
          <div className="settings-error-note" role="alert">
            {TRANSLATIONS[language].settings.couldNotCalculate}
          </div>
        )}

        {usageStatsOn && (
          usageStats ? (
            <>
              <UsageTiles stats={usageStats} language={language} />
              <div className="settings-row-actions">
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
          ) : usageError ? (
            <button
              type="button"
              className="btn btn-ghost settings-row-button"
              onClick={handleLoadUsageStats}
              disabled={usageLoading}
            >
              <BarChart3 size={14} />
              {usageLoading
                ? TRANSLATIONS[language].settings.calculating
                : TRANSLATIONS[language].settings.retry}
            </button>
          ) : null
        )}

        {!usageStatsOn && (
          <p className="settings-note settings-note-block">
            {TRANSLATIONS[language].settings.disabledNothingIsRecordedAndSavedHistoryWas}
          </p>
        )}
      </div>
    </div>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsStatsTab.settingsCards = true;

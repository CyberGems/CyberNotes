import type { InputContextMenu } from '../hooks/useInputContextMenu';
import { Archive, Clock3, Database, Download, FolderOpen, HardDrive, History, RotateCcw, Trash2, Upload } from 'lucide-react';
import { TRANSLATIONS, fill, type Language } from '../languages';
import type { DialogOptions } from './ConfirmDialog';
import CustomSelect from './CustomSelect';
import { SettingsHeading, SettingsRow, SettingsSwitchRow } from './SettingsPrimitives';
import { formatBackupDate } from './settingsFormat';

export interface SettingsMaintenanceTabProps {
  encrypted: boolean;
  inputMenu: InputContextMenu;
  backupSecret: string;
  setBackupSecret: (value:string) => void;
  language: Language;
  showDialog: (options: DialogOptions) => Promise<boolean>;
  autoBackupEnabled: boolean;
  handleToggleAutoBackup: (val: boolean) => void;
  autoBackupHours: string;
  handleAutoBackupHours: (val: string) => void;
  autoBackupKeep: string;
  handleAutoBackupKeep: (val: string) => void;
  autoBackupLast: string | null;
  backupBusy: boolean;
  handleBackupNow: () => void | Promise<void>;
  restoreBusy: boolean;
  handleOpenRestorePicker: () => void | Promise<void>;
  backupFolder: string;
  handlePickBackupFolder: () => void | Promise<void>;
  handleResetBackupFolder: () => void | Promise<void>;
}

/** Backup and data tab: export/import, scheduled backups, folders and danger zone. */
export function SettingsMaintenanceTab({
  encrypted, inputMenu, backupSecret, setBackupSecret, language, showDialog, autoBackupEnabled, handleToggleAutoBackup,
  autoBackupHours, handleAutoBackupHours, autoBackupKeep, handleAutoBackupKeep, autoBackupLast,
  backupBusy, handleBackupNow, restoreBusy, handleOpenRestorePicker,
  backupFolder, handlePickBackupFolder, handleResetBackupFolder,
}: SettingsMaintenanceTabProps) {
  return (
    <>
        {/* Card 1: Copias de seguridad (Exportar / Importar) */}
        <div className="settings-card">
          <SettingsHeading icon={<Database />}>
            {TRANSLATIONS[language].settings.manualBackup}
          </SettingsHeading>
          <p className="settings-card-desc">
            {encrypted ? TRANSLATIONS[language].security.backupHelp : TRANSLATIONS[language].settings.exportOrRestoreAllYourNotesFoldersAnd}
          </p>

          <label className="settings-card-desc" style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
            {TRANSLATIONS[language].security.backupSecret}
            <input className="input" type="password" autoComplete="off" value={backupSecret}
              onContextMenu={inputMenu.onContextMenu} onChange={event => setBackupSecret(event.target.value)} />
          </label>
          <div className="settings-option-stack">
            <SettingsRow
              name={TRANSLATIONS[language].settings.exportBackup2}
              help={encrypted ? TRANSLATIONS[language].security.enabled : TRANSLATIONS[language].settings.createAPortableJSONFileWithNotesFolders}
            >
              <button
                type="button"
                className="btn btn-ghost settings-row-button"
                onClick={async () => {
                  const ok = await window.cyberNotesAPI.exportData();
                  if (ok) await showDialog({
                    variant: 'success',
                    title: TRANSLATIONS[language].settings.exportComplete,
                    message: TRANSLATIONS[language].settings.dataSuccessfullyExportedIncludingTheImages,
                  });
                }}
              >
                <Upload size={15} />
                {TRANSLATIONS[language].settings.export}
              </button>
            </SettingsRow>

            <SettingsRow
              name={TRANSLATIONS[language].settings.importBackup2}
              help={TRANSLATIONS[language].settings.mergeNotesAndFoldersFromAPreviousJSON}
            >
              <button
                type="button"
                className="btn btn-ghost settings-row-button"
                onClick={async () => {
                  const proceed = await showDialog({
                    variant: 'warning',
                    confirm: true,
                    title: TRANSLATIONS[language].settings.importBackup3,
                    message: TRANSLATIONS[language].settings.importingABackupWillMergeDataWithCurrent,
                  });
                  if (!proceed) return;
                  const ok = await window.cyberNotesAPI.importData(backupSecret || undefined);
                  if (ok === false) {
                    await showDialog({
                      variant: 'warning',
                      title: TRANSLATIONS[language].settings.importBackup3,
                      message: TRANSLATIONS[language].security.invalidBackup,
                    });
                  } else if (ok) {
                    await showDialog({
                      variant: 'success',
                      title: TRANSLATIONS[language].settings.importComplete,
                      message: TRANSLATIONS[language].settings.dataSuccessfullyImportedTheApplicationWillReload,
                    });
                    window.location.reload();
                  }
                }}
              >
                <Download size={15} />
                {TRANSLATIONS[language].settings.import}
              </button>
            </SettingsRow>
          </div>
        </div>

        {/* Card 2: Respaldo automático programado */}
        <div className="settings-card">
          <SettingsHeading icon={<Archive />}>
            {TRANSLATIONS[language].settings.automaticBackups}
          </SettingsHeading>
          <p className="settings-card-desc">
            {encrypted ? TRANSLATIONS[language].security.backupHelp : TRANSLATIONS[language].settings.createsBackupsInTheBackupsFolderOnA}
          </p>

          <div className="settings-option-stack">
            <SettingsSwitchRow
              icon={<Archive />}
              name={TRANSLATIONS[language].settings.scheduledBackup}
              help={TRANSLATIONS[language].settings.createCopiesAutomaticallyInTheBackground}
              checked={autoBackupEnabled}
              onToggle={(next) => handleToggleAutoBackup(next)}
              className="settings-switch-row settings-data-row"
            />

            <SettingsRow
              icon={<Clock3 />}
              name={TRANSLATIONS[language].settings.frequency}
              help={TRANSLATIONS[language].settings.howOftenACopyIsCreated}
            >
              <CustomSelect
                ariaLabel={TRANSLATIONS[language].settings.backupFrequency}
                value={autoBackupHours}
                onChange={(val) => handleAutoBackupHours(val)}
                options={[
                  { value: '6', label: TRANSLATIONS[language].settings.every6Hours },
                  { value: '12', label: TRANSLATIONS[language].settings.every12Hours },
                  { value: '24', label: TRANSLATIONS[language].settings.everyDay },
                  { value: '168', label: TRANSLATIONS[language].settings.everyWeek },
                ]}
                disabled={!autoBackupEnabled}
                className="settings-row-select"
              />
            </SettingsRow>

            <SettingsRow
              icon={<Database />}
              name={TRANSLATIONS[language].settings.copiesKept}
              help={TRANSLATIONS[language].settings.oldestOnesAreDeletedAutomatically}
            >
              <CustomSelect
                ariaLabel={TRANSLATIONS[language].settings.copiesKept}
                value={autoBackupKeep}
                onChange={(val) => handleAutoBackupKeep(val)}
                options={[
                  { value: '1', label: '1' },
                  { value: '3', label: '3' },
                  { value: '5', label: '5' },
                  { value: '7', label: '7' },
                ]}
                disabled={!autoBackupEnabled}
                className="settings-row-select"
              />
            </SettingsRow>

            <SettingsRow
              icon={<History />}
              name={TRANSLATIONS[language].settings.lastBackup}
              help={formatBackupDate(autoBackupLast, language)}
            >
              <div className="settings-row-actions">
                <button
                  type="button"
                  className="btn btn-ghost settings-row-button"
                  onClick={handleBackupNow}
                  disabled={backupBusy}
                >
                  <Upload size={15} />
                  {backupBusy
                    ? (TRANSLATIONS[language].settings.backingUp)
                    : (TRANSLATIONS[language].settings.backUpNow)}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost settings-row-button"
                  onClick={handleOpenRestorePicker}
                  disabled={restoreBusy || backupBusy}
                >
                  <RotateCcw size={15} />
                  {restoreBusy
                    ? (TRANSLATIONS[language].settings.restoring)
                    : (TRANSLATIONS[language].settings.restore)}
                </button>
              </div>
            </SettingsRow>

            <SettingsRow
              icon={<FolderOpen />}
              name={TRANSLATIONS[language].settings.backupsFolder}
              note={backupFolder
                ? backupFolder
                : (TRANSLATIONS[language].settings.defaultCyberNotesDataFolder)}
              className="settings-data-row-stack"
            >
              <div className="settings-row-actions">
                <button
                  type="button"
                  className="btn btn-ghost settings-row-button"
                  onClick={() => window.cyberNotesAPI.openBackupsFolder()}
                >
                  <FolderOpen size={15} />
                  {TRANSLATIONS[language].settings.openFolder}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost settings-row-button"
                  onClick={handlePickBackupFolder}
                >
                  <FolderOpen size={15} />
                  {TRANSLATIONS[language].settings.change}
                </button>
                {backupFolder && (
                  <button
                    type="button"
                    className="btn btn-ghost settings-row-button"
                    onClick={handleResetBackupFolder}
                  >
                    {TRANSLATIONS[language].settings.useDefault}
                  </button>
                )}
              </div>
            </SettingsRow>
          </div>
        </div>

        {/* Card 3: Almacenamiento Local */}
        <div className="settings-card">
          <SettingsHeading icon={<HardDrive />}>
            {TRANSLATIONS[language].settings.localStorage}
          </SettingsHeading>
          <p className="settings-card-desc">
            {TRANSLATIONS[language].settings.cyberNotesStoresAllYourInformationLocallyOnYour}
          </p>

          <div className="settings-option-stack">
            <SettingsRow
              name={TRANSLATIONS[language].settings.applicationDataFolder}
              help={TRANSLATIONS[language].settings.directlyAccessSQLiteDatabaseFilesAndLocalImages}
            >
              <button
                type="button"
                className="btn btn-ghost settings-row-button"
                onClick={() => window.cyberNotesAPI.openDataFolder()}
              >
                <FolderOpen size={15} />
                {TRANSLATIONS[language].settings.openFolder}
              </button>
            </SettingsRow>
          </div>
        </div>

        {/* Card 4: Danger Zone */}
        <div className="settings-card">
          <SettingsHeading icon={<RotateCcw />} tone="danger">
            {TRANSLATIONS[language].settings.dangerZone}
          </SettingsHeading>
          <p className="settings-card-desc">
            {TRANSLATIONS[language].settings.irreversibleActionsResetAppPreferencesOrPermanentlyDelete}
          </p>

          <div className="settings-option-stack">
            <SettingsRow
              name={TRANSLATIONS[language].settings.resetToFactoryDefaults}
              help={TRANSLATIONS[language].settings.themeInterfaceShortcutsAndPreferencesWillReturnTo}
            >
              <button
                type="button"
                className="btn btn-danger settings-row-button"
                onClick={async () => {
                  const proceed = await showDialog({
                    variant: 'warning',
                    confirm: true,
                    title: TRANSLATIONS[language].settings.resetSettings,
                    message: TRANSLATIONS[language].settings.areYouSureYouWantToResetAll,
                  });
                  if (!proceed) return;
                  await window.cyberNotesAPI.resetSettings?.();
                  window.location.reload();
                }}
              >
                <RotateCcw size={15} />
                {TRANSLATIONS[language].settings.reset}
              </button>
            </SettingsRow>

            <SettingsRow
              name={TRANSLATIONS[language].settings.deleteAllData}
              help={TRANSLATIONS[language].settings.deletesNotesFoldersStickyNotesImagesStatisticsAnd}
              className="settings-data-row-danger"
            >
              <button
                type="button"
                className="btn btn-danger settings-row-button"
                onClick={async () => {
                  const result = await window.cyberNotesAPI.wipeAllData?.();
                  if (result?.cancelled) return;
                  if (!result?.ok) {
                    await showDialog({
                      variant: 'warning',
                      title: TRANSLATIONS[language].settings.deleteAllData,
                      message: fill(TRANSLATIONS[language].settings.theDataCouldNotBeDeletedValue1, { value1: result?.error ? ` (${result.error})` : '' }),
                    });
                    return;
                  }
                  window.location.reload();
                }}
              >
                <Trash2 size={15} />
                {TRANSLATIONS[language].settings.deleteAll}
              </button>
            </SettingsRow>
          </div>
        </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsMaintenanceTab.settingsCards = true;

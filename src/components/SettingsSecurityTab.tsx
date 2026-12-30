import { Check, Eye, EyeOff, KeyRound, Lock, LockKeyhole, RotateCcw, Save, Shield, ShieldCheck, Trash2 } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../languages';
import type { InputContextMenu } from '../hooks/useInputContextMenu';
import CustomSelect from './CustomSelect';
import Tooltip from './Tooltip';
import { SettingsHeading, SettingsRow } from './SettingsPrimitives';
import { SettingsSearchItem } from './SettingsSearch';
import { AccessLogCard } from './SettingsCards';

export interface SettingsSecurityTabProps {
  language: Language;
  onClose: () => void;
  onLock: () => void;
  inputMenu: InputContextMenu;
  encrypted: boolean;
  toggleEncryption: () => Promise<void>;
  hasPassword: boolean;
  authMethod: 'password' | 'pin';
  setAuthMethod: (value: 'password' | 'pin') => void;
  showPwd: boolean;
  setShowPwd: (value: boolean) => void;
  currentPwd: string;
  setCurrentPwd: (value: string) => void;
  storedMethod: 'password' | 'pin' | null;
  newPwd: string;
  setNewPwd: (value: string) => void;
  confirmPwd: string;
  setConfirmPwd: (value: string) => void;
  pwdMessage: string;
  pwdError: boolean;
  pwdLoading: boolean;
  handleSetPassword: () => void | Promise<void>;
  handleRemovePassword: () => void | Promise<void>;
  recHas: boolean;
  recHint: string;
  setRecHint: (value: string) => void;
  recMessage: string;
  recError: boolean;
  recLoading: boolean;
  handleGenerateRecoveryCode: () => void | Promise<void>;
  handleSaveHint: () => void | Promise<void>;
  autoLockMinutes: number;
  onAutoLockChange: (v: number) => void;
}

/** Security tab: lock password or PIN, recovery code, access log and auto-lock. */
export function SettingsSecurityTab({
  encrypted, toggleEncryption, language, onClose, onLock, inputMenu, hasPassword, authMethod, setAuthMethod, showPwd, setShowPwd,
  currentPwd, setCurrentPwd, storedMethod, newPwd, setNewPwd, confirmPwd, setConfirmPwd,
  pwdMessage, pwdError, pwdLoading, handleSetPassword, handleRemovePassword,
  recHas, recHint, setRecHint, recMessage, recError, recLoading,
  handleGenerateRecoveryCode, handleSaveHint, autoLockMinutes, onAutoLockChange,
}: SettingsSecurityTabProps) {
  return (
    <>
      <div className="settings-card">
        <SettingsHeading icon={<LockKeyhole />}>
          {TRANSLATIONS[language].lockScreen.placeholderPassword}
        </SettingsHeading>
        <p className="settings-card-desc">
          {encrypted ? TRANSLATIONS[language].security.enabled : hasPassword
            ? (TRANSLATIONS[language].settings.thePasswordProtectsAccessToTheAppEnter)
            : (TRANSLATIONS[language].settings.thePasswordProtectsAccessToTheAppSet)}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-secondary)' }}>
            {!encrypted && <><span>{TRANSLATIONS[language].settings.unlockMethod}</span>
            <CustomSelect
              value={authMethod}
              onChange={(val) => setAuthMethod(val === 'pin' ? 'pin' : 'password')}
              options={[
                { value: 'password', label: TRANSLATIONS[language].lockScreen.placeholderPassword },
                { value: 'pin', label: TRANSLATIONS[language].settings.pIN4To8Digits },
              ]}
              ariaLabel={TRANSLATIONS[language].settings.unlockMethod}
            /></>}
          </div>
          {hasPassword && (
            <div style={{ position: 'relative' }}>
              <input
                type={showPwd ? 'text' : 'password'}
                value={currentPwd}
                onChange={e => setCurrentPwd(storedMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
                inputMode={storedMethod === 'pin' ? 'numeric' : undefined}
                placeholder={storedMethod === 'pin'
                  ? (TRANSLATIONS[language].settings.currentPIN)
                  : (TRANSLATIONS[language].settings.currentPassword)}
                aria-label={storedMethod === 'pin'
                  ? (TRANSLATIONS[language].settings.currentPIN)
                  : (TRANSLATIONS[language].settings.currentPassword)}
                className="input"
                style={{ paddingRight: 36 }}
                onContextMenu={inputMenu.onContextMenu}
              />
              <button
                type="button"
                className="btn-icon"
                onClick={() => setShowPwd(!showPwd)}
                aria-label={showPwd
                  ? TRANSLATIONS[language].lockScreen.hidePassword
                  : TRANSLATIONS[language].lockScreen.showPassword}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}
              >
                {showPwd ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              </button>
            </div>
          )}

          <input
            type={showPwd ? 'text' : 'password'}
            value={newPwd}
            onChange={e => setNewPwd(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
            inputMode={authMethod === 'pin' ? 'numeric' : undefined}
            placeholder={authMethod === 'pin'
              ? (TRANSLATIONS[language].lockScreen.newPIN4To8Digits)
              : (TRANSLATIONS[language].lockScreen.recoveryNewPassword)}
            aria-label={authMethod === 'pin'
              ? (TRANSLATIONS[language].lockScreen.newPIN4To8Digits)
              : (TRANSLATIONS[language].lockScreen.recoveryNewPassword)}
            className="input"
            onContextMenu={inputMenu.onContextMenu}
          />

          <input
            type={showPwd ? 'text' : 'password'}
            value={confirmPwd}
            onChange={e => setConfirmPwd(authMethod === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 8) : e.target.value)}
            inputMode={authMethod === 'pin' ? 'numeric' : undefined}
            placeholder={authMethod === 'pin'
              ? (TRANSLATIONS[language].lockScreen.confirmPIN)
              : (TRANSLATIONS[language].lockScreen.recoveryConfirmPassword)}
            aria-label={authMethod === 'pin'
              ? (TRANSLATIONS[language].lockScreen.confirmPIN)
              : (TRANSLATIONS[language].lockScreen.recoveryConfirmPassword)}
            className="input"
            onKeyDown={e => { if (e.key === 'Enter') handleSetPassword(); }}
            onContextMenu={inputMenu.onContextMenu}
          />

          {pwdMessage && (
            <div role={pwdError ? 'alert' : 'status'} className={`settings-status-note${pwdError ? ' is-error' : ''}`}>
              {pwdMessage}
            </div>
          )}

          <div className="settings-row-actions" style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-primary"
              onClick={handleSetPassword}
              disabled={pwdLoading}
              style={{ flex: 1, gap: 6 }}
            >
              <Lock size={14} />
              {pwdLoading
                ? (TRANSLATIONS[language].editor.saving)
                : (authMethod === 'pin'
                  ? (TRANSLATIONS[language].settings.savePIN)
                  : (TRANSLATIONS[language].security.savePassword))}
            </button>
            {hasPassword && !encrypted && (
              <Tooltip
                label={TRANSLATIONS[language].settings.deletePassword}
                placement="top"
              >
              <button
                className="btn btn-danger"
                onClick={handleRemovePassword}
                aria-label={TRANSLATIONS[language].settings.deletePassword}
                style={{ gap: 6 }}
              >
                <Trash2 size={14} />
                {TRANSLATIONS[language].security.removePassword}
              </button>
              </Tooltip>
            )}
          </div>
        </div>

        <div className="settings-option-stack" style={{ marginTop: 14 }}>
          <SettingsRow name={TRANSLATIONS[language].security.encryption}
            help={encrypted ? TRANSLATIONS[language].security.encryptedHelp : TRANSLATIONS[language].security.setupHelp}>
            <button type="button" className="btn btn-ghost settings-row-button"
              disabled={!hasPassword || storedMethod === 'pin' || pwdLoading || recLoading}
              onClick={toggleEncryption}>
              <ShieldCheck size={15} />
              {encrypted ? TRANSLATIONS[language].security.disableEncryption : TRANSLATIONS[language].security.enableEncryption}
            </button>
          </SettingsRow>
        </div>

        {hasPassword && (
          <>
            <div style={{ height: 1, background: 'var(--border)', margin: '14px 0' }} />

            <button
              className="btn btn-ghost"
              onClick={() => { onClose(); onLock(); }}
              style={{ gap: 8, fontSize: 'calc(13px * var(--ui-scale))', justifyContent: 'flex-start', width: '100%', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
            >
              <Lock size={14} />
              {TRANSLATIONS[language].security.lockAppNow}
            </button>
          </>
        )}
      </div>

      <div className="settings-card">
        <SettingsHeading icon={<KeyRound />}>
          {TRANSLATIONS[language].lockScreen.recoveryCodePlaceholder}
        </SettingsHeading>
        <p className="settings-card-desc">
          {TRANSLATIONS[language].settings.ifYouForgetYourPasswordThisCodeIs}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {!hasPassword && (
            <p className="settings-copy" style={{ lineHeight: 1.5, margin: 0 }}>
              {TRANSLATIONS[language].settings.setAPasswordOrPINAboveFirstTo}
            </p>
          )}

          {hasPassword && !recHas && (
            <button
              className="btn btn-ghost"
              onClick={handleGenerateRecoveryCode}
              disabled={recLoading}
              style={{ gap: 6, justifyContent: 'flex-start', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
            >
              <KeyRound size={14} />
              {TRANSLATIONS[language].settings.generateRecoveryCode}
            </button>
          )}

          {recHas && (
            <>
              <div style={{ fontSize: 12, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Check size={14} />
                {TRANSLATIONS[language].settings.recoveryCodeConfigured}
              </div>
              <button
                className="btn btn-ghost"
                onClick={handleGenerateRecoveryCode}
                disabled={recLoading}
                style={{ gap: 6, justifyContent: 'flex-start', fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)' }}
              >
                <RotateCcw size={14} />
                {TRANSLATIONS[language].settings.regenerateCode}
              </button>
            </>
          )}

          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

          <input
            value={recHint}
            onChange={e => setRecHint(e.target.value)}
            maxLength={120}
            placeholder={TRANSLATIONS[language].settings.optionalHintShownAtLogin}
            aria-label={TRANSLATIONS[language].settings.passwordHint}
            className="input"
            onContextMenu={inputMenu.onContextMenu}
          />
          <button
            className="btn btn-ghost"
            onClick={handleSaveHint}
            disabled={recLoading}
            style={{ gap: 6, alignSelf: 'flex-start', fontSize: 12, border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', background: 'var(--bg-surface)', padding: '6px 12px' }}
          >
            <Save size={14} />
            {TRANSLATIONS[language].settings.saveHint}
          </button>

          {recMessage && (
            <div role={recError ? 'alert' : 'status'} className={`settings-status-note${recError ? ' is-error' : ''}`}>
              {recMessage}
            </div>
          )}
        </div>
      </div>

      <SettingsSearchItem searchText={TRANSLATIONS[language].settings.accessLogHistoryLocksUnlocksSecurity}>
        <AccessLogCard language={language} />
      </SettingsSearchItem>

      <div className="settings-card">
        <SettingsHeading icon={<ShieldCheck />}>
          {TRANSLATIONS[language].security.autoLockTitle}
        </SettingsHeading>
        <div className="settings-option-stack">
          <SettingsRow
            icon={<Shield />}
            name={TRANSLATIONS[language].settings.inactivityTimeout}
          >
            <CustomSelect
              value={autoLockMinutes}
              onChange={(val) => onAutoLockChange(parseInt(val, 10))}
              options={[
                { value: '0', label: TRANSLATIONS[language].security.autoLockOptions.never },
                { value: '1', label: TRANSLATIONS[language].security.autoLockOptions.m1 },
                { value: '5', label: TRANSLATIONS[language].security.autoLockOptions.m5 },
                { value: '15', label: TRANSLATIONS[language].security.autoLockOptions.m15 },
                { value: '30', label: TRANSLATIONS[language].security.autoLockOptions.m30 },
                { value: '60', label: TRANSLATIONS[language].security.autoLockOptions.h1 },
                { value: '120', label: TRANSLATIONS[language].security.autoLockOptions.h2 },
                { value: '240', label: TRANSLATIONS[language].security.autoLockOptions.h4 },
                { value: '480', label: TRANSLATIONS[language].security.autoLockOptions.h8 },
                { value: '720', label: TRANSLATIONS[language].security.autoLockOptions.h12 },
                { value: '1440', label: TRANSLATIONS[language].security.autoLockOptions.h24 },
              ]}
              ariaLabel={TRANSLATIONS[language].security.autoLockTitle}
              className="settings-row-select"
            />
          </SettingsRow>
          <p className="settings-note">
            {TRANSLATIONS[language].settings.theApplicationWillLockAutomaticallyIfNoMouse}
          </p>
        </div>
      </div>
    </>
  );
}
// Lets SettingsSearch expand this tab and index each of its cards.
SettingsSecurityTab.settingsCards = true;

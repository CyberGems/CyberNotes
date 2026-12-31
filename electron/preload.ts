import type { Language } from '../src/languages';
import type { ContextMenuData } from '../src/types';
import { contextBridge, ipcRenderer } from 'electron';

// ─── CyberNotes API Bridge ─────────────────────────────────────────────────
// Expone funciones seguras al renderer (React)

contextBridge.exposeInMainWorld('cyberNotesAPI', {
  // Small, synchronous preference read so the HTML loader has no theme flash.
  getStartupAppearance: () => ipcRenderer.sendSync('appearance:get-startup'),
  // -- Ventana --
  windowMinimize: () => ipcRenderer.invoke('window-minimize'),
  windowMaximizeToggle: () => ipcRenderer.invoke('window-maximize-toggle'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onMaximizedState: (callback: (isMax: boolean) => void) => {
    const listener = (_e: any, isMax: boolean) => callback(isMax);
    ipcRenderer.on('window:maximized-state', listener);
    return () => ipcRenderer.removeListener('window:maximized-state', listener);
  },
  windowClose: () => ipcRenderer.invoke('window-close'),
  windowForceClose: () => ipcRenderer.invoke('window-force-close'),
  openDevTools: () => ipcRenderer.invoke('open-dev-tools'),
  openDataFolder: () => ipcRenderer.invoke('open-data-folder'),
  openLogsFolder: () => ipcRenderer.invoke('open-logs-folder'),
  reportRendererError: (message: string) => ipcRenderer.invoke('log:renderer-error', message),
  replaceMisspelling: (word: string) => ipcRenderer.invoke('replace-misspelling', word),
  addToDictionary: (word: string) => ipcRenderer.invoke('add-to-dictionary', word),
  listDictionaryWords: () => ipcRenderer.invoke('spell:listWords'),
  removeDictionaryWord: (word: string) => ipcRenderer.invoke('spell:removeWord', word),
  getSpellState: () => ipcRenderer.invoke('spell:getState'),
  setSpellState: (patch: { enabled?: boolean; languages?: string[] }) => ipcRenderer.invoke('spell:setState', patch),
  writeImageToClipboard: (url: string) => ipcRenderer.invoke('clipboard:writeImage', url),
  unlockCapsLock: () => ipcRenderer.invoke('unlock-caps-lock'),
  checkCapsLock: () => ipcRenderer.invoke('check-caps-lock'),
  checkNumLock: () => ipcRenderer.invoke('check-num-lock'),
  checkScrollLock: () => ipcRenderer.invoke('check-scroll-lock'),
  checkInsertLock: () => ipcRenderer.invoke('check-insert-lock'),
  toggleCapsLock: () => ipcRenderer.invoke('toggle-caps-lock'),
  toggleNumLock: () => ipcRenderer.invoke('toggle-num-lock'),
  toggleInsertLock: () => ipcRenderer.invoke('toggle-insert-lock'),
  onContextMenuData: (callback: (data: ContextMenuData) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: ContextMenuData) => callback(data);
    ipcRenderer.on('context-menu-data', listener);
    return () => ipcRenderer.removeListener('context-menu-data', listener);
  },
  onStatusBarUrl: (callback: (url: string) => void) => {
    const listener = (_e: any, url: string) => callback(url);
    ipcRenderer.on('status-bar-url', listener);
    return () => ipcRenderer.removeListener('status-bar-url', listener);
  },
  onSettingChanged: (callback: (data: { key: string, value: string }) => void) => {
    const listener = (_e: any, data: any) => callback(data);
    ipcRenderer.on('setting-changed', listener);
    return () => ipcRenderer.removeListener('setting-changed', listener);
  },
  onLockKeyChanged: (callback: (change: { key: 'caps' | 'num' | 'scroll' | 'insert'; active: boolean }) => void) => {
    const listener = (_e: any, change: { key: 'caps' | 'num' | 'scroll' | 'insert'; active: boolean }) => callback(change);
    ipcRenderer.on('lock-key-changed', listener);
    return () => ipcRenderer.removeListener('lock-key-changed', listener);
  },
  onOpenSettings: (callback: (tab?: string, focus?: string) => void) => {
    const listener = (_e: any, tab?: string, focus?: string) => callback(tab, focus);
    ipcRenderer.on('open-settings', listener);
    return () => ipcRenderer.removeListener('open-settings', listener);
  },
  previewLockKeyToast: (key?: string, active?: boolean) => ipcRenderer.invoke('toast:preview', key, active),
  onLockToastPreviewStep: (callback: (step: { key: string; active: boolean }) => void) => {
    const listener = (_e: any, step: { key: string; active: boolean }) => callback(step);
    ipcRenderer.on('lock-toast-preview-step', listener);
    return () => ipcRenderer.removeListener('lock-toast-preview-step', listener);
  },
  getToastTargetDisplay: () => ipcRenderer.invoke('toast:get-target-display'),
  setLockToastAnchor: (anchor: string) => ipcRenderer.invoke('toast:set-anchor', anchor),
  previewLockToastPosition: () => ipcRenderer.invoke('toast:preview-position'),
  onOpenAbout: (callback: (opts?: { checkUpdates?: boolean }) => void) => {
    const listener = (_e: any, opts?: { checkUpdates?: boolean }) => callback(opts);
    ipcRenderer.on('open-about', listener);
    return () => ipcRenderer.removeListener('open-about', listener);
  },
  showTrayPinTip: () => ipcRenderer.invoke('tray-pin-tip:show'),
  onOpenShortcuts: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('open-shortcuts', listener);
    return () => ipcRenderer.removeListener('open-shortcuts', listener);
  },
  onConfirmUnsavedExit: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('confirm-unsaved-exit', listener);
    return () => ipcRenderer.removeListener('confirm-unsaved-exit', listener);
  },
  respondUnsavedExit: (discard: boolean) => ipcRenderer.invoke('confirm-unsaved-exit-response', discard),
  onConfirmFirstClose: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('confirm-first-close', listener);
    return () => ipcRenderer.removeListener('confirm-first-close', listener);
  },
  respondFirstClose: (action: 'tray' | 'quit', remember: boolean) =>
    ipcRenderer.invoke('first-close-choice', action, remember),

  // -- Session lock (privacy: no note flash from tray after idle) --
  reportActivity: () => ipcRenderer.invoke('session:activity'),
  setSessionLocked: (locked: boolean) => ipcRenderer.invoke('session:set-locked', locked),
  isSessionLocked: () => ipcRenderer.invoke('session:is-locked'),
  unlockSession: (password: string) => ipcRenderer.invoke('session:unlock', password),
  onForceLock: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('session:force-lock', listener);
    return () => ipcRenderer.removeListener('session:force-lock', listener);
  },
  onShieldEnable: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('session:shield-enable', listener);
    return () => ipcRenderer.removeListener('session:shield-enable', listener);
  },
  onShieldDisable: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('session:shield-disable', listener);
    return () => ipcRenderer.removeListener('session:shield-disable', listener);
  },

  // -- Auth --
  hasPassword: () => ipcRenderer.invoke('auth:hasPassword'),
  listAccessLog: () => ipcRenderer.invoke('security:listAccessLog'),
  clearAccessLog: () => ipcRenderer.invoke('security:clearAccessLog'),
  setPassword: (password: string, method?: string, currentSecret?: string) => ipcRenderer.invoke('auth:setPassword', password, method, currentSecret),
  verifyPassword: (password: string) => ipcRenderer.invoke('auth:verifyPassword', password),
  retryAfter: () => ipcRenderer.invoke('auth:retryAfter'),
  removePassword: (currentSecret?: string) => ipcRenderer.invoke('auth:removePassword', currentSecret),
  generateRecoveryCode: () => ipcRenderer.invoke('auth:generateRecoveryCode'),
  hasRecoveryCode: () => ipcRenderer.invoke('auth:hasRecoveryCode'),
  setRecoveryCode: (code: string, secret: string) => ipcRenderer.invoke('auth:setRecoveryCode', code, secret),
  verifyRecoveryCode: (code: string) => ipcRenderer.invoke('auth:verifyRecoveryCode', code),
  resetPasswordWithRecoveryCode: (code: string, password: string, method?: string) =>
    ipcRenderer.invoke('auth:resetPasswordWithRecoveryCode', code, password, method),
  getUsageStats: () => ipcRenderer.invoke('stats:getUsage'),
  purgeUsageStats: () => ipcRenderer.invoke('stats:purgeUsage'),

  // -- Version history --
  listRevisions: (noteId: string) => ipcRenderer.invoke('revisions:list', noteId),
  getRevision: (id: number) => ipcRenderer.invoke('revisions:get', id),
  restoreRevision: (noteId: string, revisionId: number) => ipcRenderer.invoke('revisions:restore', noteId, revisionId),

  // -- Unsaved Changes --
  setUnsavedChanges: (val: boolean) => ipcRenderer.invoke('window:unsavedChanges:set', val),

  // -- Settings --
  getSetting: (key: string) => ipcRenderer.invoke('settings:get', key),
  getSettings: (keys: string[]) => ipcRenderer.invoke('settings:getMany', keys),
  finishOnboarding: (options: { language: Language; theme: string; name: string; protection?: import('../src/types').WelcomeProtection }) => ipcRenderer.invoke('onboarding:finish', options),
  setSetting: (key: string, value: string) => ipcRenderer.invoke('settings:set', key, value),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  wipeAllData: () => ipcRenderer.invoke('data:wipe-all'),
  setAutoStart: (enable: boolean) => ipcRenderer.invoke('settings:setAutoStart', enable),
  getAutoStart: () => ipcRenderer.invoke('settings:getAutoStart'),

  // -- Folders --
  getFolders: () => ipcRenderer.invoke('folders:getAll'),
  createFolder: (folder: any) => ipcRenderer.invoke('folders:create', folder),
  updateFolder: (folder: any) => ipcRenderer.invoke('folders:update', folder),
  deleteFolder: (id: string) => ipcRenderer.invoke('folders:delete', id),

  // -- Notes --
  getAllNotes: () => ipcRenderer.invoke('notes:getAll'),
  getNotesByFolder: (folderId: string | null) => ipcRenderer.invoke('notes:getByFolder', folderId),
  getNoteById: (id: string) => ipcRenderer.invoke('notes:getById', id),
  saveNote: (note: any) => ipcRenderer.invoke('notes:save', note),
  getDrafts: () => ipcRenderer.invoke('drafts:getAll'),
  saveDraft: (draft: any, flushNow = false) => ipcRenderer.invoke('drafts:save', draft, flushNow),
  deleteDraft: (noteId: string) => ipcRenderer.invoke('drafts:delete', noteId),
  deleteNote: (id: string) => ipcRenderer.invoke('notes:delete', id),
  searchNotes: (query: string) => ipcRenderer.invoke('notes:search', query),
  getTrashNotes: () => ipcRenderer.invoke('notes:getTrash'),
  searchTrashNotes: (query: string) => ipcRenderer.invoke('notes:searchTrash', query),
  getTrashCount: () => ipcRenderer.invoke('notes:getTrashCount'),
  restoreNote: (id: string) => ipcRenderer.invoke('notes:restore', id),
  restoreAllTrash: () => ipcRenderer.invoke('notes:restoreAll'),
  purgeNote: (id: string) => ipcRenderer.invoke('notes:purge', id),
  emptyTrash: () => ipcRenderer.invoke('notes:emptyTrash'),

  // -- Images --
  selectAndSaveImage: () => ipcRenderer.invoke('images:selectAndSave'),
  saveImageBinary: (data: ArrayBuffer | Uint8Array, mime: string) => ipcRenderer.invoke('images:saveBinary', data, mime),

  // -- Import / Export --
  exportData: () => ipcRenderer.invoke('data:export'),
  encryptionStatus: () => ipcRenderer.invoke('encryption:status'),
  convertEncryption: (enable: boolean, password: string, code?: string) => ipcRenderer.invoke('encryption:convert', enable, password, code),
  importData: (secret?: string) => ipcRenderer.invoke('data:import', secret),

  // -- Automatic backups --
  backupNow: () => ipcRenderer.invoke('backup:now'),
  listBackups: () => ipcRenderer.invoke('backup:list'),
  restoreBackup: (entryName: string, secret?: string) => ipcRenderer.invoke('backup:restore', entryName, secret),
  openBackupsFolder: () => ipcRenderer.invoke('backup:openFolder'),
  pickBackupFolder: () => ipcRenderer.invoke('backup:pickFolder'),
  onBackupCompleted: (callback: (info: { at: string; file: string }) => void) => {
    const listener = (_e: any, info: any) => callback(info);
    ipcRenderer.on('backup:completed', listener);
    return () => ipcRenderer.removeListener('backup:completed', listener);
  },
  exportNotePdf: (title: string, html: string) => ipcRenderer.invoke('document:export-pdf', { title, html }),
  printDocument: (title: string, html: string) => ipcRenderer.invoke('document:print', { title, html }),

  // -- Updates / About --
  checkForUpdates: () => ipcRenderer.invoke('update:check'),
  getUpdateStatus: () => ipcRenderer.invoke('update:get-status'),
  downloadUpdate: (version: string) => ipcRenderer.invoke('update:download', version),
  cancelUpdateDownload: (version: string) => ipcRenderer.invoke('update:cancel-download', version),
  installUpdate: (version: string) => ipcRenderer.invoke('update:install', version),
  onUpdateStatus: (callback: (status: any) => void) => {
    const listener = (_e: any, status: any) => callback(status);
    ipcRenderer.on('update:status', listener);
    return () => ipcRenderer.removeListener('update:status', listener);
  },
  getVersions: () => ipcRenderer.invoke('app:getVersions'),
  getUserName: () => ipcRenderer.invoke('app:getUserName'),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  starRepository: () => ipcRenderer.invoke('github:star'),

  // -- Sticky Notes --
  openStickyNote: (noteId: string) => ipcRenderer.invoke('sticky:open', noteId),
  closeStickyNote: (noteId: string) => ipcRenderer.invoke('sticky:close', noteId),
  toggleStickyAlwaysOnTop: (noteId: string) => ipcRenderer.invoke('sticky:toggleAlwaysOnTop', noteId),
  getStickyConfig: (noteId: string) => ipcRenderer.invoke('sticky:getConfig', noteId),
  saveStickyConfig: (noteId: string, config: any) => ipcRenderer.invoke('sticky:saveConfig', noteId, config),
  setStickyWindowChrome: (noteId: string, color: string, opacity: number) =>
    ipcRenderer.send('sticky:setChrome', noteId, color, opacity),
  beginStickyDrag: (noteId: string) => ipcRenderer.send('sticky:dragBegin', noteId),
  dragStickyWindow: (noteId: string) => ipcRenderer.send('sticky:dragToCursor', noteId),
  endStickyDrag: (noteId: string) => ipcRenderer.send('sticky:dragEnd', noteId),
  getOpenStickyNotes: () => ipcRenderer.invoke('sticky:getOpenList'),
  focusMainWindowWithNote: (noteId: string) => ipcRenderer.invoke('sticky:focusMain', noteId),
  toggleAllStickyNotes: (show?: boolean) => ipcRenderer.invoke('sticky:toggleAll', show),
  createAndOpenStickyNote: () => ipcRenderer.invoke('sticky:createAndOpen'),
  revealStickyNote: (noteId: string) => ipcRenderer.invoke('sticky:reveal', noteId),
  onNoteUpdated: (callback: (note: any) => void) => {
    const listener = (_e: any, note: any) => callback(note);
    ipcRenderer.on('note:updated', listener);
    return () => ipcRenderer.removeListener('note:updated', listener);
  },
  onNoteDeleted: (callback: (noteId: string) => void) => {
    const listener = (_e: any, noteId: string) => callback(noteId);
    ipcRenderer.on('note:deleted', listener);
    return () => ipcRenderer.removeListener('note:deleted', listener);
  },
  onStickyListChanged: (callback: (openIds: string[]) => void) => {
    const listener = (_e: any, openIds: string[]) => callback(openIds);
    ipcRenderer.on('sticky:list-changed', listener);
    return () => ipcRenderer.removeListener('sticky:list-changed', listener);
  },
  onStickyFocusNote: (callback: (noteId: string) => void) => {
    const listener = (_e: any, noteId: string) => callback(noteId);
    ipcRenderer.on('sticky:focus-note', listener);
    return () => ipcRenderer.removeListener('sticky:focus-note', listener);
  },
  onStickyAttention: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on('sticky:attention', listener);
    return () => ipcRenderer.removeListener('sticky:attention', listener);
  },
});

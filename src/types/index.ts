export type WelcomePreferences = { language: Language; theme: ThemeId; accent: import('../themes').AccentId; name: string };
export type WelcomeSubmission = WelcomePreferences & {
  protection?: WelcomeProtection;
  replay?: (keyof WelcomePreferences)[];
};
export type WelcomeProtection = { mode: 'pin' | 'password' | 'encrypt'; secret: string; code: string };
// ─── Tipos compartidos de CyberNotes ──────────────────────────────────────

import type { Language } from '../languages';

/** All-time cumulative counters (independent of which notes still exist). */
export interface UsageStats {
  firstOpen: string | null;
  totalOpens: number;
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  totalUnlocks: number;
  createdTotal: number;
  stickiesTotal: number;
  wordsWrittenTotal: number;
}

export interface NoteRevisionMeta {
  id: number;
  title: string;
  created_at: string;
  words: number;
}

export interface NoteRevision extends NoteRevisionMeta {
  note_id: string;
  content: string;
}

export interface Folder {
  id: string;
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  created_at: string;
}

export interface Note {
  id: string;
  folder_id: string | null;
  title: string;
  /** HTML/JSON TipTap. Vacío en listados meta; completo al abrir con getNoteById. */
  content: string;
  preview: string;
  /** URL de la primera imagen (miniatura de lista); evita parsear content. */
  thumb?: string;
  pinned: number; // 0 | 1
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface NoteDraft {
  note_id: string;
  title: string;
  content: string;
  base_updated_at: string;
  updated_at: string;
}

export interface ContextMenuData {
  x: number;
  y: number;
  suggestions: string[];
  misspelledWord: string;
  linkURL: string;
  imageSrc: string | null;
}

export type ThemeId = 'cyber-dark' | 'graphite' | 'light';

export interface Theme {
  id: ThemeId;
  name: string;
  emoji: string;
  vars: Record<string, string>;
}

export type AppView = 'lock' | 'setup' | 'app';

export type UpdateRelease = {
  version: string;
  releaseNotes?: string;
  releaseUrl?: string;
  notesLoading?: boolean;
};

export type PendingUpdate = UpdateRelease & (
  | { state: 'available'; downloadFailed?: boolean }
  | { state: 'downloading'; percent: number; transferred?: number; total?: number; cancelling?: boolean }
  | { state: 'downloaded'; installError?: 'unsaved' | 'failed' }
  | { state: 'installing' }
);

export type UpdateStatus = PendingUpdate | { state: 'not-available'; version: string };

// Window API type
declare global {
  interface Window {
    /** Console-only, persistent update UI preview. Omit the argument to toggle. */
    __CYBERNOTES_TOGGLE_UPDATE_PREVIEW__?: (enabled?: boolean) => boolean;
    cyberNotesAPI: {
      getStartupAppearance?: () => {
        theme: ThemeId;
        colorScheme: 'dark' | 'light';
        language: Language;
        vars: Record<string, string>;
      };
      // Ventana
      windowMinimize: () => Promise<void>;
      windowMaximizeToggle: () => Promise<void>;
      isMaximized?: () => Promise<boolean>;
      onMaximizedState?: (callback: (isMax: boolean) => void) => () => void;
      windowClose: () => Promise<void>;
      windowForceClose: () => Promise<void>;
      openDevTools: () => Promise<void>;
      openDataFolder: () => Promise<void>;
      openLogsFolder: () => Promise<void>;
      reportRendererError: (message: string) => Promise<boolean>;
      // Auth
      hasPassword: () => Promise<boolean>;
      setPassword: (password: string, method?: string, currentSecret?: string) => Promise<boolean>;
      verifyPassword: (password: string) => Promise<boolean>;
      retryAfter?: () => Promise<number>;
      removePassword: (currentSecret?: string) => Promise<boolean>;
      generateRecoveryCode: () => Promise<string>;
      hasRecoveryCode: () => Promise<boolean>;
      setRecoveryCode: (code: string, secret: string) => Promise<boolean>;
      verifyRecoveryCode: (code: string) => Promise<{ ok: boolean; retryAfterMs: number }>;
      resetPasswordWithRecoveryCode?: (code: string, password: string, method?: string) => Promise<{
        ok: boolean;
        recoveryCode?: string;
        error?: 'weak-secret' | 'throttled' | 'invalid-code';
        retryAfterMs?: number;
      }>;
      listAccessLog: () => Promise<{ ok: boolean; events?: AccessLogEvent[]; error?: string }>;
      clearAccessLog: () => Promise<{ ok: boolean; error?: string }>;
      getUsageStats: () => Promise<{ ok: boolean; stats?: UsageStats; error?: string }>;
      purgeUsageStats: () => Promise<{ ok: boolean; error?: string }>;
      listRevisions: (noteId: string) => Promise<{ ok: boolean; revisions?: NoteRevisionMeta[]; error?: string }>;
      getRevision: (id: number) => Promise<{ ok: boolean; revision?: NoteRevision; error?: string }>;
      restoreRevision: (noteId: string, revisionId: number) => Promise<{ ok: boolean; note?: Note; error?: string }>;
      // Unsaved Changes
      setUnsavedChanges: (val: boolean) => Promise<void>;
      // Session lock
      reportActivity: () => Promise<boolean>;
      setSessionLocked: (locked: boolean) => Promise<boolean>;
      isSessionLocked: () => Promise<boolean>;
      unlockSession: (password: string) => Promise<boolean>;
      onForceLock: (callback: () => void) => () => void;
      onShieldEnable: (callback: () => void) => () => void;
      onShieldDisable: (callback: () => void) => () => void;
      // Settings
      getSetting: (key: string) => Promise<string | null>;
      getSettings: (keys: string[]) => Promise<Record<string, string | null>>;
      finishOnboarding: (options: WelcomeSubmission) => Promise<{ ok: boolean }>;
      setSetting: (key: string, value: string) => Promise<boolean>;
      resetSettings: () => Promise<boolean>;
      wipeAllData: () => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
      setAutoStart: (enable: boolean) => Promise<boolean>;
      getAutoStart: () => Promise<boolean>;
      // Folders
      getFolders: () => Promise<Folder[]>;
      createFolder: (folder: Folder) => Promise<Folder>;
      updateFolder: (folder: Partial<Folder> & { id: string }) => Promise<boolean>;
      deleteFolder: (id: string) => Promise<number>;
      // Notes
      getAllNotes: () => Promise<Note[]>;
      getNotesByFolder: (folderId: string | null) => Promise<Note[]>;
      getNoteById: (id: string) => Promise<Note | null>;
      saveNote: (note: Note) => Promise<Note>;
      getDrafts: () => Promise<NoteDraft[]>;
      saveDraft: (draft: NoteDraft, flushNow?: boolean) => Promise<boolean>;
      deleteDraft: (noteId: string) => Promise<boolean>;
      deleteNote: (id: string) => Promise<boolean>;
      searchNotes: (query: string) => Promise<Note[]>;
      getTrashNotes: () => Promise<Note[]>;
      searchTrashNotes: (query: string) => Promise<Note[]>;
      getTrashCount: () => Promise<number>;
      restoreNote: (id: string) => Promise<Note | null>;
      restoreAllTrash: () => Promise<Note[]>;
      purgeNote: (id: string) => Promise<boolean>;
      emptyTrash: () => Promise<number>;
      // Import / Export
      exportData: () => Promise<boolean>;
      encryptionStatus: () => Promise<boolean>;
      convertEncryption: (enable: boolean, password: string, code?: string) => Promise<boolean>;
      importData: (secret?: string) => Promise<boolean | null>;
      // Automatic backups
      backupNow: () => Promise<{ ok: boolean; file?: string }>;
      listBackups: () => Promise<Array<{ file: string; size: number; mtime: string }>>;
      restoreBackup: (entryName: string, secret?: string) => Promise<{ ok: boolean; restarting?: boolean; error?: string }>;
      openBackupsFolder: () => Promise<void>;
      pickBackupFolder: () => Promise<string | null>;
      onBackupCompleted: (callback: (info: { at: string; file: string }) => void) => () => void;
      exportNotePdf: (title: string, html: string) => Promise<boolean>;
      printDocument: (title: string, html: string) => Promise<boolean>;
      // Updates / About
      checkForUpdates: () => Promise<{
        ok: boolean;
        available?: boolean;
        version?: string;
        state?: 'available' | 'downloading' | 'downloaded' | 'installing';
        error?: string;
      }>;
      getUpdateStatus: () => Promise<UpdateStatus | null>;
      downloadUpdate: (version: string) => Promise<void>;
      cancelUpdateDownload: (version: string) => Promise<void>;
      installUpdate: (version: string) => Promise<void>;
      onUpdateStatus: (callback: (status: UpdateStatus) => void) => () => void;
      getVersions: () => Promise<{
        app: string;
        electron: string;
        chrome: string;
        node: string;
        platform: string;
        arch: string;
        osRelease: string;
        osType: string;
      }>;
      getUserName: () => Promise<string | null>;
      openExternal: (url: string) => Promise<boolean>;
      starRepository: () => Promise<'starred' | 'opened'>;
      // Assets
      selectAndSaveImage: () => Promise<string | null>;
      saveImageBinary: (data: ArrayBuffer | Uint8Array, mime: string) => Promise<string | null>;
      // Events
      onStatusBarUrl: (callback: (url: string) => void) => () => void;
      onContextMenuData: (callback: (data: ContextMenuData) => void) => () => void;
      onSettingChanged: (callback: (data: { key: string, value: string }) => void) => () => void;
      onLockKeyChanged: (callback: (change: { key: 'caps' | 'num' | 'scroll' | 'insert'; active: boolean }) => void) => () => void;
      onOpenSettings: (callback: (tab?: string, focus?: string) => void) => () => void;
      previewLockKeyToast: (key?: string, active?: boolean) => Promise<boolean>;
      onLockToastPreviewStep: (callback: (step: { key: string; active: boolean }) => void) => () => void;
      getToastTargetDisplay: () => Promise<{ displayId: string; anchor: string; label?: string } | null>;
      setLockToastAnchor: (anchor: string) => Promise<{ ok: boolean; displayId?: string; anchor?: string }>;
      previewLockToastPosition: () => Promise<boolean>;
      onOpenAbout: (callback: (opts?: { checkUpdates?: boolean }) => void) => () => void;
      showTrayPinTip: () => Promise<boolean>;
      onOpenShortcuts: (callback: () => void) => () => void;
      onConfirmUnsavedExit: (callback: () => void) => () => void;
      respondUnsavedExit: (discard: boolean) => Promise<void>;
      onConfirmFirstClose: (callback: () => void) => () => void;
      respondFirstClose: (action: 'tray' | 'quit', remember: boolean) => Promise<boolean>;
      // Spellcheck
      replaceMisspelling: (word: string) => Promise<void>;
      addToDictionary: (word: string) => Promise<void>;
      listDictionaryWords: () => Promise<{ ok: boolean; words?: string[]; error?: string }>;
      removeDictionaryWord: (word: string) => Promise<{ ok: boolean; error?: string }>;
      getSpellState: () => Promise<{ ok: boolean; available?: string[]; enabled?: boolean; languages?: string[]; error?: string }>;
      setSpellState: (patch: { enabled?: boolean; languages?: string[] }) => Promise<{ ok: boolean; available?: string[]; enabled?: boolean; languages?: string[]; error?: string }>;
      writeImageToClipboard: (url: string) => Promise<boolean>;
      // Keyboard
      unlockCapsLock: () => Promise<boolean>;
      checkCapsLock: () => Promise<boolean>;
      checkNumLock: () => Promise<boolean>;
      checkScrollLock: () => Promise<boolean>;
      checkInsertLock: () => Promise<boolean | null>;
      toggleCapsLock: () => Promise<boolean>;
      toggleNumLock: () => Promise<boolean>;
      toggleInsertLock: () => Promise<boolean | null>;
      // Sticky Notes
      openStickyNote: (noteId: string) => Promise<boolean>;
      closeStickyNote: (noteId: string) => Promise<boolean>;
      toggleStickyAlwaysOnTop: (noteId: string) => Promise<boolean>;
      getStickyConfig: (noteId: string) => Promise<{ color: string; opacity: number; pinned_top: boolean; zoom: number }>;
      saveStickyConfig: (noteId: string, config: { color?: string; opacity?: number; pinned_top?: boolean; zoom?: number }) => Promise<boolean>;
      setStickyWindowChrome: (noteId: string, color: string, opacity: number) => void;
      beginStickyDrag: (noteId: string) => void;
      dragStickyWindow: (noteId: string) => void;
      endStickyDrag: (noteId: string) => void;
      getOpenStickyNotes: () => Promise<string[]>;
      focusMainWindowWithNote: (noteId: string) => Promise<void>;
      toggleAllStickyNotes: (show?: boolean) => Promise<boolean>;
      createAndOpenStickyNote: () => Promise<string>;
      revealStickyNote: (noteId: string) => Promise<boolean>;
      onNoteUpdated: (callback: (note: Note) => void) => () => void;
      onNoteDeleted: (callback: (noteId: string) => void) => () => void;
      onStickyListChanged: (callback: (openIds: string[]) => void) => () => void;
      onStickyFocusNote: (callback: (noteId: string) => void) => () => void;
      onStickyAttention: (callback: () => void) => () => void;
    };
  }
}

export interface AccessLogEvent {
  id: number;
  event: string;
  detail: string;
  created_at: string;
}

export interface StickyNoteConfig {
  color: string;
  opacity: number;
  pinned_top: boolean;
}

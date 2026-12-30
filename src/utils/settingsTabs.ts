export const SETTINGS_TABS = ['general', 'appearance', 'floating', 'lockKeys', 'security', 'maintenance', 'stats'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

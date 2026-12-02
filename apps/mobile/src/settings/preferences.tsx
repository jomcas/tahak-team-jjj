import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Language, StringCatalog } from '../i18n/types';
import { palettes, type Palette, type ThemeMode } from '../theme/tokens';
import { loadSetting, saveSetting } from './storage';

const THEME_MODES = ['day', 'night'] as const satisfies readonly ThemeMode[];
const LANGUAGES = ['en', 'fil'] as const satisfies readonly Language[];
const ON_OFF = ['on', 'off'] as const;

type Preferences = {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  language: Language;
  setLanguage: (language: Language) => void;
  /** Simulation mode: the only place simulated walks and their controls appear (demos, testing). */
  simulationMode: boolean;
  setSimulationMode: (on: boolean) => void;
};

const PreferencesContext = createContext<Preferences | null>(null);

/**
 * Holds the hiker's theme, language and simulation-mode choices and remembers them on the device.
 * Renders nothing until the saved choices are read, so the first frame is already
 * in the right theme and language.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>('day');
  const [language, setLanguageState] = useState<Language>('en');
  const [simulationMode, setSimulationModeState] = useState(false);

  useEffect(() => {
    Promise.all([
      loadSetting('themeMode', THEME_MODES),
      loadSetting('language', LANGUAGES),
      loadSetting('simulationMode', ON_OFF),
    ]).then(
      ([savedTheme, savedLanguage, savedSimulation]) => {
        if (savedTheme) setThemeModeState(savedTheme);
        if (savedLanguage) setLanguageState(savedLanguage);
        if (savedSimulation) setSimulationModeState(savedSimulation === 'on');
        setLoaded(true);
      },
    );
  }, []);

  const value = useMemo<Preferences>(
    () => ({
      themeMode,
      setThemeMode: (mode) => {
        setThemeModeState(mode);
        saveSetting('themeMode', mode);
      },
      language,
      setLanguage: (next) => {
        setLanguageState(next);
        saveSetting('language', next);
      },
      simulationMode,
      setSimulationMode: (on) => {
        setSimulationModeState(on);
        saveSetting('simulationMode', on ? 'on' : 'off');
      },
    }),
    [themeMode, language, simulationMode],
  );

  if (!loaded) return null;
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): Preferences {
  const preferences = useContext(PreferencesContext);
  if (!preferences) throw new Error('usePreferences must be used inside PreferencesProvider');
  return preferences;
}

export function useTheme(): { mode: ThemeMode; colors: Palette } {
  const { themeMode } = usePreferences();
  return { mode: themeMode, colors: palettes[themeMode] };
}

/** Returns the catalog's strings in the current language. */
export function useStrings<K extends string>(catalog: StringCatalog<K>): Record<K, string> {
  const { language } = usePreferences();
  return catalog[language];
}

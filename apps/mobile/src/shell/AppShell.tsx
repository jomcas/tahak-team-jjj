import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useMemo } from 'react';

import { hikeTools } from '../modules';
import { useTheme } from '../settings/preferences';
import { Header } from './Header';
import { HikeToolsProvider } from './HikeToolsContext';
import { LaunchGates } from './LaunchGates';
import { applyPendingTab, navigationRef } from './navigation';
import { TabBar } from './TabBar';
import { tabRoots } from './TabScreen';
import type { TabParamList } from './tabs';

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * The app shell (ADR 0001): owns the four tabs, the header and the SOS control.
 * Tab contents come from the Feature Module registry, never from edits here.
 */
export function AppShell() {
  const { mode, colors } = useTheme();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.page).catch(() => {});
  }, [colors.page]);

  const navigationTheme = useMemo<Theme>(() => {
    const base = mode === 'night' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.page,
        card: colors.surface,
        text: colors.ink,
        border: colors.line,
        notification: colors.primary,
      },
    };
  }, [mode, colors]);

  return (
    <HikeToolsProvider tools={hikeTools}>
      <NavigationContainer ref={navigationRef} onReady={applyPendingTab} theme={navigationTheme}>
        <StatusBar style={mode === 'night' ? 'light' : 'dark'} />
        <LaunchGates>
          {(initialTab) => (
            <Tab.Navigator
              initialRouteName={initialTab}
              tabBar={(props) => <TabBar {...props} />}
              screenOptions={({ route }) => ({
                // The Hike tab's map runs under a floating header (map first, see Header).
                header: () => <Header tab={route.name} floating={route.name === 'hike'} />,
                headerTransparent: route.name === 'hike',
                animation: 'none',
              })}
            >
              {tabRoots.map(({ id, Root }) => (
                <Tab.Screen key={id} name={id} component={Root} />
              ))}
            </Tab.Navigator>
          )}
        </LaunchGates>
      </NavigationContainer>
    </HikeToolsProvider>
  );
}

import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { BottomTabBar } from '@react-navigation/bottom-tabs';

import { HapticTab } from '@/components/HapticTab';
import { IconSymbol } from '@/components/ui/IconSymbol';
import { NowPlayingBar } from '@/components/lobby/NowPlayingBar';
import { useTheme } from '../lib/ThemeContext';

export default function TabLayout() {
  const { palette: c } = useTheme();
  const { width } = useWindowDimensions();
  // On a wide browser window keep the two tabs near the content column instead of the screen edges.
  const tabInset = Platform.OS === 'web' ? Math.max(0, (width - 520) / 2) : 0;

  return (
    <Tabs
      // A game you can get back to rides just above the tabs, on every tab.
      tabBar={(props) => (
        <View>
          <NowPlayingBar />
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={{
        tabBarActiveTintColor: c.text,
        headerShown: false,
        tabBarButton: HapticTab,
        tabBarInactiveTintColor: c.textMuted,
        // The bar is opaque and in the layout flow, so screens never render underneath it.
        tabBarStyle: {
          backgroundColor: c.bg,
          borderTopColor: c.hairline,
          paddingHorizontal: tabInset,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="house.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => <IconSymbol size={28} name="person.fill" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

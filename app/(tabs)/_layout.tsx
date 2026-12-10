import { Tabs } from 'expo-router';
import React, { useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BottomTabBar } from '@react-navigation/bottom-tabs';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HapticTab } from '@/components/HapticTab';
import { HomeTabIcon, ProfileTabIcon } from '@/components/ui/TabIcons';
import { TabBarSpaceContext } from '@/components/ui/TabBarSpace';
import { NowPlayingBar } from '@/components/lobby/NowPlayingBar';
import { useTheme } from '../lib/ThemeContext';

/** '#0B0B0C' + 0.5 -> 'rgba(11,11,12,0.5)' */
function withAlpha(hex: string, alpha: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

/** How far above the bar the screen starts to fade. */
const FADE = 12;
/** Height of the row of icons, above the phone's home-indicator area. */
const ROW = 48;
/** How much of the home-indicator area the icons may sit in, so they ride low like system tab bars. */
const TUCK = 4;
/** Where (top to bottom, 0..1) the dark backdrop reaches its full strength. */
const SOLID_AT = 0.3;

export default function TabLayout() {
  const { palette: c } = useTheme();
  const { width } = useWindowDimensions();
  const [barHeight, setBarHeight] = useState(0);
  const { bottom } = useSafeAreaInsets();
  const padBottom = bottom > 0 ? bottom - TUCK : 6;
  // On a wide browser window keep the two tabs near the content column instead of the screen edges.
  const tabInset = Platform.OS === 'web' ? Math.max(0, (width - 520) / 2) : 0;

  return (
    <TabBarSpaceContext.Provider value={barHeight}>
      <Tabs
        // The bar floats over the screens: they scroll underneath it and show through dimly.
        // A game you can get back to rides just above the tabs, on every tab.
        tabBar={(props) => (
          <View style={styles.bar} onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}>
            <View pointerEvents="none" style={styles.backdrop}>
              {/* A see-through band of the page's own color: what scrolls underneath shows through dimly.
                  It fades in at the top, so there is no hard edge. */}
              <LinearGradient
                colors={[
                  withAlpha(c.bg, 0),
                  withAlpha(c.bg, 0.90),
                  withAlpha(c.bg, 0.97),
                ]}
                locations={[0, SOLID_AT, 1]}
                style={StyleSheet.absoluteFill}
              />
            </View>
            <NowPlayingBar />
            <BottomTabBar {...props} />
          </View>
        )}
        screenOptions={{
          tabBarActiveTintColor: c.text,
          headerShown: false,
          tabBarButton: HapticTab,
          tabBarInactiveTintColor: c.textMuted,
          tabBarShowLabel: false,
          tabBarStyle: {
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            elevation: 0,
            height: ROW + padBottom,
            paddingBottom: padBottom,
            paddingHorizontal: tabInset,
          },
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Home',
            tabBarIcon: ({ color, focused }) => <HomeTabIcon color={color} focused={focused} cutout={c.bg} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: 'Profile',
            tabBarIcon: ({ color, focused }) => <ProfileTabIcon color={color} focused={focused} cutout={c.bg} />,
          }}
        />
      </Tabs>
    </TabBarSpaceContext.Provider>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  backdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: -FADE,
    bottom: 0,
  },
});

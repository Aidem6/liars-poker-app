/**
 * Tab bar icons: rounded line icons that fill in when their tab is open.
 * Drawn here so they look the same on iOS, Android and the web.
 */
import React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

type Props = { color: string; focused: boolean; size?: number; cutout: string };

const STROKE = 1.8;

export function HomeTabIcon({ color, focused, size = 28, cutout }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3.5 10.2c0-.6.27-1.17.74-1.55l6.5-5.3a2 2 0 0 1 2.52 0l6.5 5.3c.47.38.74.95.74 1.55V18.5a2.5 2.5 0 0 1-2.5 2.5h-12a2.5 2.5 0 0 1-2.5-2.5v-8.3Z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        fill={focused ? color : 'none'}
      />
      <Path
        d="M9.5 16.5h5"
        stroke={focused ? cutout : color}
        strokeWidth={STROKE}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export function ProfileTabIcon({ color, focused, size = 28 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={7.75} r={3.75} stroke={color} strokeWidth={STROKE} fill={focused ? color : 'none'} />
      <Path
        d="M4.5 19.4c0-3.2 3.36-5.4 7.5-5.4s7.5 2.2 7.5 5.4c0 .9-.7 1.6-1.6 1.6H6.1c-.9 0-1.6-.7-1.6-1.6Z"
        stroke={color}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        fill={focused ? color : 'none'}
      />
    </Svg>
  );
}

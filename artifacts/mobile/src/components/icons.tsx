/** Line icons for the tab bar (24 px grid, 2 px stroke, like the prototype). */
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import type { ColorValue } from 'react-native';

type P = { color: ColorValue; size?: number };
const base = (color: ColorValue, size = 24) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color as string, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const TodayIcon = ({ color, size }: P) => (
  <Svg {...base(color, size)}><Rect x="3" y="4" width="18" height="18" rx="3" /><Line x1="16" y1="2" x2="16" y2="6" /><Line x1="8" y1="2" x2="8" y2="6" /><Line x1="3" y1="10" x2="21" y2="10" /></Svg>
);
export const PodIcon = ({ color, size }: P) => (
  <Svg {...base(color, size)}><Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><Circle cx="9" cy="7" r="4" /><Path d="M23 21v-2a4 4 0 0 0-3-3.87" /><Path d="M16 3.13a4 4 0 0 1 0 7.75" /></Svg>
);
export const ProgressIcon = ({ color, size }: P) => (
  <Svg {...base(color, size)}><Polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><Polyline points="17 6 23 6 23 12" /></Svg>
);
export const ProfileIcon = ({ color, size }: P) => (
  <Svg {...base(color, size)}><Path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><Circle cx="12" cy="7" r="4" /></Svg>
);
export const CoachIcon = ({ color, size }: P) => (
  <Svg {...base(color, size)}><Path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></Svg>
);

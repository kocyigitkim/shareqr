import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

const d = (size: number, color: string, sw: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: color,
  strokeWidth: sw,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const HomeIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M3 9.5L12 3l9 6.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5z" />
    <Path d="M9 21V12h6v9" />
  </Svg>
);

export const QRIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="3" y="3" width="7" height="7" rx="1" />
    <Rect x="14" y="3" width="7" height="7" rx="1" />
    <Rect x="3" y="14" width="7" height="7" rx="1" />
    <Path d="M14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z" strokeWidth={0} fill={color} />
  </Svg>
);

export const ScanIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <Path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <Path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <Path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <Line x1="3" y1="12" x2="21" y2="12" />
  </Svg>
);

export const HistoryIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="12" r="9" />
    <Polyline points="12 7 12 12 15 15" />
  </Svg>
);

export const SettingsIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="12" r="3" />
    <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Svg>
);

export const WifiIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M5 12.55a11 11 0 0 1 14.08 0" />
    <Path d="M1.42 9a16 16 0 0 1 21.16 0" />
    <Path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
    <Circle cx="12" cy="20" r="1" fill={color} stroke="none" />
  </Svg>
);

export const BluetoothIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5" />
  </Svg>
);

export const CheckCircleIcon = ({ size = 24, color = '#22C55E', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
    <Polyline points="22 4 12 14.01 9 11.01" />
  </Svg>
);

export const ShieldIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </Svg>
);

export const ShieldCheckIcon = ({ size = 24, color = '#22C55E', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <Polyline points="9 12 11 14 15 10" />
  </Svg>
);

export const ArrowLeftIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Line x1="19" y1="12" x2="5" y2="12" />
    <Polyline points="12 19 5 12 12 5" />
  </Svg>
);

export const RefreshIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="1 4 1 10 7 10" />
    <Path d="M3.51 15a9 9 0 1 0 .49-4.76" />
  </Svg>
);

export const CameraIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <Circle cx="12" cy="13" r="4" />
  </Svg>
);

export const FileIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
    <Polyline points="13 2 13 9 20 9" />
  </Svg>
);

export const ChevronRightIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="9 18 15 12 9 6" />
  </Svg>
);

export const XIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Line x1="18" y1="6" x2="6" y2="18" />
    <Line x1="6" y1="6" x2="18" y2="18" />
  </Svg>
);

export const PauseIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="6" y="4" width="4" height="16" rx="1" />
    <Rect x="14" y="4" width="4" height="16" rx="1" />
  </Svg>
);

export const PlayIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="5 3 19 12 5 21 5 3" />
  </Svg>
);

export const CalendarIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
    <Line x1="16" y1="2" x2="16" y2="6" />
    <Line x1="8" y1="2" x2="8" y2="6" />
    <Line x1="3" y1="10" x2="21" y2="10" />
  </Svg>
);

export const UploadIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="16 16 12 12 8 16" />
    <Line x1="12" y1="12" x2="12" y2="21" />
    <Path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
  </Svg>
);

export const DownloadIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="8 17 12 21 16 17" />
    <Line x1="12" y1="12" x2="12" y2="21" />
    <Path d="M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29" />
  </Svg>
);

export const InfoIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="12" r="10" />
    <Line x1="12" y1="8" x2="12" y2="12" />
    <Line x1="12" y1="16" x2="12.01" y2="16" />
  </Svg>
);

export const MoreVerticalIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="5" r="1" fill={color} stroke="none" />
    <Circle cx="12" cy="12" r="1" fill={color} stroke="none" />
    <Circle cx="12" cy="19" r="1" fill={color} stroke="none" />
  </Svg>
);

export const LockIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
    <Path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);

export const PhoneIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
    <Line x1="12" y1="18" x2="12.01" y2="18" strokeWidth={2.5} />
  </Svg>
);

export const LaptopIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
    <Line x1="2" y1="20" x2="22" y2="20" />
  </Svg>
);

export const TabletIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
    <Line x1="12" y1="18" x2="12.01" y2="18" strokeWidth={2.5} />
  </Svg>
);

export const SendIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Line x1="22" y1="2" x2="11" y2="13" />
    <Polyline points="22 2 15 22 11 13 2 9 22 2" />
  </Svg>
);

export const ZapIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
  </Svg>
);

export const ToggleOnIcon = ({ size = 24, color = '#22C55E', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="1" y="5" width="22" height="14" rx="7" ry="7" />
    <Circle cx="16" cy="12" r="3" fill={color} />
  </Svg>
);

export const ToggleOffIcon = ({ size = 24, color = '#475569', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="1" y="5" width="22" height="14" rx="7" ry="7" />
    <Circle cx="8" cy="12" r="3" fill={color} />
  </Svg>
);

export const GlobeIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="12" r="10" />
    <Line x1="2" y1="12" x2="22" y2="12" />
    <Path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </Svg>
);

export const SunIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Circle cx="12" cy="12" r="5" />
    <Line x1="12" y1="1" x2="12" y2="3" />
    <Line x1="12" y1="21" x2="12" y2="23" />
    <Line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
    <Line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <Line x1="1" y1="12" x2="3" y2="12" />
    <Line x1="21" y1="12" x2="23" y2="12" />
    <Line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
    <Line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </Svg>
);

export const MoonIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </Svg>
);

export const MonitorIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
    <Line x1="8" y1="21" x2="16" y2="21" />
    <Line x1="12" y1="17" x2="12" y2="21" />
  </Svg>
);

export const CheckIcon = ({ size = 24, color = '#fff', strokeWidth = 1.8 }) => (
  <Svg {...d(size, color, strokeWidth)}>
    <Polyline points="20 6 9 17 4 12" />
  </Svg>
);

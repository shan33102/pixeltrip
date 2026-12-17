import type { CSSProperties } from 'react';
import type { CoverTheme, Member, WeatherDay } from '../types';
import { COVER_THEMES } from '../data/cities';
import { PixelArt } from './PixelArt';
import { PixelIcon } from './PixelIcon';

const FACE_ROWS = [
  '...kkkkkk...',
  '..khhhhhhk..',
  '.khhhhhhhhk.',
  '.khsssssshk.',
  '.kssssssssk.',
  '.kswsswsssk.',
  '.kssssssssk.',
  '.kspsssspsk.',
  '..kssssssk..',
  '...kmmmkk...',
  '....kkkk....',
  '............',
];

const FACE_PALETTES = [
  { k: '#3B3228', h: '#4A3728', s: '#FFD9B8', w: '#3B3228', p: '#F2A6A0', m: '#B94A3D' },
  { k: '#3B3228', h: '#7A4A2B', s: '#FFD2A8', w: '#3B3228', p: '#F2A6A0', m: '#B94A3D' },
  { k: '#3B3228', h: '#2E2A26', s: '#FFE0C4', w: '#3B3228', p: '#F2A6A0', m: '#B94A3D' },
  { k: '#3B3228', h: '#B06A3B', s: '#FFD9B8', w: '#3B3228', p: '#F2A6A0', m: '#B94A3D' },
];

interface AvatarProps {
  member: Member;
  size?: number;
  className?: string;
  title?: string;
}

export function PixelAvatar({ member, size = 32, className, title }: AvatarProps) {
  const palette = FACE_PALETTES[member.face % FACE_PALETTES.length];
  return (
    <span
      className={`pixel-avatar ${className || ''}`}
      style={{ width: size, height: size, background: member.color }}
      title={title || member.name}
    >
      <PixelArt rows={FACE_ROWS} palette={palette} size={size - 6} />
    </span>
  );
}

const WEATHER_ICON: Record<WeatherDay['type'], { icon: string; color: string }> = {
  sun: { icon: 'sun', color: '#C68B22' },
  cloud: { icon: 'cloud', color: '#657F8F' },
  rain: { icon: 'rain', color: '#4D89AF' },
  storm: { icon: 'storm', color: '#6F619D' },
  snow: { icon: 'snow', color: '#5D9BBB' },
  fog: { icon: 'fog', color: '#81796A' },
};

export function WeatherIcon({ type, size = 22 }: { type: WeatherDay['type']; size?: number }) {
  const cfg = WEATHER_ICON[type] || WEATHER_ICON.cloud;
  return <PixelIcon name={cfg.icon} size={size} style={{ color: cfg.color }} />;
}

export function Tape({
  color = '#E86A5A',
  rotate = -4,
  width = 86,
  className = '',
  style,
}: {
  color?: string;
  rotate?: number;
  width?: number;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`tape ${className}`}
      style={{ background: color, width, transform: `rotate(${rotate}deg)`, ...style }}
      aria-hidden="true"
    />
  );
}

export function themeOf(id: CoverTheme) {
  return COVER_THEMES.find((t) => t.id === id) || COVER_THEMES[0];
}

export function CoverScene({ themeId, className }: { themeId: CoverTheme; className?: string }) {
  const theme = themeOf(themeId);
  return (
    <svg
      className={className}
      viewBox="0 0 320 160"
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="320" height="160" fill={theme.soft} />
      <g fill="#E3B34F">
        <rect x="222" y="26" width="28" height="28" />
        <rect x="214" y="34" width="44" height="12" />
        <rect x="230" y="18" width="12" height="44" />
        <rect x="216" y="28" width="4" height="4" fill="#F7E3AF" />
      </g>
      <g fill="#FFF8E8" opacity="0.9">
        <rect x="34" y="34" width="38" height="10" />
        <rect x="42" y="26" width="20" height="8" />
        <rect x="26" y="42" width="54" height="8" />
        <rect x="150" y="44" width="28" height="8" />
        <rect x="158" y="36" width="14" height="8" />
      </g>
      <path
        d="M0 120 H24 V106 H56 V90 H88 V104 H114 V76 H138 V60 H154 V76 H178 V98 H210 V110 H242 V96 H272 V110 H302 V102 H320 V160 H0 Z"
        fill={theme.deep}
        opacity="0.6"
      />
      <path
        d="M0 134 H38 V124 H86 V130 H132 V118 H184 V130 H232 V120 H278 V130 H320 V160 H0 Z"
        fill="#7FA88B"
        opacity="0.85"
      />
      <g fill="#3B3228">
        <rect x="16" y="108" width="22" height="34" />
        <rect x="42" y="94" width="28" height="48" />
        <rect x="274" y="100" width="26" height="42" />
        <rect x="250" y="112" width="20" height="30" />
      </g>
      <g fill="#E3B34F">
        <rect x="21" y="114" width="5" height="5" />
        <rect x="30" y="114" width="5" height="5" />
        <rect x="21" y="124" width="5" height="5" />
        <rect x="48" y="101" width="5" height="5" />
        <rect x="58" y="101" width="5" height="5" />
        <rect x="48" y="112" width="5" height="5" />
        <rect x="58" y="112" width="5" height="5" />
        <rect x="48" y="123" width="5" height="5" />
        <rect x="280" y="107" width="5" height="5" />
        <rect x="289" y="107" width="5" height="5" />
        <rect x="280" y="118" width="5" height="5" />
        <rect x="289" y="118" width="5" height="5" />
      </g>
      <rect y="142" width="320" height="18" fill={theme.deep} />
      <g fill="#FFF8E8">
        <rect x="54" y="147" width="14" height="3" />
        <rect x="74" y="147" width="8" height="3" />
        <rect x="170" y="150" width="22" height="3" />
        <rect x="268" y="147" width="16" height="3" />
      </g>
    </svg>
  );
}

export function PixelCat({ size = 64, className }: { size?: number; className?: string }) {
  const palette = {
    o: '#F2A65A',
    d: '#D4833E',
    w: '#FFF6E5',
    k: '#3B3228',
    p: '#F6A6A0',
    r: '#E86A5A',
    y: '#E3B34F',
  };
  const rows = [
    '..kk..........kk....',
    '.kook........kook...',
    '.kookk......kookk...',
    '..kookk....kkook....',
    '..kooooooooooooook..',
    '.kooooooooooooooook.',
    '.kooookkooookkooook.',
    '.kooookkooookkooook.',
    '.kooooowwwwwwoooook.',
    '.koooowwkkkkwwooook.',
    '.kooooowwkkwwoooook.',
    '.koooooowwwwooooook.',
    '.krrrrrrrrrrrrrrrrk.',
    '..krrrrrryyrrrrrrk..',
    '..kooooooooooooook..',
    '..kooooowwwwoooook..',
    '...kooowwoowwoook...',
    '....kkkk....kkkk....',
  ];
  return <PixelArt rows={rows} palette={palette} size={size} className={className} />;
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand-mark ${compact ? 'compact' : ''}`}>
      <span className="brand-icon">
        <PixelIcon name="suitcase" size={20} />
      </span>
      <span className="brand-text">
        <strong>PixelTrip</strong>
        {!compact && <em>像素旅记</em>}
      </span>
    </div>
  );
}

export function SectionLabel({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <div className="section-label" style={color ? { color } : undefined}>
      <span className="section-label-dot" style={color ? { background: color } : undefined} />
      {children}
    </div>
  );
}

export function MiniWeather({
  weather,
  dateLabel,
  compact = false,
}: {
  weather: WeatherDay;
  dateLabel: string;
  compact?: boolean;
}) {
  return (
    <div className={`mini-weather ${compact ? 'compact' : ''}`}>
      <span className="mini-weather-date">{dateLabel}</span>
      <WeatherIcon type={weather.type} size={compact ? 20 : 26} />
      <span className="mini-weather-temp">
        {weather.tmax}°<small>/{weather.tmin}°</small>
      </span>
      {!compact && <span className="mini-weather-label">{weather.label}</span>}
    </div>
  );
}

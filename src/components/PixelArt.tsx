import type { CSSProperties } from 'react';

const P = {
  k: '#3B3228',
  w: '#FFF8E8',
  r: '#E86A5A',
  d: '#B94A3D',
  y: '#E3B34F',
  o: '#F0A34F',
  g: '#7FA88B',
  G: '#527D66',
  b: '#8FC1D8',
  s: '#D8CCB2',
  p: '#F3B2AE',
  n: '#A56E45',
  c: '#F1D9A8',
};

interface ArtDef {
  rows: string[];
  palette: Record<string, string>;
}

export const ART: Record<string, ArtDef> = {
  panda: {
    palette: P,
    rows: [
      'kk............kk',
      'kkkk........kkkk',
      '.kkkkwwwwwwkkkk.',
      '.kkwwwwwwwwwwkk.',
      'kwwwwwwwwwwwwwwk',
      'kwwwkkwwwwkkwwwk',
      'kwwwkkwwwwkkwwwk',
      'kwwwwwpwwpwwwwwk',
      '.kwwwwwwwwwwwwk.',
      '..kwwwkkkkwwwk..',
      '...kwwkkkkwwk...',
      '..kwwwwwwwwwwk..',
      '.kwwwkkwwkkwwwk.',
      '.kwwwwkkkkwwwwk.',
      '..kkkk....kkkk..',
      '................',
    ],
  },
  hotpot: {
    palette: P,
    rows: [
      '....s......s....',
      '...s....s...s...',
      '....s....s.s....',
      '...s..........s.',
      '................',
      'kk............kk',
      'kkkrrrrrrrrrrkkk',
      'krrryyrrddyyrrrk',
      'kgryyrrddrryyrgk',
      'krrryyrrddyyrrrk',
      '.kkddddddddddkk.',
      '..kkkkkkkkkkkk..',
      '....g...g...g...',
      '...g...g...g....',
      '....s...s...s...',
      '................',
    ],
  },
  tea: {
    palette: P,
    rows: [
      '.....s...s......',
      '....s...s..s....',
      '.....s...s......',
      '......kk........',
      '.....kttk.......',
      '....kttttk..kk..',
      '...kttttttk.kk..',
      '..kttttttttkk...',
      '..kttttttttk....',
      '..kttttttttk....',
      '...kttttttk.....',
      '....kkkkkk......',
      '..wwwwwwwwwww...',
      '.wwwwwwwwwwwww..',
      '.kwwwwwwwwwwwk..',
      '..kkkkkkkkkkk...',
    ].map((r) => r.replace(/t/g, 'g')),
  },
  street: {
    palette: P,
    rows: [
      '......kkkk......',
      '.....krrrrk.....',
      '....kryyyrrk....',
      '....krrrrrrk....',
      '.....kkkkkk.....',
      '....knnnnnnk....',
      '...knwwwwwwk....',
      '...knwkkkwwk....',
      '...knwkwwwkk....',
      '...knwkwwwkk....',
      '...knwkkkwwk....',
      '...knwwwwwwk....',
      '..kknnnnnnnnkk..',
      '..knwwnnnnwwnk..',
      '..knwwnnnnwwnk..',
      '..kkkkkkkkkkkk..',
    ],
  },
  lantern: {
    palette: P,
    rows: [
      '......kkkk......',
      '.....krrrrk.....',
      '....kryyyrrk....',
      '....krrrrrrk....',
      '.....kkkkkk.....',
      '....knnnnnnk....',
      '...knwwwwwwk....',
      '...knwkkkwwk....',
      '...knwkwwwkk....',
      '...knwkwwwkk....',
      '...knwkkkwwk....',
      '...knwwwwwwk....',
      '..kknnnnnnnnkk..',
      '..knwwnnnnwwnk..',
      '..knwwnnnnwwnk..',
      '..kkkkkkkkkkkk..',
    ],
  },
  camera: {
    palette: P,
    rows: [
      '................',
      '...kkkkkkkkkk...',
      '..kbbbbbbbbbbk..',
      '..kbkkkkkkkkbk..',
      '..kbkwwwwwwkbk..',
      '..kbkwkkkkwkbk..',
      '..kbkwkwwkwkbk..',
      '..kbkwkkkkwkbk..',
      '..kbkwkkkkwkbk..',
      '..kbkwkkkkwkbk..',
      '..kbkwwwwwwkbk..',
      '..kbkkkkkkkkbk..',
      '..kbbbbbbbbbbk..',
      '...kkkkkkkkkk...',
      '................',
      '................',
    ],
  },
  skyline: {
    palette: P,
    rows: [
      '................',
      '.......yy.......',
      '......yyyy......',
      '.......yy.......',
      '..ww............',
      '.wwww......ww...',
      '..........wwww..',
      '................',
      '....kk....kk....',
      '...krrk...kbk...',
      '...krrk..kbbbk..',
      '..kkrrkk.kbbbk..',
      '..kwwrrk.kbwbk..',
      '.kkwwrrkkkbwbkk.',
      '.kwwrrrrkkbwbwk.',
      'kkkkkkkkkkkkkkkk',
    ],
  },
};

interface PixelArtProps {
  name?: string;
  rows?: string[];
  palette?: Record<string, string>;
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

export function PixelArt({ name, rows, palette, size = 96, className, style, title }: PixelArtProps) {
  const def = name ? ART[name] : undefined;
  const artRows = rows || def?.rows || ART.panda.rows;
  const colors = palette || def?.palette || P;
  const width = Math.max(...artRows.map((r) => r.length));
  const height = artRows.length;
  return (
    <svg
      className={className}
      style={style}
      width={typeof size === 'number' ? size : undefined}
      height={typeof size === 'number' ? size : undefined}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid meet"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {artRows.flatMap((row, y) =>
        [...row].map((ch, x) => {
          if (ch === '.' || ch === ' ') return null;
          const fill = ch === 't' ? P.g : (colors as Record<string, string>)[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1.04} height={1.04} fill={fill} />;
        }),
      )}
    </svg>
  );
}

export const BUILTIN_SCENES = ['panda', 'hotpot', 'tea', 'street', 'lantern', 'camera', 'skyline'];

export function builtinSceneLabel(id: string): string {
  switch (id) {
    case 'panda':
      return '熊猫基地的早晨';
    case 'hotpot':
      return '第一顿牛油火锅';
    case 'tea':
      return '人民公园的盖碗茶';
    case 'street':
      return '巷子里的灯亮起来了';
    case 'lantern':
      return '锦里的红灯笼';
    case 'camera':
      return '今天的快门声';
    case 'skyline':
      return '成都的天际线';
    default:
      return '手帐照片';
  }
}

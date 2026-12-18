import React from 'react';

export type LlkPatternKind = 'dots' | 'grid' | 'rings' | 'waves';

export interface LlkMapTheme {
  realmName: string;
  roomCanvas: string;
  matBg: string;
  matBorder: string;
  slotWell: string;
  accentColor: string;
  patternStroke: string;
  patternKind: LlkPatternKind;
}

/**
 * 16 张地图采用克制、低饱和的现代莫兰迪/原石哑光桌垫色系与极简几何暗纹：
 * 不抢牌面色彩、无花哨页游背景、久玩护眼耐看。
 */
export const LLK_MAP_THEMES: Record<string, LlkMapTheme> = {
  classic: {
    realmName: '暖白亚麻',
    roomCanvas: '#F5F4F0',
    matBg: '#ECEAE3',
    matBorder: '#DDD9CE',
    slotWell: 'rgba(24, 24, 27, 0.038)',
    accentColor: '#475569',
    patternStroke: 'rgba(24, 24, 27, 0.055)',
    patternKind: 'dots',
  },
  starfield: {
    realmName: '雾蓝微风',
    roomCanvas: '#F3F5F8',
    matBg: '#E6ECF2',
    matBorder: '#D5DFE9',
    slotWell: 'rgba(15, 23, 42, 0.038)',
    accentColor: '#3B82F6',
    patternStroke: 'rgba(30, 58, 138, 0.06)',
    patternKind: 'rings',
  },
  cross_arena: {
    realmName: '原石米灰',
    roomCanvas: '#F5F5F3',
    matBg: '#EAEAE6',
    matBorder: '#DCDCD5',
    slotWell: 'rgba(24, 24, 27, 0.036)',
    accentColor: '#57534E',
    patternStroke: 'rgba(24, 24, 27, 0.05)',
    patternKind: 'grid',
  },
  sky_bridge: {
    realmName: '晴空浅灰',
    roomCanvas: '#F2F6F9',
    matBg: '#E5EEF5',
    matBorder: '#D3E1EC',
    slotWell: 'rgba(15, 23, 42, 0.036)',
    accentColor: '#0284C7',
    patternStroke: 'rgba(2, 132, 199, 0.065)',
    patternKind: 'waves',
  },
  twin_islands: {
    realmName: '海盐青瓷',
    roomCanvas: '#F2F6F5',
    matBg: '#E4EEEB',
    matBorder: '#D0E0DC',
    slotWell: 'rgba(15, 23, 42, 0.036)',
    accentColor: '#0D9488',
    patternStroke: 'rgba(13, 148, 136, 0.065)',
    patternKind: 'waves',
  },
  crescent_bay: {
    realmName: '冰川浅湾',
    roomCanvas: '#F2F6F7',
    matBg: '#E4EEF1',
    matBorder: '#D1E0E5',
    slotWell: 'rgba(15, 23, 42, 0.036)',
    accentColor: '#0891B2',
    patternStroke: 'rgba(8, 145, 178, 0.065)',
    patternKind: 'rings',
  },
  heart: {
    realmName: '柔雾樱砂',
    roomCanvas: '#F7F3F4',
    matBg: '#EFE7E9',
    matBorder: '#E2D5D8',
    slotWell: 'rgba(24, 24, 27, 0.035)',
    accentColor: '#E11D48',
    patternStroke: 'rgba(190, 18, 60, 0.055)',
    patternKind: 'dots',
  },
  diamond_ring: {
    realmName: '灰紫暮云',
    roomCanvas: '#F5F4F8',
    matBg: '#EAE8F1',
    matBorder: '#DAD6E6',
    slotWell: 'rgba(24, 24, 27, 0.036)',
    accentColor: '#6366F1',
    patternStroke: 'rgba(79, 70, 229, 0.058)',
    patternKind: 'rings',
  },
  butterfly: {
    realmName: '鼠尾草绿',
    roomCanvas: '#F3F6F3',
    matBg: '#E6EEE7',
    matBorder: '#D4E0D6',
    slotWell: 'rgba(20, 83, 45, 0.036)',
    accentColor: '#059669',
    patternStroke: 'rgba(5, 150, 105, 0.06)',
    patternKind: 'dots',
  },
  four_seasons: {
    realmName: '竹影白茶',
    roomCanvas: '#F4F6F2',
    matBg: '#E8EDE4',
    matBorder: '#D7DFD1',
    slotWell: 'rgba(24, 24, 27, 0.036)',
    accentColor: '#16A34A',
    patternStroke: 'rgba(22, 163, 74, 0.058)',
    patternKind: 'waves',
  },
  pyramid: {
    realmName: '暖杏砂岩',
    roomCanvas: '#F7F5F0',
    matBg: '#EFEAE0',
    matBorder: '#E1D9C8',
    slotWell: 'rgba(24, 24, 27, 0.038)',
    accentColor: '#D97706',
    patternStroke: 'rgba(180, 83, 9, 0.06)',
    patternKind: 'grid',
  },
  hourglass: {
    realmName: '燕麦陶土',
    roomCanvas: '#F6F4EF',
    matBg: '#EDE8DF',
    matBorder: '#DED7CA',
    slotWell: 'rgba(24, 24, 27, 0.038)',
    accentColor: '#B45309',
    patternStroke: 'rgba(146, 64, 14, 0.055)',
    patternKind: 'rings',
  },
  fortress: {
    realmName: '冷杉岩灰',
    roomCanvas: '#F3F4F6',
    matBg: '#E6E8EC',
    matBorder: '#D5D9E0',
    slotWell: 'rgba(15, 23, 42, 0.04)',
    accentColor: '#334155',
    patternStroke: 'rgba(15, 23, 42, 0.055)',
    patternKind: 'grid',
  },
  honeycomb: {
    realmName: '浅琥珀麻',
    roomCanvas: '#F7F5F1',
    matBg: '#EFEBE2',
    matBorder: '#E0D9CB',
    slotWell: 'rgba(24, 24, 27, 0.036)',
    accentColor: '#CA8A04',
    patternStroke: 'rgba(161, 98, 7, 0.058)',
    patternKind: 'dots',
  },
  imperial_palace: {
    realmName: '素宣丹砂',
    roomCanvas: '#F6F4F2',
    matBg: '#EDE9E4',
    matBorder: '#DFD8D0',
    slotWell: 'rgba(24, 24, 27, 0.038)',
    accentColor: '#DC2626',
    patternStroke: 'rgba(153, 27, 27, 0.052)',
    patternKind: 'grid',
  },
  dragon_corridor: {
    realmName: '松烟宣白',
    roomCanvas: '#F4F4F3',
    matBg: '#E9E9E6',
    matBorder: '#DADAD5',
    slotWell: 'rgba(24, 24, 27, 0.038)',
    accentColor: '#3F3F46',
    patternStroke: 'rgba(24, 24, 27, 0.055)',
    patternKind: 'waves',
  },
};

export function getLlkMapTheme(mapId?: string): LlkMapTheme {
  if (mapId && LLK_MAP_THEMES[mapId]) {
    return LLK_MAP_THEMES[mapId];
  }
  return LLK_MAP_THEMES.classic;
}

/**
 * 房间纯净极简背景底色（无花哨图片、无漂浮霓虹点，仅随地图切换极淡莫兰迪纸感色调）
 */
export const LlkRoomAmbientBackdrop: React.FC<{ mapId?: string }> = React.memo(({ mapId }) => {
  const theme = getLlkMapTheme(mapId);
  return (
    <div
      className="llk-room-ambient"
      style={{ background: theme.roomCanvas }}
      aria-hidden="true"
    />
  );
});

/**
 * 棋盘哑光桌垫极简几何肌理层（克制 1px 线条，绝不干扰牌面辨识度）
 */
export const LlkBoardBackdrop: React.FC<{
  mapId?: string;
  revealProgress?: number;
}> = React.memo(({ mapId }) => {
  const theme = getLlkMapTheme(mapId);
  const pid = `llk_pat_${mapId || 'classic'}`;

  return (
    <div
      className="llk-scenic-backdrop"
      style={{ background: theme.matBg }}
      aria-hidden="true"
    >
      <svg className="llk-mat-pattern-svg" width="100%" height="100%">
        <defs>
          {theme.patternKind === 'dots' && (
            <pattern id={pid} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="1.15" fill={theme.patternStroke} />
            </pattern>
          )}
          {theme.patternKind === 'grid' && (
            <pattern id={pid} width="32" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke={theme.patternStroke}
                strokeWidth="1"
              />
            </pattern>
          )}
          {theme.patternKind === 'rings' && (
            <pattern id={pid} width="48" height="48" patternUnits="userSpaceOnUse">
              <circle
                cx="24"
                cy="24"
                r="16"
                fill="none"
                stroke={theme.patternStroke}
                strokeWidth="1"
              />
            </pattern>
          )}
          {theme.patternKind === 'waves' && (
            <pattern id={pid} width="40" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M0 10 Q 10 3, 20 10 T 40 10"
                fill="none"
                stroke={theme.patternStroke}
                strokeWidth="1"
              />
            </pattern>
          )}
        </defs>
        <rect width="100%" height="100%" fill={`url(#${pid})`} />
      </svg>
    </div>
  );
});

/**
 * 16 图选图弹窗：干净克制的莫兰迪桌垫 + 几何阵型缩略图
 */
export const LlkMapCardPreview: React.FC<{
  mapId: string;
  mask: number[][];
}> = React.memo(({ mapId, mask }) => {
  const theme = getLlkMapTheme(mapId);
  return (
    <div
      className="llk-card-scenic-preview"
      style={{
        background: theme.matBg,
        borderColor: theme.matBorder,
      }}
      aria-hidden="true"
    >
      <div className="llk-card-mask-overlay">
        {mask.map((row, rIdx) => (
          <div key={rIdx} className="llk-card-mask-row">
            {row.map((cell, cIdx) => (
              <span
                key={cIdx}
                className={`llk-card-mask-dot ${cell ? 'is-on' : 'is-off'}`}
                style={
                  cell
                    ? {
                        background: '#FFFFFF',
                        borderColor: theme.matBorder,
                        boxShadow: `0 1px 0 ${theme.matBorder}`,
                      }
                    : undefined
                }
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
});

/**
 * 大厅 12 张连连看圆桌中心极简陶瓷圆盘（去掉土豪金边与花哨底图）
 */
export const LlkTabletopDiorama: React.FC<{
  mapId: string;
  mapName: string;
  status: 'waiting' | 'playing';
  seatedCount: number;
  maxSeats: number;
}> = React.memo(({ mapId, mapName, status, seatedCount, maxSeats }) => {
  const theme = getLlkMapTheme(mapId);
  return (
    <div
      className={`qq-round-disc llk-scenic-disc ${status === 'playing' ? 'is-playing' : ''}`}
      style={{
        background: '#FFFFFF',
        borderColor: status === 'playing' ? '#FF2442' : '#E4E2DC',
      }}
    >
      <div
        className="qq-round-disc-inner llk-disc-content"
        style={{ background: theme.matBg, borderColor: theme.matBorder }}
      >
        <span className="llk-disc-realm" style={{ color: theme.accentColor }}>
          {theme.realmName}
        </span>
        <strong className="qq-disc-map">{mapName}</strong>
        <span className="qq-disc-meta">
          {status === 'playing' ? '对局进行中' : `${seatedCount}/${maxSeats} 人入座`}
        </span>
      </div>
    </div>
  );
});

import React from 'react';

export interface LlkMapTheme {
  artUrl: string;
  realmName: string;
  borderPrimary: string;
  borderSecondary: string;
  cornerGem: string;
  glowColor: string;
  roomGlowA: string;
  roomGlowB: string;
  particleColor: string;
  imageFilter: string;
  baseVeilOpacity: number;
}

const ART_URLS = {
  cosmos: new URL('./llkArt/cosmos.webp', import.meta.url).href,
  sanctuary: new URL('./llkArt/sanctuary.webp', import.meta.url).href,
  lagoon: new URL('./llkArt/lagoon.webp', import.meta.url).href,
  roseCrystal: new URL('./llkArt/rose_crystal.webp', import.meta.url).href,
  fairyGrove: new URL('./llkArt/fairy_grove.webp', import.meta.url).href,
  desertPyramid: new URL('./llkArt/desert_pyramid.webp', import.meta.url).href,
  clockworkCitadel: new URL('./llkArt/clockwork_citadel.webp', import.meta.url).href,
  imperialPalace: new URL('./llkArt/imperial_palace.webp', import.meta.url).href,
};

export const LLK_MAP_THEMES: Record<string, LlkMapTheme> = {
  classic: {
    artUrl: ART_URLS.cosmos,
    realmName: '极光星盘',
    borderPrimary: '#60A5FA',
    borderSecondary: '#FBBF24',
    cornerGem: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.36)',
    roomGlowA: 'rgba(37, 99, 235, 0.34)',
    roomGlowB: 'rgba(16, 185, 129, 0.22)',
    particleColor: '#7DD3FC',
    imageFilter: 'saturate(1.08) contrast(1.03)',
    baseVeilOpacity: 0.16,
  },
  starfield: {
    artUrl: ART_URLS.cosmos,
    realmName: '幻紫星河',
    borderPrimary: '#A78BFA',
    borderSecondary: '#38BDF8',
    cornerGem: '#C084FC',
    glowColor: 'rgba(167, 139, 250, 0.38)',
    roomGlowA: 'rgba(109, 40, 217, 0.34)',
    roomGlowB: 'rgba(14, 165, 233, 0.24)',
    particleColor: '#DDD6FE',
    imageFilter: 'hue-rotate(18deg) saturate(1.14) contrast(1.04)',
    baseVeilOpacity: 0.16,
  },
  cross_arena: {
    artUrl: ART_URLS.sanctuary,
    realmName: '圣光云殿',
    borderPrimary: '#FBBF24',
    borderSecondary: '#93C5FD',
    cornerGem: '#FDE047',
    glowColor: 'rgba(251, 191, 36, 0.34)',
    roomGlowA: 'rgba(59, 130, 246, 0.28)',
    roomGlowB: 'rgba(245, 158, 11, 0.24)',
    particleColor: '#FEF08A',
    imageFilter: 'saturate(1.08) brightness(0.92)',
    baseVeilOpacity: 0.34,
  },
  sky_bridge: {
    artUrl: ART_URLS.sanctuary,
    realmName: '虹桥仙境',
    borderPrimary: '#7DD3FC',
    borderSecondary: '#F472B6',
    cornerGem: '#38BDF8',
    glowColor: 'rgba(125, 211, 252, 0.36)',
    roomGlowA: 'rgba(14, 165, 233, 0.30)',
    roomGlowB: 'rgba(236, 72, 153, 0.22)',
    particleColor: '#E0F2FE',
    imageFilter: 'hue-rotate(-12deg) saturate(1.14) brightness(0.9)',
    baseVeilOpacity: 0.34,
  },
  twin_islands: {
    artUrl: ART_URLS.lagoon,
    realmName: '碧海双岛',
    borderPrimary: '#2DD4BF',
    borderSecondary: '#60A5FA',
    cornerGem: '#34D399',
    glowColor: 'rgba(45, 212, 191, 0.36)',
    roomGlowA: 'rgba(13, 148, 136, 0.34)',
    roomGlowB: 'rgba(37, 99, 235, 0.24)',
    particleColor: '#5EEAD4',
    imageFilter: 'saturate(1.1) contrast(1.03)',
    baseVeilOpacity: 0.2,
  },
  crescent_bay: {
    artUrl: ART_URLS.lagoon,
    realmName: '银月珊瑚湾',
    borderPrimary: '#38BDF8',
    borderSecondary: '#A7F3D0',
    cornerGem: '#22D3EE',
    glowColor: 'rgba(56, 189, 248, 0.36)',
    roomGlowA: 'rgba(2, 132, 199, 0.34)',
    roomGlowB: 'rgba(20, 184, 166, 0.24)',
    particleColor: '#A5F3FC',
    imageFilter: 'hue-rotate(12deg) saturate(1.12) brightness(0.96)',
    baseVeilOpacity: 0.2,
  },
  heart: {
    artUrl: ART_URLS.roseCrystal,
    realmName: '绯樱水晶宫',
    borderPrimary: '#F472B6',
    borderSecondary: '#FDE047',
    cornerGem: '#FB7185',
    glowColor: 'rgba(244, 114, 182, 0.38)',
    roomGlowA: 'rgba(190, 24, 93, 0.32)',
    roomGlowB: 'rgba(126, 34, 206, 0.26)',
    particleColor: '#FBCFE8',
    imageFilter: 'saturate(1.1) contrast(1.03)',
    baseVeilOpacity: 0.18,
  },
  diamond_ring: {
    artUrl: ART_URLS.roseCrystal,
    realmName: '紫晶钻戒庭',
    borderPrimary: '#C084FC',
    borderSecondary: '#F9A8D4',
    cornerGem: '#E879F9',
    glowColor: 'rgba(192, 132, 252, 0.38)',
    roomGlowA: 'rgba(126, 34, 206, 0.34)',
    roomGlowB: 'rgba(219, 39, 119, 0.24)',
    particleColor: '#F5D0FE',
    imageFilter: 'hue-rotate(18deg) saturate(1.12)',
    baseVeilOpacity: 0.18,
  },
  butterfly: {
    artUrl: ART_URLS.fairyGrove,
    realmName: '萤火蝶林',
    borderPrimary: '#34D399',
    borderSecondary: '#F472B6',
    cornerGem: '#10B981',
    glowColor: 'rgba(52, 211, 153, 0.35)',
    roomGlowA: 'rgba(5, 150, 105, 0.32)',
    roomGlowB: 'rgba(217, 119, 6, 0.20)',
    particleColor: '#FDE047',
    imageFilter: 'saturate(1.1) contrast(1.03)',
    baseVeilOpacity: 0.17,
  },
  four_seasons: {
    artUrl: ART_URLS.fairyGrove,
    realmName: '四时荷塘',
    borderPrimary: '#4ADE80',
    borderSecondary: '#FBBF24',
    cornerGem: '#34D399',
    glowColor: 'rgba(74, 222, 128, 0.34)',
    roomGlowA: 'rgba(16, 185, 129, 0.30)',
    roomGlowB: 'rgba(225, 29, 72, 0.20)',
    particleColor: '#BEF264',
    imageFilter: 'hue-rotate(-10deg) saturate(1.12)',
    baseVeilOpacity: 0.17,
  },
  pyramid: {
    artUrl: ART_URLS.desertPyramid,
    realmName: '星夜金字塔',
    borderPrimary: '#F59E0B',
    borderSecondary: '#60A5FA',
    cornerGem: '#FBBF24',
    glowColor: 'rgba(245, 158, 11, 0.38)',
    roomGlowA: 'rgba(180, 83, 9, 0.32)',
    roomGlowB: 'rgba(30, 64, 175, 0.28)',
    particleColor: '#FDE68A',
    imageFilter: 'saturate(1.1) contrast(1.04)',
    baseVeilOpacity: 0.17,
  },
  hourglass: {
    artUrl: ART_URLS.desertPyramid,
    realmName: '流沙秘坛',
    borderPrimary: '#FBBF24',
    borderSecondary: '#A78BFA',
    cornerGem: '#F59E0B',
    glowColor: 'rgba(251, 191, 36, 0.36)',
    roomGlowA: 'rgba(146, 64, 14, 0.32)',
    roomGlowB: 'rgba(88, 28, 135, 0.26)',
    particleColor: '#FEF08A',
    imageFilter: 'hue-rotate(10deg) saturate(1.12)',
    baseVeilOpacity: 0.17,
  },
  fortress: {
    artUrl: ART_URLS.clockworkCitadel,
    realmName: '秘银齿轮城',
    borderPrimary: '#D97706',
    borderSecondary: '#93C5FD',
    cornerGem: '#F59E0B',
    glowColor: 'rgba(217, 119, 6, 0.36)',
    roomGlowA: 'rgba(146, 64, 14, 0.30)',
    roomGlowB: 'rgba(30, 58, 138, 0.28)',
    particleColor: '#FCD34D',
    imageFilter: 'saturate(1.08) contrast(1.04)',
    baseVeilOpacity: 0.18,
  },
  honeycomb: {
    artUrl: ART_URLS.clockworkCitadel,
    realmName: '流金蜂巢殿',
    borderPrimary: '#F59E0B',
    borderSecondary: '#FDE047',
    cornerGem: '#FBBF24',
    glowColor: 'rgba(245, 158, 11, 0.38)',
    roomGlowA: 'rgba(180, 83, 9, 0.34)',
    roomGlowB: 'rgba(113, 63, 18, 0.26)',
    particleColor: '#FDE047',
    imageFilter: 'hue-rotate(-6deg) saturate(1.16) contrast(1.05)',
    baseVeilOpacity: 0.18,
  },
  imperial_palace: {
    artUrl: ART_URLS.imperialPalace,
    realmName: '紫禁琉璃殿',
    borderPrimary: '#F59E0B',
    borderSecondary: '#FB7185',
    cornerGem: '#FDE047',
    glowColor: 'rgba(245, 158, 11, 0.40)',
    roomGlowA: 'rgba(185, 28, 28, 0.32)',
    roomGlowB: 'rgba(180, 83, 9, 0.28)',
    particleColor: '#FDE047',
    imageFilter: 'saturate(1.12) contrast(1.04)',
    baseVeilOpacity: 0.18,
  },
  dragon_corridor: {
    artUrl: ART_URLS.imperialPalace,
    realmName: '九曲宫灯廊',
    borderPrimary: '#FB7185',
    borderSecondary: '#FBBF24',
    cornerGem: '#F43F5E',
    glowColor: 'rgba(251, 113, 133, 0.36)',
    roomGlowA: 'rgba(159, 18, 57, 0.32)',
    roomGlowB: 'rgba(180, 83, 9, 0.26)',
    particleColor: '#FECDD3',
    imageFilter: 'hue-rotate(-8deg) saturate(1.14)',
    baseVeilOpacity: 0.18,
  },
};

export function getLlkMapTheme(mapId?: string): LlkMapTheme {
  if (mapId && LLK_MAP_THEMES[mapId]) {
    return LLK_MAP_THEMES[mapId];
  }
  return LLK_MAP_THEMES.classic;
}

const AMBIENT_MOTES = [
  { left: '7%', top: '16%', size: 4, delay: '0s', dur: '7.5s' },
  { left: '16%', top: '74%', size: 5, delay: '1.4s', dur: '8.8s' },
  { left: '26%', top: '28%', size: 3.5, delay: '2.6s', dur: '6.8s' },
  { left: '38%', top: '84%', size: 4.5, delay: '0.8s', dur: '9.2s' },
  { left: '52%', top: '14%', size: 4, delay: '3.1s', dur: '7.9s' },
  { left: '64%', top: '78%', size: 5, delay: '1.9s', dur: '8.4s' },
  { left: '76%', top: '22%', size: 3.5, delay: '2.2s', dur: '7.1s' },
  { left: '88%', top: '66%', size: 4.5, delay: '0.5s', dur: '8.6s' },
  { left: '93%', top: '30%', size: 3.5, delay: '3.6s', dur: '7.4s' },
];

/**
 * 房间全屏沉浸式动态主题氛围背景层（随当前所选地图实时切换柔焦画卷、极光晕染与漂浮星尘/萤火）
 */
export const LlkRoomAmbientBackdrop: React.FC<{ mapId?: string }> = React.memo(({ mapId }) => {
  const theme = getLlkMapTheme(mapId);
  return (
    <div className="llk-room-ambient" aria-hidden="true">
      <img
        key={theme.artUrl}
        src={theme.artUrl}
        alt=""
        className="llk-room-ambient-img"
        style={{ filter: `blur(22px) brightness(0.42) ${theme.imageFilter}` }}
      />
      <div
        className="llk-room-ambient-aurora"
        style={{
          background: `radial-gradient(circle at 18% 18%, ${theme.roomGlowA} 0%, transparent 52%), radial-gradient(circle at 82% 80%, ${theme.roomGlowB} 0%, transparent 54%), linear-gradient(180deg, rgba(4, 9, 26, 0.56) 0%, rgba(5, 11, 30, 0.82) 100%)`,
        }}
      />
      <div className="llk-room-ambient-motes">
        {AMBIENT_MOTES.map((m, idx) => (
          <span
            key={idx}
            className="llk-ambient-mote"
            style={{
              left: m.left,
              top: m.top,
              width: `${m.size}px`,
              height: `${m.size}px`,
              background: theme.particleColor,
              boxShadow: `0 0 10px ${theme.particleColor}`,
              animationDelay: m.delay,
              animationDuration: m.dur,
            }}
          />
        ))}
      </div>
    </div>
  );
});

/**
 * 棋盘内部高清手绘场景底图 + 四角宝石鎏金雕花护角 + 动态消除揭幕遮罩
 */
export const LlkBoardBackdrop: React.FC<{
  mapId?: string;
  revealProgress?: number;
}> = React.memo(({ mapId, revealProgress = 0 }) => {
  const theme = getLlkMapTheme(mapId);
  const clamped = Math.max(0, Math.min(1, revealProgress));
  // 随玩家不断消除方块，中央柔暗衬底渐次揭开，完整绽放底层精美画卷
  const veilAlpha = Math.max(0.04, theme.baseVeilOpacity * (1 - clamped * 0.72));

  return (
    <div className="llk-scenic-backdrop" aria-hidden="true">
      <img
        src={theme.artUrl}
        alt=""
        className="llk-scenic-img"
        style={{ filter: theme.imageFilter }}
      />
      <div
        className="llk-scenic-veil"
        style={{
          background: `radial-gradient(ellipse at 50% 50%, rgba(7, 14, 36, ${veilAlpha.toFixed(
            3
          )}) 0%, rgba(4, 9, 24, ${(veilAlpha + 0.14).toFixed(3)}) 100%)`,
        }}
      />
      <div
        className="llk-scenic-inner-rim"
        style={{
          borderColor: theme.borderSecondary,
          boxShadow: `inset 0 0 24px ${theme.glowColor}`,
        }}
      />

      {/* 四角鎏金宝石护角 */}
      {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => (
        <svg
          key={pos}
          viewBox="0 0 36 36"
          className={`llk-corner-clasp is-${pos}`}
        >
          <path
            d="M2 24V7C2 4.2 4.2 2 7 2H24"
            fill="none"
            stroke={theme.borderSecondary}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M6 18V8.5C6 7.1 7.1 6 8.5 6H18"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.65"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <polygon
            points="7,2 12,7 7,12 2,7"
            fill={theme.cornerGem}
            stroke="#FFF"
            strokeWidth="1.1"
          />
        </svg>
      ))}
    </div>
  );
});

/**
 * 16 图选图弹窗：高清画卷缩略横幅 + 8x12 发光水晶阵型叠印
 */
export const LlkMapCardPreview: React.FC<{
  mapId: string;
  mask: number[][];
}> = React.memo(({ mapId, mask }) => {
  const theme = getLlkMapTheme(mapId);
  return (
    <div
      className="llk-card-scenic-preview"
      style={{ borderColor: theme.borderPrimary }}
      aria-hidden="true"
    >
      <img
        src={theme.artUrl}
        alt=""
        className="llk-card-scenic-img"
        loading="lazy"
        style={{ filter: theme.imageFilter }}
      />
      <div className="llk-card-scenic-shade" />
      <span className="llk-card-realm-badge" style={{ borderColor: theme.borderSecondary }}>
        {theme.realmName}
      </span>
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
                        borderColor: theme.borderPrimary,
                        boxShadow: `0 0 6px ${theme.glowColor}`,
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
 * 大厅 12 张连连看圆桌中心微缩景观盘面（展示本桌当前地图实景画卷与状态）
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
        borderColor: status === 'playing' ? '#FB7185' : theme.borderPrimary,
        boxShadow: `0 0 0 3px rgba(8, 17, 44, 0.82), 0 10px 24px rgba(2, 6, 23, 0.65), 0 0 22px ${theme.glowColor}`,
      }}
    >
      <img
        src={theme.artUrl}
        alt=""
        className="llk-disc-bg-img"
        loading="lazy"
        style={{ filter: theme.imageFilter }}
      />
      <div className="llk-disc-bg-veil" />
      <div className="qq-round-disc-inner llk-disc-content">
        <span className="llk-disc-realm">{theme.realmName}</span>
        <strong className="qq-disc-map">{mapName}</strong>
        <span className="qq-disc-meta">
          {status === 'playing' ? '实时激战中' : `${seatedCount}/${maxSeats} 人入座`}
        </span>
      </div>
    </div>
  );
});

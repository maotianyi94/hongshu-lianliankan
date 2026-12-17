import React, { useId } from 'react';

const HERO_PALETTES = [
  { hat: '#F43F5E', hatDark: '#BE123C', accent: '#FDE047', bgA: '#FB7185', bgB: '#9F1239' }, // 0 绯红飞翼仔
  { hat: '#3B82F6', hatDark: '#1D4ED8', accent: '#7DD3FC', bgA: '#60A5FA', bgB: '#1E3A8A' }, // 1 冰蓝水泡侠
  { hat: '#F59E0B', hatDark: '#B45309', accent: '#FEF08A', bgA: '#FBBF24', bgB: '#78350F' }, // 2 甜橙小皇子
  { hat: '#10B981', hatDark: '#047857', accent: '#A7F3D0', bgA: '#34D399', bgB: '#064E3B' }, // 3 翡翠小恐龙
  { hat: '#A855F7', hatDark: '#6D28D9', accent: '#FDE047', bgA: '#C084FC', bgB: '#4C1D95' }, // 4 紫晶猫耳喵
  { hat: '#EC4899', hatDark: '#BE185D', accent: '#FEF08A', bgA: '#F472B6', bgB: '#831843' }, // 5 蜜桃粉兔宝
];

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Q版糖泡/连连看英雄立体插画头像（告别简陋单字方块，6种特色头饰造型 + 专属AI机甲萌宠）
 */
export const ChibiAvatar: React.FC<{
  seed: string;
  seatIndex?: number;
  isBot?: boolean;
  size?: number;
  className?: string;
}> = ({ seed, seatIndex, isBot = false, size = 40, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  const idx =
    typeof seatIndex === 'number' && seatIndex >= 0
      ? seatIndex % HERO_PALETTES.length
      : hashSeed(seed || 'hero') % HERO_PALETTES.length;
  const pal = HERO_PALETTES[idx];

  if (isBot) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        className={`chibi-avatar-svg ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`botbg-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#1E3A8A" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="60" height="60" rx="18" fill={`url(#botbg-${uid})`} stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
        {/* 天线 */}
        <line x1="32" y1="7" x2="32" y2="15" stroke="#BAE6FD" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="7" r="4" fill="#FDE047" />
        {/* 机甲圆头盔 */}
        <rect x="12" y="15" width="40" height="36" rx="16" fill="#E0F2FE" stroke="#0284C7" strokeWidth="2.5" />
        {/* 侧耳 */}
        <rect x="7" y="26" width="6" height="14" rx="3" fill="#38BDF8" />
        <rect x="51" y="26" width="6" height="14" rx="3" fill="#38BDF8" />
        {/* 护目镜屏幕 */}
        <rect x="17" y="24" width="30" height="17" rx="8" fill="#0F172A" />
        {/* 发光萌眼 */}
        <circle cx="25" cy="32.5" r="3.6" fill="#38BDF8" />
        <circle cx="39" cy="32.5" r="3.6" fill="#38BDF8" />
        <circle cx="26" cy="31.2" r="1.3" fill="#FFFFFF" />
        <circle cx="40" cy="31.2" r="1.3" fill="#FFFFFF" />
        <path d="M29 36.5 Q32 39 35 36.5" fill="none" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={`chibi-avatar-svg ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={pal.bgA} />
          <stop offset="100%" stopColor={pal.bgB} />
        </linearGradient>
        <linearGradient id={`hat-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={pal.hat} />
          <stop offset="100%" stopColor={pal.hatDark} />
        </linearGradient>
      </defs>

      {/* 头像底框 */}
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="18"
        fill={`url(#bg-${uid})`}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="2"
      />

      {/* 特色耳饰（猫耳 / 兔耳 / 飞翼 / 恐龙角） */}
      {idx === 0 && (
        <>
          <path d="M11 28 L4 21 L14 22 Z" fill="#FFFFFF" stroke={pal.hatDark} strokeWidth="1.5" />
          <path d="M53 28 L60 21 L50 22 Z" fill="#FFFFFF" stroke={pal.hatDark} strokeWidth="1.5" />
        </>
      )}
      {idx === 3 && (
        <>
          <polygon points="32,5 27,14 37,14" fill="#FDE047" />
          <polygon points="21,8 19,16 26,14" fill="#A7F3D0" />
          <polygon points="43,8 45,16 38,14" fill="#A7F3D0" />
        </>
      )}
      {idx === 4 && (
        <>
          <polygon points="15,22 13,8 26,15" fill={`url(#hat-${uid})`} stroke="#FFFFFF" strokeWidth="1.5" />
          <polygon points="49,22 51,8 38,15" fill={`url(#hat-${uid})`} stroke="#FFFFFF" strokeWidth="1.5" />
        </>
      )}
      {idx === 5 && (
        <>
          <ellipse cx="22" cy="12" rx="4.5" ry="9" fill="#FBCFE8" stroke="#DB2777" strokeWidth="1.5" />
          <ellipse cx="42" cy="12" rx="4.5" ry="9" fill="#FBCFE8" stroke="#DB2777" strokeWidth="1.5" />
        </>
      )}

      {/* 小肩膀 */}
      <path d="M16 58 C18 49, 46 49, 48 58 Z" fill={`url(#hat-${uid})`} stroke="#FFFFFF" strokeWidth="1.8" />

      {/* Q版圆润头盔外轮廓 */}
      <circle cx="32" cy="33" r="20.5" fill={`url(#hat-${uid})`} stroke="#FFFFFF" strokeWidth="2.2" />

      {/* 软萌脸蛋 */}
      <ellipse cx="32" cy="36.5" rx="15.5" ry="13.2" fill="#FFF4E6" />

      {/* 头盔帽檐高光与配饰 */}
      <path
        d="M15 27 Q32 19 49 27"
        fill="none"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      {idx === 1 && (
        <>
          <rect x="17" y="17" width="13" height="8" rx="4" fill="#BAE6FD" stroke="#1E3A8A" strokeWidth="1.8" />
          <rect x="34" y="17" width="13" height="8" rx="4" fill="#BAE6FD" stroke="#1E3A8A" strokeWidth="1.8" />
        </>
      )}
      {idx === 2 && (
        <path d="M23 16 L26 9 L32 14 L38 9 L41 16 Z" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
      )}
      {idx === 0 && <circle cx="32" cy="19" r="3.6" fill={pal.accent} />}

      {/* 腮红 */}
      <ellipse cx="21.5" cy="40" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.78" />
      <ellipse cx="42.5" cy="40" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.78" />

      {/* 灵动大眼睛 */}
      <ellipse cx="25.5" cy="35.5" rx="2.9" ry="3.4" fill="#1E293B" />
      <ellipse cx="38.5" cy="35.5" rx="2.9" ry="3.4" fill="#1E293B" />
      <circle cx="24.6" cy="34.2" r="1.2" fill="#FFFFFF" />
      <circle cx="37.6" cy="34.2" r="1.2" fill="#FFFFFF" />

      {/* 开心微笑 */}
      <path
        d="M29 41.2 Q32 44.2 35 41.2"
        fill="none"
        stroke="#9A3412"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};

/**
 * 3D 晶莹果冻糖泡插画图标
 */
export const SugarBubbleArt: React.FC<{ size?: number }> = ({ size = 28 }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={`sb-${uid}`} cx="34%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="32%" stopColor="#7DD3FC" />
          <stop offset="78%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="19" fill={`url(#sb-${uid})`} stroke="#E0F2FE" strokeWidth="2.2" />
      <ellipse
        cx="17.5"
        cy="15.5"
        rx="5.5"
        ry="3.2"
        transform="rotate(-28 17.5 15.5)"
        fill="#FFFFFF"
        opacity="0.92"
      />
      <circle cx="31" cy="31" r="2.6" fill="#BAE6FD" opacity="0.7" />
    </svg>
  );
};

/**
 * 3D 火花引线炸弹道具图标（连连看炸弹 & 红薯堂炸弹）
 */
export const BombPropArt: React.FC<{ size?: number }> = ({ size = 28 }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={`bm-${uid}`} cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="45%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#020617" />
        </radialGradient>
      </defs>
      {/* 引线与火花 */}
      <path d="M29 14 Q34 7 40 9" fill="none" stroke="#FCD34D" strokeWidth="2.8" strokeLinecap="round" />
      <polygon
        points="40,3 42,7.5 46.5,9 42,10.5 40,15 38,10.5 33.5,9 38,7.5"
        fill="#FDE047"
        stroke="#F97316"
        strokeWidth="1"
      />
      {/* 金属帽口 */}
      <rect x="21" y="12" width="9" height="5" rx="2" transform="rotate(18 25 14)" fill="#F59E0B" />
      {/* 炸弹球体 */}
      <circle cx="22" cy="28" r="15.5" fill={`url(#bm-${uid})`} stroke="#475569" strokeWidth="1.8" />
      <ellipse cx="16.5" cy="22" rx="4.2" ry="2.4" transform="rotate(-30 16.5 22)" fill="rgba(255,255,255,0.55)" />
    </svg>
  );
};

/**
 * 3D 魔方水晶重排（乱序）道具图标
 */
export const ShufflePropArt: React.FC<{ size?: number }> = ({ size = 28 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <rect x="6" y="13" width="19" height="19" rx="5" transform="rotate(-12 15 22)" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="22" y="16" width="19" height="19" rx="5" transform="rotate(10 31 25)" fill="#818CF8" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="15" cy="22" r="2.3" fill="#FFFFFF" />
      <circle cx="29" cy="22" r="2" fill="#FDE047" />
      <circle cx="34" cy="29" r="2" fill="#FDE047" />
    </svg>
  );
};

/**
 * 3D 黄金救命针道具图标
 */
export const NeedlePropArt: React.FC<{ size?: number }> = ({ size = 28 }) => {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="rgba(250, 204, 21, 0.16)" stroke="rgba(253, 224, 71, 0.45)" strokeWidth="1.5" />
      <path d="M12 36 L29 19" stroke="#E2E8F0" strokeWidth="4" strokeLinecap="round" />
      <polygon points="38,10 26,17 31,22" fill="#FDE047" stroke="#F59E0B" strokeWidth="1.2" />
      <circle cx="12" cy="36" r="4.5" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="1.6" />
      <circle cx="38" cy="10" r="2.2" fill="#FFFFFF" />
    </svg>
  );
};

/**
 * 威力药水迷你属性图标
 */
export const PotionStatArt: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <rect x="9" y="2" width="6" height="3" rx="1" fill="#FDE68A" />
    <path d="M10 5 H14 L18 13 A6 6 0 1 1 6 13 Z" fill="#F97316" stroke="#FED7AA" strokeWidth="1.5" />
    <circle cx="10" cy="15" r="1.8" fill="#FEF08A" />
  </svg>
);

/**
 * 溜冰鞋迷你属性图标
 */
export const SkateStatArt: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 4 H13 V11 L19 13 A3 3 0 0 1 19 18 H5 V11 Z" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.4" />
    <circle cx="8" cy="20" r="2.2" fill="#FDE047" />
    <circle cx="16" cy="20" r="2.2" fill="#FDE047" />
  </svg>
);

/**
 * 大厅《欢乐连连看》主视觉徽章插画
 */
export const LlkChannelArt: React.FC = () => (
  <svg width="58" height="58" viewBox="0 0 68 68" aria-hidden="true">
    <rect x="4" y="4" width="60" height="60" rx="18" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="2.5" />
    <rect x="11" y="14" width="21" height="21" rx="6" fill="#EFF6FF" stroke="#38BDF8" strokeWidth="2" />
    <polygon points="21.5,18 24,23 29,23.5 25,27 26,32 21.5,29.5 17,32 18,27 14,23.5 19,23" fill="#F59E0B" />
    <rect x="36" y="33" width="21" height="21" rx="6" fill="#FFF1F2" stroke="#FB7185" strokeWidth="2" />
    <polygon points="46.5,37 49,42 54,42.5 50,46 51,51 46.5,48.5 42,51 43,46 39,42.5 44,42" fill="#E11D48" />
    <polyline
      points="32,24 46.5,24 46.5,33"
      fill="none"
      stroke="#FDE047"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="32" cy="24" r="3" fill="#FDE047" />
    <circle cx="46.5" cy="33" r="3" fill="#FDE047" />
  </svg>
);

/**
 * 大厅《红薯堂》主视觉徽章插画（Q版晶莹大糖泡 + 蒸笼包子）
 */
export const QqtChannelArt: React.FC = () => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width="58" height="58" viewBox="0 0 68 68" aria-hidden="true">
      <defs>
        <radialGradient id={`qqt-b-${uid}`} cx="34%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="30%" stopColor="#7DD3FC" />
          <stop offset="76%" stopColor="#0284C7" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="60" height="60" rx="18" fill="#881337" stroke="#FB7185" strokeWidth="2.5" />
      {/* 后景小蒸笼 */}
      <rect x="35" y="13" width="20" height="16" rx="5" fill="#FDE68A" stroke="#D97706" strokeWidth="2" />
      <circle cx="42" cy="20" r="3" fill="#FFFFFF" />
      <circle cx="49" cy="20" r="3" fill="#FFFFFF" />
      {/* 前景大果冻糖泡 */}
      <circle cx="28" cy="37" r="18" fill={`url(#qqt-b-${uid})`} stroke="#E0F2FE" strokeWidth="2.2" />
      <ellipse cx="21" cy="29" rx="5.5" ry="3" transform="rotate(-28 21 29)" fill="#FFFFFF" />
      {/* 火花星点 */}
      <circle cx="52" cy="44" r="3.5" fill="#FDE047" />
      <circle cx="14" cy="17" r="2.5" fill="#FDE047" />
    </svg>
  );
};

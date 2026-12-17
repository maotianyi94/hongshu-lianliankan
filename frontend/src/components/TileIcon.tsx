import React from 'react';

export interface TileTheme {
  bg: string;
  border: string;
  shadow: string;
  accent: string;
  rim: string;
  label: string;
}

export const TILE_THEMES: Record<number, TileTheme> = {
  1: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FFF1F2 58%, #FFE4E6 100%)',
    border: '#FB7185',
    shadow: '#BE123C',
    accent: '#E11D48',
    rim: 'rgba(251, 113, 133, 0.42)',
    label: '皇冠',
  },
  2: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FEFCE8 55%, #FEF08A 100%)',
    border: '#FACC15',
    shadow: '#B45309',
    accent: '#D97706',
    rim: 'rgba(250, 204, 21, 0.48)',
    label: '闪电',
  },
  3: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #ECFDF5 58%, #A7F3D0 100%)',
    border: '#10B981',
    shadow: '#047857',
    accent: '#059669',
    rim: 'rgba(52, 211, 153, 0.45)',
    label: '四叶草',
  },
  4: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #EEF2FF 58%, #C7D2FE 100%)',
    border: '#6366F1',
    shadow: '#3730A3',
    accent: '#4338CA',
    rim: 'rgba(129, 140, 248, 0.45)',
    label: '星月',
  },
  5: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FFF1F2 52%, #FECDD3 100%)',
    border: '#F43F5E',
    shadow: '#9F1239',
    accent: '#BE123C',
    rim: 'rgba(244, 63, 94, 0.45)',
    label: '红心',
  },
  6: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #ECFEFF 55%, #A5F3FC 100%)',
    border: '#06B6D4',
    shadow: '#0E7490',
    accent: '#0891B2',
    rim: 'rgba(34, 211, 238, 0.48)',
    label: '冰晶',
  },
  7: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FFF7ED 55%, #FED7AA 100%)',
    border: '#F97316',
    shadow: '#C2410C',
    accent: '#EA580C',
    rim: 'rgba(251, 146, 60, 0.46)',
    label: '柑橘',
  },
  8: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FFFBEB 55%, #FDE68A 100%)',
    border: '#F59E0B',
    shadow: '#92400E',
    accent: '#B45309',
    rim: 'rgba(245, 158, 11, 0.48)',
    label: '金铃',
  },
  9: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FAF5FF 55%, #E9D5FF 100%)',
    border: '#A855F7',
    shadow: '#6B21A8',
    accent: '#7E22CE',
    rim: 'rgba(192, 132, 252, 0.46)',
    label: '魔药',
  },
  10: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #F0FDFA 55%, #99F6E4 100%)',
    border: '#14B8A6',
    shadow: '#115E59',
    accent: '#0F766E',
    rim: 'rgba(45, 212, 191, 0.45)',
    label: '海星',
  },
  11: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FEF2F2 55%, #FECACA 100%)',
    border: '#EF4444',
    shadow: '#991B1B',
    accent: '#DC2626',
    rim: 'rgba(248, 113, 113, 0.45)',
    label: '烈日',
  },
  12: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FDF2F8 55%, #FBCFE8 100%)',
    border: '#EC4899',
    shadow: '#9D174D',
    accent: '#DB2777',
    rim: 'rgba(244, 114, 182, 0.45)',
    label: '音符',
  },
  13: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #F0F9FF 55%, #BAE6FD 100%)',
    border: '#0EA5E9',
    shadow: '#0369A1',
    accent: '#0284C7',
    rim: 'rgba(56, 189, 248, 0.48)',
    label: '蓝钻',
  },
  14: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FFF1F2 55%, #FFE4E6 100%)',
    border: '#E11D48',
    shadow: '#881337',
    accent: '#9F1239',
    rim: 'rgba(225, 29, 72, 0.45)',
    label: '樱桃',
  },
  15: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #EFF6FF 55%, #BFDBFE 100%)',
    border: '#3B82F6',
    shadow: '#1E40AF',
    accent: '#1D4ED8',
    rim: 'rgba(96, 165, 250, 0.46)',
    label: '星球',
  },
  16: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FDF4FF 55%, #F5D0FE 100%)',
    border: '#D946EF',
    shadow: '#86198F',
    accent: '#A21CAF',
    rim: 'rgba(232, 121, 249, 0.46)',
    label: '彩蝶',
  },
  17: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #F7FEE7 55%, #D9F99D 100%)',
    border: '#65A30D',
    shadow: '#3F6212',
    accent: '#4D7C0F',
    rim: 'rgba(132, 204, 22, 0.46)',
    label: '橡果',
  },
  18: {
    bg: 'linear-gradient(180deg, #FFFFFF 0%, #FEFCE8 55%, #FDE047 100%)',
    border: '#CA8A04',
    shadow: '#713F12',
    accent: '#92400E',
    rim: 'rgba(234, 179, 8, 0.48)',
    label: '圣盾',
  },
};

export const TileIcon: React.FC<{ type: number }> = React.memo(({ type }) => {
  switch (type) {
    case 1: // 皇家宝石金冠
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg1_g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="52%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="tg1_r" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <path
            d="M5 25L7.8 11.2L14.2 17.5L18 7.2L21.8 17.5L28.2 11.2L31 25H5Z"
            fill="url(#tg1_g)"
            stroke="#78350F"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M9 14L13.6 18.4L18 9.8" fill="none" stroke="#FEF9C3" strokeWidth="1.3" strokeLinecap="round" />
          <rect x="5.5" y="24.5" width="25" height="4.8" rx="2" fill="url(#tg1_r)" stroke="#881337" strokeWidth="1.5" />
          <circle cx="18" cy="19.5" r="2.7" fill="#F43F5E" stroke="#FFF" strokeWidth="1.2" />
          <circle cx="7.8" cy="10.4" r="1.9" fill="#FEF08A" stroke="#92400E" strokeWidth="1.1" />
          <circle cx="18" cy="6.6" r="2.2" fill="#FEF08A" stroke="#92400E" strokeWidth="1.1" />
          <circle cx="28.2" cy="10.4" r="1.9" fill="#FEF08A" stroke="#92400E" strokeWidth="1.1" />
        </svg>
      );

    case 2: // 雷霆流光闪电
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg2_g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="48%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <path
            d="M20.5 3.5L8 19H17L14.5 32.5L28 16H19L20.5 3.5Z"
            fill="url(#tg2_g)"
            stroke="#9A3412"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M19.2 7.5L11.5 17.4H17.4L16.2 26.2L24.2 17.2H18.4L19.2 7.5Z" fill="#FEF9C3" opacity="0.85" />
        </svg>
      );

    case 3: // 翡翠幸运四叶草
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg3_g" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="55%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </radialGradient>
          </defs>
          <path d="M18 22.5C18 26.5 19.5 29.5 21.5 31.5" fill="none" stroke="#065F46" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="13.2" cy="13" r="5.8" fill="url(#tg3_g)" stroke="#064E3B" strokeWidth="1.6" />
          <circle cx="22.8" cy="13" r="5.8" fill="url(#tg3_g)" stroke="#064E3B" strokeWidth="1.6" />
          <circle cx="13.2" cy="21.6" r="5.8" fill="url(#tg3_g)" stroke="#064E3B" strokeWidth="1.6" />
          <circle cx="22.8" cy="21.6" r="5.8" fill="url(#tg3_g)" stroke="#064E3B" strokeWidth="1.6" />
          <circle cx="11.4" cy="11" r="1.4" fill="#ECFDF5" opacity="0.9" />
          <circle cx="21" cy="11" r="1.4" fill="#ECFDF5" opacity="0.9" />
          <circle cx="18" cy="17.3" r="2.7" fill="#FDE047" stroke="#065F46" strokeWidth="1.2" />
        </svg>
      );

    case 4: // 幻夜星月
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg4_m" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A5B4FC" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#312E81" />
            </linearGradient>
          </defs>
          <path
            d="M24.2 26.2A10.8 10.8 0 0 1 14.5 6.5A11.4 11.4 0 1 0 29 21.2A10.6 10.6 0 0 1 24.2 26.2Z"
            fill="url(#tg4_m)"
            stroke="#1E1B4B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M10.5 14.5A8.5 8.5 0 0 1 12.8 9.6" fill="none" stroke="#E0E7FF" strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M24.8 6.2L26.3 9.5L29.6 11L26.3 12.5L24.8 15.8L23.3 12.5L20 11L23.3 9.5L24.8 6.2Z"
            fill="#FDE047"
            stroke="#B45309"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 5: // 绯红宝石心
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg5_h" cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="45%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#9F1239" />
            </radialGradient>
          </defs>
          <path
            d="M18 30.5C18 30.5 5.2 22.2 5.2 13.2C5.2 9 8.4 6 12.3 6C14.8 6 16.9 7.4 18 9.4C19.1 7.4 21.2 6 23.7 6C27.6 6 30.8 9 30.8 13.2C30.8 22.2 18 30.5 18 30.5Z"
            fill="url(#tg5_h)"
            stroke="#881337"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M9.5 12.2C9.5 10.3 11 9 13 9" fill="none" stroke="#FFF" strokeWidth="2.3" strokeLinecap="round" />
          <circle cx="15" cy="10.2" r="1" fill="#FFF" />
        </svg>
      );

    case 6: // 极地六棱冰晶
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg6_c" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="50%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <g stroke="#0369A1" strokeWidth="2.3" strokeLinecap="round">
            <line x1="18" y1="4.5" x2="18" y2="31.5" />
            <line x1="6.3" y1="11.2" x2="29.7" y2="24.8" />
            <line x1="29.7" y1="11.2" x2="6.3" y2="24.8" />
          </g>
          <polygon points="18,9.5 23.6,14.5 23.6,21.5 18,26.5 12.4,21.5 12.4,14.5" fill="url(#tg6_c)" stroke="#075985" strokeWidth="1.6" />
          <polygon points="18,13 21,18 18,23 15,18" fill="#FFFFFF" opacity="0.88" />
        </svg>
      );

    case 7: // 阳光蜜橘
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg7_o" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="55%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#C2410C" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="19.5" r="10.8" fill="url(#tg7_o)" stroke="#9A3412" strokeWidth="1.8" />
          <circle cx="18" cy="19.5" r="7.2" fill="#FFEDD5" stroke="#FB923C" strokeWidth="1.1" />
          <path d="M18 12.5V26.5M11 19.5H25M13.2 14.7L22.8 24.3M22.8 14.7L13.2 24.3" stroke="#EA580C" strokeWidth="1.4" />
          <path d="M18 8.2C20.4 4.8 24.5 4.8 25.8 7.5C23.5 9.5 20 9.4 18 8.2Z" fill="#22C55E" stroke="#166534" strokeWidth="1.4" />
        </svg>
      );

    case 8: // 招财金铃铛
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg8_b" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <path
            d="M8.5 24.5H27.5L25 20.8V15.2C25 10.8 22 7.8 18 7.8C14 7.8 11 10.8 11 15.2V20.8L8.5 24.5Z"
            fill="url(#tg8_b)"
            stroke="#78350F"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M13.6 14.5C13.6 12 15.2 10.3 17.5 10" fill="none" stroke="#FEF9C3" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="10" y="21.5" width="16" height="2.6" rx="1.2" fill="#E11D48" />
          <circle cx="18" cy="27.2" r="3" fill="#D97706" stroke="#78350F" strokeWidth="1.5" />
          <circle cx="18" cy="6.2" r="2.1" fill="#F43F5E" stroke="#881337" strokeWidth="1.2" />
        </svg>
      );

    case 9: // 星辰魔药瓶
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg9_p" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D8B4FE" />
              <stop offset="45%" stopColor="#A855F7" />
              <stop offset="100%" stopColor="#581C87" />
            </linearGradient>
          </defs>
          <rect x="14" y="4.5" width="8" height="3.8" rx="1.2" fill="#F59E0B" stroke="#78350F" strokeWidth="1.4" />
          <path
            d="M15.2 8.5V12.8L8.4 24.2C7.2 26.2 8.6 29.5 11.4 29.5H24.6C27.4 29.5 28.8 26.2 27.6 24.2L20.8 12.8V8.5"
            fill="#F3E8FF"
            stroke="#581C87"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M10.2 23.6L12.2 20.4H23.8L25.8 23.6C26.5 25 25.6 27.4 23.8 27.4H12.2C10.4 27.4 9.5 25 10.2 23.6Z"
            fill="url(#tg9_p)"
          />
          <circle cx="15.2" cy="23.8" r="1.6" fill="#FFF" />
          <circle cx="20.5" cy="25.2" r="1.1" fill="#E9D5FF" />
        </svg>
      );

    case 10: // 碧海珊瑚星
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg10_s" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5EEAD4" />
              <stop offset="55%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <path
            d="M18 4.8L22 13.2L31.2 14.5L24.5 21L26.1 30.2L18 25.8L9.9 30.2L11.5 21L4.8 14.5L14 13.2L18 4.8Z"
            fill="url(#tg10_s)"
            stroke="#134E4A"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="18.6" r="3.2" fill="#FEF08A" stroke="#0F766E" strokeWidth="1.2" />
        </svg>
      );

    case 11: // 炽阳神徽
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg11_s" cx="40%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#DC2626" />
            </radialGradient>
          </defs>
          <g stroke="#B91C1C" strokeWidth="2.4" strokeLinecap="round">
            <line x1="18" y1="3.8" x2="18" y2="7.8" />
            <line x1="18" y1="28.2" x2="18" y2="32.2" />
            <line x1="3.8" y1="18" x2="7.8" y2="18" />
            <line x1="28.2" y1="18" x2="32.2" y2="18" />
            <line x1="8" y1="8" x2="10.8" y2="10.8" />
            <line x1="25.2" y1="25.2" x2="28" y2="28" />
            <line x1="28" y1="8" x2="25.2" y2="10.8" />
            <line x1="10.8" y1="25.2" x2="8" y2="28" />
          </g>
          <circle cx="18" cy="18" r="7.8" fill="url(#tg11_s)" stroke="#7F1D1D" strokeWidth="1.8" />
          <circle cx="15.8" cy="15.6" r="2" fill="#FEF9C3" opacity="0.85" />
        </svg>
      );

    case 12: // 甜心八分音符
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg12_n" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="55%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#9D174D" />
            </linearGradient>
          </defs>
          <path
            d="M13.5 24.8V9.6L27 6.8V22"
            fill="none"
            stroke="#831843"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M13.5 13.4L27 10.6" stroke="#EC4899" strokeWidth="3" />
          <circle cx="10.6" cy="25.4" r="4.3" fill="url(#tg12_n)" stroke="#831843" strokeWidth="1.7" />
          <circle cx="24.1" cy="22.6" r="4.3" fill="url(#tg12_n)" stroke="#831843" strokeWidth="1.7" />
          <circle cx="9.4" cy="24.2" r="1.1" fill="#FFF" />
          <circle cx="22.9" cy="21.4" r="1.1" fill="#FFF" />
        </svg>
      );

    case 13: // 皇家切面蓝钻
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg13_d" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#BAE6FD" />
              <stop offset="48%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
          </defs>
          <polygon
            points="10,6.5 26,6.5 31.5,14.5 18,30.5 4.5,14.5"
            fill="url(#tg13_d)"
            stroke="#0C4A6E"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <polygon points="10,6.5 26,6.5 21.5,14.5 14.5,14.5" fill="#E0F2FE" opacity="0.82" />
          <polyline points="4.5,14.5 31.5,14.5" stroke="#075985" strokeWidth="1.5" />
          <polyline
            points="10,6.5 14.5,14.5 18,30.5 21.5,14.5 26,6.5"
            fill="none"
            stroke="#075985"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 14: // 玛瑙双樱桃
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg14_c" cx="35%" cy="30%" r="68%">
              <stop offset="0%" stopColor="#FDA4AF" />
              <stop offset="50%" stopColor="#E11D48" />
              <stop offset="100%" stopColor="#881337" />
            </radialGradient>
          </defs>
          <path
            d="M12 21.5C12.8 14.5 16.8 9.4 22.5 6.5C21.4 12.2 23 16.8 24.6 21.5"
            fill="none"
            stroke="#166534"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M22.5 6.5C26 5.4 28.8 7 29.4 9.4C26.5 10.5 23.6 9.4 22.5 6.5Z" fill="#22C55E" stroke="#14532D" strokeWidth="1.3" />
          <circle cx="11.6" cy="24.8" r="5.5" fill="url(#tg14_c)" stroke="#881337" strokeWidth="1.7" />
          <circle cx="24.2" cy="25.2" r="5.5" fill="url(#tg14_c)" stroke="#881337" strokeWidth="1.7" />
          <circle cx="10" cy="23" r="1.5" fill="#FFF" />
          <circle cx="22.6" cy="23.4" r="1.5" fill="#FFF" />
        </svg>
      );

    case 15: // 星环土星
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <radialGradient id="tg15_p" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="55%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="8.2" fill="url(#tg15_p)" stroke="#172554" strokeWidth="1.8" />
          <ellipse
            cx="18"
            cy="18"
            rx="14.2"
            ry="4.8"
            transform="rotate(-22 18 18)"
            fill="none"
            stroke="#FBBF24"
            strokeWidth="2.6"
          />
          <circle cx="15" cy="15" r="2" fill="#DBEAFE" opacity="0.9" />
        </svg>
      );

    case 16: // 琉璃幻蝶
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg16_w" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F5D0FE" />
              <stop offset="52%" stopColor="#D946EF" />
              <stop offset="100%" stopColor="#701A75" />
            </linearGradient>
          </defs>
          <path d="M18 16.8C13.4 8.5 5.2 8.5 5.8 15.6C6.4 20.2 12.2 20.8 18 18Z" fill="url(#tg16_w)" stroke="#701A75" strokeWidth="1.7" />
          <path d="M18 16.8C22.6 8.5 30.8 8.5 30.2 15.6C29.6 20.2 23.8 20.8 18 18Z" fill="url(#tg16_w)" stroke="#701A75" strokeWidth="1.7" />
          <path d="M18 18.4C13.4 20.2 8.4 23.8 10.6 27.6C12.8 30.4 16.8 26.5 18 21.4Z" fill="#F0ABFC" stroke="#701A75" strokeWidth="1.6" />
          <path d="M18 18.4C22.6 20.2 27.6 23.8 25.4 27.6C23.2 30.4 19.2 26.5 18 21.4Z" fill="#F0ABFC" stroke="#701A75" strokeWidth="1.6" />
          <circle cx="10.8" cy="14.5" r="1.5" fill="#FEF08A" />
          <circle cx="25.2" cy="14.5" r="1.5" fill="#FEF08A" />
          <line x1="18" y1="10.8" x2="18" y2="28" stroke="#4A044E" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );

    case 17: // 翡翠灵果
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg17_n" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#BEF264" />
              <stop offset="55%" stopColor="#84CC16" />
              <stop offset="100%" stopColor="#3F6212" />
            </linearGradient>
          </defs>
          <path
            d="M9.8 15.5H26.2C26.2 24.2 22.5 29.4 18 30.6C13.5 29.4 9.8 24.2 9.8 15.5Z"
            fill="url(#tg17_n)"
            stroke="#365314"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 15.5C8 11 12 8.6 18 8.6C24 8.6 28 11 28 15.5H8Z"
            fill="#B45309"
            stroke="#451A03"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M18 8.6V5.2" stroke="#451A03" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="14" cy="20" r="1.5" fill="#ECFCCB" opacity="0.85" />
        </svg>
      );

    case 18: // 黄金圣殿盾
    default:
      return (
        <svg viewBox="0 0 36 36" className="tile-svg" aria-hidden="true">
          <defs>
            <linearGradient id="tg18_s" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="50%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#A16207" />
            </linearGradient>
          </defs>
          <path
            d="M18 4.8L29.5 9.4V17.4C29.5 24.2 24.5 29.2 18 31.6C11.5 29.2 6.5 24.2 6.5 17.4V9.4L18 4.8Z"
            fill="url(#tg18_s)"
            stroke="#713F12"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M18 8L26.2 11.4V17.2C26.2 22.2 22.6 26 18 28C13.4 26 9.8 22.2 9.8 17.2V11.4L18 8Z"
            fill="#1D4ED8"
            opacity="0.22"
          />
          <path d="M18 9.2V26.8M11.4 16.5H24.6" stroke="#FEF9C3" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
  }
});

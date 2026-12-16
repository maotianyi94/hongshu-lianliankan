import React from 'react';

export interface TileTheme {
  bg: string;
  border: string;
  shadow: string;
  accent: string;
  label: string;
}

export const TILE_THEMES: Record<number, TileTheme> = {
  1: { bg: 'linear-gradient(180deg, #FFF1F2 0%, #FFE4E6 100%)', border: '#FB7185', shadow: '#E11D48', accent: '#E11D48', label: '皇冠' },
  2: { bg: 'linear-gradient(180deg, #FEFCE8 0%, #FEF08A 100%)', border: '#FACC15', shadow: '#CA8A04', accent: '#D97706', label: '闪电' },
  3: { bg: 'linear-gradient(180deg, #ECFDF5 0%, #D1FAE5 100%)', border: '#34D399', shadow: '#059669', accent: '#059669', label: '四叶草' },
  4: { bg: 'linear-gradient(180deg, #EEF2FF 0%, #E0E7FF 100%)', border: '#818CF8', shadow: '#4F46E5', accent: '#4338CA', label: '星月' },
  5: { bg: 'linear-gradient(180deg, #FFF1F2 0%, #FECDD3 100%)', border: '#F43F5E', shadow: '#BE123C', accent: '#BE123C', label: '红心' },
  6: { bg: 'linear-gradient(180deg, #ECFEFF 0%, #CFFAFE 100%)', border: '#22D3EE', shadow: '#0891B2', accent: '#0E7490', label: '冰晶' },
  7: { bg: 'linear-gradient(180deg, #FFF7ED 0%, #FFEDD5 100%)', border: '#FB923C', shadow: '#EA580C', accent: '#C2410C', label: '柑橘' },
  8: { bg: 'linear-gradient(180deg, #FFFBEB 0%, #FDE68A 100%)', border: '#F59E0B', shadow: '#B45309', accent: '#B45309', label: '金铃' },
  9: { bg: 'linear-gradient(180deg, #FAF5FF 0%, #F3E8FF 100%)', border: '#C084FC', shadow: '#7E22CE', accent: '#7E22CE', label: '魔药' },
  10: { bg: 'linear-gradient(180deg, #F0FDFA 0%, #CCFBF1 100%)', border: '#2DD4BF', shadow: '#0F766E', accent: '#0F766E', label: '海星' },
  11: { bg: 'linear-gradient(180deg, #FEF2F2 0%, #FEE2E2 100%)', border: '#F87171', shadow: '#B91C1C', accent: '#DC2626', label: '烈日' },
  12: { bg: 'linear-gradient(180deg, #FDF2F8 0%, #FCE7F3 100%)', border: '#F472B6', shadow: '#BE185D', accent: '#DB2777', label: '音符' },
  13: { bg: 'linear-gradient(180deg, #F0F9FF 0%, #BAE6FD 100%)', border: '#38BDF8', shadow: '#0284C7', accent: '#0369A1', label: '蓝钻' },
  14: { bg: 'linear-gradient(180deg, #FFF1F2 0%, #FFE4E6 100%)', border: '#E11D48', shadow: '#9F1239', accent: '#9F1239', label: '樱桃' },
  15: { bg: 'linear-gradient(180deg, #EFF6FF 0%, #DBEAFE 100%)', border: '#60A5FA', shadow: '#1D4ED8', accent: '#1E40AF', label: '星球' },
  16: { bg: 'linear-gradient(180deg, #FDF4FF 0%, #FAE8FF 100%)', border: '#E879F9', shadow: '#A21CAF', accent: '#A21CAF', label: '彩蝶' },
  17: { bg: 'linear-gradient(180deg, #F7FEE7 0%, #ECFCCB 100%)', border: '#84CC16', shadow: '#4D7C0F', accent: '#3F6212', label: '嫩芽' },
  18: { bg: 'linear-gradient(180deg, #FEFCE8 0%, #FDE047 100%)', border: '#EAB308', shadow: '#854D0E', accent: '#92400E', label: '圣盾' },
};

export const TileIcon: React.FC<{ type: number }> = ({ type }) => {
  switch (type) {
    case 1: // 皇冠
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M4 23L7 10L13 16L16 7L19 16L25 10L28 23H4Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.8" strokeLinejoin="round" />
          <rect x="5" y="23" width="22" height="4" rx="1.5" fill="#E11D48" stroke="#9F1239" strokeWidth="1.5" />
          <circle cx="16" cy="18" r="2.2" fill="#FFF" />
        </svg>
      );
    case 2: // 闪电
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M18 3L7 17H15L13 29L25 14H17L18 3Z" fill="#F97316" stroke="#9A3412" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M17 7L10.5 15.5H15.5L14.5 23L21.5 15H16.5L17 7Z" fill="#FDE047" />
        </svg>
      );
    case 3: // 四叶草
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <circle cx="12" cy="11.5" r="5" fill="#10B981" stroke="#065F46" strokeWidth="1.6" />
          <circle cx="20" cy="11.5" r="5" fill="#34D399" stroke="#065F46" strokeWidth="1.6" />
          <circle cx="12" cy="19.5" r="5" fill="#34D399" stroke="#065F46" strokeWidth="1.6" />
          <circle cx="20" cy="19.5" r="5" fill="#10B981" stroke="#065F46" strokeWidth="1.6" />
          <path d="M16 21V28" stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="16" cy="15.5" r="2.2" fill="#FEF08A" />
        </svg>
      );
    case 4: // 星月
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M21.5 23.5A9.5 9.5 0 0 1 13 6.2A10 10 0 1 0 25.8 19A9.4 9.4 0 0 1 21.5 23.5Z" fill="#6366F1" stroke="#312E81" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M22 6L23.2 8.8L26 10L23.2 11.2L22 14L20.8 11.2L18 10L20.8 8.8L22 6Z" fill="#FACC15" stroke="#CA8A04" strokeWidth="1" />
        </svg>
      );
    case 5: // 红心
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M16 27C16 27 5 19.8 5 11.8C5 8.2 7.8 5.5 11.2 5.5C13.4 5.5 15.1 6.7 16 8.4C16.9 6.7 18.6 5.5 20.8 5.5C24.2 5.5 27 8.2 27 11.8C27 19.8 16 27 16 27Z" fill="#F43F5E" stroke="#881337" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.5 10.5C9.5 9.2 10.6 8.3 12 8.3" stroke="#FFF" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 6: // 冰晶雪花
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <g stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round">
            <line x1="16" y1="4" x2="16" y2="28" />
            <line x1="5.6" y1="10" x2="26.4" y2="22" />
            <line x1="26.4" y1="10" x2="5.6" y2="22" />
          </g>
          <polygon points="16,11 20.5,16 16,21 11.5,16" fill="#38BDF8" stroke="#0369A1" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="2" fill="#FFF" />
        </svg>
      );
    case 7: // 活力柑橘
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <circle cx="16" cy="17.5" r="9.5" fill="#FB923C" stroke="#9A3412" strokeWidth="1.8" />
          <circle cx="16" cy="17.5" r="6.2" fill="#FED7AA" />
          <path d="M16 11.5V23.5M10 17.5H22" stroke="#EA580C" strokeWidth="1.5" />
          <path d="M16 7.5C18 4.5 21.5 4.5 22.5 6.8C20.5 8.5 17.5 8.5 16 7.5Z" fill="#22C55E" stroke="#15803D" strokeWidth="1.3" />
        </svg>
      );
    case 8: // 金铃铛
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M8 22H24L22 19V14C22 10.2 19.4 7.5 16 7.5C12.6 7.5 10 10.2 10 14V19L8 22Z" fill="#FBBF24" stroke="#92400E" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="24.2" r="2.6" fill="#D97706" stroke="#78350F" strokeWidth="1.4" />
          <circle cx="16" cy="6" r="1.8" fill="#EF4444" />
        </svg>
      );
    case 9: // 魔法药水
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <rect x="12.5" y="4" width="7" height="3.5" rx="1" fill="#F59E0B" stroke="#78350F" strokeWidth="1.3" />
          <path d="M13.5 7.5V11.5L7.5 21.5C6.5 23.2 7.7 26 10 26H22C24.3 26 25.5 23.2 24.5 21.5L18.5 11.5V7.5" fill="#E9D5FF" stroke="#6B21A8" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9 21L10.5 18.5H21.5L23 21C23.6 22.2 22.8 24.2 21.2 24.2H10.8C9.2 24.2 8.4 22.2 9 21Z" fill="#A855F7" />
          <circle cx="14" cy="21" r="1.4" fill="#FFF" />
          <circle cx="18.5" cy="22" r="1" fill="#FFF" />
        </svg>
      );
    case 10: // 海洋之星
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M16 4.5L19.5 11.8L27.5 12.9L21.7 18.5L23.1 26.5L16 22.7L8.9 26.5L10.3 18.5L4.5 12.9L12.5 11.8L16 4.5Z" fill="#14B8A6" stroke="#115E59" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="16.5" r="2.6" fill="#CCFBF1" />
        </svg>
      );
    case 11: // 烈日徽章
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <g stroke="#DC2626" strokeWidth="2.2" strokeLinecap="round">
            <line x1="16" y1="3.5" x2="16" y2="7" />
            <line x1="16" y1="25" x2="16" y2="28.5" />
            <line x1="3.5" y1="16" x2="7" y2="16" />
            <line x1="25" y1="16" x2="28.5" y2="16" />
            <line x1="7.2" y1="7.2" x2="9.8" y2="9.8" />
            <line x1="22.2" y1="22.2" x2="24.8" y2="24.8" />
            <line x1="24.8" y1="7.2" x2="22.2" y2="9.8" />
            <line x1="9.8" y1="22.2" x2="7.2" y2="24.8" />
          </g>
          <circle cx="16" cy="16" r="6.8" fill="#EF4444" stroke="#991B1B" strokeWidth="1.7" />
          <circle cx="16" cy="16" r="3.4" fill="#FDE047" />
        </svg>
      );
    case 12: // 律动音符
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M12 22V8.5L24 6V19.5" fill="none" stroke="#BE185D" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 12L24 9.5" stroke="#EC4899" strokeWidth="2.5" />
          <circle cx="9.5" cy="22.5" r="3.6" fill="#EC4899" stroke="#9D174D" strokeWidth="1.6" />
          <circle cx="21.5" cy="20" r="3.6" fill="#F472B6" stroke="#9D174D" strokeWidth="1.6" />
        </svg>
      );
    case 13: // 棱镜蓝钻
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <polygon points="9,6 23,6 28,13 16,27 4,13" fill="#38BDF8" stroke="#075985" strokeWidth="1.8" strokeLinejoin="round" />
          <polyline points="4,13 28,13" stroke="#075985" strokeWidth="1.5" />
          <polyline points="9,6 13,13 16,27 19,13 23,6" fill="none" stroke="#E0F2FE" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 14: // 双生樱桃
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M11 19C11.5 13 15 8.5 20 6C19 11 20.5 15 22 19" fill="none" stroke="#15803D" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 6C23 5 25.5 6.5 26 8.5C23.5 9.5 21 8.5 20 6Z" fill="#22C55E" stroke="#166534" strokeWidth="1.2" />
          <circle cx="10.5" cy="22" r="4.8" fill="#E11D48" stroke="#881337" strokeWidth="1.7" />
          <circle cx="21.5" cy="22.5" r="4.8" fill="#F43F5E" stroke="#881337" strokeWidth="1.7" />
          <circle cx="9.2" cy="20.5" r="1.2" fill="#FFF" />
          <circle cx="20.2" cy="21" r="1.2" fill="#FFF" />
        </svg>
      );
    case 15: // 环轨星球
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <circle cx="16" cy="16" r="7.2" fill="#3B82F6" stroke="#1E3A8A" strokeWidth="1.8" />
          <ellipse cx="16" cy="16" rx="12.5" ry="4.2" transform="rotate(-22 16 16)" fill="none" stroke="#F59E0B" strokeWidth="2.3" />
          <circle cx="13.5" cy="13.5" r="1.8" fill="#BFDBFE" />
        </svg>
      );
    case 16: // 梦幻彩蝶
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M16 15C12 8 5 8 5.5 14C6 18 11 18.5 16 16Z" fill="#E879F9" stroke="#86198F" strokeWidth="1.6" />
          <path d="M16 15C20 8 27 8 26.5 14C26 18 21 18.5 16 16Z" fill="#E879F9" stroke="#86198F" strokeWidth="1.6" />
          <path d="M16 16.5C12 18 7.5 21 9.5 24.5C11.5 27 15 23.5 16 19Z" fill="#F0ABFC" stroke="#86198F" strokeWidth="1.6" />
          <path d="M16 16.5C20 18 24.5 21 22.5 24.5C20.5 27 17 23.5 16 19Z" fill="#F0ABFC" stroke="#86198F" strokeWidth="1.6" />
          <line x1="16" y1="10" x2="16" y2="25" stroke="#4A044E" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 17: // 森林橡果
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M9 14H23C23 21.5 19.8 26 16 27C12.2 26 9 21.5 9 14Z" fill="#84CC16" stroke="#3F6212" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M7.5 14C7.5 10 11 8 16 8C21 8 24.5 10 24.5 14H7.5Z" fill="#A16207" stroke="#422006" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16 8V5" stroke="#422006" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 18: // 皇家圣盾
    default:
      return (
        <svg viewBox="0 0 32 32" className="tile-svg" aria-hidden="true">
          <path d="M16 4.5L26 8.5V15.5C26 21.5 21.6 25.8 16 28C10.4 25.8 6 21.5 6 15.5V8.5L16 4.5Z" fill="#EAB308" stroke="#713F12" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M16 8V24M10 14.5H22" stroke="#FEF9C3" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
  }
};

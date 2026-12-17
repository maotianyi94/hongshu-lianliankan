'use strict';

/**
 * QQ游戏大厅经典连连看等级与积分体系
 */
const LEVELS = [
  { level: 1, title: '新手初来', minPoints: 0, badgeColor: '#64748B' },
  { level: 2, title: '初学乍练', minPoints: 100, badgeColor: '#0EA5E9' },
  { level: 3, title: '略有小成', minPoints: 250, badgeColor: '#10B981' },
  { level: 4, title: '眼疾手快', minPoints: 450, badgeColor: '#14B8A6' },
  { level: 5, title: '炉火纯青', minPoints: 700, badgeColor: '#6366F1' },
  { level: 6, title: '出神入化', minPoints: 1000, badgeColor: '#8B5CF6' },
  { level: 7, title: '电光石火', minPoints: 1400, badgeColor: '#EC4899' },
  { level: 8, title: '一代宗师', minPoints: 1900, badgeColor: '#F59E0B' },
  { level: 9, title: '独孤求败', minPoints: 2500, badgeColor: '#EF4444' },
  { level: 10, title: '红薯游戏之神', minPoints: 3200, badgeColor: '#DC2626' },
];

function computeLevelInfo(points) {
  const safePoints = Math.max(0, Number(points) || 0);
  let current = LEVELS[0];
  let next = null;

  for (let i = 0; i < LEVELS.length; i += 1) {
    if (safePoints >= LEVELS[i].minPoints) {
      current = LEVELS[i];
      next = LEVELS[i + 1] || null;
    } else {
      break;
    }
  }

  let progressPct = 100;
  let pointsToNext = 0;
  if (next) {
    const span = next.minPoints - current.minPoints;
    const gained = safePoints - current.minPoints;
    progressPct = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));
    pointsToNext = Math.max(0, next.minPoints - safePoints);
  }

  return {
    level: current.level,
    title: current.title,
    badgeColor: current.badgeColor,
    points: safePoints,
    currentMin: current.minPoints,
    nextMin: next ? next.minPoints : null,
    nextTitle: next ? next.title : null,
    progressPct,
    pointsToNext,
  };
}

/**
 * 计算单局获胜积分（仅获胜玩家获得积分）
 */
function calculateWinPoints({ playerCount, maxCombo, durationSec }) {
  const isMultiplayer = playerCount >= 2;
  const basePoints = isMultiplayer ? 100 : 60;
  const rivalBonus = isMultiplayer ? (playerCount - 1) * 20 : 0;
  const comboBonus = Math.min(50, Math.max(0, (maxCombo || 1) - 1) * 5);
  const speedBonus = durationSec > 0 && durationSec <= 60 ? 20 : durationSec <= 120 ? 10 : 0;
  return basePoints + rivalBonus + comboBonus + speedBonus;
}

module.exports = {
  LEVELS,
  computeLevelInfo,
  calculateWinPoints,
};

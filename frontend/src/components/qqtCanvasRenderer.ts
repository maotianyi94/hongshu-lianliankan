import {
  ChatMessage,
  QqtActiveGameView,
  QqtDirection,
  QqtMapDef,
} from '../types';

export interface QqtParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface QqtFloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  bornAt: number;
}

export interface QqtRenderFxState {
  prevGrid: number[][] | null;
  prevBubbleCount: number;
  particles: QqtParticle[];
  floatingTexts: QqtFloatingText[];
}

export function createQqtRenderFxState(): QqtRenderFxState {
  return {
    prevGrid: null,
    prevBubbleCount: 0,
    particles: [],
    floatingTexts: [],
  };
}

interface ThemeSpriteBundle {
  key: string;
  floorEven: HTMLCanvasElement;
  floorOdd: HTMLCanvasElement;
  hardBlock: HTMLCanvasElement;
  softBlock: HTMLCanvasElement;
  chestBlock: HTMLCanvasElement;
  collapseBlock: HTMLCanvasElement;
}

const spriteCache = new Map<string, ThemeSpriteBundle>();

function rrect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function makeOffscreen(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.round(w);
  c.height = Math.round(h);
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

/**
 * 为 8 大主题预渲染高精度 2.5D 街机建筑、蒸笼、姜饼屋、酒桶、雪人、松树与地板贴图（缓存复用，60帧零开销）
 */
function getThemeSprites(theme: string, cw: number, ch: number): ThemeSpriteBundle {
  const cacheKey = `${theme}_${Math.round(cw)}_${Math.round(ch)}`;
  const hit = spriteCache.get(cacheKey);
  if (hit) return hit;

  const extrude = Math.round(ch * 0.34);
  const bh = ch + extrude;

  // ==================== 1. 地板贴图（Even / Odd） ====================
  const [floorEven, fe] = makeOffscreen(cw, ch);
  const [floorOdd, fo] = makeOffscreen(cw, ch);

  const drawFloor = (ctx: CanvasRenderingContext2D, isOdd: boolean) => {
    if (theme === 'forest') {
      ctx.fillStyle = isOdd ? '#68B83E' : '#76C64B';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(0, 0, cw, 2);
      // 小草叶细节
      ctx.strokeStyle = isOdd ? '#559E2F' : '#60AE37';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cw * 0.24, ch * 0.72);
      ctx.lineTo(cw * 0.2, ch * 0.58);
      ctx.moveTo(cw * 0.24, ch * 0.72);
      ctx.lineTo(cw * 0.29, ch * 0.6);
      if (!isOdd) {
        ctx.moveTo(cw * 0.76, ch * 0.34);
        ctx.lineTo(cw * 0.73, ch * 0.22);
      }
      ctx.stroke();
    } else if (theme === 'pirate') {
      ctx.fillStyle = isOdd ? '#C88A4B' : '#D59858';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(92, 45, 12, 0.26)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, ch * 0.5);
      ctx.lineTo(cw, ch * 0.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(92, 45, 12, 0.16)';
      ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
      ctx.fillStyle = 'rgba(69, 26, 3, 0.35)';
      ctx.beginPath();
      ctx.arc(5, 6, 1.4, 0, Math.PI * 2);
      ctx.arc(cw - 5, ch * 0.5 + 6, 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'snow') {
      ctx.fillStyle = isOdd ? '#CFE8FF' : '#E2F2FF';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(6, ch - 8);
      ctx.lineTo(cw - 8, 6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
    } else if (theme === 'candy') {
      ctx.fillStyle = isOdd ? '#FFE1EA' : '#FFF0F5';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.22)';
      ctx.strokeRect(1, 1, cw - 2, ch - 2);
      ctx.fillStyle = isOdd ? 'rgba(244, 114, 182, 0.18)' : 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.arc(cw * 0.5, ch * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'desert') {
      ctx.fillStyle = isOdd ? '#E9C46A' : '#F2D07E';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(180, 83, 9, 0.18)';
      ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
      ctx.strokeStyle = 'rgba(255, 251, 235, 0.35)';
      ctx.beginPath();
      ctx.arc(cw * 0.5, ch * 0.65, cw * 0.24, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (theme === 'factory') {
      ctx.fillStyle = isOdd ? '#64748B' : '#73849C';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
      ctx.fillRect(4, 4, 3, 3);
      ctx.fillRect(cw - 7, 4, 3, 3);
      ctx.fillRect(4, ch - 7, 3, 3);
      ctx.fillRect(cw - 7, ch - 7, 3, 3);
    } else if (theme === 'arena') {
      ctx.fillStyle = isOdd ? '#94B49F' : '#A4C3AE';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(30, 58, 47, 0.2)';
      ctx.strokeRect(1, 1, cw - 2, ch - 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.strokeRect(4, 4, cw - 8, ch - 8);
    } else {
      // baozi 中华青石庭院地砖
      ctx.fillStyle = isOdd ? '#C9B99F' : '#D6C7AE';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(87, 65, 42, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(0.6, 0.6, cw - 1.2, ch - 1.2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(2, 2, cw - 4, 2);
    }
  };
  drawFloor(fe, false);
  drawFloor(fo, true);

  // ==================== 2. 不可炸毁 2.5D 硬墙建筑（Hard Block = 1） ====================
  const [hardBlock, hb] = makeOffscreen(cw, bh);
  {
    const ctx = hb;
    // 地面柔和接触阴影
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, bh - 4, cw * 0.45, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (theme === 'baozi') {
      // 2.5D 青瓦白墙朱柱小铺楼
      rrect(ctx, 5, extrude + 8, cw - 10, ch - 12, 5);
      ctx.fillStyle = '#F5EFE6';
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 朱红立柱与木格窗
      ctx.fillStyle = '#B91C1C';
      ctx.fillRect(7, extrude + 10, 6, ch - 15);
      ctx.fillRect(cw - 13, extrude + 10, 6, ch - 15);
      ctx.fillStyle = '#FDE68A';
      rrect(ctx, cw * 0.5 - 9, extrude + 15, 18, 15, 3);
      ctx.fill();
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // 飞檐青瓦屋顶
      ctx.beginPath();
      ctx.moveTo(1, extrude + 13);
      ctx.quadraticCurveTo(cw * 0.5, 1, cw - 1, extrude + 13);
      ctx.lineTo(cw - 3, extrude + 20);
      ctx.lineTo(3, extrude + 20);
      ctx.closePath();
      const roofG = ctx.createLinearGradient(0, 2, 0, extrude + 20);
      roofG.addColorStop(0, '#475569');
      roofG.addColorStop(1, '#1E293B');
      ctx.fillStyle = roofG;
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 屋脊与小红灯笼
      ctx.fillStyle = '#94A3B8';
      rrect(ctx, cw * 0.24, 5, cw * 0.52, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(11, extrude + 22, 3.6, 0, Math.PI * 2);
      ctx.arc(cw - 11, extrude + 22, 3.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'candy') {
      // 2.5D 草莓糖霜姜饼小屋
      rrect(ctx, 5, extrude + 8, cw - 10, ch - 12, 7);
      ctx.fillStyle = '#B45309';
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 圆饼干窗
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(cw * 0.5, extrude + ch * 0.48, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 粉色奶油屋顶 + 滴落糖霜
      ctx.beginPath();
      ctx.moveTo(2, extrude + 14);
      ctx.quadraticCurveTo(cw * 0.5, 0, cw - 2, extrude + 14);
      ctx.lineTo(cw - 2, extrude + 21);
      ctx.lineTo(2, extrude + 21);
      ctx.closePath();
      const cg = ctx.createLinearGradient(0, 2, 0, extrude + 21);
      cg.addColorStop(0, '#FB7185');
      cg.addColorStop(1, '#E11D48');
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // 彩色糖针点缀
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(cw * 0.35, extrude + 7, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.arc(cw * 0.65, extrude + 9, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'forest') {
      // 2.5D 茂密三层松果大树
      rrect(ctx, cw * 0.37, bh - 22, cw * 0.26, 17, 4);
      ctx.fillStyle = '#78350F';
      ctx.fill();
      const layers = [
        { y: bh - 27, r: cw * 0.42, c: '#15803D' },
        { y: bh - 39, r: cw * 0.36, c: '#16A34A' },
        { y: bh - 50, r: cw * 0.27, c: '#22C55E' },
      ];
      for (const ly of layers) {
        ctx.fillStyle = ly.c;
        ctx.beginPath();
        ctx.arc(cw * 0.5, ly.y, ly.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#052E16';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.fillStyle = '#86EFAC';
      ctx.beginPath();
      ctx.arc(cw * 0.42, bh - 54, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'snow') {
      // 2.5D 极地蓝冰晶柱 + 积雪顶
      rrect(ctx, 5, 10, cw - 10, bh - 15, 11);
      const ig = ctx.createLinearGradient(0, 10, 0, bh - 5);
      ig.addColorStop(0, '#7DD3FC');
      ig.addColorStop(0.55, '#0284C7');
      ig.addColorStop(1, '#1E3A8A');
      ctx.fillStyle = ig;
      ctx.fill();
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 厚白雪顶
      rrect(ctx, 4, 7, cw - 8, 22, 11);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.fillStyle = '#BAE6FD';
      ctx.fillRect(12, 34, 5, 18);
    } else if (theme === 'pirate') {
      // 2.5D 黑铁铆钉船锚炮台
      rrect(ctx, 4, 12, cw - 8, bh - 17, 8);
      const pg = ctx.createLinearGradient(0, 12, 0, bh - 5);
      pg.addColorStop(0, '#475569');
      pg.addColorStop(1, '#0F172A');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();
      rrect(ctx, 8, 16, cw - 16, 22, 5);
      ctx.fillStyle = '#334155';
      ctx.fill();
      // 黄金铆钉与炮口圆环
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(11, 19, 2, 0, Math.PI * 2);
      ctx.arc(cw - 11, 19, 2, 0, Math.PI * 2);
      ctx.arc(cw * 0.5, bh - 23, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(cw * 0.5, bh - 23, 4.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'desert') {
      // 2.5D 荷鲁斯黄金石碑
      rrect(ctx, 5, 10, cw - 10, bh - 15, 7);
      const dg = ctx.createLinearGradient(0, 10, 0, bh - 5);
      dg.addColorStop(0, '#F59E0B');
      dg.addColorStop(1, '#92400E');
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#1D4ED8';
      ctx.fillRect(9, 22, cw - 18, 7);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(cw * 0.5, 43, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // arena / factory 2.5D 石灯柱 & 能量塔
      rrect(ctx, 5, 11, cw - 10, bh - 16, 8);
      const ag = ctx.createLinearGradient(0, 11, 0, bh - 5);
      ag.addColorStop(0, '#475569');
      ag.addColorStop(1, '#1E293B');
      ctx.fillStyle = ag;
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();
      rrect(ctx, 11, 20, cw - 22, 22, 5);
      ctx.fillStyle = theme === 'factory' ? '#38BDF8' : '#FDE047';
      ctx.fill();
    }
  }

  // ==================== 3. 可炸毁主题软砖（Soft Block = 2） ====================
  const [softBlock, sb] = makeOffscreen(cw, bh);
  {
    const ctx = sb;
    const topY = extrude * 0.55;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, bh - 4, cw * 0.42, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (theme === 'baozi') {
      // 立体竹编大蒸笼 + 3个白胖小笼包！
      const cx = cw * 0.5;
      const rx = cw * 0.41;
      // 蒸笼竹筒侧壁
      ctx.fillStyle = '#D97706';
      rrect(ctx, cx - rx, topY + 12, rx * 2, bh - topY - 17, 10);
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 竹篾箍条
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx - rx + 2, bh - 16);
      ctx.lineTo(cx + rx - 2, bh - 16);
      ctx.stroke();
      // 蒸笼顶圈内盘
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(cx, topY + 18, rx, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.ellipse(cx, topY + 18, rx - 4, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // 3 个白白胖胖的包子 + 红点
      const buns = [
        [cx - 8, topY + 18],
        [cx + 8, topY + 18],
        [cx, topY + 12],
      ];
      for (const [bx, by] of buns) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bx, by, 6.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(bx, by - 1.5, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'candy') {
      // 草莓奶油夹心蛋糕砖 + 红樱桃
      rrect(ctx, 6, topY + 12, cw - 12, bh - topY - 17, 10);
      ctx.fillStyle = '#F472B6';
      ctx.fill();
      ctx.strokeStyle = '#9D174D';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 白色奶油夹心层与顶层
      ctx.fillStyle = '#FFF1F2';
      ctx.fillRect(8, bh - 20, cw - 16, 5);
      rrect(ctx, 6, topY + 9, cw - 12, 18, 9);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#FBCFE8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // 顶部红樱桃
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.arc(cw * 0.5, topY + 15, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cw * 0.5 - 1.8, topY + 13.5, 1.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'pirate') {
      // 3D 橡木朗姆酒桶 + 双铁箍
      rrect(ctx, 8, topY + 8, cw - 16, bh - topY - 13, 13);
      const bg = ctx.createLinearGradient(8, 0, cw - 8, 0);
      bg.addColorStop(0, '#78350F');
      bg.addColorStop(0.5, '#D97706');
      bg.addColorStop(1, '#78350F');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 双铁箍
      ctx.fillStyle = '#334155';
      ctx.fillRect(8, topY + 19, cw - 16, 5);
      ctx.fillRect(8, bh - 21, cw - 16, 5);
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.ellipse(cw * 0.5, topY + 12, cw * 0.28, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'snow') {
      // 围巾小雪人软砖
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(cw * 0.5, bh - 19, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      // 雪人头
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cw * 0.5, topY + 18, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // 红围巾
      ctx.fillStyle = '#EF4444';
      rrect(ctx, cw * 0.5 - 11, topY + 26, 22, 5, 2.5);
      ctx.fill();
      // 眼睛与胡萝卜鼻
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(cw * 0.5 - 4, topY + 16, 1.6, 0, Math.PI * 2);
      ctx.arc(cw * 0.5 + 4, topY + 16, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(cw * 0.5, topY + 19, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme === 'forest') {
      // 森林浆果花丛灌木墩
      const blobs = [
        [cw * 0.32, bh - 18, 13],
        [cw * 0.68, bh - 18, 13],
        [cw * 0.5, bh - 28, 16],
      ];
      ctx.fillStyle = '#22C55E';
      for (const [bx, by, br] of blobs) {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#14532D';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      // 小红果与小黄花
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(cw * 0.38, bh - 26, 2.8, 0, Math.PI * 2);
      ctx.arc(cw * 0.63, bh - 22, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(cw * 0.52, bh - 33, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 精致立体交叉木条货箱（arena / factory / desert）
      rrect(ctx, 6, topY + 10, cw - 12, bh - topY - 15, 8);
      ctx.fillStyle = theme === 'factory' ? '#F59E0B' : '#D97706';
      ctx.fill();
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      rrect(ctx, 11, topY + 15, cw - 22, bh - topY - 25, 4);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, topY + 16);
      ctx.lineTo(cw - 12, bh - 11);
      ctx.moveTo(cw - 12, topY + 16);
      ctx.lineTo(12, bh - 11);
      ctx.stroke();
    }
  }

  // ==================== 4. 稀有高爆率宝藏金箱（Treasure Block = 3） ====================
  const [chestBlock, cb] = makeOffscreen(cw, bh);
  {
    const ctx = cb;
    const topY = extrude * 0.55;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.beginPath();
    ctx.ellipse(cw * 0.5, bh - 4, cw * 0.43, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 箱体下半部
    rrect(ctx, 6, topY + 18, cw - 12, bh - topY - 23, 7);
    const cg = ctx.createLinearGradient(0, topY + 18, 0, bh - 5);
    cg.addColorStop(0, '#E11D48');
    cg.addColorStop(1, '#881337');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 拱形宝箱顶盖
    rrect(ctx, 5, topY + 8, cw - 10, 16, 8);
    const lg = ctx.createLinearGradient(0, topY + 8, 0, topY + 24);
    lg.addColorStop(0, '#FB7185');
    lg.addColorStop(1, '#BE123C');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 中央金锁扣与宝石
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(cw * 0.5 - 3, topY + 8, 6, bh - topY - 13);
    rrect(ctx, cw * 0.5 - 6.5, topY + 20, 13, 11, 3.5);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(cw * 0.5, topY + 25.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // ==================== 5. 决胜缩圈警戒铁砧块（Collapse Block = 9） ====================
  const [collapseBlock, colCtx] = makeOffscreen(cw, bh);
  {
    const ctx = colCtx;
    rrect(ctx, 4, 10, cw - 8, bh - 15, 8);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    rrect(ctx, 8, 14, cw - 16, 20, 5);
    ctx.fillStyle = '#991B1B';
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, 18);
    ctx.lineTo(cw - 14, 30);
    ctx.moveTo(cw - 14, 18);
    ctx.lineTo(14, 30);
    ctx.stroke();
  }

  const bundle: ThemeSpriteBundle = {
    key: cacheKey,
    floorEven,
    floorOdd,
    hardBlock,
    softBlock,
    chestBlock,
    collapseBlock,
  };
  spriteCache.set(cacheKey, bundle);
  return bundle;
}

/**
 * 绘制掉落地面上的立体插画道具（带发光底座气垫球 + 真实药水瓶/溜冰鞋/糖泡/救命针/护盾图形）
 */
function drawPowerupSprite(
  ctx: CanvasRenderingContext2D,
  type: string,
  cx: number,
  cy: number,
  radius: number
) {
  const auraColors: Record<string, [string, string]> = {
    bubble: ['rgba(56, 189, 248, 0.28)', '#38BDF8'],
    power: ['rgba(249, 115, 22, 0.28)', '#FB923C'],
    speed: ['rgba(16, 185, 129, 0.28)', '#34D399'],
    maxpower: ['rgba(168, 85, 247, 0.34)', '#C084FC'],
    needle: ['rgba(244, 63, 94, 0.32)', '#FDA4AF'],
    shield: ['rgba(250, 204, 21, 0.34)', '#FDE047'],
  };
  const [fillC, strokeC] = auraColors[type] || auraColors.bubble;

  // 透明水晶能量罩底座
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fillC;
  ctx.strokeStyle = strokeC;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (type === 'bubble') {
    // 晶莹小水泡图形
    const g = ctx.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, radius * 0.65);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.4, '#7DD3FC');
    g.addColorStop(1, '#0284C7');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 4, cy - 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'power' || type === 'maxpower') {
    // 炼金威力药水烧瓶
    const isMax = type === 'maxpower';
    ctx.fillStyle = '#FDE68A';
    ctx.fillRect(cx - 3.5, cy - radius * 0.66, 7, 4);
    ctx.fillStyle = isMax ? '#A855F7' : '#F97316';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy + 3, radius * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(cx - 2.5, cy + 1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'speed') {
    // 飞翼轮滑溜冰鞋
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    rrect(ctx, cx - 7, cy - 8, 9, 10, 3);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, cx - 7, cy - 2, 15, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(cx - 4, cy + 7, 2.6, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy + 7, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'needle') {
    // 黄金救命飞针
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 6);
    ctx.lineTo(cx + 5, cy - 5);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(cx + 9, cy - 9);
    ctx.lineTo(cx + 1, cy - 5);
    ctx.lineTo(cx + 5, cy - 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(cx - 6, cy + 6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 黄金无敌护盾
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 8, cy - 5);
    ctx.lineTo(cx + 6, cy + 4);
    ctx.lineTo(cx, cy + 9);
    ctx.lineTo(cx - 6, cy + 4);
    ctx.lineTo(cx - 8, cy - 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * 绘制全身 2.5D Q 版糖泡小人（带双脚迈步动画、小手摆动、6款特色帽子耳饰、灵动表情与巨型困泡特效）
 */
function drawQqtHeroCharacter(
  ctx: CanvasRenderingContext2D,
  opts: {
    px: number;
    py: number;
    cellW: number;
    cellH: number;
    seatIndex: number;
    roleColor: string;
    name: string;
    isMe: boolean;
    isBot: boolean;
    facing: QqtDirection;
    isMoving: boolean;
    state: 'normal' | 'trapped' | 'dead';
    trappedUntil: number;
    shieldUntil: number;
    chatText?: string;
    nowMs: number;
  }
) {
  const {
    px,
    py,
    cellW,
    cellH,
    seatIndex,
    roleColor,
    name,
    isMe,
    isBot,
    facing,
    isMoving,
    state,
    trappedUntil,
    shieldUntil,
    chatText,
    nowMs,
  } = opts;

  const scale = Math.min(cellW, cellH) / 60;
  const stride = isMoving && state === 'normal' ? Math.sin(nowMs / 75) * 4.2 * scale : 0;
  const bobY =
    state === 'trapped'
      ? Math.sin(nowMs / 130) * 3 * scale
      : isMoving
      ? Math.abs(Math.sin(nowMs / 75)) * -2.6 * scale
      : Math.sin(nowMs / 320) * 1.2 * scale;

  // 1. 脚底椭圆阴影
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.beginPath();
  ctx.ellipse(px, py + 14 * scale, 16 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 出生/道具金色护盾光环
  if (nowMs < shieldUntil) {
    ctx.save();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(px, py - 4 * scale + bobY, 25 * scale, nowMs / 240, nowMs / 240 + Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. 两只迈步小短靴
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(px - 6.5 * scale, py + (11 + stride) * scale, 5.2 * scale, 3.6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(px + 6.5 * scale, py + (11 - stride) * scale, 5.2 * scale, 3.6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 3. 圆滚滚 Q 版小身体与腰带
  ctx.fillStyle = roleColor;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  rrect(ctx, px - 10.5 * scale, py - 2 * scale + bobY, 21 * scale, 13.5 * scale, 7 * scale);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#FDE047';
  ctx.fillRect(px - 8 * scale, py + 5 * scale + bobY, 16 * scale, 2.6 * scale);

  // 两只摆动的小圆手（被困时举手呼救！）
  const handY = state === 'trapped' ? py - 5 * scale + bobY : py + 3 * scale + bobY;
  ctx.fillStyle = '#FFF4E6';
  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(px - 13 * scale, handY - stride * 0.5, 3.8 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + 13 * scale, handY + stride * 0.5, 3.8 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 4. Q 版大头与 6 款特色英雄头盔/耳饰
  const headY = py - 12 * scale + bobY;
  const headR = 15.5 * scale;
  const styleIdx = seatIndex % 6;

  // 头顶后层耳饰（飞翼 / 兔耳 / 猫耳 / 恐龙角 / AI天线）
  if (isBot) {
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(px, headY - headR);
    ctx.lineTo(px, headY - headR - 6 * scale);
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(px, headY - headR - 6 * scale, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (styleIdx === 0) {
    // 绯红小飞翼
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#BE123C';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px - headR + 1, headY - 2);
    ctx.lineTo(px - headR - 7 * scale, headY - 9 * scale);
    ctx.lineTo(px - headR + 4 * scale, headY - 8 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + headR - 1, headY - 2);
    ctx.lineTo(px + headR + 7 * scale, headY - 9 * scale);
    ctx.lineTo(px + headR - 4 * scale, headY - 8 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (styleIdx === 4) {
    // 猫耳
    ctx.fillStyle = roleColor;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px - 12 * scale, headY - 7 * scale);
    ctx.lineTo(px - 14 * scale, headY - 20 * scale);
    ctx.lineTo(px - 4 * scale, headY - 13 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px + 12 * scale, headY - 7 * scale);
    ctx.lineTo(px + 14 * scale, headY - 20 * scale);
    ctx.lineTo(px + 4 * scale, headY - 13 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (styleIdx === 5) {
    // 粉兔长耳
    ctx.fillStyle = '#FBCFE8';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(px - 7 * scale, headY - 18 * scale, 3.8 * scale, 7.5 * scale, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(px + 7 * scale, headY - 18 * scale, 3.8 * scale, 7.5 * scale, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 头盔主球体
  ctx.fillStyle = roleColor;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(px, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 头盔顶部皇冠/护目镜高光
  if (!isBot && styleIdx === 2) {
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(px - 7 * scale, headY - headR + 2);
    ctx.lineTo(px - 5 * scale, headY - headR - 6 * scale);
    ctx.lineTo(px, headY - headR - 2 * scale);
    ctx.lineTo(px + 5 * scale, headY - headR - 6 * scale);
    ctx.lineTo(px + 7 * scale, headY - headR + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, headY, headR - 3.5 * scale, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  }

  // 5. 面部表情（朝上行走时展示头盔后脑勺，其余方向展示可爱脸庞）
  if (facing !== 'up') {
    const faceShiftX = facing === 'left' ? -3.2 * scale : facing === 'right' ? 3.2 * scale : 0;
    ctx.fillStyle = isBot ? '#0F172A' : '#FFF4E6';
    ctx.beginPath();
    ctx.ellipse(px + faceShiftX, headY + 2.8 * scale, 11.2 * scale, 9.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (isBot) {
      // AI 萌宠发光蓝眼
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(px - 4.2 * scale + faceShiftX, headY + 2.2 * scale, 2.4 * scale, 0, Math.PI * 2);
      ctx.arc(px + 4.2 * scale + faceShiftX, headY + 2.2 * scale, 2.4 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 腮红
      ctx.fillStyle = 'rgba(251, 113, 133, 0.75)';
      ctx.beginPath();
      ctx.ellipse(px - 7 * scale + faceShiftX, headY + 5.2 * scale, 2.6 * scale, 1.5 * scale, 0, 0, Math.PI * 2);
      ctx.ellipse(px + 7 * scale + faceShiftX, headY + 5.2 * scale, 2.6 * scale, 1.5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      if (state === 'trapped') {
        // 被困糖泡时的 > < 哭哭求救眼
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(px - 6 * scale + faceShiftX, headY + 0.5 * scale);
        ctx.lineTo(px - 3 * scale + faceShiftX, headY + 2.5 * scale);
        ctx.lineTo(px - 6 * scale + faceShiftX, headY + 4.5 * scale);
        ctx.moveTo(px + 6 * scale + faceShiftX, headY + 0.5 * scale);
        ctx.lineTo(px + 3 * scale + faceShiftX, headY + 2.5 * scale);
        ctx.lineTo(px + 6 * scale + faceShiftX, headY + 4.5 * scale);
        ctx.stroke();
      } else {
        // 自然眨眼与高光眸子
        const isBlinking = nowMs % 3600 < 110;
        ctx.fillStyle = '#0F172A';
        if (isBlinking) {
          ctx.fillRect(px - 6.5 * scale + faceShiftX, headY + 2 * scale, 4 * scale, 1.6 * scale);
          ctx.fillRect(px + 2.5 * scale + faceShiftX, headY + 2 * scale, 4 * scale, 1.6 * scale);
        } else {
          ctx.beginPath();
          ctx.ellipse(px - 4.4 * scale + faceShiftX, headY + 2.2 * scale, 2.1 * scale, 2.7 * scale, 0, 0, Math.PI * 2);
          ctx.ellipse(px + 4.4 * scale + faceShiftX, headY + 2.2 * scale, 2.1 * scale, 2.7 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(px - 5 * scale + faceShiftX, headY + 1.1 * scale, 0.95 * scale, 0, Math.PI * 2);
          ctx.arc(px + 3.8 * scale + faceShiftX, headY + 1.1 * scale, 0.95 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // 6. 困泡状态：包裹全身的晃动半透明巨型果冻水泡！
  if (state === 'trapped') {
    const wx = 1 + Math.sin(nowMs / 82) * 0.065;
    const wy = 1 - Math.sin(nowMs / 82) * 0.065;
    const tr = 27 * scale;
    const remRatio = Math.max(0, Math.min(1, (trappedUntil - nowMs) / 4500));

    ctx.save();
    ctx.translate(px, py - 4 * scale + bobY);
    ctx.scale(wx, wy);

    const tg = ctx.createRadialGradient(-tr * 0.3, -tr * 0.3, tr * 0.1, 0, 0, tr);
    tg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    tg.addColorStop(0.55, remRatio < 0.3 ? 'rgba(251, 113, 133, 0.45)' : 'rgba(56, 189, 248, 0.44)');
    tg.addColorStop(1, remRatio < 0.3 ? 'rgba(225, 29, 72, 0.62)' : 'rgba(2, 132, 199, 0.58)');

    ctx.fillStyle = tg;
    ctx.strokeStyle = remRatio < 0.3 ? '#FECDD3' : '#E0F2FE';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, tr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-tr * 0.34, -tr * 0.34, tr * 0.22, tr * 0.12, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. 头顶精致玩家名牌与本人金色方位指示箭头（自动防左右边缘裁切）
  const canvasW = ctx.canvas.width;
  const tagY = headY - headR - (isMe ? 13 : 10) * scale;
  const displayName = name.length > 8 ? `${name.slice(0, 7)}…` : name;
  ctx.font = `800 ${Math.round(11.5 * scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  const tw = ctx.measureText(displayName).width + 14 * scale;
  const tagX = Math.max(tw / 2 + 4, Math.min(canvasW - tw / 2 - 4, px));

  ctx.fillStyle = isMe ? 'rgba(250, 204, 21, 0.95)' : 'rgba(15, 23, 42, 0.78)';
  rrect(ctx, tagX - tw / 2, tagY - 8 * scale, tw, 16 * scale, 8 * scale);
  ctx.fill();
  ctx.strokeStyle = isMe ? '#FFFFFF' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = isMe ? '#451A03' : '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(displayName, tagX, tagY + 0.5);

  if (isMe) {
    // 金色小倒三角指示自己
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(px - 4 * scale, tagY + 9 * scale);
    ctx.lineTo(px + 4 * scale, tagY + 9 * scale);
    ctx.lineTo(px, tagY + 13.5 * scale);
    ctx.closePath();
    ctx.fill();
  }

  // 8. 角色头顶实时漫画对话气泡
  if (chatText) {
    const cleanTxt = chatText.length > 13 ? `${chatText.slice(0, 12)}…` : chatText;
    ctx.font = `800 ${Math.round(11.5 * scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const bw = ctx.measureText(cleanTxt).width + 16 * scale;
    const bx = Math.max(bw / 2 + 4, Math.min(canvasW - bw / 2 - 4, px));
    const by = tagY - 21 * scale;
    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, bx - bw / 2, by - 10 * scale, bw, 20 * scale, 9 * scale);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillText(cleanTxt, bx, by + 0.5);
  }
}

/**
 * 主入口：60 FPS 2.5D 立体糖泡世界渲染管线
 */
export function renderQqtWorld25D(
  canvas: HTMLCanvasElement,
  game: QqtActiveGameView | null,
  previewMap: QqtMapDef | null,
  meId: string,
  localPos: { x: number; y: number; facing: QqtDirection } | null,
  renderPosMap: Record<string, { x: number; y: number }>,
  recentBubbles: Record<string, ChatMessage>,
  fxState: QqtRenderFxState,
  nowMs: number,
  dtSec: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const rows = game?.rows || previewMap?.rows || 11;
  const cols = game?.cols || previewMap?.cols || 13;
  const themeKey = game?.theme || previewMap?.theme || 'baozi';
  const grid = game?.grid || previewMap?.layout || [];

  const W = canvas.width;
  const H = canvas.height;
  const topHeadroom = 24; // 顶部第一排建筑屋顶立体探出空间
  const cellW = W / cols;
  const cellH = (H - topHeadroom) / rows;
  const extrude = Math.round(cellH * 0.34);

  const sprites = getThemeSprites(themeKey, cellW, cellH);

  ctx.clearRect(0, 0, W, H);

  // 顶部舞台边缘装饰深色衬底
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, topHeadroom + 4);

  // ==================== Pass 1: 铺设全图主题地板 + 建筑地面环境光遮蔽阴影 ====================
  for (let r = 0; r < rows; r += 1) {
    const fy = topHeadroom + r * cellH;
    for (let c = 0; c < cols; c += 1) {
      const fx = c * cellW;
      ctx.drawImage((r + c) % 2 === 0 ? sprites.floorEven : sprites.floorOdd, fx, fy, cellW + 0.6, cellH + 0.6);

      // 若上方一格有高墙，投下一层淡淡的屋檐阴影增强立体感
      if (r > 0 && (grid[r - 1]?.[c] || 0) !== 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
        ctx.fillRect(fx, fy, cellW, 7);
      }
    }
  }

  // 检测刚被炸碎的软砖 -> 迸发木屑/糖果碎块粒子特效！
  if (game) {
    if (fxState.prevGrid && fxState.prevGrid.length === rows) {
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const oldT = fxState.prevGrid[r]?.[c] || 0;
          const newT = game.grid[r]?.[c] || 0;
          if ((oldT === 2 || oldT === 3) && newT === 0) {
            const cx = (c + 0.5) * cellW;
            const cy = topHeadroom + (r + 0.5) * cellH;
            const pColor = oldT === 3 ? '#FDE047' : themeKey === 'candy' ? '#F472B6' : '#FBBF24';
            for (let k = 0; k < 8; k += 1) {
              const ang = (Math.PI * 2 * k) / 8 + Math.random() * 0.4;
              const spd = 65 + Math.random() * 90;
              fxState.particles.push({
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 45,
                size: 3.5 + Math.random() * 3,
                color: k % 2 === 0 ? pColor : '#FFFFFF',
                alpha: 1,
                life: 0,
                maxLife: 0.42,
              });
            }
          }
        }
      }
    }
    fxState.prevGrid = game.grid.map((row) => row.slice());
  } else {
    fxState.prevGrid = null;
  }

  // ==================== Pass 2: 连贯汹涌的十字水柱洪流（Flames） ====================
  if (game && game.flames.length > 0) {
    const flameSet = new Set(game.flames.map((f) => `${f.r},${f.c}`));

    for (const f of game.flames) {
      const rem = Math.max(0, Math.min(1, (f.expiresAt - nowMs) / 480));
      const cx = (f.c + 0.5) * cellW;
      const cy = topHeadroom + (f.r + 0.5) * cellH;
      const hasUp = flameSet.has(`${f.r - 1},${f.c}`);
      const hasDown = flameSet.has(`${f.r + 1},${f.c}`);
      const hasLeft = flameSet.has(`${f.r},${f.c - 1}`);
      const hasRight = flameSet.has(`${f.r},${f.c + 1}`);

      ctx.save();
      ctx.globalAlpha = Math.min(1, rem * 1.4);

      const streamThick = Math.min(cellW, cellH) * (0.58 + Math.sin(rem * Math.PI) * 0.14);
      const coreThick = streamThick * 0.52;

      // 外层浪花水柱连接体
      ctx.strokeStyle = '#0EA5E9';
      ctx.fillStyle = '#38BDF8';
      ctx.lineCap = 'round';
      ctx.lineWidth = streamThick;

      ctx.beginPath();
      ctx.moveTo(hasLeft ? f.c * cellW : cx, cy);
      ctx.lineTo(hasRight ? (f.c + 1) * cellW : cx, cy);
      ctx.moveTo(cx, hasUp ? topHeadroom + f.r * cellH : cy);
      ctx.lineTo(cx, hasDown ? topHeadroom + (f.r + 1) * cellH : cy);
      ctx.stroke();

      // 内层高亮白沫水芯
      ctx.strokeStyle = '#E0F2FE';
      ctx.lineWidth = coreThick;
      ctx.beginPath();
      ctx.moveTo(hasLeft ? f.c * cellW : cx, cy);
      ctx.lineTo(hasRight ? (f.c + 1) * cellW : cx, cy);
      ctx.moveTo(cx, hasUp ? topHeadroom + f.r * cellH : cy);
      ctx.lineTo(cx, hasDown ? topHeadroom + (f.r + 1) * cellH : cy);
      ctx.stroke();

      // 十字交汇漩涡浪花点
      if ((hasLeft || hasRight) && (hasUp || hasDown)) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx, cy, streamThick * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 预先插值计算所有存活玩家的实时渲染坐标，供按行 (r = 0..10) 2.5D 深度交错绘制
  const activeHeroes: Array<{
    rowBucket: number;
    rx: number;
    ry: number;
    facing: QqtDirection;
    isMoving: boolean;
    player: QqtActiveGameView['players'][string];
  }> = [];

  if (game) {
    for (const p of Object.values(game.players)) {
      if (p.state === 'dead') continue;
      let rx = p.x;
      let ry = p.y;
      let facing = p.facing || 'down';
      let isMoving = Boolean(p.dir);

      if (p.userId === meId && localPos) {
        const dx = localPos.x - (renderPosMap[p.userId]?.x ?? localPos.x);
        const dy = localPos.y - (renderPosMap[p.userId]?.y ?? localPos.y);
        isMoving = isMoving || Math.hypot(dx, dy) > 0.002;
        renderPosMap[p.userId] = { x: localPos.x, y: localPos.y };
        rx = localPos.x;
        ry = localPos.y;
        facing = localPos.facing;
      } else {
        const prev = renderPosMap[p.userId];
        if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 2.4) {
          renderPosMap[p.userId] = { x: p.x, y: p.y };
        } else {
          const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
          isMoving = isMoving || dist > 0.012;
          const alpha = Math.min(1, dtSec * 16);
          prev.x += (p.x - prev.x) * alpha;
          prev.y += (p.y - prev.y) * alpha;
        }
        rx = renderPosMap[p.userId].x;
        ry = renderPosMap[p.userId].y;
      }

      const rowBucket = Math.max(0, Math.min(rows - 1, Math.floor(ry)));
      activeHeroes.push({ rowBucket, rx, ry, facing, isMoving, player: p });
    }
  }

  // ==================== Pass 3: 逐行 2.5D 深度遮挡渲染（建筑 + 道具 + 糖泡 + Q版英雄） ====================
  const bobOffset = Math.sin(nowMs / 200) * 3.5;

  for (let r = 0; r < rows; r += 1) {
    const rowBaseY = topHeadroom + r * cellH;

    // 3A. 当前行所有 2.5D 建筑 / 蒸笼 / 蛋糕 / 酒桶 / 宝箱
    for (let c = 0; c < cols; c += 1) {
      const tile = grid[r]?.[c] || 0;
      if (tile === 0) continue;
      const dx = c * cellW;
      const dy = rowBaseY - extrude;
      const sprite =
        tile === 1
          ? sprites.hardBlock
          : tile === 2
          ? sprites.softBlock
          : tile === 3
          ? sprites.chestBlock
          : sprites.collapseBlock;
      ctx.drawImage(sprite, dx, dy, cellW, cellH + extrude);
    }

    if (game) {
      // 3B. 当前行的地面悬浮道具
      for (const it of game.items) {
        if (it.r !== r) continue;
        const cx = (it.c + 0.5) * cellW;
        const cy = rowBaseY + cellH * 0.5 + bobOffset;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.ellipse(cx, rowBaseY + cellH * 0.8, cellW * 0.24, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
        drawPowerupSprite(ctx, it.type, cx, cy - 3, Math.min(cellW, cellH) * 0.32);
      }

      // 3C. 当前行呼吸跳动的 3D 果冻大糖泡
      for (const b of game.bubbles) {
        if (b.r !== r) continue;
        const cx = (b.c + 0.5) * cellW;
        const cy = rowBaseY + cellH * 0.5;
        const timeLeft = b.explodeAt - nowMs;
        const freq = timeLeft < 600 ? 52 : 130;
        const sx = 1 + Math.sin(nowMs / freq) * 0.085;
        const sy = 1 - Math.sin(nowMs / freq) * 0.075;
        const rad = Math.min(cellW, cellH) * 0.41;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + rad * 0.78, rad * 0.82 * sx, rad * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(cx, cy - 2);
        ctx.scale(sx, sy);

        const urgentFlash = timeLeft < 520 && Math.floor(nowMs / 85) % 2 === 0;
        const bg = ctx.createRadialGradient(-rad * 0.32, -rad * 0.34, rad * 0.08, 0, 0, rad);
        bg.addColorStop(0, '#FFFFFF');
        bg.addColorStop(0.32, urgentFlash ? '#FEF08A' : '#7DD3FC');
        bg.addColorStop(0.78, urgentFlash ? '#F97316' : '#0284C7');
        bg.addColorStop(1, b.color || '#1E3A8A');

        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // 双层玻璃反光高光
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.ellipse(-rad * 0.34, -rad * 0.35, rad * 0.22, rad * 0.12, -0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.beginPath();
        ctx.arc(rad * 0.36, rad * 0.35, rad * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 3D. 当前行的 Q 版英雄角色（按 y 微排）
      const rowHeroes = activeHeroes
        .filter((h) => h.rowBucket === r)
        .sort((a, b) => a.ry - b.ry);

      for (const h of rowHeroes) {
        drawQqtHeroCharacter(ctx, {
          px: h.rx * cellW,
          py: topHeadroom + h.ry * cellH,
          cellW,
          cellH,
          seatIndex: h.player.seatIndex,
          roleColor: h.player.roleColor,
          name: h.player.name,
          isMe: h.player.userId === meId,
          isBot: h.player.isBot,
          facing: h.facing,
          isMoving: h.isMoving,
          state: h.player.state,
          trappedUntil: h.player.trappedUntil,
          shieldUntil: h.player.shieldUntil,
          chatText: recentBubbles[h.player.userId]?.text,
          nowMs,
        });
      }
    }
  }

  // ==================== Pass 4: 碎片与水花粒子物理更新绘制 ====================
  for (let i = fxState.particles.length - 1; i >= 0; i -= 1) {
    const pt = fxState.particles[i];
    pt.life += dtSec;
    if (pt.life >= pt.maxLife) {
      fxState.particles.splice(i, 1);
      continue;
    }
    pt.vy += 260 * dtSec;
    pt.x += pt.vx * dtSec;
    pt.y += pt.vy * dtSec;
    const ratio = 1 - pt.life / pt.maxLife;
    ctx.save();
    ctx.globalAlpha = ratio;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * ratio, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

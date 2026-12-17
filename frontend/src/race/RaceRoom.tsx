import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Pause,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { sound } from '../sound';
import { clock, frame, Key, laps, length, Race } from './race';
import { paints } from './models';
import { createView } from './view';
import './race.css';

type Phase = 'garage' | 'race' | 'pause' | 'finish' | 'error';
const actions: Record<string, Key> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
  Space: 'boost',
};
const mapPath = Array.from({ length: 160 }, (_, i) => {
  const { p } = frame((i * length) / 160);
  return p.x + ',' + p.z;
}).join(' ');

function Dashboard({ race: r }: { race: Race }) {
  const p = r.player;
  const notice =
    r.time < 0
      ? Math.ceil(-r.time)
      : r.time < 0.7
        ? 'GO!'
        : r.impact
          ? '擦墙减速'
          : r.split && r.time - r.split < 1.65
            ? '最后一圈'
            : r.slide
              ? '漂移集气'
              : p.boost
                ? '极速喷射'
                : '';
  return (
    <>
      {!!p.boost && <div className="hs-wind" />}
      <div className="hs-position">
        <b>{r.rank}</b> / 6{' '}
        <span>
          第 {r.lap} / {laps} 圈
        </span>
      </div>
      <time className="hs-clock">{clock(Math.max(r.time, 0))}</time>
      <svg className="hs-map" viewBox="-56 -210 430 440" aria-label="赛道位置">
        <polygon points={mapPath} stroke="#092042aa" strokeWidth="44" fill="none" />
        <polygon points={mapPath} stroke="white" strokeWidth="12" fill="none" />
        {r.cars
          .map(({ d }, i) => {
            const { p } = frame(d);
            return (
              <circle
                key={i}
                cx={p.x}
                cy={p.z}
                r={i ? 12 : 21}
                fill={i ? '#ff456d' : '#ffe131'}
                stroke="#0a2043"
                strokeWidth="6"
              />
            );
          })
          .reverse()}
      </svg>
      {notice && <div className={'hs-notice ' + (r.time < 0.7 ? 'hs-count' : '')}>{notice}</div>}
      <div className="hs-speed">
        <strong>{Math.round(p.speed * 3.6)}</strong> km/h
        <div>
          <i style={{ width: r.charge + '%' }} />
        </div>
        <small>{r.charge === 100 ? '氮气就绪' : 'N₂O  ' + Math.floor(r.charge) + '%'}</small>
      </div>
    </>
  );
}

interface Props {
  userId: string;
  muted: boolean;
  onSound: () => void;
  onExit: () => void;
}

export default function RaceRoom({ userId, muted, onSound, onExit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const recordKey = 'hs-rush:coast-v1:' + userId;
  const [best, setBest] = useState(() => {
    try {
      return Number(localStorage.getItem(recordKey)) || 0;
    } catch {
      return 0;
    }
  });
  const [game] = useState(() => ({
    phase: 'garage' as Phase,
    race: new Race(),
    paint: 0,
    keys: new Set<Key>(),
    record: false,
  }));
  const motor = useRef<ReturnType<typeof sound.startEngine>>();
  const [, refresh] = useState(0);
  const update = () => refresh((n) => n + 1);
  function change(phase: Phase) {
    motor.current?.stop();
    motor.current = phase === 'race' ? sound.startEngine() : undefined;
    game.phase = phase;
    game.keys.clear();
    if (phase === 'garage') game.race = new Race();
    update();
  }
  function start() {
    game.race = new Race();
    change('race');
    sound.playReady();
  }

  useEffect(() => {
    const el = canvas.current!;
    let view: ReturnType<typeof createView>;
    try {
      view = createView(el);
    } catch (e) {
      console.error(e);
      change('error');
      return;
    }
    let request = 0,
      last = performance.now(),
      lastHud = 0,
      accumulator = 0;
    let lastDraw = 0;
    const render = (now: number) => {
      const r = game.race;
      const elapsed = Math.min(0.2, (now - last) / 1000);
      last = now;
      if (game.phase === 'race') {
        const prev = r.time,
          boost = r.player.boost,
          impact = r.impact;
        accumulator += elapsed;
        while (accumulator >= 1 / 120) {
          r.step(1 / 120, game.keys);
          accumulator -= 1 / 120;
        }
        if (prev < 0 && Math.floor(r.time) > Math.floor(prev)) {
          if (r.time >= 0) sound.playGameStart();
          else sound.playTickWarning();
        }
        if (!boost && r.player.boost) sound.playPickupItem();
        if (!impact && r.impact) sound.playMismatch();
        if (r.player.finish) {
          game.record = !best || r.time < best;
          if (game.record) {
            setBest(r.time);
            try {
              localStorage.setItem(recordKey, String(r.time));
            } catch {
              /* session only */
            }
          }
          if (r.rank === 1) sound.playVictory();
          else sound.playReady();
          change('finish');
        }
        if (now - lastHud >= 40) {
          if (r.time >= 0) motor.current?.drive(r.player.speed, !!r.slide);
          update();
          lastHud = now;
        }
      }
      const interval = game.phase === 'race' ? 0 : game.phase === 'garage' ? 32 : 500;
      if (now - lastDraw >= interval) {
        view.draw(r, game.phase === 'garage', game.paint, now);
        lastDraw = now;
      }
      request = requestAnimationFrame(render);
    };
    const pause = () => {
      if (game.phase === 'race') change('pause');
    };
    const visibility = () => {
      if (document.hidden) pause();
    };
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && e.type === 'keydown' && !e.repeat) {
        if (game.phase === 'pause') change('race');
        else pause();
      }
      const action = actions[e.code];
      if (!action || game.phase !== 'race') return;
      e.preventDefault();
      if (e.type === 'keyup') {
        if (action !== 'boost') game.keys.delete(action);
      } else if (!e.repeat) game.keys.add(action);
    };
    const lost = () => {
      cancelAnimationFrame(request);
      change('error');
    };
    el.addEventListener('webglcontextlost', lost);
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', visibility);
    request = requestAnimationFrame(render);
    return () => {
      motor.current?.stop();
      motor.current = undefined;
      cancelAnimationFrame(request);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', visibility);
      el.removeEventListener('webglcontextlost', lost);
      view.dispose();
    };
  }, [game, recordKey]);

  function control(k: Key, text: React.ReactNode, name: string) {
    return (
      <button
        aria-label={name}
        className={'hs-' + k + (game.keys.has(k) ? ' held' : '')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          game.keys.add(k);
        }}
        onLostPointerCapture={() => {
          if (k !== 'boost') game.keys.delete(k);
        }}
      >
        {text}
      </button>
    );
  }
  const { phase, race } = game;
  return (
    <section className={'hs-room hs-mode-' + phase} aria-label="红薯飞车">
      <canvas ref={canvas} />
      {phase === 'garage' && (
        <>
          <div className="hs-garage">
            <div className="hs-edition">HONGSHU　/　RUSH</div>
            <h1>
              红薯<em>飞车</em>
            </h1>
            <div className="hs-track">
              晴湾环线 <span>单人竞速 · 5 位 AI 对手 · 2 圈</span>
            </div>
            <div className="hs-best">个人最佳　{best ? clock(best) : '--:--.--'}</div>
            <div className="hs-paint">
              {paints.map((color, i) => (
                <button
                  key={color}
                  style={{ background: color }}
                  aria-label={['烈焰红', '海洋蓝', '闪电黄', '幻影紫', '薄荷绿', '樱花粉'][i]}
                  aria-pressed={game.paint === i}
                  onClick={() => {
                    game.paint = i;
                    sound.playSelect();
                    update();
                  }}
                />
              ))}
            </div>
            <button className="hs-go" onClick={start}>
              开始比赛 <ChevronsRight size={28} />
            </button>
          </div>
          <footer>
            自动加速 <span>← → 转向　↓ 刹车　Shift + 转向 漂移　空格 氮气　Esc 暂停</span>
            <span>按住方向和漂移集气，松开漂移小喷</span>
          </footer>
        </>
      )}
      {phase === 'race' && (
        <>
          <Dashboard race={race} />
          <div className="hs-controls">
            {control('left', <ChevronLeft />, '左转')}
            {control('right', <ChevronRight />, '右转')}
            {control('brake', '刹车', '刹车')}
            {control('drift', '漂移', '漂移')}
            {control('boost', <Zap />, '氮气')}
          </div>
        </>
      )}
      {phase !== 'garage' && phase !== 'race' && (
        <div className="hs-shade">
          <div className="hs-dialog">
            {phase === 'error' ? (
              <>
                <h2>无法显示 3D 赛道</h2>
                <p>请启用 WebGL 2 和硬件加速后重新进入。</p>
              </>
            ) : phase === 'pause' ? (
              <>
                <h2>比赛暂停</h2>
                <button className="hs-go" onClick={() => change('race')}>
                  继续比赛
                </button>
              </>
            ) : (
              <>
                <h2>第 {race.rank} 名</h2>
                <strong>{clock(race.time)}</strong>
                <p>
                  首圈 {clock(race.split)}　末圈 {clock(race.time - race.split)}
                </p>
                <p>{game.record ? '刷新个人最佳！' : '个人最佳　' + clock(best)}</p>
              </>
            )}
            {phase !== 'error' && (
              <>
                <button className={phase === 'finish' ? 'hs-go' : ''} onClick={start}>
                  重新比赛
                </button>
                <button onClick={() => change('garage')}>返回车库</button>
              </>
            )}
            <button onClick={onExit}>返回大厅</button>
          </div>
        </div>
      )}
      <nav>
        {phase === 'garage' && (
          <button onClick={onExit}>
            <ArrowLeft size={18} /> 返回大厅
          </button>
        )}
        <button
          aria-label={muted ? '开启音效' : '关闭音效'}
          onClick={() => {
            onSound();
            if (phase === 'race' && muted && !motor.current) motor.current = sound.startEngine();
          }}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        {phase === 'race' && (
          <button aria-label="暂停" onClick={() => change('pause')}>
            <Pause />
          </button>
        )}
      </nav>
    </section>
  );
}

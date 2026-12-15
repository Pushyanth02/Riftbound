import { dist2, gridLineOfSight, moveGrid } from './entities/base';
import type { GameContext } from './ctx';
import type { SpellInfo } from './spells';
import type { Enemy } from './entities/enemy';
import { PLAYER_BASE } from './config';

/** Casts snapshot aim and stats at release. The scene owns all delayed pulses. */
export function cast(
  ctx: GameContext,
  s: SpellInfo,
  charged: boolean,
  onCrit: (x: number, y: number, dmg: number, e: Enemy) => void,
) {
  const p = ctx.player,
    { stats } = ctx.run;
  const { x, y, aimAngle: a } = p,
    dx = Math.cos(a),
    dy = Math.sin(a);
  const master = s.rank === 3;
  const power = s.damage * (charged ? PLAYER_BASE.boltChargeDamage : 1);
  const reach = Math.min(280, Math.hypot(p.aimX - x, p.aimY - y));
  let range = 0;
  if (s.id === 'rift' || s.id === 'drain' || s.id === 'sigil') {
    while (
      range + 6 <= reach &&
      gridLineOfSight(ctx, x + dx * range, y + dy * range, x + dx * (range + 6), y + dy * (range + 6))
    )
      range += 6;
  }
  const tx = x + dx * range,
    ty = y + dy * range;
  const later = (ms: number, fn: () => void) =>
    ms
      ? ctx.time.delayedCall(ms, () => {
          if (!p.dying) fn();
        })
      : fn();
  function area(cx: number, cy: number, r: number, fn: (enemy: Enemy) => void) {
    for (const e of ctx.enemies)
      if (
        e.alive &&
        e.activated &&
        dist2(cx, cy, e.x, e.y) <= (r + e.radius) ** 2 &&
        gridLineOfSight(ctx, cx, cy, e.x, e.y)
      )
        fn(e);
  }
  function hit(e: Enemy, cx: number, cy: number, dmg: number, kb = 35, crit = false) {
    if (e.isChampion || e.isBoss) dmg *= stats.bossDmgMult;
    if (crit) dmg *= stats.critMult;
    e.takeDamage(dmg, { sourceX: cx, sourceY: cy, knockback: kb, crit });
    if (crit) onCrit(e.x, e.y, dmg, e);
  }
  ctx.fx.spawn(s.id === 'fireball' ? 'fire_cast' : 'arcane_cast', x + dx * 17, y + dy * 17 - 8, {
    scale: 0.6,
    angle: (a * 180) / Math.PI,
    duration: 260,
  });
  switch (s.id) {
    case 'fireball':
    case 'bolt': {
      const fire = s.id === 'fireball';
      const n = fire ? 1 + stats.fireExtraProj + Number(master) : stats.boltCount + Number(charged);
      const burn = stats.fireBurnDps * (1 + 0.2 * ctx.run.stacks('spellDmg')) + Number(charged) * 5;
      for (let i = 0; i < n; i++) {
        const angle = a + 0.16 * (i - (n - 1) / 2);
        ctx.spawnProjectile({
          x,
          y,
          angle,
          kind: s.id,
          owner: 'player',
          damage: power,
          speed: fire ? PLAYER_BASE.fireballSpeed : PLAYER_BASE.boltSpeed,
          pierce: fire ? 0 : stats.boltPierce + Number(charged) + Number(master) * 2,
          splashRadius: fire ? (charged ? 88 : 56) * stats.fireSplashMult : 0,
          splashDamage: power * 0.55 * (1 + 0.3 * ctx.run.stacks('fireSplash')),
          burn: fire && burn ? { dps: burn, ms: 3000 } : undefined,
        });
      }
      ctx.play(s.id);
      break;
    }
    case 'frost': {
      ctx.play('frost');
      ctx.fx.spawn('frost_nova', x, y, { scale: stats.frostRadius / 110, duration: 540 });
      let hits = 0;
      area(x, y, stats.frostRadius, (e) => {
        hits++;
        e.applySlow(PLAYER_BASE.frostSlowFactor, PLAYER_BASE.frostSlowMs);
        const freeze = Math.max(stats.frostFreezeMs, charged ? 900 : 0);
        if (freeze) e.applyStun(freeze);
        hit(e, x, y, power + e.quenchBurn() * PLAYER_BASE.quenchedBurnFraction);
      });
      p.mana = Math.min(stats.maxMana, p.mana + hits * stats.frostManaRefund);
      if (master)
        later(340, () => {
          ctx.fx.spawn('frost_nova', x, y, { scale: 0.9 });
          area(x, y, stats.frostRadius, (e) => hit(e, x, y, power * 0.6));
        });
      break;
    }
    case 'whirl': {
      const r = stats.whirlRadius * (master ? 2 : 1);
      for (let i = 0; i < (charged ? 3 : 1); i++)
        later(i * 180, () => {
          ctx.play('whirl');
          ctx.fx.spawn('spin_slash', p.x, p.y - 6, { scale: r / 60, duration: 280 });
          area(p.x, p.y, r, (e) =>
            hit(e, p.x, p.y, charged ? power * 0.6 : power, 100, Math.random() < stats.critChance),
          );
        });
      break;
    }
    case 'rift': {
      ctx.play('bolt');
      ctx.fx.spawn('void_rift', tx, ty, { depth: ty - 1, duration: 680 });
      for (let i = 0; i < 6; i++)
        later(i * 75, () =>
          area(tx, ty, 105, (e) => {
            if (e.isChampion || e.isBoss) return;
            const m = moveGrid(ctx, e.x, e.y, (tx - e.x) * 0.24, (ty - e.y) * 0.24, 11, 8);
            e.setPos(m.x, m.y);
          }),
        );
      later(460, () => {
        ctx.fx.spawn(charged ? 'implosion' : 'arcane_burst', tx, ty, { scale: 1.25 });
        area(tx, ty, 105, (e) => {
          if (master) e.applyStun(620);
          hit(e, tx, ty, power);
        });
      });
      break;
    }
    case 'spikes': {
      ctx.play('bolt');
      const n = charged ? 7 : 4;
      for (let j = 0; j < (master ? 2 : 1); j++) {
        const struck = new Set<Enemy>();
        for (let i = 1; i <= n; i++)
          later((j * n + i - 1) * 65, () => {
            const d = (j ? n + 1 - i : i) * 38,
              cx = x + dx * d,
              cy = y + dy * d;
            if (!gridLineOfSight(ctx, x, y, cx, cy)) return;
            ctx.fx.spawn('shadow_spikes', cx, cy, { scale: 0.65, duration: 380 });
            area(cx, cy, 33, (e) => {
              if (!struck.has(e)) {
                struck.add(e);
                hit(e, x, y, power);
              }
            });
          });
      }
      break;
    }
    case 'drain': {
      ctx.play('bolt');
      const used = new Set<Enemy>();
      let cx = tx,
        cy = ty;
      for (let i = 0; i < (charged ? 3 : 1); i++) {
        const options: Enemy[] = [];
        area(cx, cy, i ? 150 : 95, (e) => {
          if (!used.has(e)) options.push(e);
        });
        const e = options.sort((a, b) => dist2(cx, cy, a.x, a.y) - dist2(cx, cy, b.x, b.y))[0];
        if (!e) break;
        used.add(e);
        cx = e.x;
        cy = e.y;
        ctx.fx.spawn('soul_drain', cx, cy, { scale: 1.3 });
        hit(e, x, y, power);
        p.heal(master ? 6 : 3);
      }
      break;
    }
    case 'sigil': {
      ctx.play('fireball');
      ctx.fx.spawnGround('bd_fire_sigil', tx, ty, { scale: 1.3, duration: 440 });
      for (let i = 0; i < (charged ? 3 : 1); i++)
        later(450 + i * 250, () => {
          ctx.fx.spawn('bd_fire_bloom', tx, ty, { scale: 1 + i * 0.4, duration: 400 });
          ctx.play('fireImpact');
          area(tx, ty, 74 + i * 24, (e) => {
            if (master) e.applyBurn(9, 2500);
            hit(e, tx, ty, i ? power * 0.45 : power);
          });
        });
      break;
    }
  }
}

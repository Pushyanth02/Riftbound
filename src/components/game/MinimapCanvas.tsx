'use client';
import type { MinimapData } from '@/game/types';
import { rewards } from '@/game/dungeon/route';
import { assetPath } from '@/lib/assetPath';

export default function RouteMap({ data, large }: { data: MinimapData | null; large: boolean }) {
  if (!data) return null;
  const { rows, path } = data;
  const current = path.length - 1;
  return (
    <div className={large ? 'route expanded' : 'route'}>
      <span className="rb-smallcaps text-[10px] text-[var(--gold)]">
        Chamber {path.length} / {rows.length} · Tab
      </span>
      <div className="route-track">
        {rows.map((row, i) => (
          <div key={i} className="route-row">
            {row.map(({ reward }, j) => {
              const [name, icon] = rewards[reward];
              const active = path[i] === j;
              return (
                <span
                  key={j}
                  className={
                    active
                      ? i === current
                        ? 'here'
                        : 'visited'
                      : i < current
                        ? 'missed'
                        : i === current + 1
                          ? 'next'
                          : ''
                  }
                >
                  <img className="pixelated" alt={name} src={assetPath('/assets/icons/' + icon + '.png')} />
                  {large && name}
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

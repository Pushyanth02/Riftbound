'use client';
import { useState } from 'react';
import type { HudState } from '@/game/types';
import { assetPath } from '@/lib/assetPath';
import { bus } from '@/game/bus';

export function Spellbook({ hud }: { hud: HudState }) {
  const [selected, setSelected] = useState(hud.slots[0]);
  const spell = hud.book.find((s) => s.id === selected)!;
  return (
    <section aria-label="Spellbook" className="spellbook">
      <div className="flex justify-between items-center mb-3">
        <h3 className="rb-smallcaps text-xs text-[var(--gold)]">Equipped spells</h3>
        <span className="text-xs text-[#cbbadf]">
          {hud.safe ? 'Select a spell below, then choose a slot.' : 'Equipment locked during combat'}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {hud.slots.map((id, index) => {
          const old = hud.book.find((s) => s.id === id)!;
          return (
            <button
              type="button"
              key={index}
              disabled={!hud.safe || id === selected}
              onClick={() => bus.command({ type: 'equip', id: selected, index })}
              className="spell-cell"
              aria-label={'Equip ' + spell.name + ' in slot ' + (index + 1)}
            >
              <kbd className="rb-keycap">{index + 1}</kbd>
              <img className="pixelated w-9" src={assetPath(old.icon)} alt="" />
              <span>
                {old.name} {'I'.repeat(old.rank)}
                <small>
                  {old.damage} damage · {old.mana} mana
                </small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="my-4 grid grid-cols-4 gap-2">
        {hud.book.map((s) => (
          <button
            type="button"
            key={s.id}
            aria-pressed={s.id === selected}
            onClick={() => setSelected(s.id)}
            className="spell-cell"
          >
            <img className="pixelated w-7" src={assetPath(s.icon)} alt="" />
            <span>
              {s.name}
              <small>Rank {'I'.repeat(s.rank)}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="border-l-2 border-[var(--gold)] bg-black/25 px-4 py-3 text-sm">
        <strong className="text-[var(--gold)]">
          {spell.name} {'I'.repeat(spell.rank)} · {spell.damage} damage · {spell.mana} mana ·{' '}
          {(spell.cooldown / 1000).toFixed(2)}s cooldown
        </strong>
        <p>{spell.desc} Hold for 0.65s to empower for 6 extra mana.</p>
        <p className="text-[#c7a9fa]">Rank III · {spell.mastery}</p>
      </div>
    </section>
  );
}

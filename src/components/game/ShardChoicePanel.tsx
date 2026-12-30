'use client';

import { bus } from '@/game/bus';
import { SHARDS } from '@/game/shards';
import { useGameStore } from '@/lib/gameStore';
import { Corners, DialogShell, GoldRule, uiClick } from './shared';

function ShardIcon({ seal }: { seal: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="mx-auto h-[clamp(64px,17vh,130px)]">
      <defs>
        <radialGradient id={seal ? 'aqua' : 'amber'}>
          <stop stopColor={seal ? '#18ede1' : '#ff760b'} stopOpacity=".45" />
          <stop offset="1" stopColor={seal ? '#18ede1' : '#ff760b'} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={seal ? 'url(#aqua)' : 'url(#amber)'} />
      <g stroke={seal ? '#81ffed' : '#ffc356'} strokeWidth="1.5">
        <path d="M50 5 73 34 64 67 50 82 32 59 27 34Z" fill={seal ? '#106578' : '#b74113'} />
        <path d="M50 5 57 35 50 82 41 38Z" fill={seal ? '#46c7d9' : '#ff9516'} />
        <path d="M27 34 41 38 50 5 57 35 73 34 50 51Z" fill="#fff" fillOpacity=".45" />
      </g>
      {seal ? (
        <g stroke="#dbb673" strokeWidth="3" fill="#33435a">
          <path d="m26 42 44 22M74 42 30 64" />
          <path d="m50 44 9 9-9 9-9-9Z" />
          <path d="M42 90 19 71 10 43 19 49 27 63 43 72 32 59 50 69 68 59 57 72 73 63 81 49 90 43 81 71 58 90Z" />
        </g>
      ) : (
        <g stroke="#ffcc65" strokeWidth="2" fill="#391b27">
          <path d="M21 81 8 37 30 58 33 39 46 61 50 47 54 61 67 39 70 58 92 37 79 81 50 92Z" />
          <path d="M21 75 50 85 79 75M50 60 58 72 50 82 42 72Z" fill="#ff8c10" />
        </g>
      )}
    </svg>
  );
}

export default function ShardChoicePanel() {
  const prompt = useGameStore(s => s.shard);
  if (!prompt) return null;
  const shard = SHARDS[prompt.floor - 1];
  function choose(choice: 'wear' | 'seal' | 'cancel') {
    if (!prompt) return;
    uiClick();
    bus.command({ type: 'shard', id: prompt.id, choice });
  }
  return (
    <DialogShell label="Ashen Shard" onEsc={() => choose('cancel')} backdrop="bg-black/50" z="z-40">
      <div className="rb-panel rb-scroll relative max-h-[90dvh] w-[min(680px,91vw)] overflow-y-auto p-5 text-center sm:p-8">
        <Corners />
        <div className="rb-smallcaps text-xs text-[var(--gold)]">Ashen Shard · {prompt.floor} of 3</div>
        <h2 className="mt-2 font-display text-2xl font-bold uppercase tracking-[.11em] text-[var(--bone)]">{shard.bearer}’s Shard</h2>
        <GoldRule className="mx-auto my-4" />
        <div className="grid grid-cols-2 gap-3"
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              e.currentTarget.querySelectorAll('button')[Number(e.key === 'ArrowRight')].focus();
            }
          }}>
          {(['seal', 'wear'] as const).map(choice => (
            <button type="button" key={choice} onClick={() => choose(choice)}
              className="relative flex flex-col items-center gap-2 border border-[#886438] bg-[#100b19] p-3 text-[var(--bone)] hover:border-[#ffc456] focus:border-[#ffc456] focus:shadow-[inset_0_0_26px_#c4792933] focus:outline-1 focus:outline-[#ffc456] sm:p-5">
              <Corners />
              <ShardIcon seal={choice === 'seal'} />
              <span className="font-display text-xl font-bold uppercase tracking-widest text-[#ffe0a2]">{choice}</span>
              <span className="mb-2 font-body text-base leading-tight">
                {choice === 'wear' ? shard.benefit : prompt.heal ? 'Restore ' + Math.ceil(prompt.heal) + ' health now.' : 'Already at full health.'}
              </span>
              <span className={'mt-auto text-sm ' + (choice === 'seal' ? 'text-[#84e7d9]' : 'text-[#ff8676]')}>
                {choice === 'seal' ? 'The King gains nothing' : 'The King learns ' + shard.attack}
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="mt-5 text-sm text-[var(--gold)] underline" onClick={() => choose('cancel')}>Esc · Return to the chamber</button>
      </div>
    </DialogShell>
  );
}

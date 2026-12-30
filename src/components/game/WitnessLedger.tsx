'use client';

import { useState } from 'react';
import { useGameStore } from '@/lib/gameStore';
import { ACCOUNTS, readLedger } from '@/game/ledger';
import { SHARDS } from '@/game/shards';
import { Corners, DialogShell, GoldRule } from './shared';

export default function WitnessLedger() {
  const close = useGameStore(s => s.closePanel);
  const won = useGameStore(s => s.best.victories > 0);
  const [bits] = useState(readLedger);
  return (
    <DialogShell label="Witness Ledger" onEsc={close}>
      <div className="rb-panel rb-scroll relative max-h-[90dvh] w-[min(760px,90vw)] overflow-auto p-6">
        <Corners />
        <h2 className="text-center font-display text-2xl text-[var(--gold)]">Witness Ledger</h2>
        <p className="mt-1 text-center text-sm text-[var(--bone)]">Seal or wear each Ashen Shard to hear both accounts.</p>
        <GoldRule className="mx-auto my-3" />
        {ACCOUNTS.map((account, i) => (
          <section key={i} className="mb-4">
            <h3 className="mb-1 font-display text-[var(--gold)]">{SHARDS[i].bearer}</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['seal', 'wear'] as const).map((choice, j) => (
                <div key={choice} className="border border-[#604e42] bg-[#100b19] p-3">
                  <h4 className={'rb-smallcaps text-xs ' + (j ? 'text-[#ffc165]' : 'text-[#81ffed]')}>{j ? 'Worn' : 'Sealed'}</h4>
                  {bits & (1 << (2 * i + j))
                    ? <p className="mt-1 font-body text-sm text-[var(--bone)]">{account[choice]}</p>
                    : <p className="mt-1 italic text-[#a196ab]">Unheard</p>}
                </div>
              ))}
            </div>
          </section>
        ))}
        {won && bits === 63 && (
          <p className="mb-4 text-center italic text-[var(--gold)]">At the next low tide, forty names returned to the gatehouse. The last was stitched in a child’s hand.</p>
        )}
        <button type="button" className="rb-btn rb-btn-primary" onClick={close}>Back</button>
      </div>
    </DialogShell>
  );
}

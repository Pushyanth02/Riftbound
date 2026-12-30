'use client';

import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '@/lib/gameStore';
import { assetPath } from '@/lib/assetPath';
import { gameAudio } from '@/game/audio';
import { uiClick } from './shared';

export default function MainMenu() {
  const best = useGameStore((s) => s.best);
  const saveInfo = useGameStore((s) => s.saveInfo);
  const booted = useGameStore((s) => s.booted);
  const bootProgress = useGameStore((s) => s.bootProgress);
  const bootError = useGameStore((s) => s.bootError);
  const shards = useGameStore((s) => s.shards);
  const setUi = useGameStore((s) => s.setUi);
  const openPanel = useGameStore((s) => s.openPanel);
  const cmdContinue = useGameStore((s) => s.cmdContinue);

  const [artOk, setArtOk] = useState(true);
  /* keyboard-only traversal: arrow keys walk the nav, Enter activates the
     focused button (native behavior once focus lands) */
  const navRef = useRef<HTMLDivElement>(null);
  const navButtons = useRef<HTMLButtonElement[]>([]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const buttons = navButtons.current.filter((b) => b && !b.disabled);
      if (buttons.length === 0) return;
      const idx = buttons.findIndex((b) => b === document.activeElement);
      const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      const next =
        buttons[(idx + dir + buttons.length) % (idx === -1 ? buttons.length + dir : buttons.length)] ?? buttons[0];
      e.preventDefault();
      next.focus();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  /* localStorage-backed records differ from the server render, so the
     record line is painted one tick after hydration */
  const [recordsReady, setRecordsReady] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setRecordsReady(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  const canPlay = booted && !bootError;
  const pct = Math.round(Math.min(1, Math.max(0, bootProgress)) * 100);

  const beginRun = (start: () => void) => {
    if (!canPlay) return;
    gameAudio.play('click');
    setUi('loading');
    start();
  };

  /* New runs detour through the pact screen, where the descent begins */
  const goPacts = () => {
    if (!canPlay) return;
    uiClick();
    setUi('pacts');
  };

  return (
    <div className="rb-cover anim-fade-in absolute inset-0 z-40">
      {/* Gradient fallback sits behind the keyart in case it is absent */}
      <div className="rb-menu-fallback absolute inset-0" />
      {artOk && (
        <img
          src={assetPath('/assets/menu/keyart.png')}
          alt=""
          onError={() => setArtOk(false)}
          draggable={false}
          className="rb-cover-art pixelated absolute h-full object-cover"
        />
      )}
      <div className="rb-cover-shade absolute inset-0" />
      <div className="cover-content">
        <header>
          <svg viewBox="0 0 160 54" width="145" aria-hidden="true" className="crest">
            <g fill="none" stroke="currentColor" strokeWidth="1.4">
              <path d="M4 30H52L63 41H97L108 30H156M60 17L72 26L80 6L88 26L100 17L96 36H64Z" />
              <path d="M47 23L56 30M113 23L104 30M64 46H96" />
            </g>
            <path fill="#e6c478" d="M80 19L84 28L80 34L76 28Z M24 30L28 27L32 30L28 33ZM128 30L132 27L136 30L132 33Z" />
          </svg>
          <h1 className="font-display">Riftbound</h1>
          <h2 className="font-display">Crownfall</h2>
          <p className="font-body">
            Claim the three Ashen Shards.
            <br />
            End the coronation of the Crownless King.
          </p>
        </header>
        {bootError ? (
          <div
            className="mt-10 w-[min(420px,88vw)] border border-[rgba(217,93,93,0.5)] bg-[rgba(30,16,20,0.92)] p-5 text-center"
            role="alert"
          >
            <p className="rb-smallcaps text-[11px] text-[#e08a8a]">THE DESCENT WAS HALTED</p>
            <p className="mt-2 font-body text-sm text-[#d8cfc4]">{bootError}</p>
            <button
              type="button"
              className="rb-btn rb-btn-primary mt-4"
              onClick={() => {
                uiClick();
                window.location.reload();
              }}
            >
              Try Again
            </button>
          </div>
        ) : (
          <nav ref={navRef} className="mt-10 flex w-[260px] flex-col gap-2.5" aria-label="Main menu">
            <button
              ref={(b) => {
                if (b) navButtons.current[0] = b;
              }}
              type="button"
              className="rb-btn rb-btn-primary disabled:cursor-wait disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
              disabled={!canPlay}
              autoFocus={canPlay}
              onClick={goPacts}
            >
              {canPlay ? 'New Run' : `Raising the Keep… ${pct}%`}
            </button>
            {saveInfo && (
              <button
                ref={(b) => {
                  if (b) navButtons.current[1] = b;
                }}
                type="button"
                className="rb-btn disabled:cursor-wait disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
                disabled={!canPlay}
                onClick={() => beginRun(cmdContinue)}
              >
                <span>Continue</span>
                <span className="mt-0.5 block font-body text-[10px] font-normal normal-case tracking-normal text-[#a89dbd]">
                  Floor {saveInfo.floor} · Level {saveInfo.level}
                </span>
              </button>
            )}
            <button
              ref={(b) => {
                if (b) navButtons.current[2] = b;
              }}
              type="button"
              className="rb-btn focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
              onClick={() => {
                uiClick();
                openPanel('settings');
              }}
            >
              Settings
            </button>
            <button
              ref={(b) => {
                if (b) navButtons.current[3] = b;
              }}
              type="button"
              className="rb-btn focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
              onClick={() => {
                uiClick();
                openPanel('controls');
              }}
            >
              Controls
            </button>
            <button
              ref={(b) => {
                if (b) navButtons.current[4] = b;
              }}
              type="button"
              className="rb-btn focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]"
              onClick={() => {
                uiClick();
                openPanel('credits');
              }}
            >
              Credits
            </button>
            <button
              ref={b => { if (b) navButtons.current[5] = b; }}
              type="button"
              className="rb-btn"
              onClick={() => { uiClick(); openPanel('ledger'); }}
            >
              Witness Ledger
            </button>
          </nav>
        )}
      </div>

      <footer className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="flex items-center gap-1.5 font-body text-xs text-[#8d8398]">
            <img
              src={assetPath('/assets/icons/ghost.png')}
              alt=""
              draggable={false}
              className="pixelated h-4 w-4 shrink-0"
            />
            <span className="tabular-nums text-[#b49ae8]">Soul shards: {recordsReady ? shards : 0}</span>
          </p>
          <p className="font-body text-xs text-[#8d8398]">
            {recordsReady && best.runs > 0 ? (
              <>
                Deepest descent: Floor {best.bestFloor} · Runs: {best.runs} · Crowns broken: {best.victories}
              </>
            ) : (
              <span className="italic">No descents yet. The rift is patient.</span>
            )}
          </p>
        </div>
        <p className="shrink-0 font-display text-[10px] tracking-[0.24em] text-[#6f6580]">CROWNFALL · 3.0</p>
      </footer>
    </div>
  );
}

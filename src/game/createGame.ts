/* createGame: client-side Phaser bootstrap used by the React shell. */
import type * as Phaser from 'phaser';

export type DestroyGame = () => void;

export async function createGame(parent: HTMLElement): Promise<DestroyGame> {
  const Phaser = await import('phaser');
  const { BootScene } = await import('./scenes/boot');
  const { GameScene } = await import('./scenes/game');

  // CPU WebGL rasterizers spend most of a frame copying the framebuffer.
  // Native canvas is substantially faster there. Keep WebGL on real GPUs.
  const probe = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
  const info = probe?.getExtension('WEBGL_debug_renderer_info');
  const software =
    !probe ||
    (info && /SwiftShader|llvmpipe|Software Rasterizer/i.test(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)));
  probe?.getExtension('WEBGL_lose_context')?.loseContext();
  const game = new Phaser.Game({
    type: software ? Phaser.CANVAS : Phaser.AUTO,
    parent,
    backgroundColor: '#0e0a14',
    pixelArt: true,
    roundPixels: true,
    /* ask the browser for the fast GPU when the machine has a choice
       (laptops with integrated + discrete adapters) */
    render: { powerPreference: 'high-performance' },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: parent.clientWidth || window.innerWidth,
      height: parent.clientHeight || window.innerHeight,
    },
    scene: [BootScene, GameScene],
  });

  /* debug/QA handle (development aid, harmless in production) */
  (window as unknown as { __riftbound?: unknown }).__riftbound = game;

  return () => {
    game.destroy(true);
  };
}

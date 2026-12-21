import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { OfficeCharacterName } from '@/scene/office/castRoster';
/* Sizes only. The PAINTER is loaded dynamically below, so the drawing code is
   fetched only when a portrait is drawn. See castRoster.ts for why these
   constants live there. */
import { PORTRAIT_H, PORTRAIT_SRC } from '@/scene/office/castRoster';
import { useSeason } from '@/design/season';
import { avatarsVersion, subscribeAvatars } from '@/scene/office/avatarRegistry';

export interface SpritePortraitProps {
  character: OfficeCharacterName;
  /** The tile's size in steps of PORTRAIT_H CSS pixels: 1 is 24px, 2 is 48px.
   *  Half steps are fine. Ignored when `size` is given. */
  scale?: number;
  /** The tile's size in CSS pixels. The tile is square. */
  size?: number;
  background?: string;
}

/** Canvas pixels per art pixel for a tile `box` CSS pixels wide: the smallest
 *  WHOLE multiple that covers the tile on this screen, and never less than 2.
 *  The art is blown up by a whole number with smoothing off, so every art
 *  pixel is a clean square, and the browser then fits that to the tile. A
 *  tile is rarely a whole multiple of the 36px art (a 40px map node, a 125%
 *  display), and blowing the art up by a fraction instead drops or doubles
 *  rows unevenly, which is what mangles a face. */
function backingScale(box: number): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return Math.max(2, Math.ceil((box * dpr) / PORTRAIT_SRC));
}

/** An agent's identity tile: the head and shoulders of its character. */
export function SpritePortrait({
  character,
  scale = 2,
  size,
  background = 'transparent'
}: SpritePortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const season = useSeason();
  const box = Math.max(1, Math.round(size ?? PORTRAIT_H * scale));
  const k = backingScale(box);
  // A `custom:<id>` character repaints when that avatar is edited or removed.
  // Built-ins never change, so for them this is one extra dependency that
  // never fires.
  const avatarsAt = useSyncExternalStore(subscribeAvatars, avatarsVersion);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let cancelled = false;
    void import('@/scene/office/portraitArt')
      .then(({ paintPortrait }) => {
        if (cancelled) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        paintPortrait(ctx, character, k);
      })
      .catch(() => { /* chunk load race */ });
    return () => { cancelled = true; };
  }, [character, k, avatarsAt, season]);

  // Pixelated when the tile is an exact multiple of the art; otherwise the
  // browser's smooth fit of the clean blow-up, which keeps every feature.
  const exact = (PORTRAIT_SRC * k) % box === 0 && typeof window !== 'undefined' && Number.isInteger(window.devicePixelRatio || 1);
  return (
    <canvas
      ref={canvasRef}
      width={PORTRAIT_SRC * k}
      height={PORTRAIT_SRC * k}
      style={{
        width: box,
        height: box,
        imageRendering: exact ? 'pixelated' : 'auto',
        // A style, not a canvas fill: the callers pass a CSS variable.
        background,
        flexShrink: 0,
        display: 'block'
      }}
    />
  );
}

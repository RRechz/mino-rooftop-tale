/**
 * Exact 6-color warm monochrome palette faithful to the concept sheet.
 */
export const PALETTE = {
  cream: "#F6F4EE",
  mist: "#E6E1D7",
  taupe: "#BEBBAD",
  slate: "#777777",
  graphite: "#333333",
  ink: "#111111",
} as const;

export type PaletteToken = keyof typeof PALETTE;

const PALETTE_RGB: Record<PaletteToken, readonly [number, number, number]> = {
  cream: [246, 244, 238],
  mist: [230, 225, 215],
  taupe: [190, 187, 173],
  slate: [119, 119, 119],
  graphite: [51, 51, 51],
  ink: [17, 17, 17],
};

/**
 * Returns an rgba() color string strictly derived from one of the 6 palette tokens.
 */
export function paletteRgba(token: PaletteToken, alpha: number): string {
  const [r, g, b] = PALETTE_RGB[token];
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${clamped})`;
}

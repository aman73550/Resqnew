import colors from "@/constants/colors";

type ColorPalette = typeof colors.light;

/**
 * Returns the design tokens for the current color scheme.
 * ResQ is a dark-first app — always uses the dark palette when available.
 */
export function useColors(): ColorPalette & { radius: number } {
  const hasDark = "dark" in (colors as object);
  const palette = hasDark
    ? ((colors as unknown as { dark: ColorPalette }).dark)
    : colors.light;
  return { ...palette, radius: colors.radius };
}

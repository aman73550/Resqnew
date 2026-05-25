import colors from "@/constants/colors";

/**
 * Returns the design tokens for the current color scheme.
 * ResQ is a dark-first app — always uses the dark palette when available.
 */
export function useColors() {
  const hasDark = "dark" in colors;
  const palette = hasDark
    ? (colors as Record<string, typeof colors.light>).dark
    : colors.light;
  return { ...palette, radius: colors.radius };
}

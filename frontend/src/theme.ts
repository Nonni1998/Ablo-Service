export const colors = {
  surface: "#050A15",
  surfaceSecondary: "#0E172A",
  surfaceTertiary: "#1E293B",
  onSurface: "#FFFFFF",
  onSurfaceSecondary: "#CBD5E1",
  onSurfaceTertiary: "#94A3B8",
  brand: "#D4AF37",
  brandSecondary: "#E6C25B",
  brandTertiary: "#9A7E24",
  onBrand: "#050A15",
  success: "#22C55E",
  warning: "#F59E0B",
  error: "#EF4444",
  border: "#1E293B",
  borderStrong: "#334155",
  whatsapp: "#25D366",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const radius = {
  sm: 6,
  md: 12,
  lg: 20,
  pill: 999,
};

export const fonts = {
  display: "Playfair",
  displayItalic: "Playfair-Italic",
  body: "Jakarta",
  bodySemi: "Jakarta-SemiBold",
};

export function formatFCFA(n: number): string {
  return `${Math.round(n).toLocaleString("fr-FR")} FCFA`;
}

// Contact details from the poster (Burkina Faso +226)
export const contact = {
  whatsapp: "22654123381",
  whatsappDisplay: "54 12 33 81",
  phone: "22653968445",
  phoneDisplay: "53 96 84 45",
  location: "Marché de Béguédo",
  orangeMoney: "54123381",
};

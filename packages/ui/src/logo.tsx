/**
 * Followy brand marks from the brand kit (Followy-Brand-Kit.zip).
 * The wordmark is always this SVG path, never typed text.
 */
type MarkProps = { size?: number; className?: string; title?: string };

/** App icon: teal tile, white infinity loop, coral dot. */
export function FollowyIcon({ size = 36, className, title }: MarkProps) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title} style={{ flex: "none" }}>
      <rect width="64" height="64" rx="16" fill="#0E7C6B" />
      <path d="M32 32 C37 19 55 18 55 32 C55 46 37 45 32 32 C27 19 9 18 9 32 C9 46 27 45 32 32 Z" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinejoin="round" />
      <circle cx="44.6" cy="21.6" r="6" fill="#FF6B5B" stroke="#0E7C6B" strokeWidth="2.5" />
    </svg>
  );
}

export const WORDMARK_PATH = "M127.62 78V38.06H118.78V25.58H127.62V24.82Q127.62 18.58 130.06 14.26Q132.51 9.94 137.12 7.63Q141.73 5.33 148.26 5.33Q149.5 5.33 150.94 5.47Q152.38 5.62 153.34 5.81V18.1Q152.38 17.9 151.66 17.86Q150.94 17.81 150.18 17.81Q146.14 17.81 144.08 19.58Q142.02 21.36 142.02 24.82V25.58H153.25V38.06H142.02V78Z M186.66 79.15Q178.88 79.15 172.5 75.6Q166.11 72.05 162.32 65.86Q158.53 59.66 158.53 51.79Q158.53 43.82 162.32 37.68Q166.11 31.54 172.5 27.98Q178.88 24.43 186.66 24.43Q194.43 24.43 200.77 27.98Q207.1 31.54 210.9 37.68Q214.69 43.82 214.69 51.79Q214.69 59.66 210.9 65.86Q207.1 72.05 200.77 75.6Q194.43 79.15 186.66 79.15ZM186.66 66.19Q190.59 66.19 193.52 64.37Q196.45 62.54 198.13 59.28Q199.81 56.02 199.81 51.79Q199.81 47.57 198.13 44.35Q196.45 41.14 193.52 39.26Q190.59 37.39 186.66 37.39Q182.72 37.39 179.74 39.26Q176.77 41.14 175.09 44.35Q173.41 47.57 173.41 51.79Q173.41 56.02 175.09 59.28Q176.77 62.54 179.74 64.37Q182.72 66.19 186.66 66.19Z M223.14 78V5.33H237.54V78Z M248.1 78V5.33H262.5V78Z M299.07 79.15Q291.3 79.15 284.91 75.6Q278.53 72.05 274.74 65.86Q270.94 59.66 270.94 51.79Q270.94 43.82 274.74 37.68Q278.53 31.54 284.91 27.98Q291.3 24.43 299.07 24.43Q306.85 24.43 313.18 27.98Q319.52 31.54 323.31 37.68Q327.1 43.82 327.1 51.79Q327.1 59.66 323.31 65.86Q319.52 72.05 313.18 75.6Q306.85 79.15 299.07 79.15ZM299.07 66.19Q303.01 66.19 305.94 64.37Q308.86 62.54 310.54 59.28Q312.22 56.02 312.22 51.79Q312.22 47.57 310.54 44.35Q308.86 41.14 305.94 39.26Q303.01 37.39 299.07 37.39Q295.14 37.39 292.16 39.26Q289.18 41.14 287.5 44.35Q285.82 47.57 285.82 51.79Q285.82 56.02 287.5 59.28Q289.18 62.54 292.16 64.37Q295.14 66.19 299.07 66.19Z M349.38 78 331.33 25.58H346.21L358.88 63.41L353.7 63.31L367.81 25.58H380.29L394.3 63.31L389.12 63.41L401.79 25.58H416.77L398.62 78H386.14L371.55 37.49H376.54L361.86 78Z M431.26 99.12Q428.96 99.12 426.8 98.74Q424.64 98.35 423.01 97.49V85.68Q424.35 86.06 426.18 86.35Q428 86.64 429.54 86.64Q433.76 86.64 435.58 84.67Q437.41 82.7 438.56 80.21L442.11 72.05L441.92 84.05L418.88 25.58H434.34L449.6 67.15H443.84L459.1 25.58H474.56L452.1 82.9Q449.98 88.27 446.91 91.92Q443.84 95.57 439.95 97.34Q436.06 99.12 431.26 99.12Z";

/** "followy" wordmark. `color`: ink on light backgrounds, white on dark. */
export function FollowyWordmark({ height = 24, color = "#13212E", className, title = "followy" }: { height?: number; color?: string; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 355.78 93.79" height={height} width={(height * 355.78) / 93.79} className={className} role="img" aria-label={title} style={{ flex: "none" }}>
      <g transform="translate(-118.78 -5.33)"><path d={WORDMARK_PATH} fill={color} /></g>
    </svg>
  );
}

/** Icon + wordmark side by side. */
export function FollowyLogo({ height = 36, color = "#13212E", className }: { height?: number; color?: string; className?: string }) {
  return (
    <span className={className} style={{ display: "inline-flex", alignItems: "center", gap: height * 0.28 }}>
      <FollowyIcon size={height} />
      <FollowyWordmark height={height * 0.62} color={color} />
    </span>
  );
}

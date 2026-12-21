import { ImageResponse } from "next/og";
import { TAGLINE } from "@followy/ui/brand";
import { WORDMARK_PATH } from "@followy/ui/logo";

export const alt = `Followy · ${TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card (Facebook, WhatsApp, LinkedIn, X): logo + tagline on the dark brand background. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "80px", background: "linear-gradient(135deg, #0A1118 0%, #0E3B36 100%)", color: "#FFFFFF" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "28px" }}>
          <svg viewBox="0 0 64 64" width="120" height="120">
            <rect width="64" height="64" rx="16" fill="#0E7C6B" />
            <path d="M32 32 C37 19 55 18 55 32 C55 46 37 45 32 32 C27 19 9 18 9 32 C9 46 27 45 32 32 Z" fill="none" stroke="#FFFFFF" strokeWidth="6" strokeLinejoin="round" />
            <circle cx="44.6" cy="21.6" r="6" fill="#FF6B5B" stroke="#0E7C6B" strokeWidth="2.5" />
          </svg>
          <svg viewBox="0 0 355.78 93.79" width="460" height="121">
            <g transform="translate(-118.78 -5.33)"><path d={WORDMARK_PATH} fill="#FFFFFF" /></g>
          </svg>
        </div>
        <div style={{ marginTop: 48, fontSize: 60, fontWeight: 700, color: "#8EE0CF", lineHeight: 1.15 }}>{TAGLINE}</div>
        <div style={{ marginTop: 24, fontSize: 32, color: "#C9D3D1" }}>Turn one-time buyers into repeat customers. Made for e-commerce in Bangladesh.</div>
      </div>
    ),
    size,
  );
}

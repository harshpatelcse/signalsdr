import { ImageResponse } from "next/og";

export const alt = "SignalSDR — Autonomous B2B AI SDR Platform";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#09090B",
          padding: "64px",
          color: "#FFFFFF",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "12px",
              backgroundColor: "#2563EB",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
              fontWeight: 700,
            }}
          >
            S
          </div>
          <span style={{ fontSize: "28px", fontWeight: 700 }}>SignalSDR</span>
          <span
            style={{
              marginLeft: "16px",
              padding: "6px 14px",
              borderRadius: "9999px",
              backgroundColor: "rgba(16, 185, 129, 0.15)",
              color: "#34D399",
              fontSize: "16px",
              fontWeight: 600,
            }}
          >
            SPF · DKIM · DMARC Protected
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "960px" }}>
          <div style={{ fontSize: "58px", fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.03em" }}>
            Turn Your Website URL Into Booked B2B Replies — On Autopilot.
          </div>
          <div style={{ fontSize: "24px", color: "#94A3B8", lineHeight: 1.4 }}>
            AI ICP Cross-Questioning · Verified Leads · Custom Prompt Studio · Multi-Inbox Subdomain Rotation · Stop-on-Reply
          </div>
        </div>

        <div style={{ display: "flex", gap: "24px", fontSize: "18px", color: "#60A5FA" }}>
          <span>$0/mo Free Starter</span>
          <span>·</span>
          <span>BYO Subdomain Inboxes</span>
          <span>·</span>
          <span>Setup in under 10 minutes</span>
        </div>
      </div>
    ),
    { ...size }
  );
}

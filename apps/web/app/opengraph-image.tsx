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
          backgroundColor: "#14121B",
          padding: "56px 64px",
          color: "#FAF7F0",
          fontFamily: "sans-serif",
          border: "10px solid #FF4D24",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#FF4D24",
                border: "3px solid #FAF7F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
                color: "#14121B",
              }}
            >
              S
            </div>
            <span style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              SignalSDR
            </span>
          </div>
          <span
            style={{
              padding: "8px 18px",
              borderRadius: "9999px",
              backgroundColor: "#14EB9B",
              color: "#14121B",
              fontSize: "16px",
              fontWeight: 700,
            }}
          >
            SPF · DKIM · DMARC PROTECTED
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "22px", maxWidth: "980px" }}>
          <div
            style={{
              fontSize: "60px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: "#FAF7F0",
            }}
          >
            Turn Your Website URL Into Booked B2B Replies — On Autopilot.
          </div>
          <div style={{ fontSize: "24px", color: "#B8B3CC", lineHeight: 1.4 }}>
            AI ICP Cross-Questioning · Verified Leads · Custom Prompt Studio · Multi-Inbox Subdomain Rotation · Stop-on-Reply
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "20px", fontSize: "18px", fontWeight: 700 }}>
          <span
            style={{
              backgroundColor: "#FFD22B",
              color: "#14121B",
              padding: "8px 16px",
              borderRadius: "9999px",
            }}
          >
            $0/mo Free Starter
          </span>
          <span style={{ color: "#FF785A" }}>BYO Subdomain Inboxes</span>
          <span style={{ color: "#B8B3CC" }}>·</span>
          <span style={{ color: "#14EB9B" }}>Setup in under 10 minutes</span>
        </div>
      </div>
    ),
    { ...size }
  );
}

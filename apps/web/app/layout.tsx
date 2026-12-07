import type { Metadata } from "next";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { AnalyticsBoot } from "@/components/analytics-boot";
import { BackendWarmer } from "@/components/backend-warmer";
import { MotionProvider } from "@/components/motion-provider";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${BRAND.name} — Turn Your Website URL Into Booked B2B Replies`,
    template: `%s | ${BRAND.name}`,
  },
  description: BRAND.description,
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: `${BRAND.name} — All-in-One Autonomous B2B AI SDR`,
    description: BRAND.description,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} — All-in-One Autonomous B2B AI SDR`,
    description: BRAND.description,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#FAF7F0] text-[#14121B] font-sans antialiased selection:bg-[#FFD22B] selection:text-[#14121B]">
        <div
          aria-hidden="true"
          className="poster-grain pointer-events-none fixed inset-0 z-[60]"
        />
        <AnalyticsBoot />
        <BackendWarmer />
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}

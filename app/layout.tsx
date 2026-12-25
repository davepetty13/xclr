import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Sora, Hanken_Grotesk } from "next/font/google";
import "./globals.css";
import { LOOK_COOKIE, isLook, type Look } from "@/lib/look";
import { Aurora } from "@/components/app/aurora";
import { Opening, OpeningHold } from "@/components/app/opening";
import { startupImages } from "@/lib/splash";

// v3: Sora for big numbers + headings (Dave's pick, option E), Hanken Grotesk
// for everything else. Sora is exposed as both --font-display and the legacy
// --font-serif, so existing `font-serif` classes switch over automatically.
const sora = Sora({
  subsets: ["latin"],
  weight: ["600", "700", "800"], // 800: share-card headlines (v3.8)
  variable: "--font-display",
  display: "swap",
});

const hanken = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

function savedLook(): Look {
  const v = cookies().get(LOOK_COOKIE)?.value;
  return isLook(v) ? v : "dark";
}

// Edge to edge, so the glow reaches the top; the safe areas are padded below.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

const base: Metadata = {
  metadataBase: new URL(process.env.APP_URL || "https://xclr.vercel.app"),
  title: "Xclr",
  description: "Personal health & wellness with an AI coach at its core.",
  // Link previews (the poster itself is app/opengraph-image.tsx).
  openGraph: {
    title: "Xclr — your AI health coach",
    description: "Train smarter. Eat on track. Food, training and your Watch in one place — invite only.",
    siteName: "Xclr",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Xclr — your AI health coach",
    description: "Train smarter. Eat on track. Food, training and your Watch in one place — invite only.",
  },
  // Home Screen web app (needed for iPhone notifications, iOS 16.4+).
  appleWebApp: { capable: true, title: "Xclr", statusBarStyle: "default" },
};

export function generateMetadata(): Metadata {
  // Dark: the clock sits on the glow in white. Light and Match phone keep the
  // phone's own bar, so the clock is always readable.
  const look = savedLook();
  return {
    ...base,
    appleWebApp: {
      capable: true,
      title: "Xclr",
      statusBarStyle: look === "dark" ? "black-translucent" : "default",
      startupImage: startupImages(look),
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme={savedLook()} suppressHydrationWarning>
      <body className={`${sora.variable} ${hanken.variable} font-sans`}>
        <Opening />
        <Aurora />
        {/* Not app/loading.tsx: that remounts the open screen after every save
            (the finish screen lost its "saved" message). */}
        <Suspense fallback={<OpeningHold />}>{children}</Suspense>
      </body>
    </html>
  );
}

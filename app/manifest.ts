import type { MetadataRoute } from "next";
import { APP_BLACK } from "@/lib/share-card-theme";

// Web-app manifest. iPhone only allows notifications for a web app that was
// added to the Home Screen and runs standalone (iOS 16.4+).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Xclr",
    short_name: "Xclr",
    description: "Personal health & wellness with an AI coach at its core.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: APP_BLACK,
    theme_color: APP_BLACK,
    icons: [
      { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}

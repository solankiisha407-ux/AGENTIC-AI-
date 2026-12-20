import type { MetadataRoute } from "next";

/**
 * The web app manifest. With it, a phone's browser offers "Add to Home screen" and the
 * site then opens full screen, like an installed app.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NEWUS AI",
    short_name: "NEWUS",
    description: "A team of AI agents, led by NEWUS.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#060914",
    theme_color: "#060914",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

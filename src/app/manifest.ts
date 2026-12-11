import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FamilySocial",
    short_name: "FamilySocial",
    description: "A private place for your family and small groups.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#fbf7f0", // paper
    theme_color: "#fbf7f0", // paper
    icons: [
      {
        src: "/brand/familysocial-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/familysocial-icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/brand/familysocial-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

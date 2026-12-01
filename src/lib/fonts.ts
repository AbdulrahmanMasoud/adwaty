import { Cairo, IBM_Plex_Sans_Arabic } from "next/font/google";

/** Shared by the site and the admin dashboard layouts. */
export const display = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["700", "800", "900"],
  variable: "--font-display-face",
  display: "swap",
});

export const body = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

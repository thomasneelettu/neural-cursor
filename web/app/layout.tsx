import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "How brain decoders age",
  description: "A 3D arm driven by recorded human motor cortex activity, and what happens to the decoder over 40 days.",
};
export const viewport = { width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

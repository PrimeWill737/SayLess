import type { Metadata, Viewport } from "next";
import "./styles/global.scss";

export const metadata: Metadata = {
  title: "SAYLESS — Good games. Great company.",
  description:
    "Bring your people together for a quick round of TABOO or THE MESSAGE.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f7f6f2",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

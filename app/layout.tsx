import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Brand Signal Agent",
  description:
    "Monitor public sources and queue high-signal brand alerts for human review.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="bg-zinc-50 text-zinc-950 antialiased">{children}</body>
    </html>
  );
}

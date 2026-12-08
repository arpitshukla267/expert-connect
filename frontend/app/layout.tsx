import type { Metadata } from "next";
import "./globals.css";
import "./platform.css";
import "./guidance.css";

export const metadata: Metadata = {
  title: "Expert Connect — The Right Guidance, Right When You Need It",
  description:
    "Connect one-to-one with experienced professionals across Finance, Business, Career & Jobs, Skills, Online Earning and Legal. Professional guidance for real-life decisions.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&amp;display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}

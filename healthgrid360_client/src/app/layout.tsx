import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/shared/Navbar";
import { MaintenanceModeGuard } from "@/components/shared/MaintenanceModeGuard";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "HealthGrid 360 | Specialist Care Booking",
  description: "Find verified medical specialists, book consultations, and get AI-assisted triage guidance.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Providers>
          <Suspense fallback={children}>
            <MaintenanceModeGuard>
              <Navbar />
              {children}
            </MaintenanceModeGuard>
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}

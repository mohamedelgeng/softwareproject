import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import { AuthProvider } from "@/components/auth/auth-provider";
import { SiteHeader } from "@/components/layout/site-header";
import { VerifyEmailBanner } from "@/components/auth/verify-email-banner";
import { SiteFooter } from "@/components/layout/site-footer";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
/** Display serif for headings: the luxury tone of the design (GEN-17). */
const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "TripPlanner", template: "%s · TripPlanner" },
  description: "Search and book flights and hotels, plan day-by-day itineraries, track budgets and share travel stories.",
};

/**
 * Shared shell for every page. It reads no request data, so it does not force pages
 * to be dynamic; the signed-in user is loaded in the browser by AuthProvider.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* Reads the URL in the browser only; the Suspense boundary keeps the layout static. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <AuthProvider>
          <SiteHeader />
          <VerifyEmailBanner />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">{children}</main>
          <SiteFooter />
        </AuthProvider>
      </body>
    </html>
  );
}

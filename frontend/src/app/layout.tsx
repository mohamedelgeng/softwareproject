import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth/auth-provider";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <AuthProvider>
          <SiteHeader />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
          <footer className="border-t border-line bg-surface">
            <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted sm:px-6">TripPlanner · Software Project I</div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}

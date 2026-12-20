import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppShell } from "@/components/app-shell";
import { AuthProvider } from "@/components/auth-provider";
import { RunProvider } from "@/components/run-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "NEWUS AI", template: "%s · NEWUS AI" },
  description: "A multi-agent AI workspace: give it a task and an orchestrator plans, delegates and combines the work.",
  appleWebApp: { capable: true, title: "NEWUS AI", statusBarStyle: "black-translucent" },
};

/** Colours the phone's browser bar to match the app, and lets the page use the full screen on notched phones. */
export const viewport: Viewport = {
  themeColor: "#060914",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <AuthProvider>
          <RunProvider>
            <AppShell>{children}</AppShell>
          </RunProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

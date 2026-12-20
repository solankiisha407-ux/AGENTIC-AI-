"use client";

import { usePathname } from "next/navigation";
import { AuthGate } from "./auth-provider";
import { MobileNav, Sidebar } from "./navigation";

/** The sidebar and page frame. The sign-in page stands alone, without them. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <AuthGate>
      {pathname === "/login" ? (
        <main className="min-h-dvh px-4 py-6 sm:py-10">{children}</main>
      ) : (
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <MobileNav />
            <main className="flex-1 px-3 py-4 sm:px-8 sm:py-8 lg:px-12 lg:py-12">
              <div className="mx-auto w-full max-w-6xl">{children}</div>
            </main>
          </div>
        </div>
      )}
    </AuthGate>
  );
}

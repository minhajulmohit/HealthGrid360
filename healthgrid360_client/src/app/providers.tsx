"use client";

import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { WishlistProvider } from "@/components/providers/WishlistProvider";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <WishlistProvider>
        <>
          {children}
          <Toaster position="top-right" />
        </>
      </WishlistProvider>
    </ThemeProvider>
  );
}

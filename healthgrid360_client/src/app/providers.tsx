"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { createElement } from "react";

export function Providers({ children }: { children: React.ReactNode }) {
  return createElement(
    ThemeProvider,
    { attribute: "data-theme", defaultTheme: "light", enableSystem: false },
    <>
      {children}
      <Toaster position="top-right" />
    </>,
  );
}

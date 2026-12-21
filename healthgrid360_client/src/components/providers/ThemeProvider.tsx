"use client";

import type { ReactNode } from "react";
import { createElement } from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({ children }: { children: ReactNode }) {
  return createElement(
    NextThemesProvider,
    {
      attribute: "class",
      defaultTheme: "dark",
      enableSystem: false,
      storageKey: "healthgrid360-theme",
    },
    children,
  );
}

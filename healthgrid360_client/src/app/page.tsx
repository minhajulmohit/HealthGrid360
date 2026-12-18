"use client";

import { Footer } from "@/components/shared/Footer";
import { HeroSection } from "@/components/features/home/HeroSection";
import { HowItWorks } from "@/components/features/home/HowItWorks";
import { TestimonialsAndStats } from "@/components/features/home/TestimonialsAndStats";
import { useEffect } from "react";
import { useTheme } from "next-themes";

export default function Home() {
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']"));

      if (
        event.key.toLowerCase() !== "d" ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isEditing
      ) {
        return;
      }

      setTheme(theme === "dark" ? "light" : "dark");
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setTheme, theme]);

  return (
    <>
      <main className="flex-1">
        <HeroSection />
        <HowItWorks />
        <TestimonialsAndStats />
      </main>
      <Footer />
    </>
  );
}

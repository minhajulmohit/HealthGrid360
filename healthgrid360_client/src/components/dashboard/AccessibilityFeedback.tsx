"use client";

import { MotionConfig } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { useAccessibilityPreferences } from "@/lib/accessibility-preferences";

export function AccessibilityFeedback({ children }: { children: ReactNode }) {
  const preferences = useAccessibilityPreferences();
  const preferencesRef = useRef(preferences);

  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  useEffect(() => {
    document.documentElement.dataset.highContrast = String(
      preferences.highContrast,
    );
    return () => {
      delete document.documentElement.dataset.highContrast;
    };
  }, [preferences.highContrast]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = String(
      preferences.reducedMotion,
    );
    return () => {
      delete document.documentElement.dataset.reducedMotion;
    };
  }, [preferences.reducedMotion]);

  useEffect(() => {
    if (!preferences.isSpeechEnabled) {
      window.speechSynthesis?.cancel();
    }
  }, [preferences.isSpeechEnabled]);

  useEffect(() => {
    let audioContext: AudioContext | null = null;
    let lastSpokenElement: HTMLElement | null = null;

    const speakElement = (target: EventTarget | null) => {
      if (!preferencesRef.current.isSpeechEnabled || !("speechSynthesis" in window)) {
        return;
      }
      if (!(target instanceof Element)) return;
      const element = target.closest<HTMLElement>("[data-speech-label]");
      if (!element || element === lastSpokenElement) return;
      const text = element.dataset.speechLabel?.trim();
      if (!text) return;

      lastSpokenElement = element;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    };

    const playClickSound = (event: MouseEvent) => {
      if (
        !preferencesRef.current.isSoundEnabled ||
        !(event.target instanceof Element)
      ) {
        return;
      }
      if (
        !event.target.closest(
          "button, a, [role='button'], [role='switch'], input[type='submit']",
        )
      ) {
        return;
      }
      if (!("AudioContext" in window)) return;

      audioContext ??= new AudioContext();
      if (audioContext.state === "suspended") {
        void audioContext.resume();
      }
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 740;
      gain.gain.setValueAtTime(0.035, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audioContext.currentTime + 0.045,
      );
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + 0.045);
    };

    const clearLastSpokenElement = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return;
      if (
        lastSpokenElement &&
        !lastSpokenElement.contains(event.relatedTarget as Node | null)
      ) {
        lastSpokenElement = null;
      }
    };

    const handleFocusIn = (event: FocusEvent) => speakElement(event.target);
    const handlePointerOver = (event: PointerEvent) => speakElement(event.target);
    document.addEventListener("click", playClickSound);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("pointerover", handlePointerOver);
    document.addEventListener("pointerout", clearLastSpokenElement);

    return () => {
      document.removeEventListener("click", playClickSound);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("pointerover", handlePointerOver);
      document.removeEventListener("pointerout", clearLastSpokenElement);
      window.speechSynthesis?.cancel();
      void audioContext?.close();
    };
  }, []);

  return (
    <MotionConfig
      reducedMotion={preferences.reducedMotion ? "always" : "user"}
      transition={preferences.reducedMotion ? { duration: 0 } : undefined}
    >
      {children}
    </MotionConfig>
  );
}

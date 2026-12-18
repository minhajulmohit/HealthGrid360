"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const LOOP_INTERVAL_MS = 2800;
const BEAT_OFFSET_MS = Math.round(LOOP_INTERVAL_MS * 0.59);

function playThump(context: AudioContext, startAt: number, volume: number) {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(115, startAt);
  oscillator.frequency.exponentialRampToValueAtTime(55, startAt + 0.16);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.19);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + 0.2);
}

function playHeartbeat(context: AudioContext, startAt = context.currentTime) {
  playThump(context, startAt, 0.18);
  playThump(context, startAt + 0.22, 0.12);
}

export function HeartbeatSound() {
  useEffect(() => {
    let context: AudioContext | null = null;
    let loopTimer: number | null = null;

    function startHeartbeat() {
      if (context) return;
      if (typeof window.AudioContext === "undefined") {
        toast.error("Heartbeat audio is not supported by this browser.");
        return;
      }

      try {
        context = new window.AudioContext();
      } catch (error) {
        console.error("Could not create heartbeat audio context", error);
        toast.error("Unable to start heartbeat audio.");
        return;
      }

      const audioContext = context;
      void audioContext
        .resume()
        .then(() => {
          if (
            context !== audioContext ||
            audioContext.state !== "running"
          ) {
            return;
          }

          const phase = performance.now() % LOOP_INTERVAL_MS;
          const delayToNextBeat =
            (BEAT_OFFSET_MS - phase + LOOP_INTERVAL_MS) % LOOP_INTERVAL_MS;
          let nextBeatAt =
            audioContext.currentTime + delayToNextBeat / 1000;

          function scheduleHeartbeat() {
            if (
              context !== audioContext ||
              audioContext.state !== "running"
            ) {
              return;
            }

            playHeartbeat(audioContext, nextBeatAt);
            nextBeatAt += LOOP_INTERVAL_MS / 1000;

            const scheduleAheadMs = 50;
            const untilNextSchedule = Math.max(
              0,
              (nextBeatAt - audioContext.currentTime) * 1000 -
                scheduleAheadMs,
            );
            loopTimer = window.setTimeout(
              scheduleHeartbeat,
              untilNextSchedule,
            );
          }

          scheduleHeartbeat();
        })
        .catch((error: unknown) => {
          console.error("Could not start heartbeat audio", error);
          if (context === audioContext) {
            context = null;
          }
          void audioContext.close();
          toast.error("Unable to start heartbeat audio.");
        });
    }

    document.addEventListener("pointerdown", startHeartbeat, {
      once: true,
      capture: true,
    });
    document.addEventListener("keydown", startHeartbeat, {
      once: true,
      capture: true,
    });

    return () => {
      document.removeEventListener("pointerdown", startHeartbeat, true);
      document.removeEventListener("keydown", startHeartbeat, true);
      if (loopTimer !== null) window.clearTimeout(loopTimer);
      if (context && context.state !== "closed") {
        void context.close();
      }
    };
  }, []);

  return null;
}

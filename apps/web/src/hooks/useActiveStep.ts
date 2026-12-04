"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const ACTIVATION_LINE = 0.62;

function readActiveIndex(): number | null {
  const nodes = document.querySelectorAll<HTMLElement>("[data-step]");
  if (nodes.length === 0) {
    return null;
  }
  const line = window.innerHeight * ACTIVATION_LINE;
  let active = 0;
  nodes.forEach((node) => {
    if (node.getBoundingClientRect().top <= line) {
      active = Number(node.dataset.step);
    }
  });
  return active;
}

const SETTLE_MS = 140;
const MAX_CORRECTIONS = 3;
const USER_INPUT = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/** Where the window has to be for the step to sit in the middle of the viewport. */
function centredScrollY(node: HTMLElement): number {
  const rect = node.getBoundingClientRect();
  const wanted = window.scrollY + rect.top - (window.innerHeight - rect.height) / 2;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return Math.max(0, Math.min(max, wanted));
}

/**
 * Scrolls a step to the middle and keeps it there until the page comes to rest. The tone
 * changes on the way and re-wraps headings above the target (the page is about 500px taller
 * in the socialist tone), so one smooth scroll can stop a step short or long. Any input from
 * the reader ends the watch. Returns a function that ends it too.
 */
function centreStep(node: HTMLElement, behavior: ScrollBehavior): () => void {
  let timer = 0;
  let corrections = 0;

  function stop() {
    window.clearTimeout(timer);
    window.removeEventListener("scroll", wait);
    USER_INPUT.forEach((type) => window.removeEventListener(type, stop));
  }

  function check() {
    const atRest = Math.abs(window.scrollY - centredScrollY(node)) <= 2;
    if (atRest || corrections >= MAX_CORRECTIONS) {
      stop();
      return;
    }
    corrections += 1;
    node.scrollIntoView({ behavior, block: "center" });
    wait();
  }

  function wait() {
    window.clearTimeout(timer);
    timer = window.setTimeout(check, SETTLE_MS);
  }

  window.addEventListener("scroll", wait, { passive: true });
  USER_INPUT.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  node.scrollIntoView({ behavior, block: "center" });
  wait();
  return stop;
}

export function useActiveStep(count: number, reducedMotion: boolean) {
  const [active, setActive] = useState(0);
  const frame = useRef(0);
  const stopCentring = useRef<(() => void) | null>(null);

  useEffect(() => () => stopCentring.current?.(), []);

  useEffect(() => {
    function onScroll() {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => {
        const next = readActiveIndex();
        if (next !== null) {
          setActive(next);
        }
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const scrollTo = useCallback(
    (index: number) => {
      if (index < 0 || index >= count) {
        return;
      }
      setActive(index);
      stopCentring.current?.();
      const node = document.querySelector<HTMLElement>(`[data-step="${index}"]`);
      if (!node) {
        return;
      }
      stopCentring.current = centreStep(node, reducedMotion ? "auto" : "smooth");
    },
    [count, reducedMotion],
  );

  return { active, scrollTo };
}

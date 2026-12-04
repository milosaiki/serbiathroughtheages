"use client";

import { MotionConfig } from "motion/react";

/** Honour the OS "reduce motion" setting for every Motion animation: transforms and layout jumps settle instantly, opacity and colour still ease. */
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

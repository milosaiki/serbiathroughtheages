"use client";

import { animate } from "motion";
import { useEffect, useRef, useState } from "react";
import type { Era } from "@/types/history";
import { alignTo, centroid, collapsed, lerpShape, project, resample, ringToPoints, shapeToPoints, type Point } from "@/services/geo/projection";

const FALLBACK_CENTER = project(20.9, 44.0);

function targetFor(era: Era, current: Point[] | null): Point[] {
  if (era.border) {
    return resample(era.border);
  }
  return collapsed(current ? centroid(current) : FALLBACK_CENTER);
}

/** Exact border at rest; a resampled shape morphs between eras while animating. */
export function useTerritory(era: Era, reducedMotion: boolean) {
  const shape = useRef<Point[] | null>(null);
  const [points, setPoints] = useState(() => ringToPoints(era.border));

  useEffect(() => {
    const from = shape.current;
    const to = targetFor(era, from);
    const settled = era.border ? ringToPoints(era.border) : shapeToPoints(to);
    if (!from || reducedMotion) {
      shape.current = to;
      setPoints(settled);
      return;
    }
    const aligned = alignTo(from, to);
    const buffer = from.map((p) => [p[0], p[1]] as Point);
    const controls = animate(0, 1, {
      duration: 0.8,
      ease: [0.2, 0.7, 0.2, 1],
      onUpdate: (t) => {
        lerpShape(from, aligned, t, buffer);
        shape.current = buffer;
        setPoints(shapeToPoints(buffer));
      },
      onComplete: () => {
        shape.current = aligned;
        setPoints(settled);
      },
    });
    return () => controls.stop();
  }, [era, reducedMotion]);

  return { points, visible: Boolean(era.border) };
}

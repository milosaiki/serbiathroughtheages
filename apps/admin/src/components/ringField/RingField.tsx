"use client";

import { useState } from "react";
import type { LonLat } from "@srb/contracts";
import { describeRing, formatRing } from "@/services/forms/ring";
import RingFieldView from "@/ui/ringField/RingField";

type RingFieldProps = {
  name: string;
  label: string;
  clearLabel: string;
  initial: LonLat[] | null;
  hint?: string;
  error?: string;
};

/** JSON textarea for a coordinate ring with a live point count and an explicit "clear" switch. */
export default function RingField({ name, label, clearLabel, initial, hint, error }: RingFieldProps) {
  const [text, setText] = useState(() => formatRing(initial));
  const [cleared, setCleared] = useState(false);

  return (
    <RingFieldView
      name={name}
      label={label}
      clearLabel={clearLabel}
      hint={hint}
      error={error}
      text={text}
      cleared={cleared}
      status={describeRing(text)}
      onTextChange={setText}
      onClearedChange={setCleared}
    />
  );
}

import { useState } from "react";

/** Runs `reset` each time a sheet goes from closed to open, before it paints. */
export function useOnOpen(open: boolean, reset: () => void) {
  const [wasOpen, setWasOpen] = useState(false);
  if (open === wasOpen) return;
  setWasOpen(open);
  if (open) reset();
}

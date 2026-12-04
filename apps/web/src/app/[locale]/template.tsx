"use client";

import { useEffect } from "react";
import { motion } from "motion/react";

// Set after the first page has hydrated. The server render and the first client render both see `false`,
// so the initial HTML is fully visible (no opacity:0 waiting on JS); only later client navigations fade in.
let hasHydrated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  const fade = hasHydrated;

  useEffect(() => {
    hasHydrated = true;
  }, []);

  return (
    <motion.div initial={fade ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.div>
  );
}

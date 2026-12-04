import { create } from "zustand";

type DrawerState = {
  stack: string[];
  openPerson: (id: string) => void;
  back: () => void;
  close: () => void;
};

export const useDrawerStore = create<DrawerState>((set) => ({
  stack: [],
  openPerson: (id) => set((s) => ({ stack: s.stack[s.stack.length - 1] === id ? s.stack : [...s.stack, id] })),
  back: () => set((s) => ({ stack: s.stack.slice(0, -1) })),
  close: () => set({ stack: [] }),
}));

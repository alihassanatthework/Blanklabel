"use client";

import { create } from "zustand";

export type StaffRole = "admin" | "manager" | "fulfilment" | "content";
export interface NavUser {
  name: string;
  email: string;
  role: "customer" | StaffRole;
}

interface AuthState {
  user: NavUser | null;
  /** false until the first /api/auth/me answer arrives (avoids flashing "Sign in" for signed-in users). */
  ready: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

export const isStaff = (u: NavUser | null) => !!u && u.role !== "customer";

export const useAuth = create<AuthState>()((set) => ({
  user: null,
  ready: false,
  refresh: async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as { user: NavUser | null };
      set({ user: data.user ? { name: data.user.name, email: data.user.email, role: data.user.role } : null, ready: true });
    } catch {
      set({ ready: true });
    }
  },
  signOut: async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    set({ user: null, ready: true });
  },
}));

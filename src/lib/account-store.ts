/**
 * État client du compte connecté. Le header et la page /compte le lisent ;
 * la vérité reste côté serveur (cookie de session HttpOnly).
 */
import { create } from "zustand";
import { getCurrentAccount } from "@/lib/accounts";

export type AccountUser = { id: string; email: string; name: string };

type AccountState = {
  user: AccountUser | null;
  loaded: boolean;
  refresh: () => Promise<void>;
  setUser: (user: AccountUser | null) => void;
};

export const useAccountStore = create<AccountState>((set, get) => ({
  user: null,
  loaded: false,
  setUser: (user) => set({ user, loaded: true }),
  refresh: async () => {
    if (get().loaded) return;
    try {
      const { user } = await getCurrentAccount();
      set({ user, loaded: true });
    } catch {
      set({ user: null, loaded: true });
    }
  },
}));

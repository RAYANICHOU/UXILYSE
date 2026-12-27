/**
 * État client du compte connecté. Le header et la page /compte le lisent ;
 * la vérité reste côté serveur (cookie de session HttpOnly).
 */
import { create } from "zustand";
import { getCurrentAccount, logoutAccount } from "@/lib/accounts";

export type AccountUser = { id: string; email: string; name: string; profession?: string };

type AccountState = {
  user: AccountUser | null;
  loaded: boolean;
  refresh: () => Promise<void>;
  setUser: (user: AccountUser | null) => void;
  /** Déconnexion immédiate côté interface ; le serveur suit, et on restaure si l'appel échoue. */
  signOut: () => Promise<boolean>;
};

export const useAccountStore = create<AccountState>((set, get) => ({
  user: null,
  loaded: false,
  setUser: (user) => set({ user, loaded: true }),
  signOut: async () => {
    const previous = get().user;
    set({ user: null, loaded: true });
    try {
      await logoutAccount();
      return true;
    } catch {
      set({ user: previous, loaded: true });
      return false;
    }
  },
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

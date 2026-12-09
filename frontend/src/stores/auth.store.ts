import { create } from 'zustand';
import { persist } from 'zustand/middleware';

if (typeof window !== 'undefined' && localStorage.getItem('NEXORA-token')?.startsWith('jwt-dev-token-')) {
  localStorage.removeItem('NEXORA-token');
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'owner' | 'admin' | 'developer' | 'viewer';
  organizationId?: string;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  notice: string | null;

  login: (email: string, password: string) => Promise<boolean>;
  register: (name: string, email: string, password: string) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
      error: null,
      notice: null,

      login: async (email: string, password: string) => {
        set({ isLoading: true, error: null, notice: null });
        try {
          const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3001/v1';
          const res = await fetch(`${apiBase.replace(/\/v1\/?$/, '')}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });

          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: 'Error de autenticación' }));
            set({ isLoading: false, error: err.message || 'Credenciales inválidas' });
            return false;
          }

          const data = await res.json();
          if (data.user?.role === 'viewer') {
            if (typeof window !== 'undefined') localStorage.removeItem('NEXORA-token');
            set({
              user: null,
              token: null,
              isAuthenticated: false,
              isLoading: false,
              error: null,
              notice: 'Tu cuenta está pendiente de aprobación por un administrador. Podrás acceder cuando te asignen un rol.',
            });
            return false;
          }
          if (typeof window !== 'undefined') {
            localStorage.setItem('NEXORA-token', data.token);
          }

          set({
            user: data.user,
            token: data.token,
            isAuthenticated: true,
            isLoading: false,
            error: null,
            notice: null,
          });
          return true;
        } catch (err: any) {
          set({ isLoading: false, error: err.message || 'Error al conectar con el servidor de autenticación' });
          return false;
        }
      },

      register: async (name: string, email: string, password: string) => {
        set({ isLoading: true, error: null, notice: null });
        try {
          const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3001/v1';
          const res = await fetch(`${apiBase.replace(/\/v1\/?$/, '')}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
          });

          if (!res.ok) {
            const err = await res.json().catch(() => ({ message: 'No se pudo crear la cuenta' }));
            set({ isLoading: false, error: err.message || 'No se pudo crear la cuenta' });
            return false;
          }

          const data = await res.json();
          if (typeof window !== 'undefined') localStorage.removeItem('NEXORA-token');
          set({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
            error: null,
            notice: 'Tu cuenta fue creada y está pendiente de aprobación por un administrador. Podrás acceder cuando te asignen un rol.',
          });
          return true;
        } catch (err: any) {
          set({ isLoading: false, error: err.message || 'Error al conectar con el servidor de autenticación' });
          return false;
        }
      },

      logout: () => {
        if (typeof window !== 'undefined') {
          localStorage.removeItem('NEXORA-token');
        }
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          error: null,
          notice: null,
        });
      },

      clearError: () => set({ error: null, notice: null }),
    }),
    {
      name: 'NEXORA-auth-storage',
      version: 2,
      migrate: (_persisted, _version) => ({
        user: null, token: null, isAuthenticated: false, isLoading: false, error: null,
      }),
      partialize: (state) => ({ user: state.user, token: state.token, isAuthenticated: state.isAuthenticated }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<AuthState>;
        if (!saved.token || saved.token.startsWith('jwt-dev-token-')) return current;
        return { ...current, ...saved };
      },
    }
  )
);

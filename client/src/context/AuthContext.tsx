import { createContext, useCallback, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import api from '../services/api';

export interface User {
  id: string;
  email: string;
  name: string;
  username: string;
  avatarUrl?: string;
  bannerUrl?: string;
  bio?: string;
  location?: string;
  socialLinks?: any;
  interestTags?: string[];
  // 💥 CORRIGIDO: Renomeado para consistência com o backend/Onboarding.tsx
  onboardingCompleted: boolean; 
}

interface AuthContextData {
  user: User | null;
  isAuthenticated: boolean;
  signIn: (data: any) => Promise<User | void>; 
  signUp: (data: any) => Promise<void>;
  signOut: () => Promise<void>;
  signOutAll: () => Promise<void>;
  updateUser: (data: Partial<User>) => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextData | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Limpa eventuais chaves legadas no localStorage (sessão trafega via cookie HttpOnly)
    localStorage.removeItem('@DevFlow:token');
    localStorage.removeItem('@DevFlow:user');

    let cancelled = false;
    async function loadSession() {
      try {
        const { data } = await api.get<User>('/auth/me');
        if (!cancelled) {
          setUser(data);
        }
      } catch {
        if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleLoggedOut = () => {
      setUser(null);
    };
    window.addEventListener('userLoggedOut', handleLoggedOut);
    return () => {
      window.removeEventListener('userLoggedOut', handleLoggedOut);
    };
  }, []);

  const signIn = useCallback(async (credentials: any): Promise<User | void> => {
    try {
      const response = await api.post('/auth/signin', {
        login: credentials.login,
        password: credentials.password,
        rememberMe: credentials.rememberMe || false,
      }, {
        withCredentials: true, 
      });

      const { user } = response.data;
      
      if (!user) {
        console.error('❌ [Auth] Dados de login incompletos.');
        return;
      }

      setUser(user);
      window.dispatchEvent(new Event('userLoggedIn'));
      
      return user; 
    } catch (error) {
      console.error('❌ [Auth] Erro durante o login:', error);
      throw error; 
    }
  }, []);

  const signUp = useCallback(async (credentials: any) => {
    await api.post('/auth/signup', credentials);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // prossegue com limpeza local mesmo se a sessão já expirou no servidor
    } finally {
      setUser(null);
      window.dispatchEvent(new Event('userLoggedOut'));
      window.location.href = '/login';
    }
  }, []);

  const signOutAll = useCallback(async () => {
    await api.post('/auth/logout-all');
    setUser(null);
    window.dispatchEvent(new Event('userLoggedOut'));
    window.location.href = '/login';
  }, []);

  const updateUser = useCallback((data: Partial<User>) => {
    setUser((prev) => (prev ? { ...prev, ...data } : prev));
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      signIn,
      signUp,
      signOut,
      signOutAll,
      updateUser,
      loading,
    }),
    [user, signIn, signUp, signOut, signOutAll, updateUser, loading],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
}
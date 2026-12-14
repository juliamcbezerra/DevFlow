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
  updateUser: (data: Partial<User>) => void;
  loading: boolean;
}

const AuthContext = createContext<AuthContextData | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedUser = localStorage.getItem('@DevFlow:user');
    const storedToken = localStorage.getItem('@DevFlow:token');

    if (storedUser && storedToken) {
      try {
        const parsedUser: User = JSON.parse(storedUser);
        api.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
        setUser(parsedUser);
      } catch {
        localStorage.removeItem('@DevFlow:user');
        localStorage.removeItem('@DevFlow:token');
      }
    }
    setLoading(false);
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

      const { user, access_token } = response.data;
      
      if (!access_token || !user) {
        console.error('❌ [Auth] Dados de login incompletos.');
        return;
      }

      // Salva o Token
      localStorage.setItem('@DevFlow:token', access_token);
      api.defaults.headers.common['Authorization'] = `Bearer ${access_token}`;

      // Salva o Usuário
      setUser(user);
      localStorage.setItem('@DevFlow:user', JSON.stringify(user));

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
      localStorage.removeItem('@DevFlow:user');
      localStorage.removeItem('@DevFlow:token');
      delete api.defaults.headers.common['Authorization'];
      window.dispatchEvent(new Event('userLoggedOut'));
      window.location.href = '/login';
    }
  }, []);

  const updateUser = useCallback((data: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updatedUser = { ...prev, ...data };
      localStorage.setItem('@DevFlow:user', JSON.stringify(updatedUser));
      return updatedUser;
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      signIn,
      signUp,
      signOut,
      updateUser,
      loading,
    }),
    [user, signIn, signUp, signOut, updateUser, loading],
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
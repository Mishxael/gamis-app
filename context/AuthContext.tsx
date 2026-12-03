import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { useRouter, useSegments } from 'expo-router';

type Role = 'client' | 'admin';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: any | null;
  role: Role;
  isLoading: boolean;
  setRole: (role: Role) => void;
  toggleRole: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [role, setRole] = useState<Role>('client');
  const [isLoading, setIsLoading] = useState(true);
  
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    // Escuchar cambios de sesión
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session) {
        fetchProfile(session.user.id);
      } else {
        setProfile(null);
        setRole('client');
      }
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (data) {
        setProfile(data);
        setRole(data.role as Role);
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  };

  const toggleRole = () => {
    // Solo permitir alternar si el perfil original es admin (para pruebas)
    if (profile?.role === 'admin') {
      setRole((prev) => (prev === 'client' ? 'admin' : 'client'));
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
  };

  // Lógica de redirección basada en auth
  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(tabs)';
    
    if (!session && inAuthGroup) {
      // Redirigir a login si no hay sesión y está en una ruta protegida
      router.replace('/login');
    } else if (session && !inAuthGroup) {
      // Redirigir a tabs si hay sesión y está fuera (ej: en login)
      router.replace('/(tabs)');
    }
  }, [session, segments, isLoading]);

  return (
    <AuthContext.Provider value={{ 
      session, 
      user, 
      profile, 
      role, 
      isLoading, 
      setRole, 
      toggleRole, 
      signOut 
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
}

// Mantener useRole para compatibilidad con componentes existentes
export function useRole() {
  const { role, setRole, toggleRole } = useAuth();
  return { role, setRole, toggleRole };
}

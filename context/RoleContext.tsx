import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { useRouter, useSegments } from 'expo-router';

type Role = 'client' | 'admin';

interface RoleContextType {
  session: Session | null;
  user: User | null;
  profile: any | null;
  role: Role;
  isLoading: boolean;
  setRole: (role: Role) => void;
  toggleRole: () => void;
  signOut: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<any | null>(null);
  const [role, setRole] = useState<Role>('client');
  const [isLoading, setIsLoading] = useState(true);
  
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session) {
        fetchProfile(session.user.id);
      } else {
        setIsLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session) {
        fetchProfile(session.user.id);
      } else {
        setProfile(null);
        setRole('client');
        setIsLoading(false);
      }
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
        setRole((data.role as Role) || 'client');
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleRole = () => {
    if (profile?.role === 'admin') {
      setRole((prev) => (prev === 'client' ? 'admin' : 'client'));
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setRole('client');
    router.replace('/login');
  };

  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = segments[0] === '(tabs)';
    
    if (!session && inAuthGroup) {
      router.replace('/login');
    } else if (session && !inAuthGroup && segments[0] !== 'modal') {
      router.replace('/(tabs)');
    }
  }, [session, segments, isLoading]);

  return (
    <RoleContext.Provider value={{ 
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
    </RoleContext.Provider>
  );
}

export function useRole() {
  const context = useContext(RoleContext);
  if (!context) {
    throw new Error('useRole debe ser usado dentro de un RoleProvider');
  }
  return context;
}

export const useAuth = useRole;
export const AuthProvider = RoleProvider;

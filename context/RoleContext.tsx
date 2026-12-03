import type { Session } from "@supabase/supabase-js";
import { useRouter, useSegments } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "../lib/supabase";

export type UserRole = "client" | "admin";

interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
}

interface RoleContextType {
  role: UserRole;
  isAdmin: boolean;
  loading: boolean;
  session: Session | null;
  profile: UserProfile | null;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType>({
  role: "client",
  isAdmin: false,
  loading: true,
  session: null,
  profile: null,
  signOut: async () => {},
  refreshRole: async () => {},
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>("client");
  const [loading, setLoading] = useState<boolean>(true);

  const router = useRouter();
  const segments = useSegments();

  const loadProfileForUser = useCallback(
    async (currentSession: Session | null) => {
      if (!currentSession?.user) {
        setProfile(null);
        setRole("client");
        setLoading(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, email, full_name, avatar_url, role")
          .eq("id", currentSession.user.id)
          .single();

        if (!error && data) {
          const resolvedRole: UserRole =
            String(data.role || "").toLowerCase() === "admin"
              ? "admin"
              : "client";
          setProfile({
            id: data.id,
            email: data.email || currentSession.user.email || "",
            full_name: data.full_name || null,
            avatar_url: data.avatar_url || null,
            role: resolvedRole,
          });
          setRole(resolvedRole);
        } else {
          setProfile(null);
          setRole("client");
        }
      } catch {
        setProfile(null);
        setRole("client");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      loadProfileForUser(initialSession);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setLoading(true);
      loadProfileForUser(newSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  useEffect(() => {
    if (loading) return;

    const inLoginScreen = segments[0] === "login";

    if (!session && !inLoginScreen) {
      router.replace("/login");
    } else if (session && inLoginScreen) {
      router.replace("/(tabs)");
    }
  }, [session, loading, segments, router]);

  const signOut = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setRole("client");
    setLoading(false);
    router.replace("/login");
  };

  const refreshRole = async () => {
    await loadProfileForUser(session);
  };

  return (
    <RoleContext.Provider
      value={{
        role,
        isAdmin: role === "admin",
        loading,
        session,
        profile,
        signOut,
        refreshRole,
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export const useRole = () => useContext(RoleContext);

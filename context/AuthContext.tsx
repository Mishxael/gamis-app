import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { Platform } from "react-native";
import { supabase } from "../lib/supabase";
import { RoleProvider, useRole as useBaseRole } from "./RoleContext";

WebBrowser.maybeCompleteAuthSession();

export function AuthProvider({ children }: { children: ReactNode }) {
  return <RoleProvider>{children}</RoleProvider>;
}

export function useAuth() {
  const base = useBaseRole();

  const signInWithGoogle = async () => {
    const redirectUrl = Linking.createURL("/(tabs)");
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: redirectUrl,
        skipBrowserRedirect: Platform.OS !== "web",
      },
    });

    if (error) throw error;

    if (Platform.OS !== "web" && data?.url) {
      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        redirectUrl,
      );
      if (result.type === "success" && result.url) {
        const urlObj = new URL(result.url);
        const hashParams = new URLSearchParams(urlObj.hash.replace(/^#/, ""));
        const accessToken =
          hashParams.get("access_token") ||
          urlObj.searchParams.get("access_token");
        const refreshToken =
          hashParams.get("refresh_token") ||
          urlObj.searchParams.get("refresh_token");

        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        }
      }
    }
  };

  return {
    ...base,
    user: base.session?.user ?? null,
    signInWithGoogle,
  };
}

export function useRole() {
  return useAuth();
}

import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Bot,
  LogIn,
  ShieldCheck,
  ShoppingBag,
  Wrench,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";

WebBrowser.maybeCompleteAuthSession();

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

function extractAuthParams(callbackUrl: string): Record<string, string> {
  const params: Record<string, string> = {};
  const queryPart = callbackUrl.split("?")[1]?.split("#")[0] ?? "";
  const hashPart = callbackUrl.split("#")[1] ?? "";

  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    for (const pair of segment.split("&")) {
      const [rawKey, rawVal] = pair.split("=");
      if (rawKey && rawVal !== undefined) {
        params[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
      }
    }
  }
  return params;
}

export default function LoginScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const redirectTo = useMemo(() => {
    if (Platform.OS === "web") {
      return typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost:8081";
    }
    return Linking.createURL("auth/callback");
  }, []);

  const handleGoogleLogin = async () => {
    if (loading) return;
    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: Platform.OS !== "web",
        },
      });

      if (error) {
        throw error;
      }

      if (Platform.OS !== "web" && data?.url) {
        const result = await WebBrowser.openAuthSessionAsync(
          data.url,
          redirectTo,
        );

        if (result.type === "success" && result.url) {
          const authParams = extractAuthParams(result.url);

          if (authParams.code) {
            const { error: exchangeError } =
              await supabase.auth.exchangeCodeForSession(authParams.code);
            if (exchangeError) throw exchangeError;
            router.replace("/(tabs)");
            return;
          }

          if (authParams.access_token && authParams.refresh_token) {
            const { error: sessionError } = await supabase.auth.setSession({
              access_token: authParams.access_token,
              refresh_token: authParams.refresh_token,
            });
            if (sessionError) throw sessionError;
            router.replace("/(tabs)");
          }
        }
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo completar el inicio de sesión con Google.";
      notify("Error de acceso", message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <View style={styles.brandHeader}>
          <View style={styles.logoCircle}>
            <ShieldCheck size={38} color="#2563EB" />
          </View>
          <Text style={styles.title}>Gamis</Text>
          <Text style={styles.subtitle}>
            Centro de Reparación Técnica y Tienda Tech
          </Text>
        </View>

        <View style={styles.featuresCard}>
          <View style={styles.featureRow}>
            <Wrench size={18} color="#2563EB" />
            <Text style={styles.featureText}>
              Seguimiento de reparaciones en tiempo real
            </Text>
          </View>
          <View style={styles.featureRow}>
            <ShoppingBag size={18} color="#2563EB" />
            <Text style={styles.featureText}>
              Catálogo de hardware y pago transparente
            </Text>
          </View>
          <View style={styles.featureRow}>
            <Bot size={18} color="#2563EB" />
            <Text style={styles.featureText}>
              Diagnóstico técnico asistido con IA Gamis
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.googleBtn, loading && styles.googleBtnDisabled]}
          onPress={handleGoogleLogin}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <LogIn size={20} color="#FFFFFF" />
              <Text style={styles.googleBtnText}>Continuar con Google</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.redirectHint} selectable>
          Redirect URI: {redirectTo}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 20,
  },
  brandHeader: {
    alignItems: "center",
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    fontSize: 30,
    fontWeight: "800",
    color: "#111827",
  },
  subtitle: {
    fontSize: 14,
    color: "#4B5563",
    textAlign: "center",
    marginTop: 6,
  },
  featuresCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 14,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "500",
    color: "#111827",
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
    borderRadius: 14,
    paddingVertical: 15,
    gap: 10,
  },
  googleBtnDisabled: {
    opacity: 0.6,
  },
  googleBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  redirectHint: {
    fontSize: 11,
    color: "#6B7280",
    textAlign: "center",
  },
});

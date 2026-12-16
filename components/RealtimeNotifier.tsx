import { useRouter } from "expo-router";
import { Bell, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRole } from "../context/RoleContext";
import { supabase } from "../lib/supabase";

interface BannerNotification {
  id: string;
  title: string;
  body: string;
  route: "/(tabs)/chat" | "/(tabs)/store" | "/(tabs)/maintenance";
}

export function RealtimeNotifier() {
  const router = useRouter();
  const { role } = useRole();

  const [banner, setBanner] = useState<BannerNotification | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");

  const lastChatIdRef = useRef<string | null>(null);
  const lastOrderIdRef = useRef<string | null>(null);

  const isAdmin =
    String(role || "").toLowerCase() === "admin" ||
    userEmail.toLowerCase() === "masterod090@gmail.com";

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUserId(session?.user?.id ?? null);
      setUserEmail(session?.user?.email ?? "");
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
      setUserEmail(session?.user?.email ?? "");
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 6000);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (!userId) return;

    // Inicializar punteros actuales para no alertar mensajes viejos al abrir
    supabase
      .from("chat_messages")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) lastChatIdRef.current = String(data.id);
      });

    supabase
      .from("store_orders")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.id) lastOrderIdRef.current = String(data.id);
      });

    const handleNewChatRow = (row: Record<string, unknown>) => {
      const msgId = String(row.id ?? "");
      if (!msgId || msgId === lastChatIdRef.current) return;
      lastChatIdRef.current = msgId;

      const sender = String(row.sender ?? "").toLowerCase();
      const chName = String(row.channel ?? "Soporte");
      const content = String(row.content ?? "");
      const rowUserId = String(row.user_id ?? "");

      if (isAdmin && sender === "client") {
        setBanner({
          id: `msg-${msgId}`,
          title: `Nuevo mensaje en ${chName}`,
          body: content,
          route: "/(tabs)/chat",
        });
      } else if (!isAdmin && sender === "admin" && rowUserId === userId) {
        setBanner({
          id: `msg-${msgId}`,
          title: `Admin Gamis respondió en ${chName}`,
          body: content,
          route: "/(tabs)/chat",
        });
      }
    };

    const handleNewOrderRow = (row: Record<string, unknown>) => {
      const ordId = String(row.id ?? "");
      if (!ordId || ordId === lastOrderIdRef.current) return;
      lastOrderIdRef.current = ordId;

      if (!isAdmin) return;
      const code = String(row.order_code ?? "");
      const client = String(row.client_name ?? "Cliente");
      const total = Number(row.total ?? 0).toFixed(2);
      setBanner({
        id: `ord-${ordId}`,
        title: `Nuevo pedido / comprobante (${code})`,
        body: `${client} · $${total} USD`,
        route: "/(tabs)/store",
      });
    };

    const channel = supabase
      .channel(`global-alerts-${isAdmin ? "admin" : userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages" },
        (payload) => handleNewChatRow(payload.new as Record<string, unknown>),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "store_orders" },
        (payload) => handleNewOrderRow(payload.new as Record<string, unknown>),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "repairs" },
        (payload) => {
          if (!isAdmin) return;
          const row = payload.new as Record<string, unknown>;
          const status = String(row.status ?? "").toLowerCase();
          if (status.includes("solicitud")) {
            setBanner({
              id: `rep-${Date.now()}`,
              title: "Nueva solicitud de revisión",
              body: `Equipo: ${String(row.device_name ?? "PC/Laptop")}`,
              route: "/(tabs)/maintenance",
            });
          }
        },
      )
      .subscribe();

    // Respaldo cada 6 segundos por si iOS suspende WebSockets en segundo plano
    const pollInterval = setInterval(async () => {
      const { data: latestMsg } = await supabase
        .from("chat_messages")
        .select("id, sender, channel, content, user_id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestMsg) {
        handleNewChatRow(latestMsg as Record<string, unknown>);
      }

      if (isAdmin) {
        const { data: latestOrd } = await supabase
          .from("store_orders")
          .select("id, order_code, client_name, total")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (latestOrd) {
          handleNewOrderRow(latestOrd as Record<string, unknown>);
        }
      }
    }, 6000);

    return () => {
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  }, [isAdmin, userId]);

  if (!banner) return null;

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.toast}
        activeOpacity={0.9}
        onPress={() => {
          const target = banner.route;
          setBanner(null);
          router.push(target);
        }}
      >
        <View style={styles.iconBox}>
          <Bell size={18} color="#2563EB" />
        </View>
        <View style={styles.textCol}>
          <Text style={styles.title} numberOfLines={1}>
            {banner.title}
          </Text>
          <Text style={styles.body} numberOfLines={1}>
            {banner.body}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setBanner(null)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <X size={16} color="#6B7280" />
        </TouchableOpacity>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    top: 54,
    left: 14,
    right: 14,
    zIndex: 999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 10,
    elevation: 6,
    gap: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  body: {
    fontSize: 12,
    color: "#4B5563",
  },
});

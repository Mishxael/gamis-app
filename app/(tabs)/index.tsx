import { useFocusEffect, useRouter } from "expo-router";
import { ArrowRight, Bot, Cpu, Sparkles, Wrench } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRole } from "../../context/RoleContext";
import { supabase } from "../../lib/supabase";

interface AdminMetrics {
  inWorkshop: number;
  pendingApproval: number;
  readyForPickup: number;
  lowStock: number;
  recentMessages: number;
}

interface ClientRepairSummary {
  id: string;
  device_name: string;
  issue_description: string;
  status: string;
  progress: number;
}

interface FeaturedProduct {
  id: string;
  name: string;
  description: string;
  price: number;
  stock: number;
}

export default function HomeScreen() {
  const router = useRouter();
  const { role } = useRole();
  const isAdmin = String(role || "").toLowerCase() === "admin";

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userName, setUserName] = useState("Cliente");

  const [metrics, setMetrics] = useState<AdminMetrics>({
    inWorkshop: 0,
    pendingApproval: 0,
    readyForPickup: 0,
    lowStock: 0,
    recentMessages: 0,
  });

  const [clientRepairs, setClientRepairs] = useState<ClientRepairSummary[]>([]);
  const [featuredProduct, setFeaturedProduct] =
    useState<FeaturedProduct | null>(null);

  const loadDashboardData = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id ?? null;

      if (uid) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", uid)
          .maybeSingle();

        const rawName =
          profile?.full_name ||
          session?.user?.user_metadata?.full_name ||
          session?.user?.email?.split("@")[0] ||
          "Cliente";
        setUserName(String(rawName).split(" ")[0]);
      }

      const { data: prodData } = await supabase
        .from("products")
        .select("id, name, description, price, stock")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (prodData) {
        setFeaturedProduct({
          id: String(prodData.id),
          name: String(prodData.name ?? "Componente Tech"),
          description: String(
            prodData.description ?? "Disponible en tienda Gamis con garantía.",
          ),
          price: Number(prodData.price ?? 0),
          stock: Number(prodData.stock ?? 0),
        });
      } else {
        setFeaturedProduct(null);
      }

      if (isAdmin) {
        const [repairsRes, issuesRes, productsRes, chatsRes] =
          await Promise.all([
            supabase.from("repairs").select("*"),
            supabase.from("repair_issues").select("*"),
            supabase.from("products").select("id, stock").eq("is_active", true),
            supabase
              .from("chat_messages")
              .select("id", { count: "exact", head: true })
              .eq("sender", "client"),
          ]);

        const repairsList = repairsRes.data ?? [];
        let inWorkshop = 0;
        let readyForPickup = 0;

        for (const r of repairsList) {
          const prog = Number(
            r.progress ?? r.progress_percent ?? r.percentage ?? 0,
          );
          const st = String(r.status ?? "").toLowerCase();
          const isDelivered =
            st.includes("entregado") ||
            st.includes("pagado") ||
            r.delivered === true;

          if (isDelivered) continue;

          if (prog >= 100 || st.includes("listo")) {
            readyForPickup += 1;
          } else {
            inWorkshop += 1;
          }
        }

        const issuesList = issuesRes.data ?? [];
        const pendingApproval = issuesList.filter((iss) => {
          const st = String(iss.status ?? "").toLowerCase();
          return (
            iss.approved === false ||
            iss.is_approved === false ||
            st.includes("pend") ||
            (iss.approved == null &&
              iss.is_approved == null &&
              !st.includes("aprob"))
          );
        }).length;

        const productsList = productsRes.data ?? [];
        const lowStock = productsList.filter(
          (p) => Number(p.stock ?? 0) <= 3,
        ).length;

        setMetrics({
          inWorkshop,
          pendingApproval,
          readyForPickup,
          lowStock,
          recentMessages: chatsRes.count ?? 0,
        });
      } else if (uid) {
        const { data: myRepairs } = await supabase
          .from("repairs")
          .select("*")
          .eq("client_id", uid)
          .order("created_at", { ascending: false });

        setClientRepairs(
          (myRepairs ?? []).map((r) => ({
            id: String(r.id),
            device_name: String(r.device_name ?? "Equipo"),
            issue_description: String(
              r.notes ??
                r.initial_issue ??
                r.issue_description ??
                "En revisión",
            ),
            status: String(r.status ?? "En Proceso"),
            progress: Number(
              r.progress ?? r.progress_percent ?? r.percentage ?? 0,
            ),
          })),
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin]);

  useFocusEffect(
    useCallback(() => {
      loadDashboardData();
    }, [loadDashboardData]),
  );

  useEffect(() => {
    const channel = supabase
      .channel("home-dashboard-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "repairs" },
        () => loadDashboardData(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "repair_issues" },
        () => loadDashboardData(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => loadDashboardData(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_messages" },
        () => loadDashboardData(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadDashboardData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboardData();
  };

  const activeClientRepair =
    clientRepairs.find((r) => r.progress < 100) ?? clientRepairs[0] ?? null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor="#2563EB"
        />
      }
    >
      {isAdmin ? (
        <View style={styles.adminHeroCard}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroEyebrow}>PANEL DE ADMINISTRACIÓN</Text>
            <View style={styles.adminPill}>
              <Text style={styles.adminPillText}>Admin</Text>
            </View>
          </View>

          <Text style={styles.heroTitle}>Hola, Administrador</Text>
          <Text style={styles.heroDescription}>
            Tienes {metrics.pendingApproval} diagnóstico(s) por aprobar,{" "}
            {metrics.recentMessages} mensaje(s) de clientes y {metrics.lowStock}{" "}
            alerta(s) de stock bajo en tienda.
          </Text>

          <TouchableOpacity
            style={styles.adminPrimaryBtn}
            onPress={() => router.push("/(tabs)/maintenance")}
            activeOpacity={0.85}
          >
            <Text style={styles.adminPrimaryBtnText}>
              Gestionar Reparaciones
            </Text>
            <ArrowRight size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.clientHeroCard}>
          <View style={styles.heroTopRow}>
            <Text style={styles.heroTitle}>¡Hola, {userName}!</Text>
            <View style={styles.clientPill}>
              <Text style={styles.clientPillText}>Cliente</Text>
            </View>
          </View>

          <Text style={styles.heroDescription}>
            {activeClientRepair
              ? `Tu equipo ${activeClientRepair.device_name} está en estado "${activeClientRepair.status}" (${activeClientRepair.progress}% completado).`
              : "No tienes equipos en reparación activa en este momento. Consulta con nuestra IA o explora la tienda."}
          </Text>

          <TouchableOpacity
            style={styles.clientPrimaryBtn}
            onPress={() => router.push("/(tabs)/maintenance")}
            activeOpacity={0.85}
          >
            <Text style={styles.clientPrimaryBtnText}>
              Ver Estado en Tiempo Real
            </Text>
            <ArrowRight size={18} color="#2563EB" />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.aiIconBox}>
            <Sparkles size={20} color="#7C3AED" />
          </View>
          <Text style={styles.cardTitle}>Asistente IA Gamis</Text>
        </View>
        <Text style={styles.cardBodyText}>
          ¿Tu PC se apaga sola o hace ruido extraño? Pregúntale a nuestra IA
          experta en diagnóstico de hardware y software.
        </Text>
        <TouchableOpacity
          style={styles.aiButton}
          onPress={() => router.push("/(tabs)/chat")}
          activeOpacity={0.85}
        >
          <Bot size={17} color="#FFFFFF" />
          <Text style={styles.aiButtonText}>Abrir Chat con IA</Text>
        </TouchableOpacity>
      </View>

      {isAdmin ? (
        <View style={styles.sectionBlock}>
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionTitle}>Métricas Rápidas de Hoy</Text>
            {loading && <ActivityIndicator size="small" color="#2563EB" />}
          </View>

          <View style={styles.metricsGrid}>
            <TouchableOpacity
              style={styles.metricCard}
              onPress={() => router.push("/(tabs)/maintenance")}
              activeOpacity={0.85}
            >
              <Text style={[styles.metricValue, { color: "#2563EB" }]}>
                {metrics.inWorkshop}
              </Text>
              <Text style={styles.metricLabel}>Equipos en Taller</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.metricCard}
              onPress={() => router.push("/(tabs)/maintenance")}
              activeOpacity={0.85}
            >
              <Text style={[styles.metricValue, { color: "#D97706" }]}>
                {metrics.pendingApproval}
              </Text>
              <Text style={styles.metricLabel}>Por Aprobar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.metricCard}
              onPress={() => router.push("/(tabs)/maintenance")}
              activeOpacity={0.85}
            >
              <Text style={[styles.metricValue, { color: "#059669" }]}>
                {metrics.readyForPickup}
              </Text>
              <Text style={styles.metricLabel}>Listos para Retiro</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.metricCard}
              onPress={() => router.push("/(tabs)/store")}
              activeOpacity={0.85}
            >
              <Text style={[styles.metricValue, { color: "#DC2626" }]}>
                {metrics.lowStock}
              </Text>
              <Text style={styles.metricLabel}>Stock Bajo (≤ 3)</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Tus Equipos Registrados</Text>
          {clientRepairs.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.cardBodyText}>
                Aún no tienes equipos registrados en el taller Gamis.
              </Text>
            </View>
          ) : (
            clientRepairs.map((rep) => (
              <TouchableOpacity
                key={rep.id}
                style={styles.card}
                onPress={() => router.push("/(tabs)/maintenance")}
                activeOpacity={0.85}
              >
                <View style={styles.cardHeaderRow}>
                  <Wrench size={18} color="#2563EB" />
                  <Text style={styles.cardTitle}>{rep.device_name}</Text>
                </View>
                <Text style={styles.cardBodyText}>{rep.issue_description}</Text>
                <Text style={styles.progressTag}>
                  {rep.status} · {rep.progress}%
                </Text>
              </TouchableOpacity>
            ))
          )}
        </View>
      )}

      <View style={styles.sectionBlock}>
        <Text style={styles.sectionTitle}>Promociones & Componentes Tech</Text>
        <View style={styles.promoCard}>
          <View style={styles.promoIconBox}>
            <Cpu size={24} color="#EA580C" />
          </View>
          <View style={styles.promoInfo}>
            <Text style={styles.promoTitle}>
              {featuredProduct
                ? featuredProduct.name
                : "Mantenimiento Preventivo Gamer"}
            </Text>
            <Text style={styles.promoSubtitle} numberOfLines={2}>
              {featuredProduct
                ? `${featuredProduct.description} · $${featuredProduct.price.toFixed(2)} USD (${featuredProduct.stock} disp.)`
                : "Limpieza profunda + Cambio de Pasta Térmica Thermal Grizzly Kryonaut por solo $35.00"}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.promoBtn}
            onPress={() => router.push("/(tabs)/store")}
            activeOpacity={0.85}
          >
            <Text style={styles.promoBtnText}>Ver Tienda</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 16,
  },
  adminHeroCard: {
    backgroundColor: "#FFF1F2",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: "#FECDD3",
    gap: 10,
  },
  clientHeroCard: {
    backgroundColor: "#EFF6FF",
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    gap: 10,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    color: "#E11D48",
    letterSpacing: 0.6,
  },
  adminPill: {
    backgroundColor: "#FFE4E6",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  adminPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#BE123C",
  },
  clientPill: {
    backgroundColor: "#DBEAFE",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  clientPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#1D4ED8",
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#111827",
  },
  heroDescription: {
    fontSize: 14,
    color: "#374151",
    lineHeight: 20,
  },
  adminPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DC2626",
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
    gap: 8,
  },
  adminPrimaryBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  clientPrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 4,
    gap: 8,
  },
  clientPrimaryBtnText: {
    color: "#2563EB",
    fontSize: 14,
    fontWeight: "700",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  aiIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#F3E8FF",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  cardBodyText: {
    fontSize: 13,
    color: "#4B5563",
    lineHeight: 19,
  },
  aiButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    backgroundColor: "#7C3AED",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 7,
  },
  aiButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  metricCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: "800",
  },
  metricLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
    textAlign: "center",
  },
  progressTag: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563EB",
  },
  promoCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 12,
  },
  promoIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#FFF7ED",
    alignItems: "center",
    justifyContent: "center",
  },
  promoInfo: {
    flex: 1,
    gap: 3,
  },
  promoTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  promoSubtitle: {
    fontSize: 12,
    color: "#4B5563",
    lineHeight: 17,
  },
  promoBtn: {
    backgroundColor: "#EA580C",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  promoBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});

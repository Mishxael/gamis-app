import { Tabs } from "expo-router";
import {
  Home,
  LogOut,
  MessageSquare,
  ShieldCheck,
  ShoppingBag,
  User,
  Wrench,
} from "lucide-react-native";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { RealtimeNotifier } from "../../components/RealtimeNotifier";
import { useRole } from "../../context/RoleContext";

export default function TabLayout() {
  const { isAdmin, signOut } = useRole();

  return (
    <View style={styles.container}>
      <SafeAreaView edges={["top"]} style={styles.topBarSafe}>
        <View style={styles.topBar}>
          <View style={styles.brandGroup}>
            <Text style={styles.brandTitle}>Gamis</Text>
            <View
              style={[
                styles.roleBadge,
                isAdmin ? styles.roleBadgeAdmin : styles.roleBadgeClient,
              ]}
            >
              {isAdmin ? (
                <ShieldCheck size={13} color="#1D4ED8" />
              ) : (
                <User size={13} color="#047857" />
              )}
              <Text
                style={[
                  styles.roleBadgeText,
                  isAdmin
                    ? styles.roleBadgeTextAdmin
                    : styles.roleBadgeTextClient,
                ]}
              >
                {isAdmin ? "Admin" : "Cliente"}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={signOut}
            activeOpacity={0.75}
          >
            <LogOut size={15} color="#DC2626" />
            <Text style={styles.logoutText}>Salir</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: "#2563EB",
          tabBarInactiveTintColor: "#6B7280",
          tabBarStyle: {
            backgroundColor: "#FFFFFF",
            borderTopColor: "#E5E7EB",
            height: 60,
            paddingBottom: 8,
            paddingTop: 6,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: "600",
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Inicio",
            tabBarIcon: ({ color, size }) => (
              <Home color={color} size={size || 22} />
            ),
          }}
        />
        <Tabs.Screen
          name="maintenance"
          options={{
            title: "Mantenimiento",
            tabBarIcon: ({ color, size }) => (
              <Wrench color={color} size={size || 22} />
            ),
          }}
        />
        <Tabs.Screen
          name="store"
          options={{
            title: "Tienda",
            tabBarIcon: ({ color, size }) => (
              <ShoppingBag color={color} size={size || 22} />
            ),
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: "Chat IA",
            tabBarIcon: ({ color, size }) => (
              <MessageSquare color={color} size={size || 22} />
            ),
          }}
        />
      </Tabs>
      <RealtimeNotifier />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  topBarSafe: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  brandGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  roleBadgeAdmin: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  roleBadgeClient: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  roleBadgeTextAdmin: {
    color: "#1D4ED8",
  },
  roleBadgeTextClient: {
    color: "#047857",
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  logoutText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
  },
});

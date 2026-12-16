import { useFocusEffect } from "expo-router";
import {
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Landmark,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  X,
  XCircle,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRole } from "../../context/RoleContext";
import { supabase } from "../../lib/supabase";
interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  is_active: boolean;
}

interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface StoreOrder {
  id: string;
  order_code: string;
  user_id: string;
  client_name: string;
  client_email: string;
  items: OrderItem[];
  total: number;
  payment_method: "card" | "transfer";
  receipt_reference: string;
  status: "pending_verification" | "approved" | "rejected";
  created_at: string;
}

const CATEGORIES = [
  "Todos",
  "Almacenamiento",
  "Mantenimiento",
  "Memorias",
  "Periféricos",
];

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

export default function StoreScreen() {
  const { role } = useRole();
  const isAdmin = String(role || "").toLowerCase() === "admin";

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("Todos");

  // Vista Admin: Catálogo vs Pedidos/Comprobantes
  const [adminView, setAdminView] = useState<"catalog" | "orders">("catalog");

  // Modal nuevo producto (Admin)
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState("Periféricos");
  const [newPrice, setNewPrice] = useState("");
  const [newStock, setNewStock] = useState("5");
  const [savingProduct, setSavingProduct] = useState(false);

  // Carrito y pago (Cliente)
  const [cart, setCart] = useState<Record<string, number>>({});
  const [showCheckout, setShowCheckout] = useState(false);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"card" | "transfer">(
    "card",
  );
  const [receiptRef, setReceiptRef] = useState("");
  const [processingOrder, setProcessingOrder] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<StoreOrder | null>(null);

  const loadData = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id ?? null;

      const { data: prodData } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      setProducts(
        (prodData ?? []).map((p) => ({
          id: String(p.id),
          name: String(p.name ?? ""),
          description: String(p.description ?? ""),
          category: String(p.category ?? "Periféricos"),
          price: Number(p.price ?? 0),
          stock: Number(p.stock ?? 0),
          is_active: Boolean(p.is_active ?? true),
        })),
      );

      if (uid) {
        let ordQuery = supabase
          .from("store_orders")
          .select("*")
          .order("created_at", { ascending: false });

        if (!isAdmin) {
          ordQuery = ordQuery.eq("user_id", uid);
        }

        const { data: ordData } = await ordQuery;
        setOrders(
          (ordData ?? []).map((o) => ({
            id: String(o.id),
            order_code: String(o.order_code ?? ""),
            user_id: String(o.user_id ?? ""),
            client_name: String(o.client_name ?? "Cliente"),
            client_email: String(o.client_email ?? ""),
            items: Array.isArray(o.items) ? o.items : [],
            total: Number(o.total ?? 0),
            payment_method:
              o.payment_method === "transfer" ? "transfer" : "card",
            receipt_reference: String(o.receipt_reference ?? ""),
            status:
              (o.status as StoreOrder["status"]) || "pending_verification",
            created_at: String(o.created_at ?? new Date().toISOString()),
          })),
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  useEffect(() => {
    const sub = supabase
      .channel("store-realtime-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => loadData(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "store_orders" },
        () => loadData(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(sub);
    };
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat =
        selectedCategory === "Todos" || p.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([id, qty]) => {
        const prod = products.find((p) => p.id === id);
        if (!prod || qty <= 0) return null;
        return {
          id: prod.id,
          name: prod.name,
          price: prod.price,
          quantity: Math.min(qty, prod.stock),
        };
      })
      .filter((item): item is OrderItem => item !== null);
  }, [cart, products]);

  const cartCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const cartTotal = cartItems.reduce(
    (acc, item) => acc + item.price * item.quantity,
    0,
  );

  const pendingOrdersCount = orders.filter(
    (o) => o.status === "pending_verification",
  ).length;

  const updateStock = async (product: Product, delta: number) => {
    const nextStock = Math.max(0, product.stock + delta);
    await supabase
      .from("products")
      .update({ stock: nextStock })
      .eq("id", product.id);
    loadData();
  };

  const handleCreateProduct = async () => {
    if (!newName.trim() || !newPrice.trim()) {
      notify("Datos incompletos", "Ingresa al menos el nombre y el precio.");
      return;
    }
    setSavingProduct(true);
    try {
      const { error } = await supabase.from("products").insert({
        name: newName.trim(),
        description: newDesc.trim() || "Componente disponible en Gamis.",
        category: newCategory,
        price: Number(newPrice) || 0,
        stock: Math.max(0, parseInt(newStock, 10) || 0),
        is_active: true,
      });
      if (error) {
        notify("Error al guardar", error.message);
        return;
      }
      setNewName("");
      setNewDesc("");
      setNewPrice("");
      setNewStock("5");
      setShowAddProduct(false);
      loadData();
    } finally {
      setSavingProduct(false);
    }
  };

  const handleConfirmCheckout = async () => {
    if (cartItems.length === 0) return;

    if (paymentMethod === "transfer" && !receiptRef.trim()) {
      notify(
        "Falta comprobante",
        "Ingresa el número de comprobante o referencia de tu transferencia bancaria.",
      );
      return;
    }

    setProcessingOrder(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) {
        notify("Sesión requerida", "Inicia sesión para completar el pedido.");
        return;
      }

      const clientName =
        session.user.user_metadata?.full_name ||
        session.user.email?.split("@")[0] ||
        "Cliente";
      const clientEmail = session.user.email ?? "";

      const prefix = paymentMethod === "card" ? "ORD-CARD" : "ORD-TRF";
      const code = `${prefix}-${Math.random()
        .toString(36)
        .substring(2, 7)
        .toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const status: StoreOrder["status"] =
        paymentMethod === "card" ? "approved" : "pending_verification";

      const { data: insertedOrder, error } = await supabase
        .from("store_orders")
        .insert({
          order_code: code,
          user_id: uid,
          client_name: clientName,
          client_email: clientEmail,
          items: cartItems,
          total: cartTotal,
          payment_method: paymentMethod,
          receipt_reference:
            paymentMethod === "transfer" ? receiptRef.trim() : "VISA •••• 4242",
          status,
        })
        .select("*")
        .single();

      if (error) {
        notify("Error al registrar compra", error.message);
        return;
      }

      // Descontar stock de cada producto comprado
      for (const item of cartItems) {
        const prod = products.find((p) => p.id === item.id);
        if (prod) {
          await supabase
            .from("products")
            .update({ stock: Math.max(0, prod.stock - item.quantity) })
            .eq("id", prod.id);
        }
      }

      setCart({});
      setReceiptRef("");
      setCompletedOrder({
        id: String(insertedOrder.id),
        order_code: code,
        user_id: uid,
        client_name: clientName,
        client_email: clientEmail,
        items: cartItems,
        total: cartTotal,
        payment_method: paymentMethod,
        receipt_reference:
          paymentMethod === "transfer" ? receiptRef.trim() : "VISA •••• 4242",
        status,
        created_at: new Date().toISOString(),
      });
      loadData();
    } finally {
      setProcessingOrder(false);
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: "approved" | "rejected",
  ) => {
    const { error } = await supabase
      .from("store_orders")
      .update({ status: newStatus })
      .eq("id", orderId);

    if (error) {
      notify("Error al actualizar pedido", error.message);
      return;
    }
    loadData();
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>
              {isAdmin ? "Gestión de Tienda" : "Tienda Gamis"}
            </Text>
            <Text style={styles.subtitle}>
              {isAdmin
                ? `${products.length} productos · ${pendingOrdersCount} comprobante(s) por verificar`
                : "Hardware, repuestos y accesorios disponibles"}
            </Text>
          </View>

          {isAdmin ? (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => setShowAddProduct(true)}
            >
              <Plus size={16} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>Producto</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.clientHeaderActions}>
              <TouchableOpacity
                style={styles.ordersIconBtn}
                onPress={() => setShowMyOrders(true)}
              >
                <ClipboardList size={18} color="#2563EB" />
                {orders.length > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{orders.length}</Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cartIconBtn}
                onPress={() => {
                  setCompletedOrder(null);
                  setShowCheckout(true);
                }}
              >
                <ShoppingCart size={18} color="#111827" />
                {cartCount > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{cartCount}</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {isAdmin && (
          <View style={styles.segmentRow}>
            <TouchableOpacity
              style={[
                styles.segmentBtn,
                adminView === "catalog" && styles.segmentBtnActive,
              ]}
              onPress={() => setAdminView("catalog")}
            >
              <Package
                size={15}
                color={adminView === "catalog" ? "#FFFFFF" : "#4B5563"}
              />
              <Text
                style={[
                  styles.segmentText,
                  adminView === "catalog" && styles.segmentTextActive,
                ]}
              >
                Catálogo ({products.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.segmentBtn,
                adminView === "orders" && styles.segmentBtnActive,
              ]}
              onPress={() => setAdminView("orders")}
            >
              <Receipt
                size={15}
                color={adminView === "orders" ? "#FFFFFF" : "#4B5563"}
              />
              <Text
                style={[
                  styles.segmentText,
                  adminView === "orders" && styles.segmentTextActive,
                ]}
              >
                Pedidos y Comprobantes ({pendingOrdersCount})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {isAdmin && adminView === "orders" ? (
          <View style={{ gap: 12 }}>
            {orders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Receipt size={32} color="#9CA3AF" />
                <Text style={styles.emptyTitle}>Sin pedidos registrados</Text>
                <Text style={styles.emptySub}>
                  Aquí aparecerán las compras y comprobantes enviados por los
                  clientes.
                </Text>
              </View>
            ) : (
              orders.map((ord) => {
                const isPending = ord.status === "pending_verification";
                const isApproved = ord.status === "approved";
                return (
                  <View key={ord.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <Text style={styles.orderCode}>{ord.order_code}</Text>
                      <View
                        style={[
                          styles.statusPill,
                          isApproved
                            ? styles.statusApproved
                            : isPending
                              ? styles.statusPending
                              : styles.statusRejected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            isApproved
                              ? { color: "#047857" }
                              : isPending
                                ? { color: "#B45309" }
                                : { color: "#B91C1C" },
                          ]}
                        >
                          {isApproved
                            ? "Aprobado"
                            : isPending
                              ? "Por verificar"
                              : "Rechazado"}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.orderClient}>
                      Cliente: {ord.client_name} ({ord.client_email})
                    </Text>
                    <Text style={styles.orderMeta}>
                      Método:{" "}
                      {ord.payment_method === "transfer"
                        ? "Transferencia Bancaria"
                        : "Tarjeta"}{" "}
                      · Comprobante: {ord.receipt_reference || "N/A"}
                    </Text>

                    <View style={styles.orderItemsBox}>
                      {ord.items.map((it, idx) => (
                        <Text key={idx} style={styles.orderItemLine}>
                          • {it.quantity}x {it.name} — $
                          {(it.price * it.quantity).toFixed(2)}
                        </Text>
                      ))}
                      <Text style={styles.orderTotalLine}>
                        Total: ${ord.total.toFixed(2)} USD
                      </Text>
                    </View>

                    {isPending && (
                      <View style={styles.orderActionsRow}>
                        <TouchableOpacity
                          style={styles.approveOrderBtn}
                          onPress={() =>
                            handleUpdateOrderStatus(ord.id, "approved")
                          }
                        >
                          <CheckCircle2 size={16} color="#FFFFFF" />
                          <Text style={styles.approveOrderText}>
                            Aprobar Compra
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.rejectOrderBtn}
                          onPress={() =>
                            handleUpdateOrderStatus(ord.id, "rejected")
                          }
                        >
                          <XCircle size={16} color="#DC2626" />
                          <Text style={styles.rejectOrderText}>Rechazar</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : (
          <>
            <View style={styles.searchBox}>
              <Search size={17} color="#6B7280" />
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar producto o categoría..."
                placeholderTextColor="#6B7280"
                value={search}
                onChangeText={setSearch}
              />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.catsRow}
            >
              {CATEGORIES.map((cat) => {
                const active = cat === selectedCategory;
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catChip, active && styles.catChipActive]}
                    onPress={() => setSelectedCategory(cat)}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        active && styles.catChipTextActive,
                      ]}
                    >
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {loading ? (
              <ActivityIndicator
                size="large"
                color="#2563EB"
                style={{ marginTop: 28 }}
              />
            ) : (
              filteredProducts.map((prod) => {
                const qtyInCart = cart[prod.id] ?? 0;
                const outOfStock = prod.stock <= 0;
                return (
                  <View key={prod.id} style={styles.productCard}>
                    <View style={styles.prodTopRow}>
                      <View style={styles.catBadge}>
                        <Text style={styles.catBadgeText}>{prod.category}</Text>
                      </View>
                      <View
                        style={[
                          styles.stockBadge,
                          outOfStock && { backgroundColor: "#FEE2E2" },
                        ]}
                      >
                        <Text
                          style={[
                            styles.stockBadgeText,
                            outOfStock && { color: "#DC2626" },
                          ]}
                        >
                          {outOfStock ? "Agotado" : `${prod.stock} en stock`}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.prodName}>{prod.name}</Text>
                    <Text style={styles.prodDesc}>{prod.description}</Text>

                    <View style={styles.prodBottomRow}>
                      <Text style={styles.prodPrice}>
                        ${prod.price.toFixed(2)}
                      </Text>

                      {isAdmin ? (
                        <View style={styles.qtyControl}>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            onPress={() => updateStock(prod, -1)}
                          >
                            <Minus size={15} color="#111827" />
                          </TouchableOpacity>
                          <Text style={styles.qtyValue}>{prod.stock}</Text>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            onPress={() => updateStock(prod, 1)}
                          >
                            <Plus size={15} color="#111827" />
                          </TouchableOpacity>
                        </View>
                      ) : qtyInCart > 0 ? (
                        <View style={styles.qtyControl}>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            onPress={() =>
                              setCart((prev) => {
                                const next = (prev[prod.id] ?? 0) - 1;
                                const copy = { ...prev };
                                if (next <= 0) delete copy[prod.id];
                                else copy[prod.id] = next;
                                return copy;
                              })
                            }
                          >
                            <Minus size={15} color="#111827" />
                          </TouchableOpacity>
                          <Text style={styles.qtyValue}>{qtyInCart}</Text>
                          <TouchableOpacity
                            style={styles.qtyBtn}
                            disabled={qtyInCart >= prod.stock}
                            onPress={() =>
                              setCart((prev) => ({
                                ...prev,
                                [prod.id]: Math.min(
                                  prod.stock,
                                  (prev[prod.id] ?? 0) + 1,
                                ),
                              }))
                            }
                          >
                            <Plus size={15} color="#111827" />
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.addBtn,
                            outOfStock && { opacity: 0.45 },
                          ]}
                          disabled={outOfStock}
                          onPress={() =>
                            setCart((prev) => ({ ...prev, [prod.id]: 1 }))
                          }
                        >
                          <ShoppingCart size={15} color="#FFFFFF" />
                          <Text style={styles.addBtnText}>Agregar</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {!isAdmin && cartCount > 0 && (
        <View style={styles.floatingBar}>
          <View>
            <Text style={styles.floatingCount}>
              {cartCount} {cartCount === 1 ? "producto" : "productos"}
            </Text>
            <Text style={styles.floatingTotal}>${cartTotal.toFixed(2)}</Text>
          </View>
          <TouchableOpacity
            style={styles.payNowBtn}
            onPress={() => {
              setCompletedOrder(null);
              setShowCheckout(true);
            }}
          >
            <CreditCard size={16} color="#FFFFFF" />
            <Text style={styles.payNowText}>Pagar ahora</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Modal Checkout Cliente */}
      <Modal visible={showCheckout} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {completedOrder ? "Comprobante Digital" : "Pago Transparente"}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setShowCheckout(false);
                  setCompletedOrder(null);
                }}
              >
                <X size={20} color="#4B5563" />
              </TouchableOpacity>
            </View>

            {completedOrder ? (
              <View style={{ gap: 12 }}>
                <View style={styles.successBox}>
                  <CheckCircle2 size={36} color="#059669" />
                  <Text style={styles.successTitle}>
                    {completedOrder.status === "approved"
                      ? "Pago aprobado en Modo Prueba"
                      : "Comprobante enviado · En verificación"}
                  </Text>
                  <Text style={styles.orderCodeBadge}>
                    {completedOrder.order_code}
                  </Text>
                  <Text style={styles.receiptRefText}>
                    Referencia: {completedOrder.receipt_reference}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.primaryBtnFull}
                  onPress={() => {
                    setShowCheckout(false);
                    setCompletedOrder(null);
                  }}
                >
                  <Text style={styles.primaryBtnText}>Volver a la tienda</Text>
                </TouchableOpacity>
              </View>
            ) : cartItems.length === 0 ? (
              <View style={styles.emptyCard}>
                <ShoppingCart size={32} color="#9CA3AF" />
                <Text style={styles.emptyTitle}>Tu carrito está vacío</Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 440 }}>
                {cartItems.map((item) => (
                  <View key={item.id} style={styles.checkoutItem}>
                    <Text style={styles.checkoutItemName}>
                      {item.quantity}x {item.name}
                    </Text>
                    <Text style={styles.checkoutItemPrice}>
                      ${(item.price * item.quantity).toFixed(2)}
                    </Text>
                  </View>
                ))}

                <View style={styles.totalRow}>
                  <Text style={styles.totalLabel}>Total a pagar</Text>
                  <Text style={styles.totalValue}>${cartTotal.toFixed(2)}</Text>
                </View>

                <Text style={styles.methodHeading}>Método de pago</Text>

                <TouchableOpacity
                  style={[
                    styles.methodCard,
                    paymentMethod === "card" && styles.methodCardActive,
                  ]}
                  onPress={() => setPaymentMethod("card")}
                >
                  <CreditCard size={18} color="#2563EB" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.methodTitle}>
                      Tarjeta (Modo Prueba)
                    </Text>
                    <Text style={styles.methodSub}>
                      Genera comprobante digital inmediato
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.methodCard,
                    paymentMethod === "transfer" && styles.methodCardActive,
                  ]}
                  onPress={() => setPaymentMethod("transfer")}
                >
                  <Landmark size={18} color="#2563EB" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.methodTitle}>
                      Transferencia Bancaria Gamis
                    </Text>
                    <Text style={styles.methodSub}>
                      Banco Pichincha · Cta. Cte. 2100493312 · RUC 1793184920001
                    </Text>
                  </View>
                </TouchableOpacity>

                {paymentMethod === "transfer" && (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    <Text style={styles.inputLabel}>
                      N.º de Comprobante / Referencia de Transferencia *
                    </Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="Ej. TRF-849201 o Banco origen"
                      placeholderTextColor="#6B7280"
                      value={receiptRef}
                      onChangeText={setReceiptRef}
                    />
                  </View>
                )}

                <TouchableOpacity
                  style={[styles.primaryBtnFull, { marginTop: 14 }]}
                  disabled={processingOrder}
                  onPress={handleConfirmCheckout}
                >
                  {processingOrder ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>
                      {paymentMethod === "transfer"
                        ? "Confirmar envío de comprobante"
                        : `Pagar $${cartTotal.toFixed(2)} (Modo Prueba)`}
                    </Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Modal Mis Pedidos (Cliente) */}
      <Modal visible={showMyOrders} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Mis Pedidos y Comprobantes</Text>
              <TouchableOpacity onPress={() => setShowMyOrders(false)}>
                <X size={20} color="#4B5563" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {orders.length === 0 ? (
                <Text style={styles.emptySub}>
                  Aún no has realizado pedidos en la tienda.
                </Text>
              ) : (
                orders.map((ord) => (
                  <View key={ord.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <Text style={styles.orderCode}>{ord.order_code}</Text>
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: "700",
                          color:
                            ord.status === "approved"
                              ? "#047857"
                              : ord.status === "pending_verification"
                                ? "#B45309"
                                : "#B91C1C",
                        }}
                      >
                        {ord.status === "approved"
                          ? "Pago Aprobado"
                          : ord.status === "pending_verification"
                            ? "En verificación"
                            : "Rechazado"}
                      </Text>
                    </View>
                    <Text style={styles.orderMeta}>
                      Comprobante: {ord.receipt_reference} · Total: $
                      {ord.total.toFixed(2)}
                    </Text>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal Nuevo Producto (Admin) */}
      <Modal visible={showAddProduct} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Registrar Producto</Text>
              <TouchableOpacity onPress={() => setShowAddProduct(false)}>
                <X size={20} color="#4B5563" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder="Nombre del producto"
              value={newName}
              onChangeText={setNewName}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Descripción corta"
              value={newDesc}
              onChangeText={setNewDesc}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Categoría (Memorias, Periféricos...)"
              value={newCategory}
              onChangeText={setNewCategory}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Precio USD (ej. 25.00)"
              keyboardType="numeric"
              value={newPrice}
              onChangeText={setNewPrice}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Stock inicial"
              keyboardType="numeric"
              value={newStock}
              onChangeText={setNewStock}
            />
            <TouchableOpacity
              style={styles.primaryBtnFull}
              disabled={savingProduct}
              onPress={handleCreateProduct}
            >
              <Text style={styles.primaryBtnText}>Guardar Producto</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F3F4F6" },
  content: { padding: 16, paddingBottom: 96, gap: 12 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 22, fontWeight: "800", color: "#111827" },
  subtitle: { fontSize: 13, color: "#4B5563", marginTop: 2 },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  primaryBtnFull: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
    paddingVertical: 13,
    borderRadius: 12,
  },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  clientHeaderActions: { flexDirection: "row", gap: 8 },
  ordersIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  cartIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    backgroundColor: "#2563EB",
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
  segmentRow: { flexDirection: "row", gap: 8 },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingVertical: 10,
    gap: 6,
  },
  segmentBtnActive: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  segmentText: { fontSize: 12, fontWeight: "700", color: "#4B5563" },
  segmentTextActive: { color: "#FFFFFF" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: "#111827" },
  catsRow: { gap: 8, paddingVertical: 2 },
  catChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  catChipActive: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  catChipText: { fontSize: 13, fontWeight: "600", color: "#374151" },
  catChipTextActive: { color: "#FFFFFF" },
  productCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 8,
  },
  prodTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  catBadge: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  catBadgeText: { fontSize: 11, fontWeight: "700", color: "#2563EB" },
  stockBadge: {
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stockBadgeText: { fontSize: 11, fontWeight: "700", color: "#059669" },
  prodName: { fontSize: 16, fontWeight: "700", color: "#111827" },
  prodDesc: { fontSize: 13, color: "#4B5563" },
  prodBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  prodPrice: { fontSize: 20, fontWeight: "800", color: "#111827" },
  qtyControl: { flexDirection: "row", alignItems: "center", gap: 10 },
  qtyBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyValue: { fontSize: 15, fontWeight: "700", color: "#111827" },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 6,
  },
  addBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  floatingBar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  floatingCount: { color: "#9CA3AF", fontSize: 12 },
  floatingTotal: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  payNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  payNowText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    gap: 12,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#111827" },
  modalInput: {
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111827",
  },
  inputLabel: { fontSize: 12, fontWeight: "700", color: "#374151" },
  checkoutItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  checkoutItemName: { fontSize: 14, color: "#111827" },
  checkoutItemPrice: { fontSize: 14, fontWeight: "700", color: "#111827" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    paddingTop: 10,
    marginTop: 6,
  },
  totalLabel: { fontSize: 15, fontWeight: "700", color: "#111827" },
  totalValue: { fontSize: 18, fontWeight: "800", color: "#2563EB" },
  methodHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginTop: 12,
    marginBottom: 6,
  },
  methodCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 8,
    gap: 10,
  },
  methodCardActive: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  methodTitle: { fontSize: 14, fontWeight: "700", color: "#111827" },
  methodSub: { fontSize: 12, color: "#4B5563" },
  successBox: {
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderRadius: 14,
    padding: 18,
    gap: 6,
  },
  successTitle: { fontSize: 16, fontWeight: "800", color: "#111827" },
  orderCodeBadge: { fontSize: 13, fontWeight: "800", color: "#2563EB" },
  receiptRefText: { fontSize: 12, color: "#4B5563" },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 28,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  emptySub: { fontSize: 13, color: "#6B7280", textAlign: "center" },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 6,
  },
  orderTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  orderCode: { fontSize: 13, fontWeight: "800", color: "#2563EB" },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusApproved: { backgroundColor: "#ECFDF5" },
  statusPending: { backgroundColor: "#FEF3C7" },
  statusRejected: { backgroundColor: "#FEE2E2" },
  statusPillText: { fontSize: 11, fontWeight: "700" },
  orderClient: { fontSize: 13, fontWeight: "700", color: "#111827" },
  orderMeta: { fontSize: 12, color: "#4B5563" },
  orderItemsBox: {
    backgroundColor: "#F9FAFB",
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
    gap: 3,
  },
  orderItemLine: { fontSize: 12, color: "#374151" },
  orderTotalLine: {
    fontSize: 13,
    fontWeight: "800",
    color: "#111827",
    marginTop: 4,
  },
  orderActionsRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  approveOrderBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#059669",
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  approveOrderText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  rejectOrderBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  rejectOrderText: { color: "#DC2626", fontWeight: "700", fontSize: 13 },
});

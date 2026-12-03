import {
  CheckCircle2,
  CreditCard,
  Landmark,
  Minus,
  Package,
  Plus,
  Receipt,
  Search,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Trash2,
  Upload,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRole } from "../../context/RoleContext";
import { supabase } from "../../lib/supabase";

type PaymentMethod = "card_test" | "bank_transfer";

interface Product {
  id: string;
  name: string;
  description: string | null;
  category: string;
  price: number;
  stock: number;
  is_active: boolean;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface DigitalReceipt {
  orderCode: string;
  methodTitle: string;
  statusLabel: string;
  dateFormatted: string;
  items: { name: string; quantity: number; subtotal: number }[];
  subtotal: number;
  total: number;
}

const SUGGESTED_CATEGORIES = ["RAM", "SSD", "Pasta Térmica", "Periféricos"];

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `$${safe.toFixed(2)}`;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function generateOrderCode(prefix: string): string {
  const timePart = Date.now().toString(36).toUpperCase().slice(-5);
  const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timePart}-${randomPart}`;
}

export default function StoreScreen() {
  const { role } = useRole();
  const isAdmin = String(role || "").toLowerCase() === "admin";

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedCategory, setSelectedCategory] = useState<string>("Todos");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Estado Cliente: Carrito y Pago Transparente
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutVisible, setCheckoutVisible] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("card_test");
  const [processingPayment, setProcessingPayment] = useState<boolean>(false);
  const [receipt, setReceipt] = useState<DigitalReceipt | null>(null);

  // Estado Admin: Stock rápido y creación de producto
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);
  const [addModalVisible, setAddModalVisible] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>("");
  const [newCategory, setNewCategory] = useState<string>("RAM");
  const [newDescription, setNewDescription] = useState<string>("");
  const [newPrice, setNewPrice] = useState<string>("");
  const [newStock, setNewStock] = useState<string>("1");
  const [savingProduct, setSavingProduct] = useState<boolean>(false);

  const fetchProducts = useCallback(
    async (showLoader = false) => {
      if (showLoader) setLoading(true);
      try {
        let query = supabase
          .from("products")
          .select("id, name, description, category, price, stock, is_active")
          .order("name", { ascending: true });

        if (!isAdmin) {
          query = query.eq("is_active", true);
        }

        const { data, error } = await query;

        if (error) {
          notify("Error al cargar productos", error.message);
          return;
        }

        const normalized: Product[] = (data ?? []).map((row) => ({
          id: String(row.id),
          name: String(row.name ?? ""),
          description: row.description ? String(row.description) : null,
          category: String(row.category ?? "General").trim() || "General",
          price: Number(row.price ?? 0),
          stock: Number(row.stock ?? 0),
          is_active: Boolean(row.is_active),
        }));

        setProducts(normalized);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    fetchProducts(true);
  }, [fetchProducts]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    fetchProducts(false);
  }, [fetchProducts]);

  // Categorías dinámicas ("Todos" + disponibles en la tabla)
  const availableCategories = useMemo(() => {
    const uniqueSet = new Set<string>();
    for (const product of products) {
      if (product.category.trim()) {
        uniqueSet.add(product.category.trim());
      }
    }
    const sorted = Array.from(uniqueSet).sort((a, b) => a.localeCompare(b));
    return ["Todos", ...sorted];
  }, [products]);

  useEffect(() => {
    if (!availableCategories.includes(selectedCategory)) {
      setSelectedCategory("Todos");
    }
  }, [availableCategories, selectedCategory]);

  const visibleProducts = useMemo(() => {
    return products.filter((product) => {
      if (!isAdmin && !product.is_active) return false;
      if (
        selectedCategory !== "Todos" &&
        product.category !== selectedCategory
      ) {
        return false;
      }

      if (searchQuery.trim()) {
        const q = normalizeText(searchQuery);
        const matchName = normalizeText(product.name).includes(q);
        const matchDesc = normalizeText(product.description ?? "").includes(q);
        const matchCat = normalizeText(product.category).includes(q);
        return matchName || matchDesc || matchCat;
      }

      return true;
    });
  }, [products, isAdmin, selectedCategory, searchQuery]);

  // Cálculos del carrito
  const cartItems: CartItem[] = useMemo(() => {
    const items: CartItem[] = [];
    for (const product of products) {
      const qty = cart[product.id] ?? 0;
      if (qty > 0) {
        items.push({ product, quantity: Math.min(qty, product.stock) });
      }
    }
    return items.filter((item) => item.quantity > 0);
  }, [products, cart]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const cartSubtotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.product.price * item.quantity,
        0,
      ),
    [cartItems],
  );

  const cartTotal = cartSubtotal;

  // Acciones Cliente: Carrito con validación de stock
  const handleAddToCart = (product: Product) => {
    if (product.stock <= 0) {
      notify("Sin stock", "Este producto se encuentra agotado.");
      return;
    }

    setCart((prev) => {
      const currentQty = prev[product.id] ?? 0;
      if (currentQty >= product.stock) {
        notify(
          "Stock insuficiente",
          `Solo hay ${product.stock} ${product.stock === 1 ? "unidad disponible" : "unidades disponibles"}.`,
        );
        return prev;
      }
      return { ...prev, [product.id]: currentQty + 1 };
    });
  };

  const handleUpdateCartQty = (product: Product, delta: number) => {
    setCart((prev) => {
      const currentQty = prev[product.id] ?? 0;
      const nextQty = currentQty + delta;

      if (nextQty <= 0) {
        const next = { ...prev };
        delete next[product.id];
        return next;
      }

      if (nextQty > product.stock) {
        notify(
          "Stock máximo alcanzado",
          `Solo hay ${product.stock} ${product.stock === 1 ? "unidad disponible" : "unidades disponibles"}.`,
        );
        return prev;
      }

      return { ...prev, [product.id]: nextQty };
    });
  };

  const handleRemoveFromCart = (productId: string) => {
    setCart((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });
  };

  const openCheckoutModal = () => {
    setReceipt(null);
    setPaymentMethod("card_test");
    setCheckoutVisible(true);
  };

  // Procesar Pago Transparente
  const handleConfirmPayment = async () => {
    if (cartItems.length === 0) return;

    // Validar stock antes de confirmar
    for (const item of cartItems) {
      if (item.quantity > item.product.stock) {
        notify(
          "Stock actualizado",
          `No hay suficiente stock para "${item.product.name}". Disponible: ${item.product.stock}.`,
        );
        return;
      }
    }

    setProcessingPayment(true);
    try {
      for (const item of cartItems) {
        const nextStock = Math.max(0, item.product.stock - item.quantity);
        const { error } = await supabase
          .from("products")
          .update({ stock: nextStock })
          .eq("id", item.product.id);

        if (error) {
          throw new Error(error.message);
        }
      }

      const isCardTest = paymentMethod === "card_test";
      const generatedReceipt: DigitalReceipt = {
        orderCode: generateOrderCode(isCardTest ? "ORD-CARD" : "ORD-TRF"),
        methodTitle: isCardTest
          ? "Tarjeta (Modo Prueba)"
          : "Transferencia Bancaria Gamis",
        statusLabel: isCardTest
          ? "Pago aprobado en Modo Prueba"
          : "Comprobante enviado · En verificación",
        dateFormatted: new Date().toLocaleString(),
        items: cartItems.map((i) => ({
          name: i.product.name,
          quantity: i.quantity,
          subtotal: i.product.price * i.quantity,
        })),
        subtotal: cartSubtotal,
        total: cartTotal,
      };

      setCart({});
      setReceipt(generatedReceipt);
      await fetchProducts(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "No se pudo completar la operación.";
      notify("Error al procesar el pago", message);
    } finally {
      setProcessingPayment(false);
    }
  };

  // Acciones Admin: Ajustar stock rápido (- / +)
  const handleAdjustStock = async (product: Product, delta: number) => {
    const nextStock = product.stock + delta;
    if (nextStock < 0) return;

    setUpdatingStockId(product.id);
    try {
      const { error } = await supabase
        .from("products")
        .update({ stock: nextStock })
        .eq("id", product.id);

      if (error) {
        notify("Error al actualizar stock", error.message);
        return;
      }

      setProducts((prev) =>
        prev.map((item) =>
          item.id === product.id ? { ...item, stock: nextStock } : item,
        ),
      );
    } finally {
      setUpdatingStockId(null);
    }
  };

  // Acciones Admin: Registrar nuevo producto
  const handleCreateProduct = async () => {
    if (!newName.trim()) {
      notify("Campo requerido", "Ingresa el nombre del producto.");
      return;
    }

    if (!newCategory.trim()) {
      notify("Campo requerido", "Selecciona o escribe una categoría.");
      return;
    }

    const parsedPrice = parseFloat(newPrice.replace(",", "."));
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      notify(
        "Precio inválido",
        "Ingresa un precio numérico válido (ej. 49.99).",
      );
      return;
    }

    const parsedStock = parseInt(newStock, 10);
    if (Number.isNaN(parsedStock) || parsedStock < 0) {
      notify(
        "Stock inválido",
        "Ingresa una cantidad entera mayor o igual a 0.",
      );
      return;
    }

    setSavingProduct(true);
    try {
      const { error } = await supabase.from("products").insert({
        name: newName.trim(),
        category: newCategory.trim(),
        description: newDescription.trim() || null,
        price: parsedPrice,
        stock: parsedStock,
        is_active: true,
      });

      if (error) {
        notify("Error al crear producto", error.message);
        return;
      }

      setAddModalVisible(false);
      setNewName("");
      setNewCategory("RAM");
      setNewDescription("");
      setNewPrice("");
      setNewStock("1");
      await fetchProducts(false);
    } finally {
      setSavingProduct(false);
    }
  };

  const renderProductCard = ({ item }: { item: Product }) => {
    const inCartQty = cart[item.id] ?? 0;
    const isOutOfStock = item.stock <= 0;
    const isUpdatingStock = updatingStockId === item.id;

    return (
      <View style={styles.card}>
        <View style={styles.cardTopRow}>
          <View style={styles.categoryTag}>
            <Tag size={14} color="#2563EB" />
            <Text style={styles.categoryTagText}>{item.category}</Text>
          </View>

          <View style={styles.badgesRight}>
            {isAdmin && !item.is_active && (
              <View style={styles.inactiveBadge}>
                <Text style={styles.inactiveBadgeText}>Inactivo</Text>
              </View>
            )}
            <View
              style={[
                styles.stockBadge,
                isOutOfStock ? styles.stockBadgeEmpty : styles.stockBadgeOk,
              ]}
            >
              <Text
                style={[
                  styles.stockBadgeText,
                  isOutOfStock
                    ? styles.stockBadgeTextEmpty
                    : styles.stockBadgeTextOk,
                ]}
              >
                {isOutOfStock ? "Agotado" : `${item.stock} en stock`}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.productTitle}>{item.name}</Text>

        {!!item.description && (
          <Text style={styles.productDescription} numberOfLines={2}>
            {item.description}
          </Text>
        )}

        <View style={styles.cardBottomRow}>
          <Text style={styles.productPrice}>{formatCurrency(item.price)}</Text>

          {isAdmin ? (
            <View style={styles.adminStockControls}>
              <TouchableOpacity
                style={[
                  styles.stockStepBtn,
                  (item.stock <= 0 || isUpdatingStock) && styles.disabledBtn,
                ]}
                onPress={() => handleAdjustStock(item, -1)}
                disabled={item.stock <= 0 || isUpdatingStock}
                accessibilityLabel="Disminuir stock"
              >
                <Minus size={16} color="#111827" />
              </TouchableOpacity>

              <View style={styles.stockValueBox}>
                {isUpdatingStock ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <Text style={styles.stockValueText}>{item.stock}</Text>
                )}
              </View>

              <TouchableOpacity
                style={[
                  styles.stockStepBtn,
                  isUpdatingStock && styles.disabledBtn,
                ]}
                onPress={() => handleAdjustStock(item, 1)}
                disabled={isUpdatingStock}
                accessibilityLabel="Aumentar stock"
              >
                <Plus size={16} color="#111827" />
              </TouchableOpacity>
            </View>
          ) : inCartQty > 0 ? (
            <View style={styles.cartQtyStepper}>
              <TouchableOpacity
                style={styles.qtyStepperBtn}
                onPress={() => handleUpdateCartQty(item, -1)}
              >
                <Minus size={16} color="#111827" />
              </TouchableOpacity>
              <Text style={styles.qtyStepperValue}>{inCartQty}</Text>
              <TouchableOpacity
                style={[
                  styles.qtyStepperBtn,
                  inCartQty >= item.stock && styles.disabledBtn,
                ]}
                onPress={() => handleUpdateCartQty(item, 1)}
                disabled={inCartQty >= item.stock}
              >
                <Plus size={16} color="#111827" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.addToCartBtn, isOutOfStock && styles.disabledBtn]}
              onPress={() => handleAddToCart(item)}
              disabled={isOutOfStock}
              activeOpacity={0.85}
            >
              <ShoppingCart size={16} color="#FFFFFF" />
              <Text style={styles.addToCartBtnText}>Agregar</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Encabezado */}
      <View style={styles.header}>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>
            {isAdmin ? "Gestión de Tienda" : "Tienda Gamis"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isAdmin
              ? `${products.length} productos registrados`
              : "Hardware, repuestos y accesorios disponibles"}
          </Text>
        </View>

        {isAdmin ? (
          <TouchableOpacity
            style={styles.primaryActionBtn}
            onPress={() => setAddModalVisible(true)}
            activeOpacity={0.85}
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.primaryActionBtnText}>Producto</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.cartHeaderBtn}
            onPress={openCheckoutModal}
            activeOpacity={0.85}
          >
            <ShoppingCart size={20} color="#111827" />
            {cartCount > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>

      {/* Buscador */}
      <View style={styles.searchWrapper}>
        <View style={styles.searchBox}>
          <Search size={18} color="#4B5563" />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar producto o categoría..."
            placeholderTextColor="#6B7280"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={18} color="#4B5563" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filtros horizontales por categoría */}
      <View style={styles.categoriesWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesContent}
        >
          {availableCategories.map((category) => {
            const active = selectedCategory === category;
            return (
              <TouchableOpacity
                key={category}
                style={[
                  styles.categoryChip,
                  active && styles.categoryChipActive,
                ]}
                onPress={() => setSelectedCategory(category)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.categoryChipText,
                    active && styles.categoryChipTextActive,
                  ]}
                >
                  {category}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Listado de productos */}
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.centerStateSubtitle}>Cargando productos...</Text>
        </View>
      ) : (
        <FlatList
          data={visibleProducts}
          keyExtractor={(item) => item.id}
          renderItem={renderProductCard}
          contentContainerStyle={[
            styles.listContent,
            !isAdmin && cartCount > 0 && styles.listContentWithCartBar,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View style={styles.centerState}>
              <Package size={46} color="#9CA3AF" />
              <Text style={styles.centerStateTitle}>
                No hay productos para mostrar
              </Text>
              <Text style={styles.centerStateSubtitle}>
                {isAdmin
                  ? 'Presiona "+ Producto" para registrar el primer artículo.'
                  : "Prueba seleccionando otra categoría o limpiando tu búsqueda."}
              </Text>
            </View>
          }
        />
      )}

      {/* Barra flotante de Carrito (Cliente) */}
      {!isAdmin && cartCount > 0 && (
        <View style={styles.floatingCartBar}>
          <View>
            <Text style={styles.floatingCartLabel}>
              {cartCount} {cartCount === 1 ? "producto" : "productos"}
            </Text>
            <Text style={styles.floatingCartTotal}>
              {formatCurrency(cartTotal)}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.checkoutTriggerBtn}
            onPress={openCheckoutModal}
            activeOpacity={0.85}
          >
            <ShieldCheck size={18} color="#FFFFFF" />
            <Text style={styles.checkoutTriggerBtnText}>Pagar ahora</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* MODAL CLIENTE: Pago Transparente y Comprobante Digital */}
      <Modal
        visible={checkoutVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCheckoutVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <Receipt size={20} color="#111827" />
                <Text style={styles.modalTitle}>
                  {receipt ? "Comprobante Digital" : "Pago Transparente"}
                </Text>
              </View>
              <Pressable onPress={() => setCheckoutVisible(false)}>
                <X size={24} color="#4B5563" />
              </Pressable>
            </View>

            {receipt ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.receiptBox}>
                  <View style={styles.receiptIconCircle}>
                    <CheckCircle2 size={36} color="#059669" />
                  </View>
                  <Text style={styles.receiptHeading}>
                    {receipt.statusLabel}
                  </Text>
                  <Text style={styles.receiptSubheading}>
                    {receipt.methodTitle}
                  </Text>

                  <View style={styles.orderCodeBanner}>
                    <Text style={styles.orderCodeLabel}>CÓDIGO DE ORDEN</Text>
                    <Text style={styles.orderCodeValue}>
                      {receipt.orderCode}
                    </Text>
                  </View>

                  <View style={styles.receiptDivider} />

                  <View style={styles.receiptMetaRow}>
                    <Text style={styles.receiptMetaLabel}>Fecha</Text>
                    <Text style={styles.receiptMetaValue}>
                      {receipt.dateFormatted}
                    </Text>
                  </View>

                  <View style={styles.receiptDivider} />

                  {receipt.items.map((line, index) => (
                    <View
                      key={`${line.name}-${index}`}
                      style={styles.receiptItemRow}
                    >
                      <Text style={styles.receiptItemName} numberOfLines={1}>
                        {line.quantity}x {line.name}
                      </Text>
                      <Text style={styles.receiptItemPrice}>
                        {formatCurrency(line.subtotal)}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.receiptDivider} />

                  <View style={styles.receiptMetaRow}>
                    <Text style={styles.receiptMetaLabel}>Subtotal</Text>
                    <Text style={styles.receiptMetaValue}>
                      {formatCurrency(receipt.subtotal)}
                    </Text>
                  </View>

                  <View style={styles.receiptTotalRow}>
                    <Text style={styles.receiptTotalLabel}>Total</Text>
                    <Text style={styles.receiptTotalValue}>
                      {formatCurrency(receipt.total)}
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={() => {
                    setReceipt(null);
                    setCheckoutVisible(false);
                  }}
                >
                  <Text style={styles.submitBtnText}>Volver a la tienda</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : cartItems.length === 0 ? (
              <View style={styles.emptyCartModal}>
                <ShoppingCart size={44} color="#9CA3AF" />
                <Text style={styles.centerStateTitle}>
                  Tu carrito está vacío
                </Text>
                <Text style={styles.centerStateSubtitle}>
                  Agrega productos desde la tienda para iniciar tu compra.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.sectionHeading}>Desglose del pedido</Text>
                <View style={styles.summaryCard}>
                  {cartItems.map(({ product, quantity }) => (
                    <View key={product.id} style={styles.checkoutItemRow}>
                      <View style={styles.checkoutItemInfo}>
                        <Text
                          style={styles.checkoutItemTitle}
                          numberOfLines={1}
                        >
                          {product.name}
                        </Text>
                        <Text style={styles.checkoutItemSub}>
                          {formatCurrency(product.price)} c/u · Disp:{" "}
                          {product.stock}
                        </Text>
                      </View>

                      <View style={styles.checkoutItemActions}>
                        <TouchableOpacity
                          style={styles.miniStepBtn}
                          onPress={() => handleUpdateCartQty(product, -1)}
                        >
                          <Minus size={14} color="#111827" />
                        </TouchableOpacity>
                        <Text style={styles.miniStepQty}>{quantity}</Text>
                        <TouchableOpacity
                          style={[
                            styles.miniStepBtn,
                            quantity >= product.stock && styles.disabledBtn,
                          ]}
                          onPress={() => handleUpdateCartQty(product, 1)}
                          disabled={quantity >= product.stock}
                        >
                          <Plus size={14} color="#111827" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.trashBtn}
                          onPress={() => handleRemoveFromCart(product.id)}
                        >
                          <Trash2 size={16} color="#DC2626" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}

                  <View style={styles.transparentBreakdown}>
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Subtotal</Text>
                      <Text style={styles.breakdownValue}>
                        {formatCurrency(cartSubtotal)}
                      </Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>
                        Recargos ocultos
                      </Text>
                      <Text style={styles.breakdownFree}>$0.00</Text>
                    </View>
                    <View
                      style={[styles.breakdownRow, styles.breakdownTotalRow]}
                    >
                      <Text style={styles.breakdownTotalLabel}>
                        Total a pagar
                      </Text>
                      <Text style={styles.breakdownTotalValue}>
                        {formatCurrency(cartTotal)}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.sectionHeading}>Método de pago</Text>

                {/* Opción 1: Tarjeta (Modo Prueba) */}
                <TouchableOpacity
                  style={[
                    styles.paymentOptionCard,
                    paymentMethod === "card_test" &&
                      styles.paymentOptionCardActive,
                  ]}
                  onPress={() => setPaymentMethod("card_test")}
                  activeOpacity={0.85}
                >
                  <View style={styles.paymentOptionHeader}>
                    <View style={styles.paymentIconBox}>
                      <CreditCard size={20} color="#2563EB" />
                    </View>
                    <View style={styles.paymentOptionText}>
                      <Text style={styles.paymentOptionTitle}>
                        Tarjeta (Modo Prueba)
                      </Text>
                      <Text style={styles.paymentOptionSubtitle}>
                        Genera comprobante digital inmediato con código de orden
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        paymentMethod === "card_test" &&
                          styles.radioOuterActive,
                      ]}
                    >
                      {paymentMethod === "card_test" && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                  </View>

                  {paymentMethod === "card_test" && (
                    <View style={styles.paymentDetailsBox}>
                      <Text style={styles.sandboxCardLine}>
                        VISA Prueba •••• 4242 · Exp 12/29 · CVV 123
                      </Text>
                      <Text style={styles.sandboxHint}>
                        Simulación segura: no genera cargos bancarios reales.
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                {/* Opción 2: Transferencia Bancaria Gamis */}
                <TouchableOpacity
                  style={[
                    styles.paymentOptionCard,
                    paymentMethod === "bank_transfer" &&
                      styles.paymentOptionCardActive,
                  ]}
                  onPress={() => setPaymentMethod("bank_transfer")}
                  activeOpacity={0.85}
                >
                  <View style={styles.paymentOptionHeader}>
                    <View style={styles.paymentIconBox}>
                      <Landmark size={20} color="#2563EB" />
                    </View>
                    <View style={styles.paymentOptionText}>
                      <Text style={styles.paymentOptionTitle}>
                        Transferencia Bancaria Gamis
                      </Text>
                      <Text style={styles.paymentOptionSubtitle}>
                        Depósito o transferencia directa sin comisiones
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        paymentMethod === "bank_transfer" &&
                          styles.radioOuterActive,
                      ]}
                    >
                      {paymentMethod === "bank_transfer" && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                  </View>

                  {paymentMethod === "bank_transfer" && (
                    <View style={styles.paymentDetailsBox}>
                      <Text style={styles.bankDetailLine}>
                        <Text style={styles.bankDetailBold}>Banco:</Text> Banco
                        Pichincha
                      </Text>
                      <Text style={styles.bankDetailLine}>
                        <Text style={styles.bankDetailBold}>
                          Cuenta Corriente:
                        </Text>{" "}
                        2100489312
                      </Text>
                      <Text style={styles.bankDetailLine}>
                        <Text style={styles.bankDetailBold}>Titular:</Text>{" "}
                        Gamis Tech Center
                      </Text>
                      <Text style={styles.bankDetailLine}>
                        <Text style={styles.bankDetailBold}>RUC:</Text>{" "}
                        1793184920001
                      </Text>
                      <Text style={styles.bankDetailLine}>
                        <Text style={styles.bankDetailBold}>Correo:</Text>{" "}
                        pagos@gamis.ec
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    processingPayment && styles.disabledBtn,
                  ]}
                  onPress={handleConfirmPayment}
                  disabled={processingPayment}
                  activeOpacity={0.85}
                >
                  {processingPayment ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : paymentMethod === "card_test" ? (
                    <>
                      <CreditCard size={18} color="#FFFFFF" />
                      <Text style={styles.submitBtnText}>
                        Pagar {formatCurrency(cartTotal)} (Modo Prueba)
                      </Text>
                    </>
                  ) : (
                    <>
                      <Upload size={18} color="#FFFFFF" />
                      <Text style={styles.submitBtnText}>
                        Confirmar envío de comprobante
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL ADMIN: Registrar nuevo producto */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setAddModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Registrar Producto</Text>
              <Pressable onPress={() => setAddModalVisible(false)}>
                <X size={24} color="#4B5563" />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>Nombre</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. SSD NVMe Kingston 1TB"
                placeholderTextColor="#9CA3AF"
                value={newName}
                onChangeText={setNewName}
              />

              <Text style={styles.inputLabel}>Categoría</Text>
              <View style={styles.categorySelectorGrid}>
                {SUGGESTED_CATEGORIES.map((cat) => {
                  const selected = newCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.categoryOptionChip,
                        selected && styles.categoryOptionChipSelected,
                      ]}
                      onPress={() => setNewCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.categoryOptionText,
                          selected && styles.categoryOptionTextSelected,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <TextInput
                style={[styles.input, styles.categoryInputSpacing]}
                placeholder="O escribe una categoría personalizada"
                placeholderTextColor="#9CA3AF"
                value={newCategory}
                onChangeText={setNewCategory}
              />

              <Text style={styles.inputLabel}>Descripción</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Detalles técnicos, compatibilidad o garantía..."
                placeholderTextColor="#9CA3AF"
                value={newDescription}
                onChangeText={setNewDescription}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              <View style={styles.twoColRow}>
                <View style={styles.colField}>
                  <Text style={styles.inputLabel}>Precio (USD)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="59.99"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="decimal-pad"
                    value={newPrice}
                    onChangeText={setNewPrice}
                  />
                </View>

                <View style={styles.colField}>
                  <Text style={styles.inputLabel}>Stock inicial</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10"
                    placeholderTextColor="#9CA3AF"
                    keyboardType="number-pad"
                    value={newStock}
                    onChangeText={setNewStock}
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, savingProduct && styles.disabledBtn]}
                onPress={handleCreateProduct}
                disabled={savingProduct}
                activeOpacity={0.85}
              >
                {savingProduct ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitBtnText}>Guardar producto</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerTextContainer: {
    flex: 1,
    paddingRight: 12,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111827",
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 2,
  },
  primaryActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 6,
  },
  primaryActionBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  cartHeaderBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  cartBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  searchWrapper: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#111827",
  },
  categoriesWrapper: {
    paddingVertical: 12,
  },
  categoriesContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  categoryChipActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  categoryChipTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  listContentWithCartBar: {
    paddingBottom: 108,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000000",
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    gap: 8,
  },
  categoryTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    gap: 5,
  },
  categoryTagText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563EB",
  },
  badgesRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inactiveBadge: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  inactiveBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
  },
  stockBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  stockBadgeOk: {
    backgroundColor: "#ECFDF5",
  },
  stockBadgeEmpty: {
    backgroundColor: "#FEF2F2",
  },
  stockBadgeText: {
    fontSize: 12,
    fontWeight: "600",
  },
  stockBadgeTextOk: {
    color: "#047857",
  },
  stockBadgeTextEmpty: {
    color: "#B91C1C",
  },
  productTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
  },
  productDescription: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 4,
    lineHeight: 19,
  },
  cardBottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  productPrice: {
    fontSize: 19,
    fontWeight: "800",
    color: "#111827",
  },
  addToCartBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 6,
  },
  addToCartBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  cartQtyStepper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    paddingHorizontal: 4,
    paddingVertical: 3,
    gap: 10,
  },
  qtyStepperBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyStepperValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    minWidth: 18,
    textAlign: "center",
  },
  adminStockControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stockStepBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    alignItems: "center",
    justifyContent: "center",
  },
  stockValueBox: {
    minWidth: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  stockValueText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  floatingCartBar: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  floatingCartLabel: {
    fontSize: 12,
    color: "#D1D5DB",
  },
  floatingCartTotal: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 1,
  },
  checkoutTriggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  checkoutTriggerBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 56,
  },
  centerStateTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    marginTop: 12,
    textAlign: "center",
  },
  centerStateSubtitle: {
    fontSize: 13,
    color: "#4B5563",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "90%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#111827",
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    marginTop: 10,
    marginBottom: 8,
  },
  summaryCard: {
    backgroundColor: "#F3F4F6",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: 8,
  },
  checkoutItemRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  checkoutItemInfo: {
    flex: 1,
    paddingRight: 8,
  },
  checkoutItemTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  checkoutItemSub: {
    fontSize: 12,
    color: "#4B5563",
    marginTop: 2,
  },
  checkoutItemActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  miniStepBtn: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    alignItems: "center",
    justifyContent: "center",
  },
  miniStepQty: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
    minWidth: 16,
    textAlign: "center",
  },
  trashBtn: {
    padding: 4,
    marginLeft: 2,
  },
  transparentBreakdown: {
    paddingTop: 10,
    gap: 6,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  breakdownLabel: {
    fontSize: 13,
    color: "#4B5563",
  },
  breakdownValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
  },
  breakdownFree: {
    fontSize: 13,
    fontWeight: "600",
    color: "#059669",
  },
  breakdownTotalRow: {
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#D1D5DB",
  },
  breakdownTotalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  breakdownTotalValue: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
  },
  paymentOptionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    marginBottom: 10,
  },
  paymentOptionCardActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  paymentOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  paymentIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  paymentOptionText: {
    flex: 1,
  },
  paymentOptionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  paymentOptionSubtitle: {
    fontSize: 12,
    color: "#4B5563",
    marginTop: 2,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#9CA3AF",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOuterActive: {
    borderColor: "#2563EB",
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#2563EB",
  },
  paymentDetailsBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#DBEAFE",
    gap: 4,
  },
  sandboxCardLine: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
  },
  sandboxHint: {
    fontSize: 12,
    color: "#4B5563",
  },
  bankDetailLine: {
    fontSize: 13,
    color: "#111827",
  },
  bankDetailBold: {
    fontWeight: "700",
  },
  emptyCartModal: {
    alignItems: "center",
    paddingVertical: 40,
  },
  receiptBox: {
    backgroundColor: "#F3F4F6",
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
  },
  receiptIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#ECFDF5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  receiptHeading: {
    fontSize: 18,
    fontWeight: "800",
    color: "#111827",
    textAlign: "center",
  },
  receiptSubheading: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 2,
    textAlign: "center",
  },
  orderCodeBanner: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 10,
    padding: 10,
    marginTop: 14,
    alignItems: "center",
  },
  orderCodeLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#4B5563",
    letterSpacing: 0.8,
  },
  orderCodeValue: {
    fontSize: 16,
    fontWeight: "800",
    color: "#2563EB",
    marginTop: 2,
  },
  receiptDivider: {
    width: "100%",
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: 12,
  },
  receiptMetaRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  receiptMetaLabel: {
    fontSize: 12,
    color: "#4B5563",
  },
  receiptMetaValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#111827",
  },
  receiptItemRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  receiptItemName: {
    flex: 1,
    fontSize: 13,
    color: "#111827",
    paddingRight: 8,
  },
  receiptItemPrice: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
  },
  receiptTotalRow: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  receiptTotalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  receiptTotalValue: {
    fontSize: 20,
    fontWeight: "800",
    color: "#111827",
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#111827",
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#111827",
  },
  categoryInputSpacing: {
    marginTop: 8,
  },
  textArea: {
    minHeight: 80,
  },
  categorySelectorGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  categoryOptionChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F3F4F6",
  },
  categoryOptionChipSelected: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  categoryOptionText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  categoryOptionTextSelected: {
    color: "#FFFFFF",
  },
  twoColRow: {
    flexDirection: "row",
    gap: 12,
  },
  colField: {
    flex: 1,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#2563EB",
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 18,
    marginBottom: 12,
    gap: 8,
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  disabledBtn: {
    opacity: 0.5,
  },
});

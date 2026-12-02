import React, { useState } from 'react';
import { StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { Text, View } from '@/components/Themed';
import { useRole } from '@/context/RoleContext';
import { ShoppingBag, Plus, Trash2, CheckCircle, Cpu, HardDrive, Monitor, Headphones } from 'lucide-react-native';

interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  description: string;
}

const initialProducts: Product[] = [
  { id: 'PROD-101', name: 'SSD NVMe M.2 1TB Kingston KC3000', category: 'Almacenamiento', price: 85.00, stock: 5, description: 'Lectura hasta 7000 MB/s, ideal para gaming y edición.' },
  { id: 'PROD-102', name: 'Memoria RAM 16GB DDR4 3200MHz Corsair Vengeance', category: 'Memorias', price: 48.00, stock: 12, description: 'Disipador de aluminio negro, alto rendimiento.' },
  { id: 'PROD-103', name: 'Pasta Térmica Thermal Grizzly Kryonaut 1g', category: 'Mantenimiento', price: 14.50, stock: 20, description: 'Máxima conductividad térmica para CPUs y GPUs entusiastas.' },
  { id: 'PROD-104', name: 'Kit Teclado Mecánico + Mouse Gamer RGB Redragon', category: 'Periféricos', price: 55.00, stock: 4, description: 'Switches red silenciosos, retroiluminación customizable.' },
];

export default function StoreScreen() {
  const { role } = useRole();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [cart, setCart] = useState<Product[]>([]);

  const addToCart = (product: Product) => {
    setCart(prev => [...prev, product]);
    Alert.alert('Carrito', `${product.name} agregado al carrito.`);
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };

  const totalCart = cart.reduce((sum, item) => sum + item.price, 0);

  const handleCheckout = () => {
    Alert.alert(
      'Pago Exitoso (Simulado)',
      `Has procesado tu compra por $${totalCart.toFixed(2)} USD. Gracias por comprar en Gamis Tech.`,
      [{ text: 'OK', onPress: () => setCart([]) }]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.headerBanner}>
        <ShoppingBag size={28} color="#3b82f6" />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <Text style={styles.headerTitle}>Tienda Tech & Componentes</Text>
          <Text style={styles.headerDesc}>
            Hardware garantizado, accesorios gamer y refacciones con pago transparente.
          </Text>
        </View>
      </View>

      {role === 'admin' && (
        <Pressable 
          style={styles.adminAddButton}
          onPress={() => Alert.alert('Gestión de Stock', 'Modal para agregar nuevo producto al inventario (Simulado).')}>
          <Plus size={18} color="#fff" />
          <Text style={styles.adminAddButtonText}>Agregar Producto al Inventario</Text>
        </Pressable>
      )}

      {cart.length > 0 && (
        <View style={styles.cartCard}>
          <Text style={styles.cartTitle}>🛒 Tu Carrito ({cart.length} ítems)</Text>
          {cart.map((item, index) => (
            <View key={index} style={styles.cartItemRow}>
              <Text style={{ flex: 1, fontSize: 13, color: '#1e293b' }}>{item.name}</Text>
              <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#0f172a', marginRight: 10 }}>${item.price.toFixed(2)}</Text>
              <Pressable onPress={() => removeFromCart(index)}>
                <Trash2 size={16} color="#ef4444" />
              </Pressable>
            </View>
          ))}
          <View style={styles.cartTotalRow}>
            <Text style={styles.cartTotalLabel}>Total a Pagar:</Text>
            <Text style={styles.cartTotalValue}>${totalCart.toFixed(2)} USD</Text>
          </View>
          <Pressable style={styles.checkoutButton} onPress={handleCheckout}>
            <CheckCircle size={18} color="#fff" style={{ marginRight: 6 }} />
            <Text style={styles.checkoutButtonText}>Proceder al Pago Transparente</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.sectionTitle}>Catálogo Disponible</Text>

      <View style={styles.grid}>
        {products.map(product => (
          <View key={product.id} style={styles.productCard}>
            <View style={styles.productCategoryBadge}>
              <Text style={styles.productCategoryText}>{product.category}</Text>
            </View>
            <Text style={styles.productName}>{product.name}</Text>
            <Text style={styles.productDesc}>{product.description}</Text>
            
            <View style={styles.productFooter}>
              <View>
                <Text style={styles.productPrice}>${product.price.toFixed(2)}</Text>
                <Text style={styles.productStock}>Stock: {product.stock} un.</Text>
              </View>
              <Pressable 
                style={styles.buyButton}
                onPress={() => addToCart(product)}>
                <Text style={styles.buyButtonText}>Agregar</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  headerBanner: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  headerDesc: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
    lineHeight: 18,
  },
  adminAddButton: {
    backgroundColor: '#0f172a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  adminAddButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
    marginLeft: 8,
  },
  cartCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  cartTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1e40af',
    marginBottom: 10,
  },
  cartItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#dbeafe',
  },
  cartTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 12,
  },
  cartTotalLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1e3a8a',
  },
  cartTotalValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  checkoutButton: {
    backgroundColor: '#2563eb',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  checkoutButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  productCard: {
    backgroundColor: '#ffffff',
    width: '48%',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
    justifyContent: 'space-between',
  },
  productCategoryBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 8,
  },
  productCategoryText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#475569',
  },
  productName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 4,
  },
  productDesc: {
    fontSize: 11,
    color: '#64748b',
    lineHeight: 15,
    marginBottom: 12,
  },
  productFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 8,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2563eb',
  },
  productStock: {
    fontSize: 10,
    color: '#64748b',
  },
  buyButton: {
    backgroundColor: '#3b82f6',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  buyButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
});

import React from 'react';
import { StyleSheet, ScrollView, Pressable, Image } from 'react-native';
import { Text, View } from '@/components/Themed';
import { useRole } from '@/context/RoleContext';
import { Wrench, ShoppingBag, MessageSquare, ArrowRight, ShieldAlert, CheckCircle2, Cpu, Laptop, Sparkles } from 'lucide-react-native';
import { useRouter } from 'expo-router';

export default function HomeScreen() {
  const { role } = useRole();
  const router = useRouter();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      {/* Banner de Bienvenida y Rol */}
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View>
            <Text style={styles.heroSubtitle}>
              {role === 'admin' ? 'panel de administración' : 'centro de reparación & tienda tech'}
            </Text>
            <Text style={styles.heroTitle}>
              {role === 'admin' ? 'Hola, Administrador 👨‍💻' : '¡Hola, Carlos! 👋'}
            </Text>
          </View>
          <View style={[styles.roleBadge, { backgroundColor: role === 'admin' ? '#fee2e2' : '#dbeafe' }]}>
            <Text style={[styles.roleBadgeText, { color: role === 'admin' ? '#991b1b' : '#1e40af' }]}>
              {role === 'admin' ? 'Admin' : 'Cliente'}
            </Text>
          </View>
        </View>

        <Text style={styles.heroDesc}>
          {role === 'admin'
            ? 'Tienes 3 reparaciones pendientes de aprobación, 2 chats nuevos y 1 alerta de stock bajo en la tienda.'
            : 'Tu laptop ASUS ROG Strix está en fase de "Reemplazo de Pasta Térmica y Limpieza Profunda". 85% completado.'}
        </Text>

        {role === 'client' && (
          <Pressable 
            style={styles.actionButton}
            onPress={() => router.push('/(tabs)/maintenance')}>
            <Text style={styles.actionButtonText}>Ver Estado en Tiempo Real</Text>
            <ArrowRight size={18} color="#fff" />
          </Pressable>
        )}

        {role === 'admin' && (
          <Pressable 
            style={[styles.actionButton, { backgroundColor: '#ef4444' }]}
            onPress={() => router.push('/(tabs)/maintenance')}>
            <Text style={styles.actionButtonText}>Gestionar Reparaciones</Text>
            <ArrowRight size={18} color="#fff" />
          </Pressable>
        )}
      </View>

      {/* Asistente IA Gamis Banner */}
      <View style={styles.aiBanner}>
        <View style={styles.aiHeader}>
          <Sparkles size={22} color="#8b5cf6" />
          <Text style={styles.aiTitle}>Asistente IA Gamis</Text>
        </View>
        <Text style={styles.aiText}>
          ¿Tu PC se apaga sola o hace ruido extraño? Pregúntale a nuestra IA experta en diagnóstico de hardware y software.
        </Text>
        <Pressable 
          style={styles.aiButton}
          onPress={() => router.push('/(tabs)/chat')}>
          <Text style={styles.aiButtonText}>Abrir Chat con IA</Text>
        </Pressable>
      </View>

      {/* Estado Rápido / Estadísticas */}
      <Text style={styles.sectionTitle}>
        {role === 'admin' ? 'Métricas Rápidas de Hoy' : 'Tus Equipos Registrados'}
      </Text>

      {role === 'client' ? (
        <View style={styles.card}>
          <View style={styles.cardRow}>
            <Laptop size={24} color="#3b82f6" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.deviceTitle}>ASUS ROG Strix G15</Text>
              <Text style={styles.deviceSubtitle}>Sintoma: Calentamiento extremo y pantallazo azul</Text>
            </View>
            <View style={styles.statusBadge}>
              <Text style={styles.statusText}>En Proceso</Text>
            </View>
          </View>
          <View style={styles.separator} />
          <View style={styles.progressContainer}>
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: '85%' }]} />
            </View>
            <Text style={styles.progressText}>85% - Pruebas de estrés final</Text>
          </View>
        </View>
      ) : (
        <View style={styles.adminStatsGrid}>
          <View style={styles.statCard}>
            <Text style={styles.statNumber}>12</Text>
            <Text style={styles.statLabel}>Equipos en Taller</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: '#eab308' }]}>3</Text>
            <Text style={styles.statLabel}>Por Aprobar</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: '#22c55e' }]}>8</Text>
            <Text style={styles.statLabel}>Listos para Retiro</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={[styles.statNumber, { color: '#ef4444' }]}>1</Text>
            <Text style={styles.statLabel}>Stock Bajo</Text>
          </View>
        </View>
      )}

      {/* Promociones / Componentes destacados */}
      <Text style={styles.sectionTitle}>Promociones & Componentes Tech</Text>
      <View style={styles.promoCard}>
        <Cpu size={32} color="#f97316" />
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={styles.promoTitle}>Mantenimiento Preventivo Gamer</Text>
          <Text style={styles.promoDesc}>Limpieza profunda + Cambio de Pasta Térmica Thermal Grizzly Kryonaut por solo $35.00</Text>
        </View>
        <Pressable 
          style={styles.promoButton}
          onPress={() => router.push('/(tabs)/store')}>
          <Text style={styles.promoButtonText}>Ver Tienda</Text>
        </Pressable>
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
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
    marginBottom: 16,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  heroSubtitle: {
    fontSize: 12,
    textTransform: 'uppercase',
    color: '#64748b',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0f172a',
    marginTop: 2,
  },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  heroDesc: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 20,
    marginBottom: 16,
  },
  actionButton: {
    backgroundColor: '#3b82f6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  actionButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
    marginRight: 8,
  },
  aiBanner: {
    backgroundColor: '#f3e8ff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  aiTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#6b21a8',
    marginLeft: 8,
  },
  aiText: {
    fontSize: 13,
    color: '#581c87',
    lineHeight: 18,
    marginBottom: 12,
  },
  aiButton: {
    backgroundColor: '#8b5cf6',
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  aiButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 13,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 12,
    marginTop: 4,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deviceTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  deviceSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  statusBadge: {
    backgroundColor: '#fef9c3',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusText: {
    color: '#854d0e',
    fontSize: 11,
    fontWeight: 'bold',
  },
  separator: {
    height: 1,
    backgroundColor: '#f1f5f9',
    marginVertical: 12,
  },
  progressContainer: {
    marginTop: 4,
  },
  progressBar: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  adminStatsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statCard: {
    backgroundColor: '#ffffff',
    width: '48%',
    padding: 16,
    borderRadius: 14,
    marginBottom: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#3b82f6',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  promoCard: {
    backgroundColor: '#fff7ed',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ffedd5',
  },
  promoTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#9a3412',
  },
  promoDesc: {
    fontSize: 12,
    color: '#c2410c',
    marginTop: 2,
    lineHeight: 16,
  },
  promoButton: {
    backgroundColor: '#f97316',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginLeft: 8,
  },
  promoButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
});

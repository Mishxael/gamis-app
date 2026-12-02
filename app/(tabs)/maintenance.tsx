import React, { useState } from 'react';
import { StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { Text, View } from '@/components/Themed';
import { useRole } from '@/context/RoleContext';
import { Wrench, CheckCircle2, AlertTriangle, Clock, ShieldCheck, XCircle, Plus } from 'lucide-react-native';

interface RepairTicket {
  id: string;
  device: string;
  clientName: string;
  issue: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'received' | 'diagnosing' | 'waiting_approval' | 'repairing' | 'testing' | 'completed';
  progress: number;
  estimatedCost: number;
  approved: boolean;
  diagnosedFaults: { title: string; cost: number; approved: boolean }[];
}

const initialTickets: RepairTicket[] = [
  {
    id: 'REP-2026-001',
    device: 'ASUS ROG Strix G15 (Laptop)',
    clientName: 'Carlos Mendoza',
    issue: 'Calentamiento extremo y pantallazos azules bajo carga.',
    severity: 'high',
    status: 'repairing',
    progress: 85,
    estimatedCost: 65.00,
    approved: true,
    diagnosedFaults: [
      { title: 'Limpieza profunda de ventiladores y disipador', cost: 25.00, approved: true },
      { title: 'Reemplazo de pasta térmica Thermal Grizzly', cost: 40.00, approved: true },
    ],
  },
  {
    id: 'REP-2026-002',
    device: 'PC Gamer Custom (Intel i7 / RTX 3070)',
    clientName: 'Ana Gomez',
    issue: 'No da video y parpadea LED de DRAM.',
    severity: 'critical',
    status: 'waiting_approval',
    progress: 40,
    estimatedCost: 120.00,
    approved: false,
    diagnosedFaults: [
      { title: 'Diagnóstico avanzado de placa madre y slots RAM', cost: 30.00, approved: true },
      { title: 'Reemplazo de módulo de memoria RAM 16GB DDR4 Corsair Vengeance', cost: 90.00, approved: false },
    ],
  },
];

export default function MaintenanceScreen() {
  const { role } = useRole();
  const [tickets, setTickets] = useState<RepairTicket[]>(initialTickets);

  const handleApproveFault = (ticketId: string, faultIndex: number) => {
    setTickets(prev =>
      prev.map(t => {
        if (t.id === ticketId) {
          const updatedFaults = [...t.diagnosedFaults];
          updatedFaults[faultIndex].approved = !updatedFaults[faultIndex].approved;
          const allApproved = updatedFaults.every(f => f.approved);
          return {
            ...t,
            diagnosedFaults: updatedFaults,
            approved: allApproved,
            status: allApproved ? 'repairing' : 'waiting_approval',
          };
        }
        return t;
      })
    );
    Alert.alert('Actualizado', 'Has modificado la aprobación del repuesto/servicio.');
  };

  const getSeverityBadge = (severity: RepairTicket['severity']) => {
    switch (severity) {
      case 'critical':
        return { bg: '#fee2e2', color: '#991b1b', label: 'Crítico' };
      case 'high':
        return { bg: '#ffedd5', color: '#c2410c', label: 'Alto' };
      case 'medium':
        return { bg: '#fef9c3', color: '#854d0e', label: 'Medio' };
      default:
        return { bg: '#f1f5f9', color: '#475569', label: 'Bajo' };
    }
  };

  const getStatusLabel = (status: RepairTicket['status']) => {
    switch (status) {
      case 'received': return 'Equipo Recibido';
      case 'diagnosing': return 'En Diagnóstico';
      case 'waiting_approval': return 'Esperando Aprobación';
      case 'repairing': return 'En Reparación';
      case 'testing': return 'Pruebas de Calidad';
      case 'completed': return 'Reparación Completada';
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.headerBanner}>
        <Wrench size={28} color="#3b82f6" />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <Text style={styles.headerTitle}>Revisión y Mantenimiento</Text>
          <Text style={styles.headerDesc}>
            {role === 'admin'
              ? 'Administra los reportes de falla, severidad y presupuesto para los clientes.'
              : 'Seguimiento en tiempo real de tus equipos en taller y aprobación transparente de presupuestos.'}
          </Text>
        </View>
      </View>

      {role === 'admin' && (
        <Pressable 
          style={styles.newTicketButton}
          onPress={() => Alert.alert('Nuevo Ticket', 'Formulario para registrar un equipo nuevo en taller (Simulado).')}>
          <Plus size={20} color="#fff" />
          <Text style={styles.newTicketButtonText}>Registrar Nuevo Equipo en Taller</Text>
        </Pressable>
      )}

      {tickets.map(ticket => {
        const sev = getSeverityBadge(ticket.severity);
        return (
          <View key={ticket.id} style={styles.ticketCard}>
            <View style={styles.ticketTopRow}>
              <View>
                <Text style={styles.ticketId}>{ticket.id}</Text>
                <Text style={styles.deviceTitle}>{ticket.device}</Text>
                {role === 'admin' && (
                  <Text style={styles.clientName}>Cliente: {ticket.clientName}</Text>
                )}
              </View>
              <View style={[styles.severityBadge, { backgroundColor: sev.bg }]}>
                <Text style={[styles.severityText, { color: sev.color }]}>{sev.label}</Text>
              </View>
            </View>

            <Text style={styles.issueText}>Sintoma: {ticket.issue}</Text>

            <View style={styles.statusBox}>
              <Clock size={16} color="#3b82f6" />
              <Text style={styles.statusBoxText}>Estado: {getStatusLabel(ticket.status)}</Text>
            </View>

            {/* Barra de progreso */}
            <View style={styles.progressSection}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressLabel}>Progreso del Taller</Text>
                <Text style={styles.progressPercent}>{ticket.progress}%</Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${ticket.progress}%` }]} />
              </View>
            </View>

            {/* Reporte de fallas y cotización desglosada */}
            <Text style={styles.faultsTitle}>Reporte Técnico & Presupuesto Desglosado:</Text>
            {ticket.diagnosedFaults.map((fault, index) => (
              <View key={index} style={styles.faultRow}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text style={styles.faultName}>{fault.title}</Text>
                  <Text style={styles.faultCost}>${fault.cost.toFixed(2)} USD</Text>
                </View>
                <Pressable
                  style={[
                    styles.approvalButton,
                    { backgroundColor: fault.approved ? '#22c55e' : '#e2e8f0' },
                  ]}
                  onPress={() => handleApproveFault(ticket.id, index)}>
                  {fault.approved ? (
                    <>
                      <CheckCircle2 size={14} color="#fff" style={{ marginRight: 4 }} />
                      <Text style={styles.approvalButtonTextActive}>Aprobado</Text>
                    </>
                  ) : (
                    <Text style={styles.approvalButtonTextInactive}>Aprobar</Text>
                  )}
                </Pressable>
              </View>
            ))}

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Estimado:</Text>
              <Text style={styles.totalValue}>
                ${ticket.diagnosedFaults
                  .filter(f => f.approved)
                  .reduce((sum, f) => sum + f.cost, 0)
                  .toFixed(2)}{' '}
                USD
              </Text>
            </View>
          </View>
        );
      })}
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
  newTicketButton: {
    backgroundColor: '#3b82f6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  newTicketButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
    marginLeft: 8,
  },
  ticketCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  ticketId: {
    fontSize: 12,
    fontWeight: '700',
    color: '#3b82f6',
    marginBottom: 2,
  },
  deviceTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  clientName: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  severityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  severityText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  issueText: {
    fontSize: 13,
    color: '#334155',
    marginBottom: 12,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eff6ff',
    padding: 10,
    borderRadius: 8,
    marginBottom: 14,
  },
  statusBoxText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1e40af',
    marginLeft: 8,
  },
  progressSection: {
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  progressPercent: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: 'bold',
  },
  progressBarBg: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#3b82f6',
    borderRadius: 4,
  },
  faultsTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: 8,
  },
  faultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
  },
  faultName: {
    fontSize: 13,
    color: '#1e293b',
    fontWeight: '500',
  },
  faultCost: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '700',
    marginTop: 2,
  },
  approvalButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  approvalButtonTextActive: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  approvalButtonTextInactive: {
    color: '#475569',
    fontSize: 12,
    fontWeight: 'bold',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#22c55e',
  },
});

import {
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Landmark,
  Plus,
  PlusCircle,
  User,
  Wallet,
  Wrench,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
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

type Severity = "Bajo" | "Medio" | "Alto" | "Crítico";

interface Profile {
  id: string;
  full_name?: string | null;
  name?: string | null;
  email?: string | null;
  role?: string | null;
}

interface RepairIssue {
  id: string;
  repair_id: string;
  title: string;
  description: string | null;
  severity: Severity;
  cost: number;
  approved: boolean;
  created_at?: string;
}

interface Repair {
  id: string;
  user_id?: string;
  client_id?: string;
  device_name?: string;
  brand_model?: string;
  status: string;
  progress: number;
  notes?: string | null;
  technician_notes?: string | null;
  created_at?: string;
  repair_issues?: RepairIssue[];
}

interface ProgressStep {
  label: string;
  status: string;
  progress: number;
}

const PROGRESS_STEPS: ProgressStep[] = [
  { label: "10% Recibido", status: "Recibido", progress: 10 },
  { label: "35% Diagnóstico", status: "En diagnóstico", progress: 35 },
  { label: "65% Reparando", status: "En reparación", progress: 65 },
  { label: "85% Pruebas", status: "En pruebas", progress: 85 },
  { label: "100% Listo", status: "Listo para entrega", progress: 100 },
];

const SEVERITIES: Severity[] = ["Bajo", "Medio", "Alto", "Crítico"];

const SEVERITY_COLORS: Record<
  Severity,
  { bg: string; text: string; border: string }
> = {
  Bajo: { bg: "#ECFDF5", text: "#047857", border: "#A7F3D0" },
  Medio: { bg: "#FFFBEB", text: "#B45309", border: "#FDE68A" },
  Alto: { bg: "#FFF7ED", text: "#C2410C", border: "#FED7AA" },
  Crítico: { bg: "#FEF2F2", text: "#B91C1C", border: "#FECACA" },
};

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

const getProfileDisplayName = (profile?: Profile | null): string => {
  if (!profile) return "Cliente asignado";
  return (
    profile.full_name || profile.name || profile.email || "Cliente sin nombre"
  );
};

const formatCurrency = (amount: number): string => {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  return `$${safeValue.toFixed(2)}`;
};

export default function MaintenanceScreen() {
  const { role } = useRole();
  const isAdmin = String(role || "").toLowerCase() === "admin";

  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [updatingRepairId, setUpdatingRepairId] = useState<string | null>(null);
  const [approvingIssueId, setApprovingIssueId] = useState<string | null>(null);

  const [newRepairModalVisible, setNewRepairModalVisible] =
    useState<boolean>(false);
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [deviceName, setDeviceName] = useState<string>("");
  const [deviceNotes, setDeviceNotes] = useState<string>("");
  const [submittingRepair, setSubmittingRepair] = useState<boolean>(false);

  const [issueModalVisible, setIssueModalVisible] = useState<boolean>(false);
  const [activeRepairForIssue, setActiveRepairForIssue] =
    useState<Repair | null>(null);
  const [issueTitle, setIssueTitle] = useState<string>("");
  const [issueDescription, setIssueDescription] = useState<string>("");
  const [issueSeverity, setIssueSeverity] = useState<Severity>("Medio");
  const [issueCost, setIssueCost] = useState<string>("");
  const [submittingIssue, setSubmittingIssue] = useState<boolean>(false);

  // Modal de pago de reparación (Cliente)
  const [payRepairTarget, setPayRepairTarget] = useState<{
    repair: Repair;
    amount: number;
  } | null>(null);
  const [payMethod, setPayMethod] = useState<"card" | "transfer">("card");
  const [payReceiptRef, setPayReceiptRef] = useState<string>("");
  const [processingRepairPay, setProcessingRepairPay] =
    useState<boolean>(false);
  const [paidRepairIds, setPaidRepairIds] = useState<Record<string, string>>(
    {},
  );

  const profileMap = useMemo(() => {
    const map: Record<string, Profile> = {};
    profiles.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [profiles]);

  const fetchData = useCallback(
    async (showLoader = false) => {
      if (showLoader) setLoading(true);
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError) throw userError;
        if (!user) {
          setRepairs([]);
          return;
        }

        if (isAdmin) {
          const [repairsRes, profilesRes] = await Promise.all([
            supabase
              .from("repairs")
              .select("*, repair_issues(*)")
              .order("created_at", { ascending: false }),
            supabase.from("profiles").select("*"),
          ]);

          if (repairsRes.error) throw repairsRes.error;
          if (profilesRes.error) throw profilesRes.error;

          const formattedRepairs: Repair[] = (repairsRes.data || []).map(
            (item: any) => ({
              ...item,
              progress: Number(item.progress ?? 0),
              repair_issues: (item.repair_issues || []).sort(
                (a: RepairIssue, b: RepairIssue) =>
                  String(b.created_at || "").localeCompare(
                    String(a.created_at || ""),
                  ),
              ),
            }),
          );

          setRepairs(formattedRepairs);
          setProfiles((profilesRes.data as Profile[]) || []);
        } else {
          const { data, error } = await supabase
            .from("repairs")
            .select("*, repair_issues(*)")
            .order("created_at", { ascending: false });

          if (error) throw error;

          const formattedRepairs: Repair[] = (data || []).map((item: any) => ({
            ...item,
            progress: Number(item.progress ?? 0),
            repair_issues: (item.repair_issues || []).sort(
              (a: RepairIssue, b: RepairIssue) =>
                String(b.created_at || "").localeCompare(
                  String(a.created_at || ""),
                ),
            ),
          }));

          setRepairs(formattedRepairs);
        }
      } catch (err: any) {
        notify(
          "Error al cargar datos",
          err?.message || "No se pudo conectar con Supabase.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  useEffect(() => {
    const channel = supabase
      .channel(`maintenance-realtime-${isAdmin ? "admin" : "client"}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "repairs" },
        () => {
          fetchData(false);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "repair_issues" },
        () => {
          fetchData(false);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData, isAdmin]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData(false);
  }, [fetchData]);

  const handleApproveIssue = async (issue: RepairIssue) => {
    setApprovingIssueId(issue.id);
    try {
      const { error } = await supabase
        .from("repair_issues")
        .update({ approved: true })
        .eq("id", issue.id);

      if (error) throw error;

      setRepairs((prev) =>
        prev.map((repair) =>
          repair.id === issue.repair_id
            ? {
                ...repair,
                repair_issues: (repair.repair_issues || []).map((item) =>
                  item.id === issue.id ? { ...item, approved: true } : item,
                ),
              }
            : repair,
        ),
      );
    } catch (err: any) {
      notify("Error", err?.message || "No se pudo aprobar la falla.");
    } finally {
      setApprovingIssueId(null);
    }
  };

  const handleQuickProgressUpdate = async (
    repairId: string,
    step: ProgressStep,
  ) => {
    setUpdatingRepairId(repairId);
    try {
      const { error } = await supabase
        .from("repairs")
        .update({
          progress: step.progress,
          status: step.status,
        })
        .eq("id", repairId);

      if (error) throw error;

      setRepairs((prev) =>
        prev.map((item) =>
          item.id === repairId
            ? { ...item, progress: step.progress, status: step.status }
            : item,
        ),
      );
    } catch (err: any) {
      notify("Error", err?.message || "No se pudo actualizar el progreso.");
    } finally {
      setUpdatingRepairId(null);
    }
  };

  const handleCreateRepair = async () => {
    if (isAdmin && !selectedClientId) {
      notify(
        "Falta cliente",
        "Selecciona un cliente para registrar el equipo.",
      );
      return;
    }
    if (!deviceName.trim()) {
      notify("Falta equipo", "Ingresa el nombre o modelo del equipo.");
      return;
    }

    setSubmittingRepair(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const targetUserId = isAdmin ? selectedClientId : user?.id;
      if (!targetUserId) {
        notify("Sesión requerida", "Inicia sesión para continuar.");
        return;
      }

      const payload: Record<string, any> = {
        user_id: targetUserId,
        client_id: targetUserId,
        device_name: deviceName.trim(),
        status: isAdmin ? "Recibido" : "Solicitud Pendiente",
        progress: isAdmin ? 10 : 0,
      };

      if (deviceNotes.trim()) {
        payload.notes = deviceNotes.trim();
      }

      const { error } = await supabase.from("repairs").insert([payload]);
      if (error) throw error;

      setNewRepairModalVisible(false);
      setSelectedClientId("");
      setDeviceName("");
      setDeviceNotes("");
      await fetchData(false);
    } catch (err: any) {
      notify(
        "Error al registrar",
        err?.message || "No se pudo guardar el equipo.",
      );
    } finally {
      setSubmittingRepair(false);
    }
  };

  const openAddIssueModal = (repair: Repair) => {
    setActiveRepairForIssue(repair);
    setIssueTitle("");
    setIssueDescription("");
    setIssueSeverity("Medio");
    setIssueCost("");
    setIssueModalVisible(true);
  };

  const handleCreateIssue = async () => {
    if (!activeRepairForIssue) return;
    if (!issueTitle.trim()) {
      notify("Falta título", "Ingresa el título de la falla encontrada.");
      return;
    }

    const parsedCost = parseFloat(issueCost.replace(",", "."));
    if (Number.isNaN(parsedCost) || parsedCost < 0) {
      notify("Costo inválido", "Ingresa un costo numérico válido (ej. 45.00).");
      return;
    }

    setSubmittingIssue(true);
    try {
      const { error } = await supabase.from("repair_issues").insert([
        {
          repair_id: activeRepairForIssue.id,
          title: issueTitle.trim(),
          description: issueDescription.trim() || null,
          severity: issueSeverity,
          cost: parsedCost,
          approved: false,
        },
      ]);

      if (error) throw error;

      setIssueModalVisible(false);
      setActiveRepairForIssue(null);
      await fetchData(false);
    } catch (err: any) {
      notify(
        "Error al agregar falla",
        err?.message || "No se pudo registrar la falla.",
      );
    } finally {
      setSubmittingIssue(false);
    }
  };

  const handleConfirmRepairPayment = async () => {
    if (!payRepairTarget) return;
    if (payMethod === "transfer" && !payReceiptRef.trim()) {
      notify(
        "Falta comprobante",
        "Ingresa el número de comprobante o referencia de tu transferencia.",
      );
      return;
    }

    setProcessingRepairPay(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) return;

      const clientName =
        session.user.user_metadata?.full_name ||
        session.user.email?.split("@")[0] ||
        "Cliente";
      const clientEmail = session.user.email ?? "";
      const device =
        payRepairTarget.repair.device_name ||
        payRepairTarget.repair.brand_model ||
        "Equipo en taller";

      const code = `REP-${payMethod === "card" ? "CARD" : "TRF"}-${Math.floor(
        1000 + Math.random() * 9000,
      )}`;

      const { error } = await supabase.from("store_orders").insert({
        order_code: code,
        user_id: uid,
        client_name: clientName,
        client_email: clientEmail,
        items: [
          {
            id: payRepairTarget.repair.id,
            name: `Servicio Técnico: ${device}`,
            price: payRepairTarget.amount,
            quantity: 1,
          },
        ],
        total: payRepairTarget.amount,
        payment_method: payMethod,
        receipt_reference:
          payMethod === "transfer" ? payReceiptRef.trim() : "VISA •••• 4242",
        status: payMethod === "card" ? "approved" : "pending_verification",
      });

      if (error) {
        notify("Error al registrar pago", error.message);
        return;
      }

      setPaidRepairIds((prev) => ({
        ...prev,
        [payRepairTarget.repair.id]: code,
      }));
      setPayReceiptRef("");
      setPayRepairTarget(null);
      notify(
        "Pago registrado",
        payMethod === "card"
          ? `Pago aprobado (${code}). Puedes retirar tu equipo en tienda.`
          : `Comprobante ${code} enviado a verificación del administrador.`,
      );
    } finally {
      setProcessingRepairPay(false);
    }
  };

  const clientProfiles = useMemo(() => {
    const onlyClients = profiles.filter(
      (p) => String(p.role || "").toLowerCase() !== "admin",
    );
    return onlyClients.length > 0 ? onlyClients : profiles;
  }, [profiles]);

  const renderIssueCard = (issue: RepairIssue) => {
    const severityStyle =
      SEVERITY_COLORS[issue.severity] || SEVERITY_COLORS.Medio;
    const isApproving = approvingIssueId === issue.id;

    return (
      <View key={issue.id} style={styles.issueCard}>
        <View style={styles.issueHeader}>
          <Text style={styles.issueTitle} numberOfLines={2}>
            {issue.title}
          </Text>
          <View
            style={[
              styles.severityBadge,
              {
                backgroundColor: severityStyle.bg,
                borderColor: severityStyle.border,
              },
            ]}
          >
            <Text style={[styles.severityText, { color: severityStyle.text }]}>
              {issue.severity}
            </Text>
          </View>
        </View>

        {!!issue.description && (
          <Text style={styles.issueDescription}>{issue.description}</Text>
        )}

        <View style={styles.issueFooter}>
          <Text style={styles.issueCost}>
            {formatCurrency(Number(issue.cost))}
          </Text>

          {issue.approved ? (
            <View style={styles.approvedBadge}>
              <CheckCircle2 size={16} color="#059669" />
              <Text style={styles.approvedBadgeText}>Aprobado</Text>
            </View>
          ) : isAdmin ? (
            <View style={styles.pendingBadge}>
              <Clock size={15} color="#B45309" />
              <Text style={styles.pendingBadgeText}>Pendiente de cliente</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={[
                styles.approveButton,
                isApproving && styles.buttonDisabled,
              ]}
              onPress={() => handleApproveIssue(issue)}
              disabled={isApproving}
              activeOpacity={0.8}
            >
              {isApproving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Check size={16} color="#FFFFFF" />
                  <Text style={styles.approveButtonText}>Aprobar</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderRepairCard = (repair: Repair) => {
    const issues = repair.repair_issues || [];
    const safeProgress = Math.max(
      0,
      Math.min(100, Number(repair.progress || 0)),
    );
    const approvedTotal = issues
      .filter((i) => i.approved)
      .reduce((acc, item) => acc + Number(item.cost || 0), 0);
    const pendingTotal = issues
      .filter((i) => !i.approved)
      .reduce((acc, item) => acc + Number(item.cost || 0), 0);

    const ownerId = repair.user_id || repair.client_id || "";
    const clientProfile = profileMap[ownerId];
    const isUpdatingThis = updatingRepairId === repair.id;
    const displayDevice =
      repair.device_name || repair.brand_model || "Equipo en taller";
    const displayNotes = repair.notes || repair.technician_notes;
    const isPendingRequest =
      String(repair.status || "")
        .toLowerCase()
        .includes("solicitud") && safeProgress === 0;
    const paidCode = paidRepairIds[repair.id];

    return (
      <View key={repair.id} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Text style={styles.cardTitle}>{displayDevice}</Text>
            {isAdmin && (
              <View style={styles.clientRow}>
                <User size={14} color="#6B7280" />
                <Text style={styles.clientName}>
                  {getProfileDisplayName(clientProfile)}
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.statusPill,
              safeProgress >= 100 && styles.statusPillDone,
              isPendingRequest && styles.statusPillPendingReq,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                safeProgress >= 100 && styles.statusPillTextDone,
                isPendingRequest && styles.statusPillTextPendingReq,
              ]}
            >
              {repair.status || "En proceso"}
            </Text>
          </View>
        </View>

        {!!displayNotes && <Text style={styles.notesText}>{displayNotes}</Text>}

        <View style={styles.progressSection}>
          <View style={styles.progressLabelRow}>
            <Text style={styles.progressLabel}>Progreso de reparación</Text>
            <View style={styles.progressPercentRow}>
              {isUpdatingThis && (
                <ActivityIndicator
                  size="small"
                  color="#2563EB"
                  style={{ marginRight: 6 }}
                />
              )}
              <Text style={styles.progressPercent}>{safeProgress}%</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${safeProgress}%`,
                  backgroundColor: safeProgress >= 100 ? "#10B981" : "#2563EB",
                },
              ]}
            />
          </View>
        </View>

        {isAdmin && (
          <View style={styles.quickActionsSection}>
            {isPendingRequest && (
              <TouchableOpacity
                style={[
                  styles.submitModalButton,
                  {
                    backgroundColor: "#059669",
                    marginTop: 0,
                    marginBottom: 12,
                    paddingVertical: 11,
                  },
                ]}
                onPress={() =>
                  handleQuickProgressUpdate(repair.id, PROGRESS_STEPS[0])
                }
                disabled={isUpdatingThis}
              >
                <Text style={styles.submitModalButtonText}>
                  Aceptar solicitud en Taller (10% Recibido)
                </Text>
              </TouchableOpacity>
            )}

            <Text style={styles.sectionSubLabel}>Actualizar avance rápido</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickButtonsRow}
            >
              {PROGRESS_STEPS.map((step) => {
                const isActive = safeProgress === step.progress;
                return (
                  <TouchableOpacity
                    key={step.label}
                    style={[
                      styles.quickStepChip,
                      isActive && styles.quickStepChipActive,
                    ]}
                    onPress={() => handleQuickProgressUpdate(repair.id, step)}
                    disabled={isUpdatingThis}
                  >
                    <Text
                      style={[
                        styles.quickStepChipText,
                        isActive && styles.quickStepChipTextActive,
                      ]}
                    >
                      {step.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={styles.issuesSection}>
          <View style={styles.issuesHeaderRow}>
            <Text style={styles.sectionTitle}>
              Fallas detectadas ({issues.length})
            </Text>
            {isAdmin && (
              <TouchableOpacity
                style={styles.addIssueInlineButton}
                onPress={() => openAddIssueModal(repair)}
              >
                <PlusCircle size={16} color="#2563EB" />
                <Text style={styles.addIssueInlineText}>Agregar falla</Text>
              </TouchableOpacity>
            )}
          </View>

          {issues.length === 0 ? (
            <View style={styles.emptyIssuesBox}>
              <Text style={styles.emptyIssuesText}>
                Sin fallas registradas por el momento.
              </Text>
            </View>
          ) : (
            <View style={styles.issuesList}>{issues.map(renderIssueCard)}</View>
          )}

          {issues.length > 0 && (
            <View style={styles.totalsBar}>
              <View>
                <Text style={styles.totalLabel}>Aprobado</Text>
                <Text style={styles.totalApprovedValue}>
                  {formatCurrency(approvedTotal)}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.totalLabel}>Pendiente</Text>
                <Text style={styles.totalPendingValue}>
                  {formatCurrency(pendingTotal)}
                </Text>
              </View>
            </View>
          )}

          {approvedTotal > 0 && (
            <View style={styles.pickupNoticeBox}>
              <View style={styles.pickupNoticeHeader}>
                <Wallet size={16} color="#047857" />
                <Text style={styles.pickupNoticeTitle}>
                  Total aprobado a cancelar: {formatCurrency(approvedTotal)} USD
                </Text>
              </View>
              <Text style={styles.pickupNoticeText}>
                Si vas a retirar tu equipo en tienda, trae este monto en
                efectivo para realizar la entrega, o adelanta tu pago /
                comprobante aquí:
              </Text>

              {!isAdmin &&
                (paidCode ? (
                  <View style={styles.paidTag}>
                    <CheckCircle2 size={15} color="#047857" />
                    <Text style={styles.paidTagText}>
                      Comprobante registrado: {paidCode}
                    </Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.payRepairBtn}
                    onPress={() => {
                      setPayMethod("card");
                      setPayReceiptRef("");
                      setPayRepairTarget({ repair, amount: approvedTotal });
                    }}
                  >
                    <CreditCard size={15} color="#FFFFFF" />
                    <Text style={styles.payRepairBtnText}>
                      Pagar o Enviar Comprobante (
                      {formatCurrency(approvedTotal)})
                    </Text>
                  </TouchableOpacity>
                ))}
            </View>
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <View style={styles.header}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.headerTitle}>
            {isAdmin ? "Taller y Mantenimiento" : "Mis Reparaciones"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isAdmin
              ? "Gestiona equipos, avances y diagnósticos"
              : "Seguimiento en tiempo real de tus equipos"}
          </Text>
        </View>

        {isAdmin ? (
          <TouchableOpacity
            style={styles.primaryHeaderButton}
            onPress={() => setNewRepairModalVisible(true)}
            activeOpacity={0.85}
          >
            <Plus size={18} color="#FFFFFF" />
            <Text style={styles.primaryHeaderButtonText}>Equipo</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.clientHeaderRight}>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveBadgeText}>En vivo</Text>
            </View>
            <TouchableOpacity
              style={styles.primaryHeaderButton}
              onPress={() => setNewRepairModalVisible(true)}
              activeOpacity={0.85}
            >
              <Plus size={16} color="#FFFFFF" />
              <Text style={styles.primaryHeaderButtonText}>Solicitar</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.centeredContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.loadingText}>Cargando reparaciones...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#2563EB"
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {repairs.length === 0 ? (
            <View style={styles.emptyStateCard}>
              <Wrench size={44} color="#9CA3AF" />
              <Text style={styles.emptyStateTitle}>
                {isAdmin
                  ? "No hay equipos en taller"
                  : "No tienes reparaciones activas"}
              </Text>
              <Text style={styles.emptyStateSubtitle}>
                {isAdmin
                  ? 'Registra un nuevo equipo usando el botón "+ Equipo" en la parte superior.'
                  : 'Toca "+ Solicitar" para registrar tu equipo y solicitar revisión técnica en el taller.'}
              </Text>
            </View>
          ) : (
            repairs.map(renderRepairCard)
          )}
        </ScrollView>
      )}

      {/* Modal Registrar Equipo / Solicitud */}
      <Modal
        visible={newRepairModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setNewRepairModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isAdmin
                  ? "Registrar Equipo en Taller"
                  : "Solicitar Revisión de Equipo"}
              </Text>
              <TouchableOpacity onPress={() => setNewRepairModalVisible(false)}>
                <X size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {isAdmin && (
                <>
                  <Text style={styles.inputLabel}>Seleccionar cliente</Text>
                  {clientProfiles.length === 0 ? (
                    <Text style={styles.helperText}>
                      No se encontraron usuarios en la tabla profiles.
                    </Text>
                  ) : (
                    <ScrollView
                      style={styles.clientPickerList}
                      nestedScrollEnabled
                    >
                      {clientProfiles.map((profile) => {
                        const selected = selectedClientId === profile.id;
                        return (
                          <TouchableOpacity
                            key={profile.id}
                            style={[
                              styles.clientOption,
                              selected && styles.clientOptionSelected,
                            ]}
                            onPress={() => setSelectedClientId(profile.id)}
                          >
                            <View style={styles.clientOptionInfo}>
                              <Text
                                style={[
                                  styles.clientOptionName,
                                  selected && styles.clientOptionNameSelected,
                                ]}
                              >
                                {getProfileDisplayName(profile)}
                              </Text>
                              {!!profile.email && (
                                <Text style={styles.clientOptionEmail}>
                                  {profile.email}
                                </Text>
                              )}
                            </View>
                            {selected && (
                              <CheckCircle2 size={20} color="#2563EB" />
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  )}
                </>
              )}

              <Text style={styles.inputLabel}>Equipo / Modelo</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. ASUS ROG Strix G15 / MacBook Pro M2"
                placeholderTextColor="#9CA3AF"
                value={deviceName}
                onChangeText={setDeviceName}
              />

              <Text style={styles.inputLabel}>
                {isAdmin
                  ? "Notas de ingreso (opcional)"
                  : "Describe la falla o servicio requerido"}
              </Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder={
                  isAdmin
                    ? "Estado físico al recibir, accesorios incluidos..."
                    : "Ej. Se calienta mucho, pantalla parpadea, limpieza y cambio de pasta..."
                }
                placeholderTextColor="#9CA3AF"
                value={deviceNotes}
                onChangeText={setDeviceNotes}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[
                  styles.submitModalButton,
                  submittingRepair && styles.buttonDisabled,
                ]}
                onPress={handleCreateRepair}
                disabled={submittingRepair}
              >
                {submittingRepair ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitModalButtonText}>
                    {isAdmin ? "Guardar equipo" : "Enviar solicitud"}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Agregar Falla */}
      <Modal
        visible={issueModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setIssueModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.modalTitle}>Agregar Falla</Text>
                {!!activeRepairForIssue && (
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    {activeRepairForIssue.device_name ||
                      activeRepairForIssue.brand_model}
                  </Text>
                )}
              </View>
              <TouchableOpacity onPress={() => setIssueModalVisible(false)}>
                <X size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.inputLabel}>Título de la falla</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej. Cambio de pasta térmica / Reemplazo SSD"
                placeholderTextColor="#9CA3AF"
                value={issueTitle}
                onChangeText={setIssueTitle}
              />

              <Text style={styles.inputLabel}>Descripción</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Detalle técnico del problema y solución propuesta..."
                placeholderTextColor="#9CA3AF"
                value={issueDescription}
                onChangeText={setIssueDescription}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />

              <Text style={styles.inputLabel}>Severidad</Text>
              <View style={styles.severitySelectorRow}>
                {SEVERITIES.map((sev) => {
                  const selected = issueSeverity === sev;
                  const sevStyle = SEVERITY_COLORS[sev];
                  return (
                    <TouchableOpacity
                      key={sev}
                      style={[
                        styles.severityOption,
                        selected && {
                          backgroundColor: sevStyle.bg,
                          borderColor: sevStyle.text,
                        },
                      ]}
                      onPress={() => setIssueSeverity(sev)}
                    >
                      <Text
                        style={[
                          styles.severityOptionText,
                          selected && {
                            color: sevStyle.text,
                            fontWeight: "700",
                          },
                        ]}
                      >
                        {sev}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>Costo estimado ($)</Text>
              <TextInput
                style={styles.input}
                placeholder="0.00"
                placeholderTextColor="#9CA3AF"
                value={issueCost}
                onChangeText={setIssueCost}
                keyboardType="decimal-pad"
              />

              <TouchableOpacity
                style={[
                  styles.submitModalButton,
                  submittingIssue && styles.buttonDisabled,
                ]}
                onPress={handleCreateIssue}
                disabled={submittingIssue}
              >
                {submittingIssue ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitModalButtonText}>
                    Registrar falla
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal Pago / Comprobante de Reparación (Cliente) */}
      <Modal
        visible={!!payRepairTarget}
        animationType="slide"
        transparent
        onRequestClose={() => setPayRepairTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Pago de Servicio Técnico</Text>
              <TouchableOpacity onPress={() => setPayRepairTarget(null)}>
                <X size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {payRepairTarget && (
              <View style={{ gap: 10 }}>
                <Text style={styles.modalSubtitle}>
                  Equipo:{" "}
                  {payRepairTarget.repair.device_name ||
                    payRepairTarget.repair.brand_model}{" "}
                  · Total: {formatCurrency(payRepairTarget.amount)} USD
                </Text>

                <TouchableOpacity
                  style={[
                    styles.payMethodCard,
                    payMethod === "card" && styles.payMethodCardActive,
                  ]}
                  onPress={() => setPayMethod("card")}
                >
                  <CreditCard size={18} color="#2563EB" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payMethodTitle}>
                      Tarjeta (Modo Prueba)
                    </Text>
                    <Text style={styles.payMethodSub}>
                      Aprobación inmediata para retiro en tienda
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.payMethodCard,
                    payMethod === "transfer" && styles.payMethodCardActive,
                  ]}
                  onPress={() => setPayMethod("transfer")}
                >
                  <Landmark size={18} color="#2563EB" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payMethodTitle}>
                      Transferencia Bancaria Gamis
                    </Text>
                    <Text style={styles.payMethodSub}>
                      Banco Pichincha · Cta. Cte. 2100493312
                    </Text>
                  </View>
                </TouchableOpacity>

                {payMethod === "transfer" && (
                  <View>
                    <Text style={styles.inputLabel}>
                      N.º de Comprobante / Referencia *
                    </Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Ej. TRF-992814"
                      placeholderTextColor="#9CA3AF"
                      value={payReceiptRef}
                      onChangeText={setPayReceiptRef}
                    />
                  </View>
                )}

                <TouchableOpacity
                  style={styles.submitModalButton}
                  disabled={processingRepairPay}
                  onPress={handleConfirmRepairPayment}
                >
                  {processingRepairPay ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitModalButtonText}>
                      {payMethod === "transfer"
                        ? "Enviar comprobante al taller"
                        : `Pagar ${formatCurrency(payRepairTarget.amount)} (Modo Prueba)`}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
    backgroundColor: "#F3F4F6",
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111827",
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  clientHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  primaryHeaderButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    gap: 4,
  },
  primaryHeaderButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#10B981",
  },
  liveBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#047857",
  },
  centeredContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: "#6B7280",
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  emptyStateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginTop: 12,
  },
  emptyStateTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
    marginTop: 12,
    textAlign: "center",
  },
  emptyStateSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  cardTitleGroup: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111827",
  },
  clientRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 4,
  },
  clientName: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: "500",
  },
  statusPill: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  statusPillDone: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  statusPillPendingReq: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1D4ED8",
  },
  statusPillTextDone: {
    color: "#047857",
  },
  statusPillTextPendingReq: {
    color: "#B45309",
  },
  notesText: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 10,
    lineHeight: 18,
  },
  progressSection: {
    marginTop: 14,
  },
  progressLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
  },
  progressPercentRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  progressPercent: {
    fontSize: 13,
    fontWeight: "700",
    color: "#111827",
  },
  progressTrack: {
    height: 10,
    backgroundColor: "#E5E7EB",
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
  },
  quickActionsSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  sectionSubLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#6B7280",
    marginBottom: 8,
  },
  quickButtonsRow: {
    gap: 8,
    paddingRight: 4,
  },
  quickStepChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  quickStepChipActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  quickStepChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#374151",
  },
  quickStepChipTextActive: {
    color: "#FFFFFF",
  },
  issuesSection: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  issuesHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  addIssueInlineButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: "#EFF6FF",
  },
  addIssueInlineText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#2563EB",
  },
  emptyIssuesBox: {
    backgroundColor: "#F9FAFB",
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  emptyIssuesText: {
    fontSize: 13,
    color: "#6B7280",
    textAlign: "center",
  },
  issuesList: {
    gap: 10,
  },
  issueCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  issueHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  issueTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  severityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  severityText: {
    fontSize: 11,
    fontWeight: "700",
  },
  issueDescription: {
    fontSize: 13,
    color: "#4B5563",
    marginTop: 6,
    lineHeight: 18,
  },
  issueFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
  },
  issueCost: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111827",
  },
  approveButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#10B981",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
    gap: 4,
  },
  approveButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  approvedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#ECFDF5",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  approvedBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#059669",
  },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pendingBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#B45309",
  },
  totalsBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  totalLabel: {
    fontSize: 11,
    color: "#6B7280",
    fontWeight: "600",
    textTransform: "uppercase",
  },
  totalApprovedValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#059669",
    marginTop: 2,
  },
  totalPendingValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#B45309",
    marginTop: 2,
  },
  pickupNoticeBox: {
    marginTop: 12,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  pickupNoticeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pickupNoticeTitle: {
    fontSize: 13,
    fontWeight: "800",
    color: "#065F46",
  },
  pickupNoticeText: {
    fontSize: 12,
    color: "#047857",
    lineHeight: 17,
  },
  payRepairBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#059669",
    borderRadius: 10,
    paddingVertical: 10,
    gap: 6,
  },
  payRepairBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  paidTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  paidTagText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#047857",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(17, 24, 39, 0.45)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "88%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  modalSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
    marginTop: 12,
  },
  helperText: {
    fontSize: 13,
    color: "#6B7280",
    fontStyle: "italic",
  },
  clientPickerList: {
    maxHeight: 160,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
  },
  clientOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  clientOptionSelected: {
    backgroundColor: "#EFF6FF",
  },
  clientOptionInfo: {
    flex: 1,
    paddingRight: 8,
  },
  clientOptionName: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  clientOptionNameSelected: {
    color: "#1D4ED8",
  },
  clientOptionEmail: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 1,
  },
  input: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: "#111827",
  },
  textArea: {
    minHeight: 84,
  },
  severitySelectorRow: {
    flexDirection: "row",
    gap: 8,
  },
  severityOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
    alignItems: "center",
  },
  severityOptionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#4B5563",
  },
  payMethodCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  payMethodCardActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  payMethodTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  payMethodSub: {
    fontSize: 12,
    color: "#4B5563",
  },
  submitModalButton: {
    backgroundColor: "#2563EB",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 22,
    marginBottom: 12,
  },
  submitModalButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.65,
  },
});

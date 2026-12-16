import {
  Bot,
  Briefcase,
  Headphones,
  Send,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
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

type ChannelId = "IA Gamis" | "Dueño" | "Soporte" | "Ventas";
type HumanChannelId = Exclude<ChannelId, "IA Gamis">;
type MessageSender = "user" | "assistant" | "client" | "admin";

interface ChatMessage {
  id: string;
  user_id?: string | null;
  channel: ChannelId;
  sender: MessageSender;
  content: string;
  created_at: string;
}

interface ChannelMeta {
  id: ChannelId;
  label: ChannelId;
  subtitle: string;
  placeholder: string;
}

interface GeminiPart {
  text?: string;
}

interface GeminiResponse {
  candidates?: {
    content?: {
      parts?: GeminiPart[];
    };
  }[];
  error?: {
    message?: string;
  };
}

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

const GEMINI_SYSTEM_INSTRUCTION =
  'Eres el técnico especialista del centro de reparación de PCs/laptops y tienda de componentes "Gamis". ' +
  "Tu trabajo es diagnosticar fallas de hardware y software en PCs y laptops, recomendar mantenimientos preventivos/correctivos " +
  "o repuestos adecuados (RAM, SSD, pasta térmica, cargadores, fuentes, periféricos) y orientar con rangos de precios estimados en USD. " +
  "Responde siempre en español de forma amable, técnica, clara y concisa (máximo 2-3 párrafos cortos o viñetas breves). " +
  "Si el daño requiere revisión física, invita al cliente a traer el equipo al taller Gamis.";

const CHANNELS: ChannelMeta[] = [
  {
    id: "IA Gamis",
    label: "IA Gamis",
    subtitle: "Diagnóstico técnico y precios estimados en USD",
    placeholder: "Describe la falla de tu PC o laptop...",
  },
  {
    id: "Dueño",
    label: "Dueño",
    subtitle: "Atención directa con administración Gamis",
    placeholder: "Escribe un mensaje para el dueño...",
  },
  {
    id: "Soporte",
    label: "Soporte",
    subtitle: "Seguimiento de reparaciones y garantías",
    placeholder: "Consulta con soporte técnico...",
  },
  {
    id: "Ventas",
    label: "Ventas",
    subtitle: "Cotizaciones, stock y envíos de componentes",
    placeholder: "Pregunta por disponibilidad o precios...",
  },
];

const AI_QUICK_PROMPTS = [
  "Mi laptop se calienta y apaga sola",
  "¿Cuánto cuesta cambiar a SSD y aumentar RAM?",
  "Mi PC enciende pero no da video",
];

const INITIAL_AI_MESSAGE: ChatMessage = {
  id: "welcome-ia-gamis",
  channel: "IA Gamis",
  sender: "assistant",
  content:
    "¡Hola! Soy el asistente técnico de Gamis. Cuéntame qué síntoma presenta tu PC o laptop, o qué componente buscas, y te ayudo con un diagnóstico rápido y precios estimados en USD.",
  created_at: new Date().toISOString(),
};

function notify(title: string, message: string) {
  if (Platform.OS === "web") {
    window.alert(`${title}\n\n${message}`);
  } else {
    Alert.alert(title, message);
  }
}

function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function normalizeSender(raw: unknown): MessageSender {
  const value = String(raw ?? "")
    .toLowerCase()
    .trim();
  if (value === "admin") return "admin";
  if (value === "assistant") return "assistant";
  if (value === "user") return "user";
  return "client";
}

function ChannelIcon({
  channel,
  color,
  size = 16,
}: {
  channel: ChannelId;
  color: string;
  size?: number;
}) {
  switch (channel) {
    case "IA Gamis":
      return <Bot size={size} color={color} />;
    case "Dueño":
      return <Briefcase size={size} color={color} />;
    case "Soporte":
      return <Headphones size={size} color={color} />;
    case "Ventas":
      return <ShoppingBag size={size} color={color} />;
  }
}

export default function ChatScreen() {
  const { role } = useRole();
  const isAdmin = String(role || "").toLowerCase() === "admin";

  const [activeChannel, setActiveChannel] = useState<ChannelId>("IA Gamis");
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    INITIAL_AI_MESSAGE,
  ]);
  const [channelMessages, setChannelMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>("");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [loadingChannel, setLoadingChannel] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);

  const listRef = useRef<FlatList<ChatMessage>>(null);

  const activeMeta = useMemo(
    () => CHANNELS.find((c) => c.id === activeChannel) ?? CHANNELS[0],
    [activeChannel],
  );

  const isAiChannel = activeChannel === "IA Gamis";
  const displayedMessages = isAiChannel ? aiMessages : channelMessages;

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 80);
  }, []);

  const loadSessionUser = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uid = session?.user?.id ?? null;
    setCurrentUserId(uid);
    return uid;
  }, []);

  useEffect(() => {
    loadSessionUser();
  }, [loadSessionUser]);

  const fetchHumanChannelMessages = useCallback(
    async (channel: HumanChannelId, showLoader = false) => {
      if (showLoader) setLoadingChannel(true);
      try {
        const uid = currentUserId ?? (await loadSessionUser());

        let query = supabase
          .from("chat_messages")
          .select("id, user_id, channel, sender, content, created_at")
          .eq("channel", channel)
          .order("created_at", { ascending: true })
          .limit(100);

        if (!isAdmin && uid) {
          query = query.eq("user_id", uid);
        }

        const { data, error } = await query;

        if (error) {
          notify("Error al cargar mensajes", error.message);
          return;
        }

        const normalized: ChatMessage[] = (data ?? []).map((row) => ({
          id: String(row.id),
          user_id: row.user_id ? String(row.user_id) : null,
          channel,
          sender: normalizeSender(row.sender),
          content: String(row.content ?? ""),
          created_at: String(row.created_at ?? new Date().toISOString()),
        }));

        setChannelMessages(normalized);
        scrollToBottom();
      } finally {
        setLoadingChannel(false);
      }
    },
    [currentUserId, isAdmin, loadSessionUser, scrollToBottom],
  );

  // Carga inicial y suscripción Realtime para canales Dueño, Soporte y Ventas
  useEffect(() => {
    if (activeChannel === "IA Gamis") {
      setRealtimeConnected(false);
      return;
    }

    const humanChannel = activeChannel;
    fetchHumanChannelMessages(humanChannel, true);

    const subscription = supabase
      .channel(
        `chat-messages-${humanChannel}-${isAdmin ? "admin" : (currentUserId ?? "anon")}`,
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `channel=eq.${humanChannel}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          const rowUserId = row.user_id ? String(row.user_id) : null;

          if (
            !isAdmin &&
            currentUserId &&
            rowUserId &&
            rowUserId !== currentUserId
          ) {
            return;
          }

          const incoming: ChatMessage = {
            id: String(row.id),
            user_id: rowUserId,
            channel: humanChannel,
            sender: normalizeSender(row.sender),
            content: String(row.content ?? ""),
            created_at: String(row.created_at ?? new Date().toISOString()),
          };

          setChannelMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
          scrollToBottom();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "chat_messages",
          filter: `channel=eq.${humanChannel}`,
        },
        (payload) => {
          const deletedId = String(
            (payload.old as Record<string, unknown>)?.id ?? "",
          );
          if (!deletedId) return;
          setChannelMessages((prev) => prev.filter((m) => m.id !== deletedId));
        },
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [
    activeChannel,
    currentUserId,
    isAdmin,
    fetchHumanChannelMessages,
    scrollToBottom,
  ]);

  // Enviar mensaje a IA Gamis (Gemini 2.5 Flash)
  const sendToGemini = async (trimmedText: string) => {
    const apiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim();
    if (!apiKey) {
      notify(
        "Falta API Key",
        "Configura EXPO_PUBLIC_GEMINI_API_KEY en tu archivo .env y reinicia Expo.",
      );
      return;
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      channel: "IA Gamis",
      sender: "user",
      content: trimmedText,
      created_at: new Date().toISOString(),
    };

    const recentHistory = aiMessages
      .filter((m) => m.id !== INITIAL_AI_MESSAGE.id)
      .slice(-10);

    const contents = [
      ...recentHistory.map((m) => ({
        role: m.sender === "user" ? "user" : "model",
        parts: [{ text: m.content }],
      })),
      {
        role: "user",
        parts: [{ text: trimmedText }],
      },
    ];

    setAiMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setSending(true);
    scrollToBottom();

    try {
      const response = await fetch(GEMINI_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          system_instruction: {
            parts: [{ text: GEMINI_SYSTEM_INSTRUCTION }],
          },
          contents,
          generationConfig: {
            temperature: 0.5,
            maxOutputTokens: 600,
          },
        }),
      });

      const data = (await response.json()) as GeminiResponse;

      if (!response.ok) {
        throw new Error(
          data.error?.message ||
            `Error HTTP ${response.status} al consultar Gemini.`,
        );
      }

      const replyText =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("\n")
          .trim() ||
        "No pude generar una respuesta en este momento. Intenta reformular tu consulta.";

      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        channel: "IA Gamis",
        sender: "assistant",
        content: replyText,
        created_at: new Date().toISOString(),
      };

      setAiMessages((prev) => [...prev, assistantMsg]);
      scrollToBottom();
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Error de conexión con la API de Gemini.";
      const fallbackMsg: ChatMessage = {
        id: `ai-err-${Date.now()}`,
        channel: "IA Gamis",
        sender: "assistant",
        content: `No se pudo contactar a IA Gamis: ${errorMessage}`,
        created_at: new Date().toISOString(),
      };
      setAiMessages((prev) => [...prev, fallbackMsg]);
      scrollToBottom();
    } finally {
      setSending(false);
    }
  };

  // Enviar mensaje a Supabase (Dueño, Soporte, Ventas)
  const sendToSupabaseChannel = async (
    channel: HumanChannelId,
    trimmedText: string,
  ) => {
    const uid = currentUserId ?? (await loadSessionUser());
    if (!uid) {
      notify(
        "Sesión requerida",
        "Inicia sesión para enviar mensajes en este canal.",
      );
      return;
    }

    setSending(true);
    setInputText("");

    try {
      const senderValue: MessageSender = isAdmin ? "admin" : "client";
      const targetUserId = isAdmin
        ? (channelMessages.find((m) => m.sender !== "admin" && m.user_id)
            ?.user_id ?? uid)
        : uid;

      const { data, error } = await supabase
        .from("chat_messages")
        .insert({
          user_id: targetUserId,
          channel,
          sender: senderValue,
          content: trimmedText,
        })
        .select("id, user_id, channel, sender, content, created_at")
        .single();

      if (error) {
        setInputText(trimmedText);
        notify("Error al enviar mensaje", error.message);
        return;
      }

      if (data) {
        const inserted: ChatMessage = {
          id: String(data.id),
          user_id: data.user_id ? String(data.user_id) : null,
          channel,
          sender: normalizeSender(data.sender),
          content: String(data.content ?? trimmedText),
          created_at: String(data.created_at ?? new Date().toISOString()),
        };

        setChannelMessages((prev) => {
          if (prev.some((m) => m.id === inserted.id)) return prev;
          return [...prev, inserted];
        });
        scrollToBottom();
      }
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const trimmed = (overrideText ?? inputText).trim();
    if (!trimmed || sending) return;

    if (activeChannel === "IA Gamis") {
      await sendToGemini(trimmed);
    } else {
      await sendToSupabaseChannel(activeChannel, trimmed);
    }
  };

  const handleClearAiChat = () => {
    setAiMessages([
      {
        ...INITIAL_AI_MESSAGE,
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isAdminMessage = item.sender === "admin";
    const isAiMessage = item.sender === "assistant";
    const isOwnMessage = isAiChannel
      ? item.sender === "user"
      : isAdmin
        ? isAdminMessage
        : !isAdminMessage;

    return (
      <View
        style={[
          styles.messageRow,
          isOwnMessage ? styles.messageRowRight : styles.messageRowLeft,
        ]}
      >
        <View
          style={[
            styles.bubble,
            isOwnMessage ? styles.bubbleOwn : styles.bubbleOther,
          ]}
        >
          {/* Etiqueta de remitente */}
          {isAdminMessage && (
            <View
              style={[
                styles.senderBadge,
                isOwnMessage
                  ? styles.adminBadgeOnOwn
                  : styles.adminBadgeOnOther,
              ]}
            >
              <ShieldCheck
                size={13}
                color={isOwnMessage ? "#FFFFFF" : "#047857"}
              />
              <Text
                style={[
                  styles.senderBadgeText,
                  isOwnMessage
                    ? styles.adminBadgeTextOnOwn
                    : styles.adminBadgeTextOnOther,
                ]}
              >
                Admin Gamis
              </Text>
            </View>
          )}

          {isAiMessage && (
            <View style={styles.aiBadge}>
              <Sparkles size={13} color="#2563EB" />
              <Text style={styles.aiBadgeText}>IA Gamis · Técnico</Text>
            </View>
          )}

          {!isAiChannel && !isAdminMessage && isAdmin && (
            <View style={styles.clientBadge}>
              <User size={13} color="#4B5563" />
              <Text style={styles.clientBadgeText}>Cliente</Text>
            </View>
          )}

          <Text
            style={[
              styles.messageText,
              isOwnMessage ? styles.messageTextOwn : styles.messageTextOther,
            ]}
          >
            {item.content}
          </Text>

          <Text
            style={[
              styles.timestamp,
              isOwnMessage ? styles.timestampOwn : styles.timestampOther,
            ]}
          >
            {formatTime(item.created_at)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerIconBox}>
            <ChannelIcon channel={activeChannel} color="#2563EB" size={20} />
          </View>
          <View style={styles.headerTitles}>
            <View style={styles.titleStatusRow}>
              <Text style={styles.headerTitle}>{activeMeta.label}</Text>
              {isAiChannel ? (
                <View style={styles.aiHeaderPill}>
                  <Sparkles size={11} color="#2563EB" />
                  <Text style={styles.aiHeaderPillText}>Gemini</Text>
                </View>
              ) : (
                <View style={styles.realtimePill}>
                  <View
                    style={[
                      styles.realtimeDot,
                      realtimeConnected
                        ? styles.realtimeDotOnline
                        : styles.realtimeDotOffline,
                    ]}
                  />
                  <Text style={styles.realtimePillText}>
                    {realtimeConnected ? "En vivo" : "Conectando"}
                  </Text>
                </View>
              )}
            </View>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {activeMeta.subtitle}
            </Text>
          </View>
        </View>

        {isAiChannel && aiMessages.length > 1 && (
          <TouchableOpacity
            style={styles.clearBtn}
            onPress={handleClearAiChat}
            accessibilityLabel="Reiniciar chat IA"
          >
            <Trash2 size={18} color="#4B5563" />
          </TouchableOpacity>
        )}
      </View>

      {/* Selector superior de 4 canales */}
      <View style={styles.channelsBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.channelsContent}
        >
          {CHANNELS.map((ch) => {
            const active = ch.id === activeChannel;
            return (
              <TouchableOpacity
                key={ch.id}
                style={[styles.channelChip, active && styles.channelChipActive]}
                onPress={() => setActiveChannel(ch.id)}
                activeOpacity={0.85}
              >
                <ChannelIcon
                  channel={ch.id}
                  color={active ? "#FFFFFF" : "#4B5563"}
                  size={15}
                />
                <Text
                  style={[
                    styles.channelChipText,
                    active && styles.channelChipTextActive,
                  ]}
                >
                  {ch.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Cuerpo del Chat */}
      <KeyboardAvoidingView
        style={styles.chatBody}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
      >
        {loadingChannel ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color="#2563EB" />
            <Text style={styles.centerStateSubtitle}>
              Cargando mensajes de {activeChannel}...
            </Text>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={displayedMessages}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => scrollToBottom()}
            ListEmptyComponent={
              <View style={styles.centerState}>
                <View style={styles.emptyIconCircle}>
                  <ChannelIcon
                    channel={activeChannel}
                    color="#2563EB"
                    size={28}
                  />
                </View>
                <Text style={styles.centerStateTitle}>
                  Canal {activeChannel} disponible
                </Text>
                <Text style={styles.centerStateSubtitle}>
                  Envía el primer mensaje para iniciar la conversación en tiempo
                  real.
                </Text>
              </View>
            }
            ListFooterComponent={
              isAiChannel && sending ? (
                <View style={styles.typingIndicator}>
                  <ActivityIndicator size="small" color="#2563EB" />
                  <Text style={styles.typingText}>
                    IA Gamis está diagnosticando...
                  </Text>
                </View>
              ) : undefined
            }
          />
        )}

        {/* Sugerencias rápidas solo en IA Gamis al inicio */}
        {isAiChannel && aiMessages.length <= 1 && !sending && (
          <View style={styles.quickPromptsWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickPromptsScroll}
              contentContainerStyle={styles.quickPromptsRow}
            >
              {AI_QUICK_PROMPTS.map((prompt) => (
                <TouchableOpacity
                  key={prompt}
                  style={styles.quickPromptChip}
                  onPress={() => handleSend(prompt)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.quickPromptText}>{prompt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Barra de entrada de mensaje */}
        <View style={styles.inputBar}>
          {!isAiChannel && isAdmin && (
            <View style={styles.adminSendingBanner}>
              <ShieldCheck size={13} color="#047857" />
              <Text style={styles.adminSendingText}>
                Respondiendo como Admin Gamis en {activeChannel}
              </Text>
            </View>
          )}

          <View style={styles.inputRow}>
            <TextInput
              style={styles.textInput}
              placeholder={activeMeta.placeholder}
              placeholderTextColor="#6B7280"
              value={inputText}
              onChangeText={setInputText}
              multiline
              maxLength={1000}
              editable={!sending}
              onSubmitEditing={() => {
                if (Platform.OS === "web") {
                  handleSend();
                }
              }}
            />

            <TouchableOpacity
              style={[
                styles.sendButton,
                (!inputText.trim() || sending) && styles.sendButtonDisabled,
              ]}
              onPress={() => handleSend()}
              disabled={!inputText.trim() || sending}
              activeOpacity={0.85}
              accessibilityLabel="Enviar mensaje"
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Send size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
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
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 10,
  },
  headerIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitles: {
    flex: 1,
  },
  titleStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#4B5563",
    marginTop: 2,
  },
  aiHeaderPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  aiHeaderPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2563EB",
  },
  realtimePill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 5,
  },
  realtimeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  realtimeDotOnline: {
    backgroundColor: "#10B981",
  },
  realtimeDotOffline: {
    backgroundColor: "#9CA3AF",
  },
  realtimePillText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
  },
  clearBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 8,
  },
  channelsBar: {
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    paddingVertical: 10,
  },
  channelsContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  channelChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    gap: 6,
  },
  channelChipActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  channelChipText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#4B5563",
  },
  channelChipTextActive: {
    color: "#FFFFFF",
  },
  chatBody: {
    flex: 1,
  },
  messagesList: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    flexGrow: 1,
  },
  messageRow: {
    flexDirection: "row",
    width: "100%",
  },
  messageRowRight: {
    justifyContent: "flex-end",
  },
  messageRowLeft: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "84%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleOwn: {
    backgroundColor: "#2563EB",
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: "#FFFFFF",
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  senderBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
    marginBottom: 6,
  },
  adminBadgeOnOwn: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  adminBadgeOnOther: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  senderBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  adminBadgeTextOnOwn: {
    color: "#FFFFFF",
  },
  adminBadgeTextOnOther: {
    color: "#047857",
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
    marginBottom: 6,
  },
  aiBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#2563EB",
  },
  clientBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    gap: 4,
    marginBottom: 6,
  },
  clientBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#4B5563",
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  messageTextOwn: {
    color: "#FFFFFF",
  },
  messageTextOther: {
    color: "#111827",
  },
  timestamp: {
    fontSize: 10,
    marginTop: 5,
    alignSelf: "flex-end",
  },
  timestampOwn: {
    color: "rgba(255, 255, 255, 0.8)",
  },
  timestampOther: {
    color: "#4B5563",
  },
  typingIndicator: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 4,
    gap: 8,
  },
  typingText: {
    fontSize: 12,
    color: "#4B5563",
    fontWeight: "500",
  },
  quickPromptsRow: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    gap: 8,
  },
  quickPromptsWrapper: {
    flexShrink: 0,
    paddingTop: 6,
    paddingBottom: 8,
  },
  quickPromptsScroll: {
    flexGrow: 0,
  },
  quickPromptChip: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quickPromptText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#111827",
  },
  centerState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  centerStateTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111827",
    textAlign: "center",
  },
  centerStateSubtitle: {
    fontSize: 13,
    color: "#4B5563",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  inputBar: {
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  adminSendingBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginBottom: 8,
    gap: 6,
  },
  adminSendingText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#047857",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
  },
  textInput: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 14,
    color: "#111827",
    maxHeight: 110,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    opacity: 0.45,
  },
});

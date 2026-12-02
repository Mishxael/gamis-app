import React, { useState } from 'react';
import { StyleSheet, ScrollView, TextInput, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { Text, View } from '@/components/Themed';
import { useRole } from '@/context/RoleContext';
import { MessageSquare, Send, Sparkles, Wrench, ShoppingBag, Shield } from 'lucide-react-native';

interface Message {
  id: string;
  sender: string;
  text: string;
  timestamp: string;
  isAi?: boolean;
}

const initialMessages: Record<string, Message[]> = {
  ai: [
    { id: '1', sender: 'Asistente IA Gamis', text: '¡Hola! Soy tu asistente técnico experto en diagnóstico de PC y laptops. ¿Qué problema presenta tu equipo hoy?', timestamp: '10:00 AM', isAi: true },
  ],
  support: [
    { id: '1', sender: 'Soporte Técnico', text: 'Hola Carlos, tu laptop ASUS ROG está recibiendo pruebas de estrés en este momento. Todo marcha excelente.', timestamp: '09:30 AM' },
  ],
  sales: [
    { id: '1', sender: 'Ventas Gamis', text: '¡Hola! Los SSD NVMe Kingston KC3000 acaban de llegar en promoción. ¿Te guardo uno?', timestamp: 'Ayer' },
  ],
  owner: [
    { id: '1', sender: 'Dueño (Gerencia)', text: 'Gracias por confiar en Gamis Centro de Reparación y Tienda Tech. ¿Hay algo en lo que pueda ayudarte personalmente?', timestamp: 'Hace 2 días' },
  ],
};

export default function ChatScreen() {
  const { role } = useRole();
  const [activeChannel, setActiveChannel] = useState<'ai' | 'support' | 'sales' | 'owner'>('ai');
  const [messages, setMessages] = useState<Record<string, Message[]>>(initialMessages);
  const [inputText, setInputText] = useState('');

  const sendMessage = () => {
    if (!inputText.trim()) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      sender: role === 'admin' ? 'Administrador' : 'Carlos (Cliente)',
      text: inputText,
      timestamp: 'Ahora',
    };

    setMessages(prev => ({
      ...prev,
      [activeChannel]: [...prev[activeChannel], newMessage],
    }));

    const userText = inputText;
    setInputText('');

    // Si es canal de IA, respondemos automáticamente con IA simulada
    if (activeChannel === 'ai') {
      setTimeout(() => {
        let aiReply = 'Entendido. Basado en los síntomas que describes, te sugiero programar un mantenimiento preventivo o verificar los voltajes de tu fuente de poder.';
        if (userText.toLowerCase().includes('calor') || userText.toLowerCase().includes('temperatura')) {
          aiReply = 'El sobrecalentamiento suele deberse a pasta térmica seca o acumulación de polvo en los disipadores. Te recomendamos nuestro servicio de limpieza profunda.';
        } else if (userText.toLowerCase().includes('pantallazo')) {
          aiReply = 'Los pantallazos azules (BSOD) pueden ser causados por fallas en la RAM, drivers corruptos o errores en el disco NVMe. ¿Deseas que agendemos un diagnóstico en taller?';
        }

        const aiMessage: Message = {
          id: (Date.now() + 1).toString(),
          sender: 'Asistente IA Gamis',
          text: aiReply,
          timestamp: 'Ahora',
          isAi: true,
        };

        setMessages(prev => ({
          ...prev,
          ai: [...prev.ai, aiMessage],
        }));
      }, 1000);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      
      {/* Selector de Departamentos / Canales */}
      <View style={styles.channelsContainer}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.channelsScroll}>
          <Pressable
            style={[styles.channelTab, activeChannel === 'ai' && styles.channelTabActive]}
            onPress={() => setActiveChannel('ai')}>
            <Sparkles size={16} color={activeChannel === 'ai' ? '#fff' : '#8b5cf6'} />
            <Text style={[styles.channelTabText, activeChannel === 'ai' && styles.channelTabTextActive]}>IA Gamis</Text>
          </Pressable>

          <Pressable
            style={[styles.channelTab, activeChannel === 'support' && styles.channelTabActive]}
            onPress={() => setActiveChannel('support')}>
            <Wrench size={16} color={activeChannel === 'ai' ? '#fff' : '#3b82f6'} />
            <Text style={[styles.channelTabText, activeChannel === 'support' && styles.channelTabTextActive]}>Soporte Técnico</Text>
          </Pressable>

          <Pressable
            style={[styles.channelTab, activeChannel === 'sales' && styles.channelTabActive]}
            onPress={() => setActiveChannel('sales')}>
            <ShoppingBag size={16} color={activeChannel === 'sales' ? '#fff' : '#f97316'} />
            <Text style={[styles.channelTabText, activeChannel === 'sales' && styles.channelTabTextActive]}>Ventas</Text>
          </Pressable>

          <Pressable
            style={[styles.channelTab, activeChannel === 'owner' && styles.channelTabActive]}
            onPress={() => setActiveChannel('owner')}>
            <Shield size={16} color={activeChannel === 'owner' ? '#fff' : '#10b981'} />
            <Text style={[styles.channelTabText, activeChannel === 'owner' && styles.channelTabTextActive]}>Dueño / Gerencia</Text>
          </Pressable>
        </ScrollView>
      </View>

      {/* Lista de Mensajes */}
      <ScrollView style={styles.messagesContainer} contentContainerStyle={styles.messagesContent}>
        {(messages[activeChannel] || []).map(msg => (
          <View
            key={msg.id}
            style={[
              styles.messageBubble,
              msg.isAi ? styles.aiBubble : msg.sender.includes('Carlos') || msg.sender.includes('Administrador') ? styles.myBubble : styles.otherBubble,
            ]}>
            <View style={styles.messageHeader}>
              <Text style={styles.messageSender}>{msg.sender}</Text>
              <Text style={styles.messageTime}>{msg.timestamp}</Text>
            </View>
            <Text style={[styles.messageText, msg.isAi && styles.aiText]}>{msg.text}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Barra de Entrada de Chat */}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          placeholder={activeChannel === 'ai' ? 'Pregúntale a la IA sobre fallas de PC...' : 'Escribe un mensaje al departamento...'}
          placeholderTextColor="#94a3b8"
          value={inputText}
          onChangeText={setInputText}
        />
        <Pressable style={styles.sendButton} onPress={sendMessage}>
          <Send size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  channelsContainer: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    paddingVertical: 10,
  },
  channelsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  channelTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    marginRight: 8,
  },
  channelTabActive: {
    backgroundColor: '#3b82f6',
  },
  channelTabText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155',
    marginLeft: 6,
  },
  channelTabTextActive: {
    color: '#fff',
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 24,
  },
  messageBubble: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    maxWidth: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  myBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#dbeafe',
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#f3e8ff',
    borderWidth: 1,
    borderColor: '#e9d5ff',
  },
  otherBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#ffffff',
  },
  messageHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    alignItems: 'center',
  },
  messageSender: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0f172a',
  },
  messageTime: {
    fontSize: 10,
    color: '#64748b',
    marginLeft: 8,
  },
  messageText: {
    fontSize: 14,
    color: '#334155',
    lineHeight: 19,
  },
  aiText: {
    color: '#581c87',
  },
  inputContainer: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    alignItems: 'center',
  },
  textInput: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: '#3b82f6',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
});

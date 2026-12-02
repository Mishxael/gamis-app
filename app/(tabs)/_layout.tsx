import React from 'react';
import { Tabs } from 'expo-router';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { Home, Wrench, ShoppingBag, MessageSquare, Shield, User } from 'lucide-react-native';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useClientOnlyValue } from '@/components/useClientOnlyValue';
import { useRole } from '@/context/RoleContext';

export default function TabLayout() {
  const colorScheme = useColorScheme();
  const { role, toggleRole } = useRole();

  const RoleSwitcherButton = () => (
    <Pressable
      onPress={toggleRole}
      style={[
        styles.roleButton,
        {
          backgroundColor: role === 'admin' ? '#ef4444' : '#3b82f6',
        },
      ]}>
      {role === 'admin' ? (
        <Shield size={16} color="#fff" style={{ marginRight: 6 }} />
      ) : (
        <User size={16} color="#fff" style={{ marginRight: 6 }} />
      )}
      <Text style={styles.roleButtonText}>
        {role === 'admin' ? 'Modo Admin' : 'Modo Cliente'}
      </Text>
    </Pressable>
  );

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors[colorScheme].tint,
        headerShown: useClientOnlyValue(false, true),
        headerRight: () => <RoleSwitcherButton />,
        headerRightContainerStyle: { paddingRight: 15 },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, size }) => <Home color={color} size={size || 24} />,
        }}
      />
      <Tabs.Screen
        name="maintenance"
        options={{
          title: 'Mantenimiento',
          tabBarIcon: ({ color, size }) => <Wrench color={color} size={size || 24} />,
        }}
      />
      <Tabs.Screen
        name="store"
        options={{
          title: 'Tienda',
          tabBarIcon: ({ color, size }) => <ShoppingBag color={color} size={size || 24} />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: 'Chat IA',
          tabBarIcon: ({ color, size }) => <MessageSquare color={color} size={size || 24} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  roleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    marginRight: 5,
  },
  roleButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
});

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RoleProvider } from '../context/RoleContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RoleProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="login" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </RoleProvider>
    </SafeAreaProvider>
  );
}
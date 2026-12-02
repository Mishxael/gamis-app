# Proyecto: Gamis App (Centro de Reparación y Tienda Tech)

- **Stack:** React Native, Expo Router (TypeScript), Supabase (Auth, Database, Realtime, Storage), Gemini API.
- **Compatibilidad:** Debe funcionar en Expo Web (`npx expo start --web`) y en Expo Go (iOS). No usar módulos nativos incompatibles con Expo Go.
- **Roles:** Tabla `profiles` con `role` ('client' | 'admin'). La navegación cambia dinámicamente según el rol.
- **Apartados principales:**
  1. Inicio (Bienvenida, promociones dinámicas, estado rápido de reparación, asistente IA Gamis).
  2. Revisión y Mantenimiento (Barra de progreso en tiempo real + reporte de fallas con severidad y aprobación).
  3. Tienda (Catálogo de componentes/accesorios + flujo de pago transparente).
  4. Chat (Canales por departamento: Dueño, Soporte Técnico, Ventas).
- **Estilo visual:** Interfaz limpia, moderna, modo oscuro/claro adaptable, tarjetas con bordes redondeados y estados con colores semánticos.

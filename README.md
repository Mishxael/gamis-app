# Gamis App — Plataforma Móvil de Gestión de Taller y Tienda Tech

Aplicación móvil y web híbrida desarrollada con **React Native**, **Expo Router (TypeScript)** y **Supabase**, diseñada para digitalizar el seguimiento de reparaciones de computadoras y laptops en tiempo real, la venta transparente de componentes y el diagnóstico asistido por IA.

---

## 1. Estado Actual del Avance (Módulos Implementados)

* **Autenticación y Control de Roles (`app/login.tsx`, `context/RoleContext.tsx`, `context/AuthContext.tsx`):**
  * Inicio de sesión con **Google OAuth** mediante Supabase Auth y persistencia de sesión con `AsyncStorage`.
  * Separación estricta de permisos entre **Administrador (`admin`)** y **Cliente (`client`)** respaldada por políticas *Row Level Security* (RLS) en PostgreSQL y trigger automático `handle_new_user()`.
* **Módulo de Mantenimiento en Tiempo Real (`app/(tabs)/maintenance.tsx`):**
  * *Vista Administrador:* Registro de equipos vinculados a clientes, actualización rápida de progreso (`10%` a `100%`) y diagnóstico detallado de fallas con severidad y costo.
  * *Vista Cliente:* Seguimiento en vivo mediante **Supabase Realtime** (`postgres_changes`) y aprobación individual de presupuestos de reparación.
* **Módulo de Tienda y Pago Transparente (`app/(tabs)/store.tsx`):**
  * Catálogo dinámico conectado a `public.products` con búsqueda y filtrado por categorías.
  * Carrito con validación de stock en tiempo real, modal de pago transparente (Tarjeta Modo Prueba y Transferencia Bancaria) con generación de comprobante digital y control rápido de inventario para administradores.
* **Módulos Base en Integración (`app/(tabs)/index.tsx`, `app/(tabs)/chat.tsx`):**
  * Estructura de navegación inferior, pantalla de inicio y canales de atención (*IA Gamis, Dueño, Soporte y Ventas*) preparados para integrar la API REST de Gemini en la siguiente iteración.

---

## 2. Stack Tecnológico

* **Frontend:** React Native, Expo SDK, Expo Router, TypeScript, `lucide-react-native`.
* **Backend & BaaS:** Supabase (PostgreSQL, Auth OAuth, Realtime, Row Level Security).
* **Flujo de Desarrollo Asistido por IA:** Arquitectura híbrida utilizando **Gemini CLI** (ejecución y edición local en terminal) y **Gemini 4 Neon** (diseño de esquemas SQL, políticas RLS y componentes complejos).

---

## 3. Requisitos Previos

* **Node.js** (v18 o superior) y **npm**
* **Git**
* Dispositivo móvil con **Expo Go** (iOS/Android) o navegador web moderno
* Proyecto activo en **Supabase**

---

## 4. Instrucciones de Instalación y Ejecución

1. **Clonar el repositorio e instalar dependencias:**
   ```bash
   git clone [https://github.com/Mishxael/gamis-app.git](https://github.com/Mishxael/gamis-app.git)
   cd gamis-app
   npm install

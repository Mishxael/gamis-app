-- 0. Funciones de Ayuda y Triggers

-- Función para verificar si un usuario es administrador (Security Definer evita recursión en RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
    AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Función para manejar la creación automática de perfiles desde Auth (Google/Email)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
  VALUES (
    new.id,
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'avatar_url',
    'client' -- Rol por defecto
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger para ejecutar la función al insertar en auth.users
-- NOTA: Asegúrate de borrar el trigger si ya existe para evitar errores al re-ejecutar
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();


-- 1. Tablas principales

-- Tabla de Perfiles
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT CHECK (role IN ('client', 'admin')) DEFAULT 'client',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabla de Productos (Tienda)
CREATE TABLE IF NOT EXISTS products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INTEGER DEFAULT 0,
  description TEXT,
  image_url TEXT,
  is_active boolean NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabla de Reparaciones (Equipos en taller)
CREATE TABLE IF NOT EXISTS repairs (
  id TEXT PRIMARY KEY, -- Ej: 'REP-2026-001'
  client_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  device_name TEXT NOT NULL,
  initial_issue TEXT NOT NULL,
  status TEXT CHECK (status IN ('received', 'diagnosing', 'waiting_approval', 'repairing', 'testing', 'completed')) DEFAULT 'received',
  progress INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabla de Fallas Detalladas y Presupuesto
CREATE TABLE IF NOT EXISTS repair_issues (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  repair_id TEXT REFERENCES repairs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  cost DECIMAL(10,2) NOT NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
  is_approved BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabla de Mensajes de Chat
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  department TEXT CHECK (department IN ('ai', 'support', 'sales', 'owner')) NOT NULL,
  message_text TEXT NOT NULL,
  is_ai BOOLEAN DEFAULT false,
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);


-- 2. Seguridad (RLS - Row Level Security)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE repairs ENABLE ROW LEVEL SECURITY;
ALTER TABLE repair_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- Políticas de Perfiles
CREATE POLICY "Public profiles are viewable by everyone" ON profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

-- Políticas de Productos
CREATE POLICY "Products are viewable by everyone" ON products FOR SELECT USING (true);
CREATE POLICY "Only admins can modify products" ON products FOR ALL USING (
  public.is_admin()
);

-- Políticas de Reparaciones
CREATE POLICY "Clients see their own repairs" ON repairs FOR SELECT USING (
  auth.uid() = client_id OR public.is_admin()
);
CREATE POLICY "Admins can manage all repairs" ON repairs FOR ALL USING (
  public.is_admin()
);

-- Políticas de Fallas (Issues)
CREATE POLICY "Users see issues of their repairs" ON repair_issues FOR SELECT USING (
  EXISTS (SELECT 1 FROM repairs WHERE repairs.id = repair_issues.repair_id AND (repairs.client_id = auth.uid() OR public.is_admin()))
);
CREATE POLICY "Admins can manage repair issues" ON repair_issues FOR ALL USING (
  public.is_admin()
);


-- 3. Datos iniciales de prueba (Seed Data)

-- Productos
INSERT INTO products (name, category, price, stock, description) VALUES
('SSD NVMe M.2 1TB Kingston KC3000', 'Almacenamiento', 85.00, 5, 'Lectura hasta 7000 MB/s, ideal para gaming y edición.'),
('Memoria RAM 16GB DDR4 3200MHz Corsair Vengeance', 'Memorias', 48.00, 12, 'Disipador de aluminio negro, alto rendimiento.'),
('Pasta Térmica Thermal Grizzly Kryonaut 1g', 'Mantenimiento', 14.50, 20, 'Máxima conductividad térmica para CPUs y GPUs entusiastas.'),
('Kit Teclado Mecánico + Mouse Gamer RGB Redragon', 'Periféricos', 55.00, 4, 'Switches red silenciosos, retroiluminación customizable.')
ON CONFLICT DO NOTHING;

-- Nota: Para repairs y chat_messages se requiere el ID de un usuario real de Auth.
-- Estos INSERTs son de referencia para la estructura una vez existan usuarios.
/*
INSERT INTO repairs (id, device_name, initial_issue, status, progress) VALUES
('REP-2026-001', 'ASUS ROG Strix G15 (Laptop)', 'Calentamiento extremo y pantallazos azules.', 'repairing', 85);

INSERT INTO repair_issues (repair_id, title, cost, severity, is_approved) VALUES
('REP-2026-001', 'Limpieza profunda de ventiladores', 25.00, 'medium', true),
('REP-2026-001', 'Reemplazo de pasta térmica', 40.00, 'high', true);
*/

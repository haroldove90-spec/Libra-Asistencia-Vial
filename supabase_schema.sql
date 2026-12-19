-- ============================================================================
-- LIBRA ASISTENCIA VÍAL — ESQUEMA SUPABASE (PostgreSQL + Realtime)
-- Proyecto: leveflwjrzglbxvvctks
-- Ejecuta este script completo en: Supabase Dashboard > SQL Editor > New Query
-- ============================================================================

-- 1. Tabla de Usuarios y Proveedores (Clientes, Libradores, Grúas, Ambulancias, Abogados)
CREATE TABLE IF NOT EXISTS public.libra_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('client', 'librador', 'grua', 'ambulancia', 'abogado')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  online BOOLEAN NOT NULL DEFAULT FALSE,
  unit_name TEXT,
  vehicle_plate TEXT,
  vehicle_model TEXT,
  license_number TEXT,
  rating NUMERIC(3,2) NOT NULL DEFAULT 5.00,
  completed_services INTEGER NOT NULL DEFAULT 0,
  location_lat DOUBLE PRECISION NOT NULL DEFAULT 19.432608,
  location_lng DOUBLE PRECISION NOT NULL DEFAULT -99.133209,
  last_location_update TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabla de Perfil de Cliente y Vehículo Principal
CREATE TABLE IF NOT EXISTS public.libra_client_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  emergency_contact TEXT NOT NULL DEFAULT '',
  insurance_company TEXT NOT NULL DEFAULT '',
  policy_number TEXT NOT NULL DEFAULT '',
  vehicle_brand TEXT NOT NULL DEFAULT '',
  vehicle_model TEXT NOT NULL DEFAULT '',
  vehicle_year TEXT NOT NULL DEFAULT '',
  vehicle_color TEXT NOT NULL DEFAULT '',
  vehicle_plate TEXT NOT NULL DEFAULT '',
  vehicle_type TEXT NOT NULL DEFAULT 'automovil' CHECK (vehicle_type IN ('automovil', 'suv_pickup', 'motocicleta', 'pesado')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabla de Configuración de Tarifas y Comisiones
CREATE TABLE IF NOT EXISTS public.libra_tariffs (
  service_type TEXT PRIMARY KEY CHECK (service_type IN ('librador', 'grua', 'ambulancia', 'abogado')),
  label TEXT NOT NULL,
  base_fare NUMERIC(10,2) NOT NULL,
  per_km_rate NUMERIC(10,2) NOT NULL,
  commission_percent NUMERIC(5,2) NOT NULL,
  night_surcharge_percent NUMERIC(5,2) NOT NULL DEFAULT 15,
  vehicle_multipliers JSONB NOT NULL DEFAULT '{"automovil":1,"suv_pickup":1.15,"motocicleta":0.85,"pesado":1.65}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabla de Solicitudes de Servicio, Rastreo GPS, Evidencias y Dictámenes
CREATE TABLE IF NOT EXISTS public.libra_services (
  id TEXT PRIMARY KEY,
  folio TEXT NOT NULL UNIQUE,
  service_type TEXT NOT NULL CHECK (service_type IN ('librador', 'grua', 'ambulancia', 'abogado')),
  status TEXT NOT NULL CHECK (status IN ('pendiente', 'en_camino', 'en_sitio', 'en_atencion', 'finalizado', 'cancelado')),
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_phone TEXT NOT NULL,
  vehicle_summary TEXT NOT NULL,
  vehicle_plate TEXT NOT NULL,
  vehicle_type TEXT NOT NULL,
  incident_address TEXT NOT NULL,
  incident_description TEXT NOT NULL DEFAULT '',
  client_lat DOUBLE PRECISION NOT NULL,
  client_lng DOUBLE PRECISION NOT NULL,
  destination_address TEXT,
  estimated_distance_km NUMERIC(8,2) NOT NULL DEFAULT 0,
  estimated_eta_min INTEGER NOT NULL DEFAULT 0,
  quoted_price NUMERIC(10,2) NOT NULL DEFAULT 0,
  commission_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  provider_earnings NUMERIC(10,2) NOT NULL DEFAULT 0,
  provider_id TEXT,
  provider_name TEXT,
  provider_phone TEXT,
  provider_unit TEXT,
  provider_plate TEXT,
  provider_lat DOUBLE PRECISION,
  provider_lng DOUBLE PRECISION,
  rejected_provider_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  dictamen JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Índices para consultas rápidas de despacho y monitoreo en vivo
CREATE INDEX IF NOT EXISTS idx_libra_users_role_online ON public.libra_users (role, active, online);
CREATE INDEX IF NOT EXISTS idx_libra_services_status ON public.libra_services (status, service_type);
CREATE INDEX IF NOT EXISTS idx_libra_services_provider ON public.libra_services (provider_id);
CREATE INDEX IF NOT EXISTS idx_libra_services_client ON public.libra_services (client_id);

-- ============================================================================
-- 5. Habilitar Row Level Security (RLS) y Políticas de Acceso
-- Nota: Cuando actives inicio de sesión con Supabase Auth, restringe estas
-- políticas usando auth.uid() y el rol del usuario autenticado.
-- ============================================================================
ALTER TABLE public.libra_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.libra_client_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.libra_tariffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.libra_services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "libra_users_all_access" ON public.libra_users;
CREATE POLICY "libra_users_all_access" ON public.libra_users
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "libra_client_profiles_all_access" ON public.libra_client_profiles;
CREATE POLICY "libra_client_profiles_all_access" ON public.libra_client_profiles
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "libra_tariffs_all_access" ON public.libra_tariffs;
CREATE POLICY "libra_tariffs_all_access" ON public.libra_tariffs
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "libra_services_all_access" ON public.libra_services;
CREATE POLICY "libra_services_all_access" ON public.libra_services
  FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- 6. Habilitar Supabase Realtime para rastreo GPS y alertas tipo DiDi en vivo
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'libra_users'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.libra_users;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'libra_tariffs'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.libra_tariffs;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'libra_services'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.libra_services;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'libra_client_profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.libra_client_profiles;
  END IF;
END $$;

-- ============================================================================
-- 7. Datos Iniciales (Tarifas, Proveedores, Cliente y Servicio de Ejemplo)
-- ============================================================================
INSERT INTO public.libra_tariffs (service_type, label, base_fare, per_km_rate, commission_percent, night_surcharge_percent, vehicle_multipliers)
VALUES
  ('librador', 'Librador Vial', 480, 22, 18, 15, '{"automovil":1,"suv_pickup":1.15,"motocicleta":0.85,"pesado":1.65}'::jsonb),
  ('grua', 'Grúa y Arrastre', 850, 38, 20, 20, '{"automovil":1,"suv_pickup":1.25,"motocicleta":0.8,"pesado":2.1}'::jsonb),
  ('ambulancia', 'Ambulancia', 1250, 45, 15, 15, '{"automovil":1,"suv_pickup":1,"motocicleta":1,"pesado":1.15}'::jsonb),
  ('abogado', 'Abogado Vial', 950, 18, 18, 10, '{"automovil":1,"suv_pickup":1.05,"motocicleta":0.95,"pesado":1.35}'::jsonb)
ON CONFLICT (service_type) DO NOTHING;

INSERT INTO public.libra_client_profiles (id, name, phone, email, emergency_contact, insurance_company, policy_number, vehicle_brand, vehicle_model, vehicle_year, vehicle_color, vehicle_plate, vehicle_type)
VALUES (
  'usr-client-1',
  'Alejandro Mendoza Ríos',
  '55 4821 9034',
  'alejandro.mendoza@correo.mx',
  'Laura Mendoza · 55 3910 2281',
  'Quálitas Seguros',
  'POL-884120-MX',
  'Volkswagen',
  'Jetta Comfortline',
  '2023',
  'Gris Platino',
  'NXP-482-B',
  'automovil'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.libra_users (id, name, email, phone, role, active, verified, online, unit_name, vehicle_plate, vehicle_model, license_number, rating, completed_services, location_lat, location_lng, documents)
VALUES
  (
    'usr-client-1', 'Alejandro Mendoza Ríos', 'alejandro.mendoza@correo.mx', '55 4821 9034', 'client',
    TRUE, TRUE, TRUE, NULL, 'NXP-482-B', 'VW Jetta 2023', NULL, 4.90, 3, 19.4270, -99.1676,
    '[{"id":"d-c1","name":"INE / Identificación oficial","status":"validado","updatedAt":"2026-11-12"},{"id":"d-c2","name":"Tarjeta de circulación","status":"validado","updatedAt":"2026-11-12"}]'::jsonb
  ),
  (
    'usr-client-2', 'Sofía Hernández Castro', 'sofia.hernandez@correo.mx', '55 7219 3310', 'client',
    TRUE, FALSE, FALSE, NULL, 'PGT-912-A', 'Mazda CX-5 2024', NULL, 4.80, 1, 19.4194, -99.1618,
    '[{"id":"d-c3","name":"INE / Identificación oficial","status":"validado","updatedAt":"2026-12-01"},{"id":"d-c4","name":"Póliza de seguro vigente","status":"pendiente","updatedAt":"2026-12-10"}]'::jsonb
  ),
  (
    'usr-prov-librador', 'Carlos Eduardo Salinas', 'carlos.salinas@libravial.mx', '55 6120 4490', 'librador',
    TRUE, TRUE, TRUE, 'Unidad Librador L-04', 'LBR-041-CD', 'Toyota Hilux Auxilio', 'PER-VIAL-9921', 4.96, 142, 19.4352, -99.1528,
    '[{"id":"d-l1","name":"Licencia de conducir vigente","status":"validado","updatedAt":"2026-10-02"},{"id":"d-l2","name":"Acreditación de Perito / Librador","status":"validado","updatedAt":"2026-10-02"},{"id":"d-l3","name":"Seguro de responsabilidad civil","status":"validado","updatedAt":"2026-10-02"}]'::jsonb
  ),
  (
    'usr-prov-grua', 'Roberto Domínguez Vargas', 'roberto.gruas@libravial.mx', '55 8301 7742', 'grua',
    TRUE, TRUE, TRUE, 'Grúa Plataforma G-12', 'GRU-128-MX', 'Isuzu ELF 600 Plataforma', 'FED-B-77412', 4.92, 218, 19.4212, -99.1745,
    '[{"id":"d-g1","name":"Licencia Federal Tipo B","status":"validado","updatedAt":"2026-08-19"},{"id":"d-g2","name":"Permiso SCT de arrastre","status":"validado","updatedAt":"2026-08-19"},{"id":"d-g3","name":"Póliza de daños en traslado","status":"validado","updatedAt":"2026-08-19"}]'::jsonb
  ),
  (
    'usr-prov-ambulancia', 'Dra. Mariana Vega Morales', 'mariana.vega@libravial.mx', '55 9182 5501', 'ambulancia',
    TRUE, TRUE, TRUE, 'Ambulancia Terapia A-07', 'AMB-074-MX', 'Mercedes Sprinter Urgencias', 'COFEPRIS-44019', 4.99, 96, 19.4408, -99.1792,
    '[{"id":"d-a1","name":"Dictamen COFEPRIS vigente","status":"validado","updatedAt":"2026-09-22"},{"id":"d-a2","name":"Cédula TUM / Médico","status":"validado","updatedAt":"2026-09-22"},{"id":"d-a3","name":"Póliza unidad de emergencia","status":"validado","updatedAt":"2026-09-22"}]'::jsonb
  ),
  (
    'usr-prov-abogado', 'Lic. Fernando Ortega Paredes', 'fernando.ortega@libravial.mx', '55 5409 8812', 'abogado',
    TRUE, TRUE, TRUE, 'Unidad Jurídica J-02', 'LEG-204-MX', 'Honda Civic Jurídico', 'CED-PROF-8834120', 4.95, 84, 19.4158, -99.1564,
    '[{"id":"d-j1","name":"Cédula Profesional SEP","status":"validado","updatedAt":"2026-07-08"},{"id":"d-j2","name":"Constancia de Registro Penal Vial","status":"validado","updatedAt":"2026-07-08"},{"id":"d-j3","name":"Identificación oficial vigente","status":"pendiente","updatedAt":"2026-12-14"}]'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 8. Supabase Storage: Bucket para Evidencias Multimedia (Fotos, Videos, Audios)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'libra-evidences',
  'libra-evidences',
  TRUE,
  26214400,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'audio/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg']
)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "libra_evidences_public_read" ON storage.objects;
CREATE POLICY "libra_evidences_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'libra-evidences');

DROP POLICY IF EXISTS "libra_evidences_public_insert" ON storage.objects;
CREATE POLICY "libra_evidences_public_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'libra-evidences');

DROP POLICY IF EXISTS "libra_evidences_public_update" ON storage.objects;
CREATE POLICY "libra_evidences_public_update" ON storage.objects
  FOR UPDATE USING (bucket_id = 'libra-evidences');


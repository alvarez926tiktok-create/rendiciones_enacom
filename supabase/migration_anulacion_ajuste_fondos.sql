-- ==============================================================================
-- MIGRACIÓN: ANULACIÓN Y AJUSTE DE FONDOS ASIGNADOS
-- ==============================================================================

-- 1. ACTUALIZAR ESTADOS PERMITIDOS EN TABLA FONDOS_ASIGNADOS
ALTER TABLE public.fondos_asignados DROP CONSTRAINT IF EXISTS fondos_asignados_estado_check;
ALTER TABLE public.fondos_asignados
  ADD CONSTRAINT fondos_asignados_estado_check
  CHECK (estado IN ('activo', 'por_devolver', 'cerrado', 'anulado'));

-- 2. AGREGAR COLUMNAS DE AUDITORÍA PARA ANULACIÓN DE FONDOS
ALTER TABLE public.fondos_asignados
  ADD COLUMN IF NOT EXISTS motivo_anulacion TEXT,
  ADD COLUMN IF NOT EXISTS anulado_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS anulado_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_fondos_anulado_por ON public.fondos_asignados(anulado_por);

-- 3. ACTUALIZAR TIPOS Y MONTOS PERMITIDOS EN TABLA RECARGAS_FONDOS
ALTER TABLE public.recargas_fondos DROP CONSTRAINT IF EXISTS recargas_fondos_tipo_check;
ALTER TABLE public.recargas_fondos
  ADD CONSTRAINT recargas_fondos_tipo_check
  CHECK (tipo IN ('inicial', 'recarga', 'ajuste'));

ALTER TABLE public.recargas_fondos DROP CONSTRAINT IF EXISTS recargas_fondos_monto_check;
ALTER TABLE public.recargas_fondos
  ADD CONSTRAINT recargas_fondos_monto_check
  CHECK (monto <> 0);

-- 4. RECARGAR SCHEMA CACHE DE POSTGREST INMEDIATAMENTE
NOTIFY pgrst, 'reload schema';

# Especificación Técnica y Funcional del Proyecto (SPEC.md)

## 1. Objetivo General
Desarrollar una aplicación web **Mobile-First** ultra simple y rápida para la **rendición de gastos de trabajadores en terreno** y el **control centralizado por parte de un administrador**.

---

## 2. Filosofía y Principios de Diseño
- **Principio KISS Estricto:** Mantener cada componente, flujo y vista lo más simple posible.
- **Prohibición de Sobreingeniería:** Prohibidos gráficos complejos, librerías innecesarias, wizards o flujos multipaso.
- **Mobile-First Real:** Diseñado prioritariamente para la experiencia ágil en smartphones en terreno con conexiones variables.
- **Inmutabilidad del Gasto:** Las rendiciones enviadas por los trabajadores no pueden ser modificadas ni borradas por el empleado.

---

## 3. Stack Tecnológico & Restricciones

- **Framework Web:** Next.js (App Router).
- **Estilos:** Tailwind CSS.
- **Backend / BaaS:** Supabase (PostgreSQL, Supabase Auth, Supabase Storage).
- **Librerías de Acceso a Supabase Autorizadas:**
  - `@supabase/ssr`
  - `@supabase/supabase-js`
- **Restricciones Tecnológicas Obligatorias:**
  - **Prohibido** el uso de ORMs (Prisma, Drizzle, TypeORM, etc.). Toda interacción se realiza mediante el cliente oficial de Supabase.
  - **Prohibidas** librerías de visualización de gráficos o paquetes redundantes.
- **Despliegue:** Vercel.

---

## 4. Roles, Permisos y Vistas

### 4.1. Rol `empleado`
- **Experiencia de Usuario:**
  - Diseño responsivo adaptativo: Flujo vertical táctil optimizado en smartphones (`< 1024px`) y grilla equilibrada de 2 columnas en escritorio (`lg:grid-cols-12`) con contenedor `max-w-7xl mx-auto px-4 sm:px-6 lg:px-8`.
    - **Columna Izquierda (`lg:col-span-5`):** Panel de Saldos arriba y Formulario de Nueva Rendición sticky debajo.
    - **Columna Derecha (`lg:col-span-7`):** Historial completo con filtros horizontales y modal de cartola.
  - Formulario de rendición rápido en **1 sola pantalla**.
  - Visualización directa de su propio historial de rendiciones enviadas (orden descendente).
- **Campos Obligatorios del Formulario:**
  1. **Categoría** (lista fija obligatoria):
     - `Bencina`
     - `Transporte`
     - `Comida`
     - `Materiales`
     - `Viáticos`
     - `Otro`
  2. **Número de Comprobante:** Texto identificador del comprobante/boleta/factura.
  3. **Monto:** Número entero sin decimales (CLP).
  4. **Foto del Comprobante:** Permite abrir la cámara trasera en dispositivos móviles (`capture="environment"` con `accept="image/*"`).
  - **Modalidad Contable de Rendición:**
    - *Descontar de Fondo Asignado (Anticipo):* Si el colaborador tiene un fondo activo, descuenta del saldo otorgado por la empresa (`tipo_rendicion = 'anticipo'`, `estado = 'aplicado_a_fondo'`).
    - *Gasto Propio (Solicitar Reembolso):* Dinero pagado del bolsillo del trabajador (`tipo_rendicion = 'reembolso'`, `estado = 'por_pagar'`).
  - **Panel de Saldos y Conciliación del Empleado:**
    - *Fondo Activo:* Muestra Monto Asignado, Total Rendido y Saldo Restante por devolver. Incluye botón "Devolver Sobrante y Cerrar Fondo" con subida de comprobante de transferencia bancaria y cierre en $0.
    - *Reembolsos Acumulados:* Total adeudado por la empresa en estado `'por_pagar'`.
  - **Modificación y Eliminación:** El colaborador tiene la facultad de **editar** o **eliminar** sus propias rendiciones enviadas en caso de error o boletas duplicadas (rectificar categoría, comprobante, monto o foto, o eliminar el registro y su archivo asociado).
  - **Filtros Temporales en Historial:** Consulta de rendiciones por períodos ('Todos', 'Hoy / Del día', 'Últimos 7 días', 'Último mes', 'Mes en particular') con tarjeta/banner de total acumulado en el período y estado de conciliación (`Aplicado a Fondo`, `Por Pagar`, `Cerrado`).

### 4.2. Rol `admin`
- **Experiencia de Usuario:**
  - Panel centralizado con visibilidad completa de todas las rendiciones de todos los usuarios.
  - **Tarjetas de Sumatoria Total y Balance Contable:**
    - Total Por Pagar a Empleados (Reembolsos pendientes).
    - Total Fondos Activos / Por Devolver (Saldos en manos de colaboradores).
    - Total Saldado / Cerrado (Histórico conciliado).
  - **Asignación de Fondos / Viáticos:** Modal para asignar dinero previo a un colaborador indicando Motivo y Monto asignado.
  - **Conciliación y Pago de Reembolsos:** Opción "Pagar / Reembolsar" en gastos pendientes, con subida de comprobante de transferencia bancaria de la empresa y cierre del gasto.
  - **Filtros Dinámicos Combinados:**
    - Por **Estado**: 'Todos', 'Por Pagar', 'Aplicado a Fondo', 'Cerrado'.
    - Por **Fecha / Período**: 'Todos', 'Últimos 7 días', 'Últimos 15 días', 'Último mes', 'Mes en particular' (input month nativo), 'Último año'.
    - Por **Usuario**.
    - Por **Área de la empresa** (lista fija obligatoria):
      - `Ingeniería Eléctrica`
      - `Informática`
      - `Administrativo`
      - `Contabilidad`
      - `Ventas`
      - `Logística`
      - `Gerencia`
    - Por **Categoría**.
  - **Tabla de Rendiciones:** Registro detallado de todas las rendiciones con datos del empleado, área, fecha, categoría, comprobante, tipo de rendición, estado y monto.
  - **Modal Visor de Comprobantes:** Visualización en alta resolución de la foto de la boleta o factura bajo demanda y de comprobantes de pago.
  - **Exportación de Informes Ejecutivos en PDF:**
    - Botón de exportación rápida a PDF reactivo a los filtros activos (por Área, Colaborador, Rango de Fecha, Estado y Categoría).
    - Maquetado corporativo para impresión (`@media print` nativo sin librerías pesadas): membrete ENACOM, parámetros de auditoría filtrados, tarjetas de sumatoria total y tabla completa de rendiciones con tipo y estado.
  - **Módulo de Gestión de Personal (Usuarios):**
    - Creación directa de usuarios (Nombre, Email, Contraseña temporal, Rol, Área).
    - Edición completa de colaboradores: actualización de Nombre, Email, Rol, Área y Contraseña (opcional) mediante Supabase Admin API (`updateUserById`) y sincronización con `public.profiles`.

---

## 5. Arquitectura de Base de Datos y Almacenamiento (Supabase)

### 5.1. Esquema Relacional (PostgreSQL)

#### Tabla `profiles`
Extensión del usuario autenticado en `auth.users`:
- `id`: `UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `nombre`: `TEXT NOT NULL`
- `email`: `TEXT NOT NULL`
- `rol`: `TEXT NOT NULL CHECK (rol IN ('admin', 'empleado'))`
- `area`: `TEXT NOT NULL CHECK (area IN ('Ingeniería Eléctrica', 'Informática', 'Administrativo', 'Contabilidad', 'Ventas', 'Logística', 'Gerencia'))`
- `created_at`: `TIMESTAMPTZ DEFAULT now()`

#### Tabla `fondos_asignados`
Registro de anticipos / viáticos entregados previamente por la empresa:
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `correlativo`: `SERIAL` (correlativo numérico para generación de folios cortos `#F-001`)
- `user_id`: `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
- `admin_id`: `UUID REFERENCES profiles(id) ON DELETE SET NULL`
- `motivo`: `TEXT NOT NULL`
- `monto_asignado`: `INTEGER NOT NULL CHECK (monto_asignado > 0)`
- `estado`: `TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'por_devolver', 'cerrado'))`
- `comprobante_devolucion_url`: `TEXT NULL`
- `monto_devuelto`: `INTEGER NOT NULL DEFAULT 0 CHECK (monto_devuelto >= 0)`
- `created_at`: `TIMESTAMPTZ DEFAULT now()`

#### Tabla `gastos`
Registro individual de rendición de gastos:
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `correlativo`: `SERIAL` (correlativo numérico para generación de folios cortos `#G-101`)
- `user_id`: `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
- `categoria`: `TEXT NOT NULL CHECK (categoria IN ('Bencina', 'Transporte', 'Comida', 'Materiales', 'Viáticos', 'Otro'))`
- `numero_comprobante`: `TEXT NOT NULL`
- `monto`: `INTEGER NOT NULL CHECK (monto > 0)`
- `foto_url`: `TEXT NOT NULL`
- `tipo_rendicion`: `TEXT NOT NULL DEFAULT 'reembolso' CHECK (tipo_rendicion IN ('anticipo', 'reembolso'))`
- `fondo_id`: `UUID NULL REFERENCES fondos_asignados(id) ON DELETE SET NULL`
- `estado`: `TEXT NOT NULL DEFAULT 'por_pagar' CHECK (estado IN ('aplicado_a_fondo', 'por_pagar', 'cerrado'))`
- `comprobante_pago_url`: `TEXT NULL`
- `created_at`: `TIMESTAMPTZ DEFAULT now()`
- **Constraint de Unicidad:**
  - `CONSTRAINT unique_user_comprobante UNIQUE (user_id, numero_comprobante)` para evitar duplicidad de boletas para un mismo usuario.

#### Tabla `abonos_reembolsos`
Registro de pagos parciales o abonos realizados por la empresa para cubrir gastos propios:
- `id`: `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `gasto_id`: `UUID NOT NULL REFERENCES gastos(id) ON DELETE CASCADE`
- `admin_id`: `UUID REFERENCES profiles(id) ON DELETE SET NULL`
- `monto_abonado`: `INTEGER NOT NULL CHECK (monto_abonado > 0)`
- `comprobante_pago_url`: `TEXT NULL`
- `notas`: `TEXT NULL`
- `created_at`: `TIMESTAMPTZ DEFAULT now()`

### 5.2. Almacenamiento (Supabase Storage)
- **Bucket:** Privado, denominado `comprobantes`.
- **Estructura de Almacenamiento:**
  `{user_id}/{timestamp}_{numero_comprobante}.jpg`

### 5.3. Seguridad y Políticas RLS (Row Level Security)
- **Tabla `profiles`:**
  - Empleados pueden consultar únicamente su propio perfil (`auth.uid() = id`).
  - Administradores pueden consultar todos los perfiles.
- **Tabla `gastos`:**
  - Empleados pueden insertar únicamente registros propios (`auth.uid() = user_id`).
  - Empleados pueden consultar únicamente sus propias rendiciones (`auth.uid() = user_id`).
  - Empleados pueden modificar (`UPDATE`) y eliminar (`DELETE`) únicamente sus propias rendiciones (`auth.uid() = user_id`).
  - Administradores tienen permisos completos de lectura, modificación y eliminación sobre todos los registros.
- **Storage `comprobantes`:**
  - Subida (`INSERT`): Restringida al usuario autenticado dentro de su propio prefijo `{user_id}`.
  - Lectura (`SELECT`): El empleado accede a sus comprobantes; el administrador tiene acceso a todos los comprobantes.

---

## 6. Plan de Ejecución por Fases (Desarrollo Incremental)

1. **Fase 1: Script SQL de Supabase**
   - Creación de tablas `profiles` y `gastos` con tipos, checks y constraints de unicidad.
   - Creación y configuración del bucket privado de storage `comprobantes`.
   - Implementación y activación de políticas de seguridad RLS en tablas y storage.

2. **Fase 2: Configuración Base de Next.js, Conexión a Supabase y Autenticación**
   - Configuración limpia de Next.js (App Router) y Tailwind CSS.
   - Configuración de clientes Supabase (`@supabase/ssr`).
   - Pantalla de inicio de sesión (Login).
   - Middleware de protección de rutas y redirección automática según rol (`/admin` vs `/rendiciones`).

3. **Fase 3: Interfaz Empleado**
   - Formulario móvil rápido en 1 pantalla con soporte para cámara trasera (`capture="environment"`).
   - Subida directa al bucket y guardado atómico en la tabla `gastos`.
   - Manejo de comprobantes duplicados con mensaje claro al usuario.
   - Historial personal de rendiciones enviadas.

4. **Fase 4: Interfaz Administrador**
   - Tarjetas de sumatorias totales globales.
   - Filtros reactivos por Usuario y por Área corporativa.
   - Tabla de todas las rendiciones registradas.
   - Modal interactivo para visualizar comprobantes en alta resolución.

5. **Fase 5: Lógica Contable de Fondos por Rendir (Anticipos) vs Reembolsos y Conciliación**
   - Implementación de `fondos_asignados` y asignación de viáticos por parte del administrador.
   - Registro de gastos con modalidad clara: Descontar de Fondo vs Gasto Propio (Reembolso).
   - Panel de saldos para el colaborador con conciliación y devolución de sobrantes con comprobante bancario.
   - Panel de control contable con tarjetas de balance (Por Pagar, Fondos Activos, Total Conciliado).
   - Acción de nivelación administrativa (Pagar / Reembolsar) con respaldo fotográfico de transferencia.
   - Exportación de informes ejecutivos en PDF con filtros de auditoría cruzados.

6. **Fase 6: Folios Cortos, Abonos Parciales y Modal de Cartola / Detalle**
   - Identificadores legibles automáticos: `#F-001` para fondos/viáticos y `#G-101` para gastos/reembolsos.
   - Tabla `abonos_reembolsos` para pagos parciales escalonados con comprobante bancario.
   - Modal de Cartola / Detalle con trazabilidad cronológica completa para empleados y administradores.
   - Acciones rápidas administrativas de abono y cierre definitivo desde la cartola.

7. **Fase 7: Control de Saldo en Viáticos y Autogestión de Contraseña**
   - **Validación de Saldo en Fondos Asignados (Tope de Viáticos):**
     - Cálculo reactivo en tiempo real del saldo disponible (`monto_asignado - boletas_descontadas - monto_devuelto`).
     - Alerta visual y bloqueo preventivo mediante modal si el monto supera el saldo disponible.
     - Botones de acción rápida: ajuste automático del monto al saldo disponible exacto o cambio de modalidad a "Gasto Propio (Reembolso)".
     - Validación atómica en servidor (`registrarGasto` y `modificarGasto`) para garantizar consistencia y prevenir sobregiros.
   - **Autogestión de Contraseña de Empleados:**
     - Botón de gestión en cabecera del empleado con modal seguro para ingreso y confirmación de nueva contraseña (mínimo 6 caracteres).
     - Actualización mediante Server Action usando `supabase.auth.updateUser({ password })`.

8. **Fase 8: Folios Maestros Contextuales y Trazabilidad de Devoluciones**
   - **Identificadores y Cartolas Contextuales:**
     - Folios diferenciados: `#F-xxx` para Fondos/Viáticos, `#R-xxx` para Reembolsos propios y `#G-xxx` para boletas individuales.
     - Navegación contextual: al hacer clic en el folio o en "Ver Cartola" de un gasto tipo anticipo, abre la Cartola Maestra del Fondo (`tipo="fondo"`), permitiendo ver el ciclo completo de la partida (monto asignado, boletas descontadas y devolución de sobrante).
   - **Trazabilidad de Fondos Cerrados y Devoluciones:**
     - Cierre atómico: al realizar la devolución del sobrante en `devolverSobrante`, se actualiza el fondo y sus boletas hijas a estado `'cerrado'`.
     - Historial accesible de fondos cerrados en el panel del colaborador para revisar devoluciones y comprobantes de transferencias bancarias en cualquier momento.

9. **Fase 9: Flujo de Aprobación Admin, Recargas sobre el Mismo Folio y Cámara/Galería en Devolución**
   - **Flujo de Aprobación / Rechazo de Rendiciones:**
     - Toda nueva rendición (`registrarGasto`) inicia en estado `'pendiente'`.
     - Los anticipos vinculados a un fondo no descuentan saldo ni computan en `total_rendido` hasta que el administrador los aprueba (`aprobarGasto` -> `'aplicado_a_fondo'`).
     - Los gastos propios de reembolso inician en `'pendiente'` y al ser aprobados pasan a `'por_pagar'`.
     - Si una rendición es rechazada (`rechazarGasto`), pasa a estado `'rechazado'` con registro del motivo (`motivo_rechazo`) visible para el colaborador, sin afectar balances contables ni saldos de fondos.
     - El panel de administración incluye botones de acción rápida para aprobar o rechazar con modal para ingreso de motivo, además de filtros por estado contable.
   - **Recargas Acumuladas sobre el Mismo Fondo (`#F-xxx`):**
     - Al asignar un fondo a un colaborador con fondo activo o por devolver, se suma el nuevo monto al `monto_asignado` del mismo registro y se registra en `recargas_fondos` (tabla con `tipo: 'inicial' | 'recarga'`).
     - La Cartola (`ModalCartolaDetalle`) muestra cronológicamente tanto la asignación inicial como cada recarga subsiguiente, boletas aprobadas descontadas y devoluciones.
   - **Selector Dual de Cámara y Galería/PDF en Devolución de Sobrante:**
     - En el modal de devolución de sobrante y conciliación del colaborador se ofrecen dos opciones: "📸 Tomar Foto (Cámara)" con `capture="environment"` o "📁 Galería o Archivo PDF" (`accept="image/*,application/pdf"` sin forzar cámara).
     - Soporte para adjuntar comprobantes en imagen y documentos PDF sin fallos de compresión.

10. **Fase 10: Auditoría y Trazabilidad de Administradores en Aprobaciones, Rechazos y Abonos**
    - **Esquema de Base de Datos (`supabase/migration_auditoria_admin.sql`):**
      - Columnas en `gastos`: `revisado_por UUID REFERENCES public.profiles(id)`, `revisado_at TIMESTAMPTZ`, `motivo_rechazo TEXT`.
      - Columnas de administrador en `abonos_reembolsos`, `recargas_fondos` y `fondos_asignados`: `admin_id UUID REFERENCES public.profiles(id)`.
    - **Registro Automático en Server Actions:**
      - Al aprobar (`aprobarGasto`): guarda `revisado_por: adminUser.id`, `revisado_at: NOW()`, limpia `motivo_rechazo: null`.
      - Al rechazar (`rechazarGasto`): guarda `revisado_por: adminUser.id`, `revisado_at: NOW()`, y almacena `motivo_rechazo`.
      - Al pagar o abonar (`reembolsarGasto`, `registrarAbonoReembolso`, `cerrarFolioDefinitivo`): registra `revisado_por` y `revisado_at`.
      - Al asignar o recargar fondo (`asignarFondo`): registra `admin_id: adminUser.id` en el fondo y en `recargas_fondos`.
    - **Visibilidad en Interfaz y Cartola:**
      - En `PanelAdmin.tsx`: muestra en la tabla y tarjetas móviles el administrador revisor y fecha de aprobación/rechazo.
      - En `ModalCartolaDetalle.tsx`: muestra en el historial cronológico el administrador que aprobó/rechazó cada boleta, así como el admin que efectuó cada abono o recarga.
      - En `HistorialGastos.tsx`: el empleado visualiza con transparencia quién y cuándo revisó cada una de sus rendiciones.

11. **Fase 11: Liquidación Consolidada de Reembolsos por Colaborador y Modalidad Dual**
    - **Operación Dual Coexistente:**
      - Mantiene intacta la opción de pago individual o abono parcial boleta por boleta (`reembolsarGasto` y `registrarAbonoReembolso`) para casos de pago priorizado o escalonado.
      - Agrega la acción consolidada de liquidación total por colaborador (`liquidarReembolsosUsuario`).
    - **Servidor y Almacenamiento Eficiente:**
      - Sube una sola vez el comprobante bancario único a Supabase Storage (`reembolsos/${userId}_liquidacion_${timestamp}.${ext}`).
      - Calcula los saldos pendientes exactos de todas las rendiciones en estado `'por_pagar'` del colaborador.
      - Registra atómicamente los abonos en `abonos_reembolsos` y actualiza todos los gastos a `'cerrado'` con auditoría (`revisado_por`, `revisado_at`).
    - **Interfaz de Usuario (Panel Administrador):**
      - Al filtrar por un colaborador con saldo pendiente, se despliega un banner de liquidación y un botón destacado en la cabecera de la tabla.
      - Modal de liquidación con desglose de comprobantes incluidos, suma total calculada, subida única de comprobante de transferencia y nota de referencia TEF.

12. **Fase 12: Visor Interactivo Unificado con Zoom/Rotación y Corrección de Fondos (Ajuste y Anulación)**
    - **Visor Unificado de Comprobantes (`components/VisorComprobanteModal.tsx`):**
      - Componente unificado que reemplaza los visores duplicados en `PanelAdmin.tsx`, `HistorialGastos.tsx` y `ModalCartolaDetalle.tsx`.
      - Soporte para comprobantes en imagen y documentos PDF (`<iframe>`).
      - Controles de zoom con botones rápidos (1x, 1.5x, 2x, 3x, ajustar/restablecer) y zoom fino mediante rueda del mouse (`wheel`).
      - Desplazamiento y paneo suave (`overflow: auto`, dragging/scroll) al estar ampliado.
      - Botones de rotación en incrementos de 90° (horario y antihorario) para documentos o boletas tomadas de costado o invertidas.
      - Enlace directo "Abrir Original" para abrir el comprobante en alta resolución en una pestaña nueva del navegador.
    - **Corrección de Fondos Mal Asignados (`#F-xxx`):**
      - **Migración SQL (`supabase/migration_anulacion_ajuste_fondos.sql`):**
        - Habilita estado `'anulado'` en `fondos_asignados.estado`.
        - Agrega columnas de auditoría `motivo_anulacion TEXT`, `anulado_at TIMESTAMPTZ`, `anulado_por UUID REFERENCES profiles(id)`.
        - Permite `recargas_fondos.tipo` como `'ajuste'` y habilita `recargas_fondos.monto <> 0` (admite ajustes delta negativos).
      - **Anulación Segura (`anularFondo`):**
        - Valida en servidor que el fondo no tenga boletas aprobadas (`aplicado_a_fondo` o `cerrado`) ni devoluciones registradas (`monto_devuelto === 0`).
        - Marca el fondo como `'anulado'` registrando el admin responsable, fecha y motivo.
        - Las consultas de fondo vigente y registro de nuevas rendiciones ignoran fondos anulados.
      - **Ajuste de Monto Asignado (`ajustarFondo`):**
        - Permite rectificar el monto asignado total validando que `nuevoMonto >= total_rendido_aprobado + monto_devuelto`.
        - Actualiza `fondos_asignados.monto_asignado`.
        - Registra un movimiento de auditoría en `recargas_fondos` con `tipo: 'ajuste'`, delta del movimiento, motivo y admin responsable para que quede reflejado en la Cartola.
      - **Interfaz en Cartola y Panel Admin:**
        - Controles en `ModalCartolaDetalle.tsx` para ajustar monto o anular fondo según corresponda.
        - Línea de tiempo en Cartola muestra los eventos de tipo `'ajuste'` y evento de `'anulado'` con motivo y responsable.
        - Indicador de estado y badge `'✕ Anulado'` en la tabla de fondos del panel de administración.

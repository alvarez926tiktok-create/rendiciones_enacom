'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

export type FondoActionState = {
  success?: boolean;
  error?: string;
  message?: string;
};

// Verificar si el usuario actual es admin
async function verificarAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('rol')
    .eq('id', user.id)
    .single();

  return profile?.rol === 'admin' ? user : null;
}

// 1. Asignar fondo / viático a un empleado (o recargar sobre fondo activo)
export async function asignarFondo(
  prevState: FondoActionState | null,
  formData: FormData
): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  const userId = formData.get('userId') as string;
  const motivo = (formData.get('motivo') as string)?.trim();
  const montoRaw = formData.get('monto') as string;

  if (!userId) {
    return { error: 'Debes seleccionar un colaborador.' };
  }
  if (!motivo) {
    return { error: 'Debes ingresar el motivo de la asignación de fondo (ej. Viático Terreno Sur).' };
  }

  const montoAsignado = parseInt(montoRaw, 10);
  if (isNaN(montoAsignado) || montoAsignado <= 0) {
    return { error: 'El monto asignado debe ser un número entero positivo (sin decimales).' };
  }

  try {
    const supabase = await createClient();

    // 1. Verificar si el colaborador ya tiene un fondo activo o por devolver
    const { data: fondoActivo } = await supabase
      .from('fondos_asignados')
      .select('id, correlativo, monto_asignado, motivo, estado')
      .eq('user_id', userId)
      .in('estado', ['activo', 'por_devolver'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fondoActivo) {
      // Recarga sobre el mismo fondo
      const nuevoTotal = fondoActivo.monto_asignado + montoAsignado;
      const { error: updateError } = await supabase
        .from('fondos_asignados')
        .update({
          monto_asignado: nuevoTotal,
          estado: 'activo',
        })
        .eq('id', fondoActivo.id);

      if (updateError) {
        return { error: `Error al recargar fondo: ${updateError.message}` };
      }

      // Registrar evento de recarga en recargas_fondos
      await supabase.from('recargas_fondos').insert({
        fondo_id: fondoActivo.id,
        admin_id: adminUser.id,
        monto: montoAsignado,
        motivo,
        tipo: 'recarga',
      });

      revalidatePath('/admin');
      revalidatePath('/rendiciones');
      return {
        success: true,
        message: `Recarga de $${new Intl.NumberFormat('es-CL').format(montoAsignado)} agregada exitosamente al fondo existente. Nuevo total asignado: $${new Intl.NumberFormat('es-CL').format(nuevoTotal)}.`,
      };
    }

    // Si no tiene fondo activo, crear uno nuevo
    const { data: nuevoFondo, error: insertError } = await supabase
      .from('fondos_asignados')
      .insert({
        user_id: userId,
        admin_id: adminUser.id,
        motivo,
        monto_asignado: montoAsignado,
        estado: 'activo',
        monto_devuelto: 0,
      })
      .select('id')
      .single();

    if (insertError) {
      console.error('Error al asignar fondo:', insertError);
      return { error: `Error al registrar fondo: ${insertError.message}` };
    }

    if (nuevoFondo) {
      // Registrar asignación inicial en recargas_fondos
      await supabase.from('recargas_fondos').insert({
        fondo_id: nuevoFondo.id,
        admin_id: adminUser.id,
        monto: montoAsignado,
        motivo,
        tipo: 'inicial',
      });
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return {
      success: true,
      message: `Fondo de $${new Intl.NumberFormat('es-CL').format(montoAsignado)} asignado exitosamente.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en asignarFondo:', err);
    return { error: `Error del servidor: ${err.message || 'Error desconocido'}` };
  }
}

// 2. Pagar / Reembolsar un gasto propio de empleado (Total)
export async function reembolsarGasto(
  prevState: FondoActionState | null,
  formData: FormData
): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  const gastoId = formData.get('gastoId') as string;
  const comprobantePago = formData.get('comprobantePago') as File | null;

  if (!gastoId) {
    return { error: 'Identificador de gasto no válido.' };
  }
  if (!comprobantePago || comprobantePago.size === 0) {
    return { error: 'Debes adjuntar el comprobante o captura de la transferencia bancaria.' };
  }

  try {
    const supabase = await createClient();

    // 1. Obtener datos del gasto
    const { data: gasto, error: fetchError } = await supabase
      .from('gastos')
      .select('id, user_id, monto, numero_comprobante')
      .eq('id', gastoId)
      .single();

    if (fetchError || !gasto) {
      return { error: 'El gasto no fue encontrado.' };
    }

    // 2. Subir comprobante bancario a storage
    const timestamp = Date.now();
    const filePath = `reembolsos/${gasto.user_id}_${timestamp}.jpg`;

    const arrayBuffer = await comprobantePago.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const { error: uploadError } = await supabase.storage
      .from('comprobantes')
      .upload(filePath, fileBuffer, {
        contentType: comprobantePago.type || 'image/jpeg',
        upsert: false,
      });

    if (uploadError) {
      console.error('Error al subir comprobante de reembolso:', uploadError);
      return { error: `Error al subir comprobante: ${uploadError.message}` };
    }

    // 3. Registrar también en la tabla 'abonos_reembolsos' para trazabilidad
    await supabase.from('abonos_reembolsos').insert({
      gasto_id: gastoId,
      admin_id: adminUser.id,
      monto_abonado: gasto.monto,
      comprobante_pago_url: filePath,
      notas: 'Pago total de reembolso',
    });

    // 4. Actualizar gasto a estado 'cerrado' y guardar comprobante_pago_url
    const { error: updateError } = await supabase
      .from('gastos')
      .update({
        estado: 'cerrado',
        comprobante_pago_url: filePath,
        revisado_por: adminUser.id,
        revisado_at: new Date().toISOString(),
      })
      .eq('id', gastoId);

    if (updateError) {
      await supabase.storage.from('comprobantes').remove([filePath]);
      return { error: `Error al cerrar gasto: ${updateError.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return {
      success: true,
      message: `Reembolso del comprobante #${gasto.numero_comprobante} registrado y cerrado exitosamente.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en reembolsarGasto:', err);
    return { error: `Error del servidor: ${err.message || 'Error desconocido'}` };
  }
}

// 2.1 Liquidación Consolidada de Todos los Reembolsos Pendientes de un Usuario
export async function liquidarReembolsosUsuario(
  prevState: FondoActionState | null,
  formData: FormData
): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  const userId = formData.get('userId') as string;
  const comprobantePago = formData.get('comprobantePago') as File | null;
  const notasInput = (formData.get('notas') as string)?.trim();

  if (!userId) {
    return { error: 'Debes seleccionar un colaborador.' };
  }
  if (!comprobantePago || comprobantePago.size === 0) {
    return { error: 'Debes adjuntar el comprobante o captura de la transferencia bancaria consolidada.' };
  }

  try {
    const supabase = await createClient();

    // 1. Obtener todas las rendiciones de tipo reembolso en estado 'por_pagar' para este usuario
    const { data: gastosPendientes, error: fetchError } = await supabase
      .from('gastos')
      .select('id, correlativo, monto, numero_comprobante, categoria')
      .eq('user_id', userId)
      .eq('tipo_rendicion', 'reembolso')
      .eq('estado', 'por_pagar');

    if (fetchError || !gastosPendientes || gastosPendientes.length === 0) {
      return { error: 'No se encontraron rendiciones de reembolso pendientes de pago para este colaborador.' };
    }

    // 2. Obtener los abonos previos de estas boletas para calcular saldos reales
    const gastoIds = gastosPendientes.map((g) => g.id);
    const { data: abonosPrevios } = await supabase
      .from('abonos_reembolsos')
      .select('gasto_id, monto_abonado')
      .in('gasto_id', gastoIds);

    const abonosPorGasto = new Map<string, number>();
    (abonosPrevios || []).forEach((a) => {
      abonosPorGasto.set(a.gasto_id, (abonosPorGasto.get(a.gasto_id) || 0) + a.monto_abonado);
    });

    // 3. Subir el comprobante bancario único a storage
    const timestamp = Date.now();
    const extension = comprobantePago.name.split('.').pop() || 'jpg';
    const filePath = `reembolsos/${userId}_liquidacion_${timestamp}.${extension}`;

    const arrayBuffer = await comprobantePago.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const { error: uploadError } = await supabase.storage
      .from('comprobantes')
      .upload(filePath, fileBuffer, {
        contentType: comprobantePago.type || 'image/jpeg',
        upsert: false,
      });

    if (uploadError) {
      console.error('Error al subir comprobante de liquidación:', uploadError);
      return { error: `Error al subir comprobante: ${uploadError.message}` };
    }

    const notaFinal = notasInput
      ? `Liquidación consolidada: ${notasInput}`
      : 'Liquidación consolidada de reembolsos';
    const nowIso = new Date().toISOString();

    let totalLiquidado = 0;
    const abonosToInsert: Array<{
      gasto_id: string;
      admin_id: string;
      monto_abonado: number;
      comprobante_pago_url: string;
      notas: string;
    }> = [];

    for (const gasto of gastosPendientes) {
      const previoAbonado = abonosPorGasto.get(gasto.id) || 0;
      const saldoPendiente = Math.max(0, gasto.monto - previoAbonado);

      if (saldoPendiente > 0) {
        totalLiquidado += saldoPendiente;
        abonosToInsert.push({
          gasto_id: gasto.id,
          admin_id: adminUser.id,
          monto_abonado: saldoPendiente,
          comprobante_pago_url: filePath,
          notas: notaFinal,
        });
      }
    }

    // 4. Registrar abonos en 'abonos_reembolsos' para trazabilidad contable
    if (abonosToInsert.length > 0) {
      const { error: insertAbonosError } = await supabase
        .from('abonos_reembolsos')
        .insert(abonosToInsert);

      if (insertAbonosError) {
        console.error('Error al registrar abonos de liquidación:', insertAbonosError);
        await supabase.storage.from('comprobantes').remove([filePath]);
        return { error: `Error al registrar abonos de liquidación: ${insertAbonosError.message}` };
      }
    }

    // 5. Actualizar todos los gastos liquidados a estado 'cerrado' con auditoría
    const { error: updateGastosError } = await supabase
      .from('gastos')
      .update({
        estado: 'cerrado',
        comprobante_pago_url: filePath,
        revisado_por: adminUser.id,
        revisado_at: nowIso,
      })
      .in('id', gastoIds);

    if (updateGastosError) {
      console.error('Error al cerrar gastos en liquidación:', updateGastosError);
      return { error: `Error al actualizar estado de las rendiciones: ${updateGastosError.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');

    return {
      success: true,
      message: `Liquidación exitosa: se saldaron y cerraron ${gastosPendientes.length} rendición(es) por un total de $${new Intl.NumberFormat('es-CL').format(totalLiquidado)}.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en liquidarReembolsosUsuario:', err);
    return { error: `Error del servidor: ${err.message || 'Error desconocido'}` };
  }
}

// 3. Registrar un Abono Parcial o Pago en un Gasto/Reembolso
export async function registrarAbonoReembolso(
  prevState: FondoActionState | null,
  formData: FormData
): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  const gastoId = formData.get('gastoId') as string;
  const montoAbonadoRaw = formData.get('montoAbonado') as string;
  const comprobantePago = formData.get('comprobantePago') as File | null;
  const notas = (formData.get('notas') as string)?.trim() || null;

  if (!gastoId) {
    return { error: 'Identificador de gasto no válido.' };
  }

  const montoAbonado = parseInt(montoAbonadoRaw, 10);
  if (isNaN(montoAbonado) || montoAbonado <= 0) {
    return { error: 'El monto abonado debe ser un número entero positivo.' };
  }

  if (!comprobantePago || comprobantePago.size === 0) {
    return { error: 'Debes adjuntar el comprobante o captura de la transferencia bancaria.' };
  }

  try {
    const supabase = await createClient();

    // 1. Obtener datos del gasto
    const { data: gasto, error: fetchError } = await supabase
      .from('gastos')
      .select('id, user_id, monto, numero_comprobante')
      .eq('id', gastoId)
      .single();

    if (fetchError || !gasto) {
      return { error: 'El gasto no fue encontrado.' };
    }

    // 2. Obtener abonos previos registrados
    const { data: abonosPrevios } = await supabase
      .from('abonos_reembolsos')
      .select('monto_abonado')
      .eq('gasto_id', gastoId);

    const totalAbonadoPrevio = (abonosPrevios || []).reduce((sum, a) => sum + a.monto_abonado, 0);
    const saldoPendiente = gasto.monto - totalAbonadoPrevio;

    if (montoAbonado > saldoPendiente) {
      return {
        error: `El monto abonado ($${new Intl.NumberFormat('es-CL').format(montoAbonado)}) no puede superar el saldo pendiente ($${new Intl.NumberFormat('es-CL').format(saldoPendiente)}).`,
      };
    }

    // 3. Subir comprobante bancario a storage
    const timestamp = Date.now();
    const filePath = `reembolsos/${gasto.user_id}_abono_${timestamp}.jpg`;

    const arrayBuffer = await comprobantePago.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const { error: uploadError } = await supabase.storage
      .from('comprobantes')
      .upload(filePath, fileBuffer, {
        contentType: comprobantePago.type || 'image/jpeg',
        upsert: false,
      });

    if (uploadError) {
      return { error: `Error al subir comprobante de abono: ${uploadError.message}` };
    }

    // 4. Insertar abono en la tabla 'abonos_reembolsos'
    const { error: insertAbonoError } = await supabase.from('abonos_reembolsos').insert({
      gasto_id: gastoId,
      admin_id: adminUser.id,
      monto_abonado: montoAbonado,
      comprobante_pago_url: filePath,
      notas,
    });

    if (insertAbonoError) {
      await supabase.storage.from('comprobantes').remove([filePath]);
      return { error: `Error al registrar abono: ${insertAbonoError.message}` };
    }

    // 5. Verificar si se saldó completamente la deuda
    const nuevoTotalAbonado = totalAbonadoPrevio + montoAbonado;
    const estaCompletado = nuevoTotalAbonado >= gasto.monto;

    await supabase
      .from('gastos')
      .update({
        estado: estaCompletado ? 'cerrado' : 'por_pagar',
        comprobante_pago_url: filePath,
        revisado_por: adminUser.id,
        revisado_at: new Date().toISOString(),
      })
      .eq('id', gastoId);

    revalidatePath('/admin');
    revalidatePath('/rendiciones');

    return {
      success: true,
      message: estaCompletado
        ? `Abono de $${new Intl.NumberFormat('es-CL').format(montoAbonado)} registrado. El gasto ha sido saldado y cerrado completamente.`
        : `Abono de $${new Intl.NumberFormat('es-CL').format(montoAbonado)} registrado con éxito. Saldo restante: $${new Intl.NumberFormat('es-CL').format(gasto.monto - nuevoTotalAbonado)}.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en registrarAbonoReembolso:', err);
    return { error: `Error del servidor: ${err.message || 'Error desconocido'}` };
  }
}

// 4. Cerrar Folio Definitivamente (Gastos)
export async function cerrarFolioDefinitivo(gastoId: string): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado.' };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('gastos')
      .update({
        estado: 'cerrado',
        revisado_por: adminUser.id,
        revisado_at: new Date().toISOString(),
      })
      .eq('id', gastoId);

    if (error) {
      return { error: `Error al cerrar folio: ${error.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return { success: true, message: 'Folio cerrado definitivamente.' };
  } catch (err: any) {
    return { error: err.message || 'Error desconocido' };
  }
}

// 5. Cerrar Fondo Definitivamente
export async function cerrarFondoDefinitivo(fondoId: string): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado.' };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from('fondos_asignados')
      .update({ estado: 'cerrado' })
      .eq('id', fondoId);

    if (error) {
      return { error: `Error al cerrar fondo: ${error.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return { success: true, message: 'Fondo cerrado definitivamente.' };
  } catch (err: any) {
    return { error: err.message || 'Error desconocido' };
  }
}

// 6. Aprobar Gasto / Rendición (Admin)
export async function aprobarGasto(gastoId: string): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  if (!gastoId) {
    return { error: 'Identificador de rendición no válido.' };
  }

  try {
    const supabase = await createClient();

    // Obtener información del gasto
    const { data: gasto, error: fetchError } = await supabase
      .from('gastos')
      .select('id, tipo_rendicion, fondo_id, monto, numero_comprobante')
      .eq('id', gastoId)
      .single();

    if (fetchError || !gasto) {
      return { error: 'La rendición no fue encontrada.' };
    }

    const nuevoEstado = gasto.tipo_rendicion === 'anticipo' ? 'aplicado_a_fondo' : 'por_pagar';

    const { error: updateError } = await supabase
      .from('gastos')
      .update({
        estado: nuevoEstado,
        motivo_rechazo: null,
        revisado_por: adminUser.id,
        revisado_at: new Date().toISOString(),
      })
      .eq('id', gastoId);

    if (updateError) {
      return { error: `Error al aprobar rendición: ${updateError.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return {
      success: true,
      message: `Comprobante #${gasto.numero_comprobante} aprobado exitosamente (${nuevoEstado === 'aplicado_a_fondo' ? 'descontado del fondo' : 'listo para pago'}).`,
    };
  } catch (err: any) {
    console.error('Error inesperado en aprobarGasto:', err);
    return { error: err.message || 'Error desconocido al aprobar la rendición.' };
  }
}

// 7. Rechazar Gasto / Rendición (Admin)
export async function rechazarGasto(gastoId: string, motivo: string): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  if (!gastoId) {
    return { error: 'Identificador de rendición no válido.' };
  }

  const motivoTrimmed = motivo?.trim();
  if (!motivoTrimmed) {
    return { error: 'Debes indicar el motivo del rechazo para informar al colaborador.' };
  }

  try {
    const supabase = await createClient();

    const { data: gasto, error: fetchError } = await supabase
      .from('gastos')
      .select('id, numero_comprobante')
      .eq('id', gastoId)
      .single();

    if (fetchError || !gasto) {
      return { error: 'La rendición no fue encontrada.' };
    }

    const { error: updateError } = await supabase
      .from('gastos')
      .update({
        estado: 'rechazado',
        motivo_rechazo: motivoTrimmed,
        revisado_por: adminUser.id,
        revisado_at: new Date().toISOString(),
      })
      .eq('id', gastoId);

    if (updateError) {
      return { error: `Error al rechazar rendición: ${updateError.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');
    return {
      success: true,
      message: `Comprobante #${gasto.numero_comprobante} ha sido rechazado.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en rechazarGasto:', err);
    return { error: err.message || 'Error desconocido al rechazar la rendición.' };
  }
}

// 8. Anular Fondo Erróneo (Admin) - Solo si no tiene rendiciones aprobadas ni devoluciones
export async function anularFondo(fondoId: string, motivo: string): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  if (!fondoId) {
    return { error: 'Identificador de fondo no válido.' };
  }

  const motivoTrimmed = motivo?.trim();
  if (!motivoTrimmed) {
    return { error: 'Debes indicar el motivo de la anulación para la auditoría.' };
  }

  try {
    const supabase = await createClient();

    // 1. Obtener datos del fondo
    const { data: fondo, error: fetchFondoError } = await supabase
      .from('fondos_asignados')
      .select('id, correlativo, user_id, monto_asignado, estado, monto_devuelto')
      .eq('id', fondoId)
      .single();

    if (fetchFondoError || !fondo) {
      return { error: 'El fondo no fue encontrado.' };
    }

    if (fondo.estado === 'anulado') {
      return { error: 'Este fondo ya ha sido anulado previamente.' };
    }

    if (fondo.monto_devuelto > 0) {
      return { error: 'No se puede anular un fondo que ya registra devoluciones de dinero de sobrante.' };
    }

    // 2. Verificar que no tenga gastos aprobados vinculados
    const { data: gastosVinculados } = await supabase
      .from('gastos')
      .select('id, estado, numero_comprobante')
      .eq('fondo_id', fondoId);

    const gastosValidos = (gastosVinculados || []).filter((g) => g.estado !== 'rechazado');
    if (gastosValidos.length > 0) {
      return {
        error: `No se puede anular el fondo porque tiene ${gastosValidos.length} rendición(es) asociadas (aprobadas o pendientes). Debes rechazar o desvincular los gastos antes de anular.`,
      };
    }

    // 3. Marcar fondo como 'anulado'
    const nowIso = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('fondos_asignados')
      .update({
        estado: 'anulado',
        motivo_anulacion: motivoTrimmed,
        anulado_por: adminUser.id,
        anulado_at: nowIso,
      })
      .eq('id', fondoId);

    if (updateError) {
      if (
        updateError.message.includes('schema cache') ||
        updateError.message.includes('anulado_at') ||
        updateError.message.includes('fondos_asignados_estado_check')
      ) {
        return {
          error:
            'Falta aplicar la migración SQL en Supabase. Ejecuta el script "supabase/migration_anulacion_ajuste_fondos.sql" en el SQL Editor de tu consola de Supabase.',
        };
      }
      return { error: `Error al anular fondo: ${updateError.message}` };
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');

    return {
      success: true,
      message: `Fondo #${fondo.correlativo || fondo.id.slice(0, 6)} anulado correctamente. El saldo ha sido revertido y el colaborador quedó liberado.`,
    };
  } catch (err: any) {
    console.error('Error inesperado en anularFondo:', err);
    return { error: err.message || 'Error desconocido al anular el fondo.' };
  }
}

// 9. Ajustar Monto Asignado de Fondo (Admin) - Con auditoría y validación estricta de saldo
export async function ajustarFondo(
  fondoId: string,
  nuevoMonto: number,
  motivo: string
): Promise<FondoActionState> {
  const adminUser = await verificarAdmin();
  if (!adminUser) {
    return { error: 'Acceso no autorizado. Se requieren permisos de administrador.' };
  }

  if (!fondoId) {
    return { error: 'Identificador de fondo no válido.' };
  }

  if (isNaN(nuevoMonto) || nuevoMonto <= 0) {
    return { error: 'El nuevo monto asignado debe ser un número entero positivo mayor a 0.' };
  }

  const motivoTrimmed = motivo?.trim();
  if (!motivoTrimmed) {
    return { error: 'Debes indicar el motivo del ajuste para la cartola de auditoría.' };
  }

  try {
    const supabase = await createClient();

    // 1. Obtener fondo
    const { data: fondo, error: fetchFondoError } = await supabase
      .from('fondos_asignados')
      .select('id, correlativo, user_id, monto_asignado, estado, monto_devuelto')
      .eq('id', fondoId)
      .single();

    if (fetchFondoError || !fondo) {
      return { error: 'El fondo no fue encontrado.' };
    }

    if (fondo.estado === 'anulado') {
      return { error: 'No se puede ajustar un fondo que ha sido anulado.' };
    }

    if (fondo.estado === 'cerrado') {
      return { error: 'No se puede ajustar un fondo que ya ha sido cerrado definitivamente.' };
    }

    // 2. Calcular gastos aprobados y devoluciones para asegurar que nuevoMonto no deje saldo negativo
    const { data: gastosFondo } = await supabase
      .from('gastos')
      .select('monto, estado')
      .eq('fondo_id', fondoId)
      .in('estado', ['aplicado_a_fondo', 'cerrado']);

    const totalRendidoAprobado = (gastosFondo || []).reduce((sum, g) => sum + g.monto, 0);
    const minimoPermitido = totalRendidoAprobado + (fondo.monto_devuelto || 0);

    if (nuevoMonto < minimoPermitido) {
      const minFmt = new Intl.NumberFormat('es-CL').format(minimoPermitido);
      return {
        error: `El nuevo monto asignado no puede ser menor a lo ya rendido y devuelto ($${minFmt}).`,
      };
    }

    const delta = nuevoMonto - fondo.monto_asignado;
    if (delta === 0) {
      return { error: 'El nuevo monto es idéntico al monto asignado actual.' };
    }

    // 3. Actualizar monto_asignado en fondos_asignados
    const { error: updateFondoError } = await supabase
      .from('fondos_asignados')
      .update({
        monto_asignado: nuevoMonto,
      })
      .eq('id', fondoId);

    if (updateFondoError) {
      return { error: `Error al actualizar fondo: ${updateFondoError.message}` };
    }

    // 4. Registrar evento de ajuste en recargas_fondos
    const { error: recargaError } = await supabase.from('recargas_fondos').insert({
      fondo_id: fondo.id,
      admin_id: adminUser.id,
      monto: delta,
      motivo: `Ajuste administrativo: ${motivoTrimmed}`,
      tipo: 'ajuste',
    });

    if (recargaError) {
      console.warn('Aviso al insertar recargas_fondos en ajuste:', recargaError);
    }

    revalidatePath('/admin');
    revalidatePath('/rendiciones');

    const deltaFmt = new Intl.NumberFormat('es-CL', { signDisplay: 'always' }).format(delta);
    return {
      success: true,
      message: `Fondo #${fondo.correlativo || fondo.id.slice(0, 6)} ajustado exitosamente a $${new Intl.NumberFormat('es-CL').format(nuevoMonto)} (${deltaFmt}).`,
    };
  } catch (err: any) {
    console.error('Error inesperado en ajustarFondo:', err);
    return { error: err.message || 'Error desconocido al ajustar el fondo.' };
  }
}

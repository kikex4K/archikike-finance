// Webhook de Wompi → Archikike Finance. Guía: wompi.md
// Variables: WOMPI_EVENTS_SECRET (secreto de eventos), FINANZAS_URL, FINANZAS_KEY.
import crypto from 'node:crypto';
import { registrar, anular } from './reportar.js';

const valor = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
const iguales = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** @returns {{status:number, body:string}} */
export async function manejarWompi({ rawBody }) {
  let ev;
  try { ev = JSON.parse(rawBody); } catch { return { status: 400, body: 'JSON inválido' }; }

  // 1. Firma: valores de signature.properties (rutas dentro de data) + timestamp + secreto → SHA-256 hex
  const props = ev?.signature?.properties || [];
  const cadena = props.map((p) => String(valor(ev.data, p) ?? '')).join('') + ev.timestamp + process.env.WOMPI_EVENTS_SECRET;
  const calculado = crypto.createHash('sha256').update(cadena).digest('hex');
  if (!process.env.WOMPI_EVENTS_SECRET || !iguales(calculado, String(ev?.signature?.checksum || '').toLowerCase()))
    return { status: 401, body: 'Firma inválida' };

  // 2. Solo producción y solo transacciones
  if (ev.environment !== 'prod' || ev.event !== 'transaction.updated') return { status: 200, body: 'ignorado' };

  const t = ev.data.transaction;
  if (t.status === 'APPROVED') {
    await registrar({
      tipo: 'ingreso',
      monto: t.amount_in_cents / 100,
      moneda: t.currency,
      id_externo: 'wompi_' + t.id,
      descripcion: 'Wompi · ' + t.reference,
      fecha: String(t.finalized_at || t.created_at || '').slice(0, 10) || undefined,
    });
  } else if (t.status === 'VOIDED') {
    await anular('wompi_' + t.id);
  }
  return { status: 200, body: 'ok' };                                   // DECLINED, ERROR, PENDING: nada
}

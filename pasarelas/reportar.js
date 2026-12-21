// Envía movimientos al dashboard Archikike Finance con cola local y reintentos.
// Variables de entorno: FINANZAS_URL (p. ej. http://localhost:4300) y FINANZAS_KEY (clave fz_… del proyecto).
// La cola vive en un archivo JSON (COLA_FINANZAS, por defecto ./cola-finanzas.json): si el dashboard
// no responde, el movimiento queda pendiente y se reintenta con el mismo id_externo (nunca se duplica).
import fs from 'node:fs';

const URL_BASE = (process.env.FINANZAS_URL || 'http://localhost:4300').replace(/\/$/, '');
const ARCHIVO = process.env.COLA_FINANZAS || './cola-finanzas.json';

const leer = () => { try { return JSON.parse(fs.readFileSync(ARCHIVO, 'utf8')); } catch { return []; } };
const guardar = (cola) => { fs.writeFileSync(ARCHIVO + '.tmp', JSON.stringify(cola, null, 2)); fs.renameSync(ARCHIVO + '.tmp', ARCHIVO); };

async function llamar(metodo, ruta, cuerpo) {
  if (!process.env.FINANZAS_KEY) throw new Error('Falta la variable de entorno FINANZAS_KEY');
  const r = await fetch(URL_BASE + ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${process.env.FINANZAS_KEY}`, 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 404 && metodo === 'DELETE') return 'ok';            // ya no existía: éxito
  if (r.ok) return 'ok';
  if (r.status === 400 || r.status === 401) return 'descartar:' + r.status; // dato inválido o clave mala: no reintentar igual
  throw new Error('HTTP ' + r.status);                                  // 5xx: reintentar más tarde
}

async function procesar(item) {
  try {
    const res = item.accion === 'anular'
      ? await llamar('DELETE', '/api/v1/movimientos/' + encodeURIComponent(item.id_externo))
      : await llamar('POST', '/api/v1/movimientos', item.movimiento);
    item.estado = res === 'ok' ? 'enviado' : res;
  } catch (e) {
    item.intentos = (item.intentos || 0) + 1;
    item.error = e.message;
  }
}

function encolar(item) {
  const cola = leer();
  const clave = item.accion + ':' + item.id_externo;
  if (cola.some((x) => x.clave === clave)) return null;                 // la pasarela reenvió el mismo evento
  const nuevo = { ...item, clave, estado: 'pendiente', creado: new Date().toISOString() };
  cola.push(nuevo); guardar(cola);
  return nuevo;
}

/** Registra un pago aprobado. movimiento: { monto, id_externo, moneda?, descripcion?, fecha?, tipo?, categoria?, cuenta? } */
export async function registrar(movimiento) {
  if (!movimiento.id_externo) throw new Error('id_externo es obligatorio');
  encolar({ accion: 'registrar', id_externo: movimiento.id_externo, movimiento });
  await reintentarPendientes();
}

/** Anula un pago (reembolso o anulación) por su id_externo. */
export async function anular(idExterno) {
  encolar({ accion: 'anular', id_externo: idExterno });
  await reintentarPendientes();
}

/** Reintenta lo pendiente. Llámala también cada pocos minutos (setInterval). */
export async function reintentarPendientes() {
  const cola = leer();
  for (const item of cola) if (item.estado === 'pendiente') await procesar(item);
  guardar(cola);
}

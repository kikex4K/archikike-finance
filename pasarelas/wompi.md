# Integración: pasarela Wompi → Archikike Finance

**Primero lee [`INTEGRACION.md`](../INTEGRACION.md)**: ahí están la clave del
proyecto, las variables de entorno, la API del dashboard y los reintentos.
Este archivo solo agrega lo propio de Wompi.

## Secreto de eventos de Wompi

Variable de entorno `WOMPI_EVENTS_SECRET` (secreto de eventos de producción),
por ejemplo guardada en el llavero de macOS con ese mismo nombre:
```bash
export WOMPI_EVENTS_SECRET="$(security find-generic-password -a "$USER" -s WOMPI_EVENTS_SECRET -w)"
```
Mismas reglas que la clave del dashboard: solo variable de entorno, nunca en
código, archivos, logs ni navegador.

## Flujo

1. Wompi envía el evento `transaction.updated` a la URL pública del backend del
   proyecto (no a la del dashboard).
2. **Verificar la firma antes de cualquier cosa** (documentación oficial de Wompi,
   sección *Eventos*): concatenar en orden los valores de `signature.properties`
   (rutas dentro de `data`), luego `timestamp`, luego `WOMPI_EVENTS_SECRET`;
   SHA-256 en hex y comparar con `signature.checksum` en tiempo constante.
   Si no coincide → 401 y no registrar nada.
3. Ignorar eventos que no sean de producción (`environment` distinto de `prod`).
4. Según `data.transaction.status`:
   - `APPROVED` → `POST ${FINANZAS_URL}/api/v1/movimientos`:
     ```json
     {
       "tipo": "ingreso",
       "monto": data.transaction.amount_in_cents / 100,
       "moneda": data.transaction.currency,
       "id_externo": data.transaction.id,
       "descripcion": "Wompi · " + data.transaction.reference,
       "fecha": "<fecha del pago, YYYY-MM-DD>"
     }
     ```
   - `VOIDED` → `DELETE ${FINANZAS_URL}/api/v1/movimientos/{data.transaction.id}`.
   - `DECLINED`, `ERROR`, `PENDING` → nada en el dashboard.
5. Responder **200 a Wompi** apenas la firma sea válida y el evento quede guardado
   en la cola local, aunque el dashboard no responda.

Código listo: [`wompi.js`](wompi.js).

## Pruebas

Usar el sandbox de Wompi con sus propias llaves, **sin** enviar esos pagos al
dashboard real (o enviarlos y luego anularlos con `DELETE`).

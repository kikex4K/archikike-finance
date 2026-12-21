# Integración: cualquier proyecto → Archikike Finance

Guía para ti (o para los agentes de IA que construyen tus proyectos). Todo proyecto que **cobre,
venda o mueva dinero** reporta sus ingresos (y gastos propios, si aplica)
al dashboard **Archikike Finance**.
**No modifiques el código del dashboard**: solo consume su API.

Ejemplos listos por pasarela (Wompi, Stripe, Mercado Pago) en [`pasarelas/`](pasarelas/).
Con otra pasarela (ePayco, PayU, Bold, PayPal…) aplica la misma idea:
verificar la firma del webhook, registrar solo pagos aprobados, reintentar.

---

## 1. Clave del proyecto (una por proyecto)

Cada proyecto tiene su **propia clave**. En macOS se guarda en el llavero con el
nombre `FINANZAS_KEY_<PROYECTO>`; en Linux o Windows se muestra una sola vez para que
la guardes en tu gestor de secretos.

**Si el proyecto aún no tiene clave**, créala desde la carpeta del dashboard
(crea el proyecto y guarda la clave en el llavero sin mostrarla):
```bash
cd archikike-finance
npm run proyecto -- nuevo "Nombre del proyecto"
```
Comandos útiles:
```bash
npm run proyecto -- listar              # proyectos y en qué entrada del llavero está su clave
npm run proyecto -- entorno <proyecto>  # imprime la línea para cargar la clave
npm run proyecto -- rotar <proyecto>    # clave nueva (la anterior deja de servir)
```
Antes de crear uno, ejecuta `listar`: no crees un proyecto que ya existe.

## 2. Variables de entorno

| Variable | Valor |
|---|---|
| `FINANZAS_URL` | `http://localhost:4300` (o la URL pública de tu dashboard) |
| `FINANZAS_KEY` | la clave del proyecto (`fz_…`), cargada del llavero al arrancar |

En macOS, el script de arranque del proyecto las carga así:
```bash
export FINANZAS_KEY="$(security find-generic-password -a "$USER" -s FINANZAS_KEY_<PROYECTO> -w)"
export FINANZAS_URL="http://localhost:4300"
```
Reglas:
- El código lee **solo variables de entorno**; nada de llavero dentro del código
  (así funciona igual en un servidor Linux).
- Nunca escribas la clave en el código, en archivos del repo, en logs, en
  mensajes de error ni en el chat. Nunca la envíes al navegador o a una app móvil:
  las llamadas al dashboard se hacen **solo desde el backend**.

## 3. API del dashboard

Autenticación en todas las llamadas:
```
Authorization: Bearer ${FINANZAS_KEY}
Content-Type: application/json
```

### Probar conexión
`GET ${FINANZAS_URL}/api/v1/ping`
→ `200 {"ok":true,"proyecto":"<nombre>","moneda_base":"USD"}`

### Registrar un movimiento
`POST ${FINANZAS_URL}/api/v1/movimientos`

| Campo | Obligatorio | Descripción |
|---|---|---|
| `monto` | sí | Número > 0 en **unidades** (pesos/dólares, no centavos) |
| `tipo` | no (por defecto `ingreso`) | `ingreso` o `gasto` |
| `id_externo` | **sí en la práctica** | ID único del pago/orden en tu sistema. Evita duplicados |
| `moneda` | recomendado | `COP` o `USD` (debe estar habilitada en el dashboard) |
| `descripcion` | no | Máx. 300 caracteres. Por defecto "Pago de <proyecto>" |
| `fecha` | no | `YYYY-MM-DD` (hora local del servidor). Por defecto hoy |
| `categoria` | no | Nombre exacto de una categoría existente; si no, la del proyecto |
| `cuenta` | no | Nombre exacto de una cuenta existente; si no, la del proyecto |

Respuestas:
- `201 {"id":123,"duplicado":false}` → registrado.
- `200 {"id":123,"duplicado":true}` → ya existía con ese `id_externo`. **También es éxito.**
- `400 {"error":"…"}` → dato inválido (corrige; no reintentes igual).
- `401` → clave inválida o proyecto pausado (no reintentes; revisa la clave).
- Error de red / `5xx` → reintenta más tarde.

### Anular un movimiento (reembolso, pago anulado)
`DELETE ${FINANZAS_URL}/api/v1/movimientos/{id_externo}` (con `encodeURIComponent`)
→ `200 {"ok":true}` · `404` si no existía (trátalo como éxito).

## 4. Confiabilidad

- Guarda cada movimiento por reportar en una tabla/cola local con estado
  `pendiente | enviado`; un proceso reintenta los pendientes (p. ej. cada 5 min,
  con espera creciente) hasta recibir `201` o `200`.
- Reintenta siempre con el **mismo `id_externo`**: el dashboard ignora duplicados.
- Timeout de la llamada: 10 s. El proyecto **nunca** debe fallar ante su cliente
  porque el dashboard no responda.

## 5. Qué NO registrar como ingreso

- Pagos de prueba / sandbox.
- Comisiones de la pasarela (son un `gasto`) y la consignación de la pasarela al
  banco (es una transferencia): registrarlas como ingreso contaría el dinero dos veces.

## 6. Prueba rápida

```bash
curl -s "$FINANZAS_URL/api/v1/ping" -H "Authorization: Bearer $FINANZAS_KEY"
```

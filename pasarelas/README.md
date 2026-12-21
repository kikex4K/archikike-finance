# Pasarelas de pago → Archikike Finance

Código listo (solo Node.js 22, sin dependencias) para que los pagos de tus proyectos lleguen solos al dashboard.

| Archivo | Pasarela | Eventos |
|---|---|---|
| [`wompi.js`](wompi.js) ([guía](wompi.md)) | Wompi (Colombia) | `transaction.updated`: `APPROVED` registra, `VOIDED` anula |
| [`stripe.js`](stripe.js) | Stripe | `payment_intent.succeeded` registra, `charge.refunded` anula |
| [`mercadopago.js`](mercadopago.js) | Mercado Pago | `payment`: `approved` registra; `refunded`, `cancelled`, `charged_back` anulan |
| [`reportar.js`](reportar.js) | (todas) | Cola local + reintentos hacia el dashboard |
| [`servidor-ejemplo.js`](servidor-ejemplo.js) | (todas) | Servidor mínimo con las 3 rutas de webhook |

## Cómo funciona

1. La pasarela avisa a **tu backend** (no al dashboard) que hubo un pago.
2. Se **verifica la firma** del aviso. Si no coincide → `401` y no se registra nada.
3. Se ignoran los pagos de prueba (sandbox / test mode).
4. El pago aprobado entra a una **cola local** y se envía al dashboard con su `id_externo`. Si el dashboard no responde, se reintenta cada 5 minutos, sin duplicar nunca.
5. Reembolsos y anulaciones borran el movimiento (`DELETE /api/v1/movimientos/{id_externo}`).

## Probar

```bash
FINANZAS_URL=http://localhost:4300 FINANZAS_KEY=fz_... STRIPE_WEBHOOK_SECRET=whsec_... node pasarelas/servidor-ejemplo.js
```

Variables según tu pasarela: `WOMPI_EVENTS_SECRET` · `STRIPE_WEBHOOK_SECRET` · `MP_WEBHOOK_SECRET` y `MP_ACCESS_TOKEN`.
Guárdalas solo como variables de entorno: nunca en el código, en el repositorio ni en los logs.

Las pruebas (`npm test`) verifican las firmas de las tres pasarelas con un `fetch` simulado.

## ¿Otra pasarela?

ePayco, PayU, Bold, PayPal… siguen la misma receta: copia uno de estos archivos, cambia la verificación de firma
según la documentación oficial de tu pasarela y llama a `registrar()` o `anular()`.

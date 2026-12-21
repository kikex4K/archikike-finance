# Archikike Finance

**Dashboard de finanzas donde los pagos de tus proyectos llegan solos.**
Ingresos, gastos, presupuesto, deudas, inversiones y una API para que tus pasarelas (Wompi, Stripe, Mercado Pago…) reporten cada venta.
Funciona en la computadora y en el celular (se instala como app). Sin dependencias: solo Node.js.

> 🇬🇧 English version below.

![Resumen del mes con pagos que entraron solos desde Stripe, Mercado Pago y Wompi](docs/capturas/finanzas-inicio.png)

<p align="center"><img src="docs/capturas/finanzas-movil.png" alt="Versión para celular" width="280"></p>

<sub>Capturas con datos de demostración.</sub>

- 💰 **Pagos automáticos**: cada proyecto tiene su clave; cuando una pasarela confirma un pago, aparece en el dashboard al instante.
- 🔌 **Plantillas de pasarelas** en [`pasarelas/`](pasarelas/): Wompi, Stripe y Mercado Pago, con verificación de firma, cola y reintentos.
- 🌎 **Varias monedas**: cada movimiento se convierte con la tasa del día en que ocurrió (COP con la TRM oficial de Colombia; el resto con tasa de mercado).
- 👥 **Para una o varias personas**: usuarios creados solo desde la terminal (no hay registro público).
- 📱 **PWA**: instálala en iPhone o Android.

## Arrancar

Requisito: [Node.js](https://nodejs.org) 22.13 o superior (usa SQLite integrado de Node).

```bash
git clone https://github.com/kikex4K/archikike-finance.git
```

```bash
cd archikike-finance
npm run usuario -- crear ana "Ana"     # te pide la contraseña (mín. 10 caracteres)
npm start                              # → http://localhost:4300
```

- Otros comandos de usuario: `npm run usuario -- listar | clave <u> | borrar <u>`.
- Moneda base por defecto: USD. Cámbiala en **Ajustes → Monedas** o arranca la primera vez con `MONEDA_BASE=COP npm start`.
- Desde otro dispositivo en la misma red: `http://<IP-de-tu-computador>:4300`.

## Conectar un proyecto (ingresos automáticos)

1. En la app: **Proyectos → Conectar proyecto**, elige cuenta y categoría, y copia la clave `fz_…` (se muestra una sola vez).
   También desde la terminal: `npm run proyecto -- nuevo "Tienda online"` (en macOS la guarda en el llavero sin mostrarla).
2. En tu proyecto, guarda la clave como variable de entorno `FINANZAS_KEY` y, cuando un pago quede confirmado, llama:

```js
await fetch(`${process.env.FINANZAS_URL}/api/v1/movimientos`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.FINANZAS_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    monto: 150.5,              // obligatorio, en unidades (no centavos)
    id_externo: 'pi_3Nx…',     // ID del pago: si llega 2 veces no se duplica
    descripcion: 'Orden #1001',
    moneda: 'USD',             // opcional
    tipo: 'ingreso',           // o 'gasto' (comisiones)
  }),
});
```

- `GET /api/v1/ping` → comprueba que la clave funciona.
- `DELETE /api/v1/movimientos/{id_externo}` → anula un pago (reembolso).
- `201` = registrado · `200` con `"duplicado": true` = ya existía · `401` = clave inválida.

Guía completa (también para que un agente de IA la siga): [INTEGRACION.md](INTEGRACION.md). Código listo por pasarela: [pasarelas/](pasarelas/).

## Usarlo fuera de casa

Recomendado: **Cloudflare Tunnel** (HTTPS, sin abrir puertos en el router).

```bash
npm run tunel
```

Eso da una URL temporal de prueba. Para una URL fija (`https://finanzas.tudominio.com`) crea un túnel con `cloudflared tunnel create finanzas` y enruta tu subdominio.
Seguridad extra: en Cloudflare Zero Trust → Access protege el dominio con tu correo, **excluyendo `/api/v1/*`** (la usan tus proyectos con su clave).

### Que arranque solo (macOS)

```bash
./scripts/instalar-servicio.sh
```

Instala el servidor (y el túnel, si existe `~/.cloudflared/finanzas.yml`). Para quitarlo: `./scripts/instalar-servicio.sh quitar`. Otro nombre de túnel: `TUNNEL_NAME=mi-tunel ./scripts/instalar-servicio.sh`.

## Instalar en el celular

- **iPhone (Safari):** Compartir → "Agregar a pantalla de inicio".
- **Android (Chrome):** menú ⋮ → "Instalar app".

## Datos y respaldo

- Todo vive en `data/finanzas.db` (SQLite), con copia automática diaria en `data/backups/` (se conservan 30).
- **Exportar:** Ajustes → Exportar movimientos (CSV).
- `data/` está en `.gitignore`: tus datos nunca se suben al repositorio.

## Seguridad incluida

Contraseñas con scrypt · sesiones de 30 días en cookie HttpOnly + SameSite=Strict · protección CSRF · bloqueo tras 8 intentos fallidos (15 min) · claves de proyecto guardadas como hash, revocables y rotables · cabeceras CSP y anti-iframe · firmas de webhook verificadas en tiempo constante.

## Desarrollo

```bash
npm test
```

`server.js` (HTTP + tiempo real) · `lib/` (base de datos, auth, API, monedas) · `public/` (interfaz PWA) · `scripts/` (usuarios, proyectos y servicio) · `pasarelas/` (webhooks).

Hecho por **Archikike Technology** 🇨🇴. Licencia [MIT](LICENSE).

---

## 🇬🇧 English

**Archikike Finance** is a self-hosted finance dashboard (income, expenses, budgets, debts, investments) where payments from your projects arrive automatically. The UI is in Spanish.

- Each project gets its own API key; call `POST /api/v1/movimientos` when a payment is confirmed (idempotent via `id_externo`).
- Ready-to-use webhook templates in [`pasarelas/`](pasarelas/) for **Wompi, Stripe and Mercado Pago**: signature verification, test-mode filtering, a local retry queue and refunds. No dependencies.
- Multi-currency with historical exchange rates, installable PWA, zero npm dependencies (Node.js 22.13+ with built-in SQLite).

**Quick start:** `npm run usuario -- crear ana "Ana"` then `npm start` and open http://localhost:4300.

MIT licensed.

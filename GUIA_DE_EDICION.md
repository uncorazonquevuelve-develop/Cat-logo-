# Guía de uso y administración — Un corazón que vuelve (UCQV)

Tu proyecto está dividido en dos partes separadas por seguridad:

1. **Catálogo público** (`http://localhost:5173/` · carpeta compilada `dist/`): lo único que ven tus clientas y lo único que se publica en internet.
2. **Panel privado + Bot de Telegram** (`http://localhost:4000/admin` · carpetas `admin/` y `server/`): corre solo para ti, nunca se incluye en `dist/` cuando publicas la página.

---

## 1. Cómo encender ambos en tu computadora

- **Encender el panel privado y el catálogo público al mismo tiempo:**
  ```bash
  npm run start:all
  ```
- O por separado:
  - Catálogo público: `npm run dev` → `http://localhost:5173/`
  - Panel privado: `npm run admin` → `http://localhost:4000/admin`

---

## 2. Qué puedes hacer desde tu Panel Privado (`http://localhost:4000/admin`)

- **Dashboard:** ver total de pedidos, pendientes por atender, ingresos confirmados, **lo más pedido**, desglose por estado y alertas de stock bajo.
- **Pedidos:** ver todos los pedidos generados (incluso si la clienta no mandó el DM), consultar su teléfono/correo/Instagram, cambiar el estado (`Pedido generado`, `Pedido recibido`, `Disponibilidad confirmada`, `Pendiente de pago`, `Pagado`, `En preparación`, `Enviado`, `Entregado`), registrar el costo de envío y guardar notas internas (como guía de envío o método de pago).
- **Productos y Stock:** editar precios y stock rápidamente, agregar productos nuevos, cambiar o subir fotografías desde tu computadora, editar descripciones/especificaciones y pausar agotados.
- **Categorías, Inicio y Nosotros:** agregar o renombrar categorías, **cambiar la fotografía principal del inicio (Hero)** y editar los textos y foto de la sección **Nosotros**.
- **Bot de Telegram:** configurar tu bot en 2 minutos para recibir un aviso automático en tu celular cada vez que alguien genere o edite un pedido.

---

## 3. Cómo activar el Bot de Telegram

1. En Telegram busca a **@BotFather** y envíale `/newbot`.
2. Ponle nombre (ej. *UCQV Pedidos*) y un usuario que termine en `bot`.
3. Copia el **Token** que te entrega `@BotFather`.
4. Abre tu panel privado (`http://localhost:4000/admin`) → pestaña **Bot de Telegram**, pega el token.
5. Abre tu bot nuevo en Telegram y presiona **Iniciar** (o envíale "hola").
6. Regresa al panel privado, haz clic en **Detectar Chat ID**, guarda y presiona **Enviar mensaje de prueba**.

---

## 4. Cómo publicar SOLO el catálogo público (sin tu panel privado)

1. Haz todos los cambios de productos, precios, fotos, portada y "Nosotros" desde tu panel privado (`http://localhost:4000/admin`). Cada cambio actualiza automáticamente `public/catalog-data.json` y guarda tus fotos en `public/assets/uploads/`.
2. Ejecuta:
   ```bash
   npm run build
   ```
3. Sube únicamente la carpeta **`dist/`** a Netlify, Vercel o Cloudflare Pages.
   - `dist/` **NO contiene** tu panel `admin/`, ni tus pedidos, ni tu token de Telegram.
4. *(Opcional cuando publiques en internet y quieras que los pedidos reales de tus clientas sigan llegando a tu Telegram 24/7)*: puedes alojar únicamente la carpeta `server/` en un servicio gratuito/ligero como Render o Railway con tus variables `.env`, y colocar su URL en `VITE_API_URL` antes de correr `npm run build`.

---

## 5. Reactivar WhatsApp en el futuro

Cuando desees volver a activar WhatsApp además de Instagram, abre `src/config/contact.js` y cambia:

```js
export const ENABLE_WHATSAPP = true;
export const WHATSAPP_NUMBER = '524491234567';
```

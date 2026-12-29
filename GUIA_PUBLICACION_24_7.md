# Guía paso a paso: Tu Panel Privado UCQV en el celular 24/7 (Gratis)

Con esta configuración logras 4 cosas a la vez, **100% gratis** y sin exponer `/admin`:
1. Abres tu **panel privado UCQV en tu celular desde cualquier lugar** (incluso con datos móviles, guardado como app en tu pantalla de inicio).
2. En tu catálogo público (`https://uncorazonquevuelve-develop.github.io/Cat-logo-/`) **`/admin` NO existe (404)**, y en tu servidor privado **`/admin` también devuelve 404** — solo tú conoces tu ruta secreta + contraseña.
3. Tus **avisos de Telegram** y el **seguimiento de pedidos por folio** funcionan **24/7**.
4. Cuando cambies un precio, stock, foto de producto o foto de inicio desde tu celular, **tu catálogo público se actualiza al instante**.

---

## Paso 1 — Crear tu base de datos y espacio de fotos gratis en Supabase (3 min)

1. Entra a **https://supabase.com/** y crea una cuenta gratuita (puedes iniciar sesión con GitHub).
2. Haz clic en **New project**, ponle nombre `ucqv-catalogo`, elige una contraseña cualquiera y región cercana (ej. `US East` o `West US`) → **Create new project**.
3. En el menú izquierdo entra a **SQL Editor** → **New query**.
4. Copia y pega todo el contenido del archivo **`server/supabase_setup.sql`** y haz clic en **Run** (debe decir *Success*).
5. Ahora ve a **Project Settings (engrane abajo a la izquierda) → API** y copia estos dos datos:
   - **Project URL** → será tu `SUPABASE_URL`
   - **`service_role` secret key** (haz clic en *Reveal*) → será tu `SUPABASE_SERVICE_ROLE_KEY` *(nunca compartas esta clave con nadie)*

---

## Paso 2 — Encender tu servidor privado 24/7 gratis en Render (3 min)

1. Entra a **https://render.com/** e inicia sesión con tu cuenta de **GitHub**.
2. Haz clic en **New +** → **Web Service** → selecciona el repositorio **`uncorazonquevuelve-develop/Cat-logo-`**.
3. Verifica estos campos:
   - **Runtime:** `Node`
   - **Build Command:** `npm install --omit=dev`
   - **Start Command:** `node server/index.js`
   - **Instance Type:** `Free`
4. En **Environment Variables**, agrega estas variables:
   - `NODE_ENV` = `production`
   - `ADMIN_SECRET_PATH` = inventa una ruta secreta que solo tú sepas, por ejemplo: `/ucqv-espacio-7392` *(nunca uses `/admin`)*
   - `ADMIN_PASSWORD` = tu contraseña privada segura
   - `SUPABASE_URL` = la URL que copiaste de Supabase
   - `SUPABASE_SERVICE_ROLE_KEY` = la clave `service_role` que copiaste de Supabase
   - `SUPABASE_MEDIA_BUCKET` = `ucqv-media`
   - `PUBLIC_CATALOG_URL` = `https://uncorazonquevuelve-develop.github.io/Cat-logo-/`
   - *(Opcional desde ya o luego dentro del panel)* `TELEGRAM_BOT_TOKEN` y `TELEGRAM_CHAT_ID`
5. Haz clic en **Create Web Service** y espera ~1 minuto a que diga **Live**.
6. Copia la URL que te asigna Render arriba a la izquierda (ejemplo: `https://ucqv-backend.onrender.com`).

---

## Paso 3 — Conectar tu catálogo de GitHub Pages con el servidor (1 min)

1. Ve a tu repositorio en GitHub: `https://github.com/uncorazonquevuelve-develop/Cat-logo-`
2. Entra a **Settings → Secrets and variables → Actions → pestaña Variables**.
3. Haz clic en **New repository variable**:
   - **Name:** `VITE_API_URL`
   - **Value:** tu URL de Render (sin diagonal al final, ejemplo: `https://ucqv-backend.onrender.com`)
4. Ve a **Actions → Publicar catálogo UCQV en GitHub Pages → Run workflow** para que el catálogo público quede conectado a tu backend 24/7.

---

## Paso 4 — Guardar tu panel privado como App en tu celular (30 seg)

1. En el navegador de tu celular abre tu enlace secreto:
   `https://TU-URL-DE-RENDER.onrender.com/ucqv-espacio-7392` *(usando el `ADMIN_SECRET_PATH` que elegiste)*
2. Ingresa tu `ADMIN_PASSWORD`.
3. Guárdalo como app en tu pantalla de inicio:
   - **iPhone (Safari):** botón Compartir (cuadrito con flecha) → **Agregar a inicio**.
   - **Android (Chrome):** menú `⋮` → **Agregar a la pantalla principal**.

¡Listo! Desde ese ícono en tu celular podrás ver pedidos, marcar pagado/enviado/entregado, revisar tu calendario de colores, cambiar precios/stock y subir fotos directo desde tu cámara donde estés.

> *Nota sobre el plan gratuito de Render:* si pasan 15 minutos sin visitas, el servidor entra en reposo y la primera carga tarda ~25–35 segundos en despertar; tus datos nunca se pierden porque viven permanentemente en Supabase.

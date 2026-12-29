# Un corazón que vuelve (UCQV) · Catálogo Digital

Catálogo digital boutique y generador de notas de pedido para **Un corazón que vuelve (UCQV)** — sin pasarelas de pago ni cobros automáticos.

## Arquitectura y separación de seguridad

- **Catálogo público (`src/`, `index.html`, `public/` → `dist/`):** lo único que se compila y publica en internet. No existe ninguna ruta `/admin` en el sitio público.
- **Panel privado local (`admin/`, `server/`):** pensado únicamente para ejecutarse en la computadora de la dueña (`http://127.0.0.1:4000/admin`). En modo `NODE_ENV=production`, `/admin` y `/api/admin/*` quedan desactivados automáticamente (devuelven `404`).
- **Datos privados protegidos:** `.env`, `server/data/store.json` (pedidos/clientes) y `server/data/secrets.local.json` (token de Telegram) están excluidos en `.gitignore`.

## Comandos principales

```bash
npm install
npm run start:all   # Inicia catálogo público (:5173) y panel privado (:4000)
npm run dev         # Solo catálogo público (:5173)
npm run admin       # Solo panel privado + bot Telegram (:4000)
npm run build       # Compila únicamente el catálogo público en dist/
```

Consulta [GUIA_DE_EDICION.md](./GUIA_DE_EDICION.md) para ver cómo administrar productos, fotos, estados de pedido, bot de Telegram y publicación.

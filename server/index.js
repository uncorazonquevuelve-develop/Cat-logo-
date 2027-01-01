import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT_DIR, SERVER_CONFIG } from './config/env.js';
import {
  DELIVERY_METHODS,
  INQUIRY_STATUSES,
  ORDER_SOURCES,
  UPLOADS_DIR,
  bulkCreateProducts,
  createInquiry,
  createOrUpdateOrder,
  deleteInquiryAdmin,
  deleteOrderAdmin,
  deleteProduct,
  deleteUpcomingEvent,
  ensureCloudLoaded,
  flushCloudPersistence,
  getAdminCatalog,
  getDashboardStats,
  getPublicCatalog,
  getPublicOrderTracking,
  initStore,
  readStore,
  saveCategories,
  updateInquiryAdmin,
  updateOrderAdmin,
  updateSiteContent,
  upsertProduct,
  upsertUpcomingEvent,
} from './services/storeService.js';
import {
  getCloudHealth,
  isSupabaseConfigured,
  uploadImageToSupabase,
} from './services/persistenceService.js';
import {
  detectLatestChatId,
  getCronReminderKey,
  getTelegramStatus,
  getTelegramWebhookSecret,
  saveTelegramSettings,
  sendInquiryAlert,
  sendOrderAlert,
  sendTelegramTest,
  syncTelegramWebhookAndCommands,
} from './services/telegramService.js';
import {
  checkAndSendScheduledReminders,
  handleTelegramWebhookUpdate,
} from './services/telegramBotService.js';
import { ORDER_STATUSES } from '../src/data/orderStatuses.js';

const ADMIN_DIR = path.join(ROOT_DIR, 'admin');
const PUBLIC_ASSETS_DIR = path.join(ROOT_DIR, 'public', 'assets');
const MAX_BODY_BYTES = 12 * 1024 * 1024; // 12 MB (soporta fotos HD en base64)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('El archivo o solicitud excede el tamaño máximo permitido (12 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Formato JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function isAuthorizedAdmin(req) {
  if (!SERVER_CONFIG.adminPassword) return true;
  const headerPw = String(req.headers['x-admin-password'] || '').trim();
  return headerPw === SERVER_CONFIG.adminPassword;
}

function serveStaticFile(res, baseDir, relativePath) {
  const normalized = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(baseDir, normalized);
  if (!fullPath.startsWith(baseDir) || !fs.existsSync(fullPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Archivo no encontrado');
    return;
  }

  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) {
    return serveStaticFile(res, baseDir, path.join(normalized, 'index.html'));
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-store' : 'public, max-age=3600',
  });
  fs.createReadStream(fullPath).pipe(res);
}

async function saveBase64Image({ filename, dataUrl }) {
  const match = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.+)$/i);
  if (!match) {
    throw new Error('Formato de imagen no válido. Usa JPG, PNG o WebP.');
  }

  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const base64Data = match[2];
  const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';

  const safeBase = String(filename || 'foto')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36) || 'ucqv';

  const uniqueName = `${safeBase}-${crypto.randomBytes(3).toString('hex')}${ext}`;
  const buffer = Buffer.from(base64Data, 'base64');

  // En modo nube (Supabase), sube la fotografía a Storage permanente (CDN HTTPS)
  if (isSupabaseConfigured()) {
    return uploadImageToSupabase({ uniqueName, buffer, mimeType: mime });
  }

  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const targetPath = path.join(UPLOADS_DIR, uniqueName);
  fs.writeFileSync(targetPath, buffer);
  return `/assets/uploads/${uniqueName}`;
}

export function createAdminServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method || 'GET';

    // CORS preflight
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password',
      });
      res.end();
      return;
    }

    try {
      // ================== ENDPOINTS PÚBLICOS PARA EL CATÁLOGO ==================
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'ucqv-backend',
          cloud: getCloudHealth(),
        });
      }

      // Webhook interactivo de Telegram (protegido con secret_token derivado del bot)
      if (method === 'POST' && pathname === '/api/telegram/webhook') {
        await ensureCloudLoaded();
        const expectedSecret = getTelegramWebhookSecret();
        const receivedSecret = String(
          req.headers['x-telegram-bot-api-secret-token'] || ''
        ).trim();
        if (expectedSecret && receivedSecret !== expectedSecret) {
          return sendJson(res, 403, { error: 'Token de webhook inválido.' });
        }
        const update = await readJsonBody(req);
        try {
          await handleTelegramWebhookUpdate(update);
        } catch (botErr) {
          console.error('[UCQV Telegram Bot]', botErr.message || botErr);
        }
        return sendJson(res, 200, { ok: true });
      }

      // Endpoint ligero para recordatorios diarios automáticos (2 días y 1 día antes)
      if (method === 'GET' && pathname === '/api/cron/reminders') {
        await ensureCloudLoaded();
        const expectedKey = getCronReminderKey();
        const providedKey = String(url.searchParams.get('key') || '').trim();
        if (!expectedKey || providedKey !== expectedKey) {
          return sendJson(res, 403, { error: 'Clave de recordatorios inválida.' });
        }
        const result = await checkAndSendScheduledReminders();
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (method === 'GET' && pathname === '/api/catalog') {
        await ensureCloudLoaded();
        return sendJson(res, 200, getPublicCatalog());
      }

      if (method === 'GET' && pathname.startsWith('/api/orders/track/')) {
        await ensureCloudLoaded();
        const rawFolio = decodeURIComponent(
          pathname.replace('/api/orders/track/', '')
        );
        const tracking = getPublicOrderTracking(rawFolio);
        if (!tracking) {
          return sendJson(res, 404, {
            error:
              'No encontramos un pedido con ese folio. Verifica el número (ejemplo: UCQV-001).',
          });
        }
        return sendJson(res, 200, { tracking });
      }

      if (method === 'POST' && pathname === '/api/inquiries') {
        await ensureCloudLoaded();
        const body = await readJsonBody(req);
        if (!body.name || !body.phone || !body.email) {
          return sendJson(res, 400, {
            error: 'Completa nombre, teléfono y correo electrónico para poder contactarte.',
          });
        }
        const inquiry = createInquiry(body);
        await flushCloudPersistence();
        const telegramResult = await sendInquiryAlert(inquiry);
        return sendJson(res, 201, { inquiry, telegram: telegramResult });
      }

      if (method === 'POST' && pathname === '/api/orders') {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.items) || body.items.length === 0) {
          return sendJson(res, 400, { error: 'El pedido debe incluir al menos un producto.' });
        }
        const { order, isUpdate } = createOrUpdateOrder({
          items: body.items,
          customer: body.customer,
          existingFolio: body.existingFolio || null,
        });
        await flushCloudPersistence();
        // Notificación a Telegram en segundo plano (nunca bloquea ni rompe al cliente)
        const telegramResult = await sendOrderAlert(order, { isUpdate });
        return sendJson(res, 201, { order, telegram: telegramResult });
      }

      if (method === 'PUT' && pathname.startsWith('/api/orders/')) {
        const folio = decodeURIComponent(pathname.replace('/api/orders/', ''));
        const body = await readJsonBody(req);
        if (!Array.isArray(body.items) || body.items.length === 0) {
          return sendJson(res, 400, { error: 'El pedido debe incluir al menos un producto.' });
        }
        const { order, isUpdate } = createOrUpdateOrder({
          items: body.items,
          customer: body.customer,
          existingFolio: folio,
        });
        await flushCloudPersistence();
        const telegramResult = await sendOrderAlert(order, { isUpdate });
        return sendJson(res, 200, { order, telegram: telegramResult });
      }

      // ================== ENDPOINTS PRIVADOS DEL PANEL ADMIN ==================
      if (pathname.startsWith('/api/admin')) {
        if (!SERVER_CONFIG.enableAdminPanel) {
          return sendJson(res, 404, { error: 'No encontrado.' });
        }

        if (method === 'GET' && pathname === '/api/admin/auth-status') {
          await ensureCloudLoaded();
          return sendJson(res, 200, {
            requiresPassword: Boolean(SERVER_CONFIG.adminPassword),
            authorized: isAuthorizedAdmin(req),
            publicCatalogUrl: SERVER_CONFIG.publicCatalogUrl,
            cloudStorage: isSupabaseConfigured(),
            cloudHealth: getCloudHealth(),
          });
        }

        if (!isAuthorizedAdmin(req)) {
          return sendJson(res, 401, { error: 'Contraseña privada incorrecta.' });
        }

        if (method === 'GET' && pathname === '/api/admin/dashboard') {
          return sendJson(res, 200, {
            ...getDashboardStats(),
            statuses: ORDER_STATUSES,
            telegram: getTelegramStatus(),
          });
        }

        if (method === 'GET' && pathname === '/api/admin/orders') {
          const store = readStore();
          return sendJson(res, 200, {
            orders: store.orders,
            statuses: ORDER_STATUSES,
            deliveryMethods: DELIVERY_METHODS,
            orderSources: ORDER_SOURCES,
          });
        }

        if (method === 'POST' && pathname === '/api/admin/orders') {
          const body = await readJsonBody(req);
          if (!Array.isArray(body.items) || body.items.length === 0) {
            return sendJson(res, 400, {
              error: 'Agrega al menos un producto para crear el pedido.',
            });
          }
          if (!body.customer || !String(body.customer.name || '').trim()) {
            return sendJson(res, 400, {
              error: 'Escribe el nombre de la clienta para registrar el pedido.',
            });
          }
          const { order } = createOrUpdateOrder({
            items: body.items,
            customer: body.customer,
            source: body.source || 'instagram',
            status: body.status || 'pedido_recibido',
            shippingCost: body.shippingCost,
            productionDate: body.productionDate || '',
            deliveryDate: body.deliveryDate || '',
            deliveryTime: body.deliveryTime || '',
            deliveryMethod: body.deliveryMethod || 'por_confirmar',
            ownerNotes: body.ownerNotes || '',
          });
          await flushCloudPersistence();
          let telegramResult = { sent: false, reason: 'skipped_manual' };
          if (body.notifyTelegram) {
            telegramResult = await sendOrderAlert(order, { isUpdate: false });
          }
          return sendJson(res, 201, { order, telegram: telegramResult });
        }

        if (method === 'PATCH' && pathname.startsWith('/api/admin/orders/')) {
          const folio = decodeURIComponent(pathname.replace('/api/admin/orders/', ''));
          const body = await readJsonBody(req);
          const updated = updateOrderAdmin(folio, body);
          if (!updated) return sendJson(res, 404, { error: 'Pedido no encontrado.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { order: updated });
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/orders/')) {
          const folio = decodeURIComponent(pathname.replace('/api/admin/orders/', ''));
          const ok = deleteOrderAdmin(folio);
          if (!ok) return sendJson(res, 404, { error: 'Pedido no encontrado.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { deleted: true });
        }

        if (method === 'GET' && pathname === '/api/admin/catalog') {
          await ensureCloudLoaded();
          return sendJson(res, 200, getAdminCatalog());
        }

        if (method === 'POST' && pathname === '/api/admin/products/bulk') {
          const body = await readJsonBody(req);
          if (!Array.isArray(body.products) || body.products.length === 0) {
            return sendJson(res, 400, {
              error: 'Selecciona al menos una fotografía para crear productos.',
            });
          }
          const created = bulkCreateProducts(body.products);
          await flushCloudPersistence();
          return sendJson(res, 201, { products: created, count: created.length });
        }

        if (method === 'POST' && pathname === '/api/admin/events') {
          const body = await readJsonBody(req);
          if (!body.title) {
            return sendJson(res, 400, { error: 'El título del evento es obligatorio.' });
          }
          const created = upsertUpcomingEvent(body, null);
          await flushCloudPersistence();
          return sendJson(res, 201, { event: created });
        }

        if (method === 'PUT' && pathname.startsWith('/api/admin/events/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/events/', ''));
          const body = await readJsonBody(req);
          const updated = upsertUpcomingEvent(body, id);
          await flushCloudPersistence();
          return sendJson(res, 200, { event: updated });
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/events/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/events/', ''));
          const ok = deleteUpcomingEvent(id);
          if (!ok) return sendJson(res, 404, { error: 'Evento no encontrado.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { deleted: true });
        }

        if (method === 'GET' && pathname === '/api/admin/inquiries') {
          await ensureCloudLoaded();
          const store = readStore();
          return sendJson(res, 200, {
            inquiries: store.inquiries || [],
            statuses: INQUIRY_STATUSES,
          });
        }

        if (method === 'PATCH' && pathname.startsWith('/api/admin/inquiries/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/inquiries/', ''));
          const body = await readJsonBody(req);
          const updated = updateInquiryAdmin(id, body);
          if (!updated) return sendJson(res, 404, { error: 'Solicitud no encontrada.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { inquiry: updated });
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/inquiries/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/inquiries/', ''));
          const ok = deleteInquiryAdmin(id);
          if (!ok) return sendJson(res, 404, { error: 'Solicitud no encontrada.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { deleted: true });
        }

        if (method === 'POST' && pathname === '/api/admin/products') {
          const body = await readJsonBody(req);
          if (!body.name) return sendJson(res, 400, { error: 'El nombre del producto es obligatorio.' });
          const created = upsertProduct(body, null);
          await flushCloudPersistence();
          return sendJson(res, 201, { product: created });
        }

        if (method === 'PUT' && pathname.startsWith('/api/admin/products/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/products/', ''));
          const body = await readJsonBody(req);
          const updated = upsertProduct(body, id);
          await flushCloudPersistence();
          return sendJson(res, 200, { product: updated });
        }

        if (method === 'DELETE' && pathname.startsWith('/api/admin/products/')) {
          const id = decodeURIComponent(pathname.replace('/api/admin/products/', ''));
          const ok = deleteProduct(id);
          if (!ok) return sendJson(res, 404, { error: 'Producto no encontrado.' });
          await flushCloudPersistence();
          return sendJson(res, 200, { deleted: true });
        }

        if (method === 'PUT' && pathname === '/api/admin/categories') {
          const body = await readJsonBody(req);
          const categories = saveCategories(body.categories);
          await flushCloudPersistence();
          return sendJson(res, 200, { categories });
        }

        if (method === 'PUT' && pathname === '/api/admin/site') {
          const body = await readJsonBody(req);
          const updated = updateSiteContent(body);
          await flushCloudPersistence();
          return sendJson(res, 200, updated);
        }

        if (method === 'POST' && pathname === '/api/admin/upload') {
          const body = await readJsonBody(req);
          const imageUrl = await saveBase64Image(body);
          return sendJson(res, 201, { url: imageUrl });
        }

        if (method === 'GET' && pathname === '/api/admin/telegram') {
          return sendJson(res, 200, getTelegramStatus());
        }

        if (method === 'PUT' && pathname === '/api/admin/telegram') {
          const body = await readJsonBody(req);
          const status = saveTelegramSettings(body);
          await flushCloudPersistence();
          const webhookSync = status.hasToken
            ? await syncTelegramWebhookAndCommands()
            : { ok: false, webhookRegistered: false };
          return sendJson(res, 200, { ...status, webhookSync });
        }

        if (method === 'POST' && pathname === '/api/admin/telegram/sync-webhook') {
          const syncRes = await syncTelegramWebhookAndCommands();
          return sendJson(res, syncRes.ok ? 200 : 400, syncRes);
        }

        if (method === 'POST' && pathname === '/api/admin/telegram/check-reminders') {
          const remRes = await checkAndSendScheduledReminders();
          return sendJson(res, 200, { ok: true, ...remRes });
        }

        if (method === 'POST' && pathname === '/api/admin/telegram/detect-chat') {
          const body = await readJsonBody(req);
          const result = await detectLatestChatId(body.botToken);
          return sendJson(res, result.ok ? 200 : 400, result);
        }

        if (method === 'POST' && pathname === '/api/admin/telegram/test') {
          const result = await sendTelegramTest();
          return sendJson(res, result.sent ? 200 : 400, result);
        }

        return sendJson(res, 404, { error: 'Ruta de administración no encontrada.' });
      }

      // ================== ARCHIVOS ESTÁTICOS DEL PANEL PRIVADO ==================
      // En producción, "/admin" SIEMPRE devuelve 404. El panel solo responde bajo
      // la ruta secreta configurada en ADMIN_SECRET_PATH (y exige ADMIN_PASSWORD).
      const adminBase = SERVER_CONFIG.adminPath;
      const isLocalRootRedirect = !SERVER_CONFIG.isProduction && pathname === '/';
      const isExactAdminPath = pathname === adminBase;
      const isInsideAdminPath = pathname.startsWith(`${adminBase}/`);

      if (isLocalRootRedirect || isExactAdminPath || isInsideAdminPath) {
        if (!SERVER_CONFIG.enableAdminPanel) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('No encontrado');
          return;
        }
        if (isLocalRootRedirect || isExactAdminPath) {
          res.writeHead(302, { Location: `${adminBase}/` });
          res.end();
          return;
        }
        const relFile = pathname.slice(adminBase.length + 1) || 'index.html';
        return serveStaticFile(res, ADMIN_DIR, relFile);
      }

      if (pathname.startsWith('/assets/')) {
        return serveStaticFile(res, PUBLIC_ASSETS_DIR, pathname.replace('/assets/', ''));
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
    } catch (error) {
      return sendJson(res, 500, {
        error: error.message || 'Error interno en el servidor privado UCQV.',
      });
    }
  });
}

// Ejecutar directamente cuando se invoca `node server/index.js`
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(ROOT_DIR, 'server', 'index.js')) {
  initStore().then(() => {
    const server = createAdminServer();
    server.listen(SERVER_CONFIG.port, SERVER_CONFIG.host, () => {
      console.log('');
      console.log('  🤍 UCQV · Servidor privado y panel de administración activo');
      console.log(
        `  ➜ Almacenamiento: ${isSupabaseConfigured() ? 'Supabase (nube persistente 24/7)' : 'Local (server/data/store.json)'}`
      );
      if (SERVER_CONFIG.enableAdminPanel) {
        console.log(
          `  ➜ Panel privado: http://localhost:${SERVER_CONFIG.port}${SERVER_CONFIG.adminPath}/ (host: ${SERVER_CONFIG.host})`
        );
      } else {
        console.log('  ➜ Modo producción: panel /admin desactivado (solo API de catálogo y avisos Telegram)');
      }
      console.log(`  ➜ API catálogo:  http://localhost:${SERVER_CONFIG.port}/api/catalog`);
      console.log('');

      // Sincronizar webhook/comandos de Telegram y revisar recordatorios (2 días y 1 día antes)
      const tg = getTelegramStatus();
      if (tg.hasToken) {
        syncTelegramWebhookAndCommands().catch(() => {});
      }
      if (tg.configured && tg.enabled) {
        setTimeout(() => {
          checkAndSendScheduledReminders().catch(() => {});
        }, 8000);
        setInterval(() => {
          checkAndSendScheduledReminders().catch(() => {});
        }, 30 * 60 * 1000);
      }
    });
  });
}

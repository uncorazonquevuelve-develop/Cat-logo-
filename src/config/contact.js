/**
 * =============================================================================
 * CONFIGURACIÓN DE CONTACTO Y REDES SOCIALES — UCQV
 * =============================================================================
 * Edita únicamente los valores de este archivo cuando quieras actualizar tus
 * canales de contacto. No es necesario tocar el diseño visual.
 *
 * - ENABLE_WHATSAPP: pon `true` cuando desees reactivar el envío por WhatsApp.
 *   Mientras sea `false`, los pedidos se envían únicamente por Instagram DM.
 * - Formato recomendado para WHATSAPP_NUMBER:
 *   Código de país + número a 10 dígitos, SIN signos (+), espacios ni guiones.
 */

export const ENABLE_WHATSAPP = false;

export const WHATSAPP_NUMBER = 'AQUÍ_COLOCARÉ_MI_NÚMERO';

export const INSTAGRAM_HANDLE = '@uncorazonquevuelve';

export const INSTAGRAM_URL = 'https://www.instagram.com/uncorazonquevuelve/';

export const CONTACT_CONFIG = {
  enableWhatsApp: ENABLE_WHATSAPP,
  whatsappNumber: WHATSAPP_NUMBER,
  instagramHandle: INSTAGRAM_HANDLE,
  instagramUrl: INSTAGRAM_URL,
  defaultCityPlaceholder: 'Ej. Aguascalientes, Ags.',
  currency: 'MXN',
  currencySymbol: '$',
};

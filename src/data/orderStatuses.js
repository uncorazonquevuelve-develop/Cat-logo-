/**
 * =============================================================================
 * ESTADOS CONCEPTUALES DEL PEDIDO — UCQV
 * =============================================================================
 * Estructura del ciclo de vida completo de un pedido, sincronizada con los
 * 5 colores del calendario privado de producción y entregas:
 * 1. sin_confirmar   (Pedido generado / recibido / disponibilidad / pendiente de pago)
 * 2. pago_parcial    (Confirmado · Pagado parcialmente)
 * 3. pagado_completo (Pagado completamente / En preparación)
 * 4. enviado         (Enviado)
 * 5. entregado       (Entregado)
 */

export const ORDER_STATUS_KEYS = {
  GENERATED: 'pedido_generado',
  RECEIVED: 'pedido_recibido',
  AVAILABILITY_CONFIRMED: 'disponibilidad_confirmada',
  PENDING_PAYMENT: 'pendiente_de_pago',
  PARTIALLY_PAID: 'pagado_parcialmente',
  PAID: 'pagado',
  IN_PREPARATION: 'en_preparacion',
  SHIPPED: 'enviado',
  DELIVERED: 'entregado',
};

export const ORDER_STATUSES = [
  {
    key: ORDER_STATUS_KEYS.GENERATED,
    label: 'Pedido sin confirmar (generado)',
    calendarGroup: 'unconfirmed',
    description: 'La nota fue creada por la clienta y está pendiente de confirmar.',
  },
  {
    key: ORDER_STATUS_KEYS.RECEIVED,
    label: 'Pedido recibido (sin confirmar)',
    calendarGroup: 'unconfirmed',
    description: 'UCQV recibió la nota y está revisando detalles.',
  },
  {
    key: ORDER_STATUS_KEYS.AVAILABILITY_CONFIRMED,
    label: 'Disponibilidad confirmada',
    calendarGroup: 'unconfirmed',
    description: 'Se revisó existencia, personalización y costo de envío.',
  },
  {
    key: ORDER_STATUS_KEYS.PENDING_PAYMENT,
    label: 'Pendiente de pago',
    calendarGroup: 'unconfirmed',
    description: 'Total final compartido personalmente; en espera de anticipo o pago.',
  },
  {
    key: ORDER_STATUS_KEYS.PARTIALLY_PAID,
    label: 'Confirmado · Pagado parcialmente',
    calendarGroup: 'partial',
    description: 'Pedido confirmado con anticipo / pago parcial recibido.',
  },
  {
    key: ORDER_STATUS_KEYS.PAID,
    label: 'Confirmado · Pagado completamente',
    calendarGroup: 'paid',
    description: 'Pago total confirmado directamente con UCQV.',
  },
  {
    key: ORDER_STATUS_KEYS.IN_PREPARATION,
    label: 'En preparación (pagado)',
    calendarGroup: 'paid',
    description: 'Tus detalles se están elaborando y empacando con cuidado.',
  },
  {
    key: ORDER_STATUS_KEYS.SHIPPED,
    label: 'Enviado',
    calendarGroup: 'shipped',
    description: 'El pedido salió hacia su destino.',
  },
  {
    key: ORDER_STATUS_KEYS.DELIVERED,
    label: 'Entregado',
    calendarGroup: 'delivered',
    description: 'El pedido llegó a manos de la clienta.',
  },
];

export function getOrderStatusInfo(statusKey) {
  return (
    ORDER_STATUSES.find((status) => status.key === statusKey) ||
    ORDER_STATUSES[0]
  );
}

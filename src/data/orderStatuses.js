/**
 * =============================================================================
 * ESTADOS CONCEPTUALES DEL PEDIDO — UCQV
 * =============================================================================
 * Estructura preparada para el ciclo de vida completo de un pedido.
 * El cliente únicamente genera su nota con estado inicial `pedido_generado`;
 * los demás estados quedan listos para conectarse en el futuro con un panel
 * administrativo o base de datos (Supabase, Firebase, Airtable, etc.).
 */

export const ORDER_STATUS_KEYS = {
  GENERATED: 'pedido_generado',
  RECEIVED: 'pedido_recibido',
  AVAILABILITY_CONFIRMED: 'disponibilidad_confirmada',
  PENDING_PAYMENT: 'pendiente_de_pago',
  PAID: 'pagado',
  IN_PREPARATION: 'en_preparacion',
  SHIPPED: 'enviado',
  DELIVERED: 'entregado',
};

export const ORDER_STATUSES = [
  {
    key: ORDER_STATUS_KEYS.GENERATED,
    label: 'Pedido generado',
    description: 'La nota fue creada por la clienta y está lista para enviarse.',
  },
  {
    key: ORDER_STATUS_KEYS.RECEIVED,
    label: 'Pedido recibido',
    description: 'UCQV recibió la nota por WhatsApp o Instagram DM.',
  },
  {
    key: ORDER_STATUS_KEYS.AVAILABILITY_CONFIRMED,
    label: 'Disponibilidad confirmada',
    description: 'Se revisó existencia, personalización y costo de envío.',
  },
  {
    key: ORDER_STATUS_KEYS.PENDING_PAYMENT,
    label: 'Pendiente de pago',
    description: 'Total final compartido personalmente; en espera de pago acordado.',
  },
  {
    key: ORDER_STATUS_KEYS.PAID,
    label: 'Pagado',
    description: 'Pago confirmado directamente con UCQV.',
  },
  {
    key: ORDER_STATUS_KEYS.IN_PREPARATION,
    label: 'En preparación',
    description: 'Tus detalles se están preparando y empacando con cuidado.',
  },
  {
    key: ORDER_STATUS_KEYS.SHIPPED,
    label: 'Enviado',
    description: 'El pedido salió hacia su destino.',
  },
  {
    key: ORDER_STATUS_KEYS.DELIVERED,
    label: 'Entregado',
    description: 'El pedido llegó a manos de la clienta.',
  },
];

export function getOrderStatusInfo(statusKey) {
  return (
    ORDER_STATUSES.find((status) => status.key === statusKey) ||
    ORDER_STATUSES[0]
  );
}

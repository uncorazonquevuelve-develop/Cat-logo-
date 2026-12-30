/**
 * =============================================================================
 * CONFIGURACIÓN DE IDENTIDAD Y TEXTOS DE MARCA — UCQV
 * =============================================================================
 * Centraliza los textos, rutas de logotipo y microcopy de Un corazón que vuelve.
 * Puedes ajustar cualquier frase o sustituir los archivos de logotipo en
 * `public/assets/brand/`.
 */

export const BRAND_CONFIG = {
  name: 'Un corazón que vuelve',
  shortName: 'UCQV',
  tagline: 'Detalles que acompañan el camino de la fe.',
  quietPhrase: 'Volver al centro. Volver a Él.',
  secondaryPhrase: 'Un pequeño detalle para acompañar tu camino.',
  logo: {
    // Logotipo principal con monograma UCQV + nombre debajo (fondo transparente)
    fullDark: '/assets/brand/ucqv-logo-dark.png',
    // Variante clara/crema para fondos oscuros si se usa en el futuro
    fullLight: '/assets/brand/ucqv-logo-light.png',
    // Monograma UCQV recortado para la barra superior compacta
    monogramDark: '/assets/brand/ucqv-monogram-dark.png',
    alt: 'Logotipo de Un corazón que vuelve (UCQV)',
  },
  hero: {
    eyebrow: 'Catálogo digital · UCQV',
    title: 'Un corazón que vuelve',
    subtitle: 'Detalles que acompañan el camino de la fe.',
    lead: 'Descubre la colección',
    primaryCta: 'Ver catálogo',
    secondaryCta: 'Cómo funciona',
    image: '/assets/products/hero-collection.jpg',
    imageAlt: 'Colección artesanal de detalles religiosos de Un corazón que vuelve sobre lino crema',
  },
  about: {
    eyebrow: 'Nuestra esencia',
    title: 'Sobre Un corazón que vuelve',
    lead: 'Un espacio pequeño, cuidado e íntimo creado para acompañar el regreso al centro: el camino de la fe.',
    paragraphs: [
      '“Un corazón que vuelve” nace del deseo de recordar, en medio de la rutina diaria, que siempre podemos regresar a Dios con calma, confianza y sencillez.',
      'Cada rosario, denario, pulsera y detalle es elegido o preparado con intención, pensando en que sea un recordatorio cercano de oración, paz y esperanza — tanto para ti como para regalar a alguien que quieres acompañar.',
    ],
    quote: 'Volver al centro. Volver a Él.',
    image: '/assets/products/detalle-cajita.jpg',
    imageAlt: 'Detalle artesanal de Un corazón que vuelve en empaque de papel algodón y listón salvia',
    pillars: [
      {
        title: 'Con intención',
        text: 'Cada pieza se prepara con cuidado, buscando belleza serena y significado real.',
      },
      {
        title: 'Trato cercano',
        text: 'Acompañamos cada pedido personalmente para cuidar tus detalles y personalizaciones.',
      },
      {
        title: 'Fe en lo cotidiano',
        text: 'Pequeños recordatorios de paz y oración para llevar contigo todos los días.',
      },
    ],
  },
  events: {
    eyebrow: 'Encuentros y bazares',
    title: 'Eventos',
    comingSoonTitle: 'Próximamente',
    comingSoonText:
      'Muy pronto compartiremos aquí las fechas de nuestros próximos bazares, encuentros y eventos presenciales de Un corazón que vuelve.',
    comingSoonCta: 'Síguenos en Instagram para enterarte primero',
  },
  specialOrders: {
    eyebrow: 'Recuerdos con sentido',
    title: 'Pedidos especiales y recuerdos',
    lead: '¿Tienes un bautizo, primera comunión, confirmación, boda o celebración especial?',
    description:
      'Preparamos recuerdos y detalles personalizados con calma e intención. Déjanos tus datos y lo que tienes en mente para ponernos en contacto contigo, cotizar y compartirte nuestras opciones.',
    occasions: [
      'Bautizo',
      'Primera Comunión',
      'Confirmación',
      'Boda',
      'Quinceañera',
      'Misa o aniversario',
      'Otro pedido especial',
    ],
    note: 'Recomendamos escribirnos con anticipación para cuidar cada detalle, tarjeta conmemorativa o bolsita tipo monedero.',
  },
  howItWorks: [
    {
      step: '01',
      title: 'Elige tus detalles',
      description: 'Explora la colección con calma y agrega a tu nota las piezas que te gustaría pedir.',
    },
    {
      step: '02',
      title: 'Genera tu nota',
      description: 'Completa tus datos breves y recibe un resumen ordenado con tu número de folio UCQV.',
    },
    {
      step: '03',
      title: 'Envíala por Instagram',
      description:
        'Copia tu nota y envíala por DM a @uncorazonquevuelve. Confirmaremos disponibilidad, envío y datos para tu pago personalmente.',
    },
  ],
  catalog: {
    title: 'Catálogo',
    subtitle: 'Piezas elegidas con intención para acompañarte en la oración o regalar con sentido.',
  },
  order: {
    navLabel: 'Mi pedido',
    emptyTitle: 'Tu nota de pedido está vacía',
    emptyText: 'Cuando elijas algún detalle del catálogo, aparecerá aquí para que puedas preparar tu pedido.',
    emptyCta: 'Descubre la colección',
    shippingLabel: 'Envío',
    shippingValue: 'Por confirmar',
    totalLabel: 'Total final',
    totalValue: 'Por confirmar',
    noPaymentDisclaimer:
      'Aquí no se realiza ningún pago ni cobro automático. Confirmaremos personalmente disponibilidad, costo de envío y total final contigo.',
    readyTitle: '¡Tu pedido está listo! 🤍',
    readySubtitle:
      'Gracias por elegir un detalle de Un corazón que vuelve. Envía tu nota por mensaje directo en Instagram para revisar disponibilidad y acompañarte con el resto del proceso.',
    paymentNoticeTitle: 'Sobre el pago de tu pedido',
    paymentNoticeBody:
      'Por el momento aún no es posible realizar pagos directamente en la página. Al enviarnos tu nota por Instagram, confirmaremos disponibilidad, costo de envío y te compartiremos personalmente la información para realizar tu pago.',
    instagramHint: 'Copia tu pedido y pégalo en nuestro DM de Instagram para continuar.',
  },
  footer: {
    confirmationNote: 'Todos los pedidos se confirman personalmente antes de realizar el pago.',
    closingNote: 'Hecho con calma e intención.',
  },
};

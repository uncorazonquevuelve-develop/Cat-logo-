/**
 * =============================================================================
 * PRODUCTOS DEL CATÁLOGO (EJEMPLOS EDITABLES) — UCQV
 * =============================================================================
 * IMPORTANTE:
 * Estos productos son EJEMPLOS DEMOSTRATIVOS (isExample: true) creados para
 * mostrar cómo funciona el catálogo y la generación de notas de pedido.
 * Sustituye libremente nombres, precios, descripciones, disponibilidad y fotos
 * con tu catálogo real de Un corazón que vuelve.
 *
 * Estructura de cada producto:
 * - id: identificador único interno (texto sin espacios)
 * - code: código de referencia para tu control interno (ej. "ROS-001")
 * - name: nombre visible del producto
 * - category: debe coincidir con un `id` de `src/data/categories.js`
 * - description: breve descripción cálida y clara
 * - details: detalle adicional opcional (materiales, tamaño, presentación)
 * - price: precio numérico en MXN (sin signo $)
 * - image: ruta de la fotografía dentro de `public/assets/products/`
 * - available: true (Disponible) | false (Agotado temporalmente)
 * - availabilityLabel: texto opcional (ej. "Disponible", "Bajo pedido", "Agotado")
 * - customizable: true si acepta personalización (inicial, medalla, dedicatoria)
 * - customizationOptions: sugerencias breves de personalización (opcional)
 * - isExample: cambia a false cuando cargues tus productos definitivos
 */

export const PRODUCTS = [
  {
    id: 'ros-001',
    code: 'ROS-001',
    name: 'Rosario Cielo Sereno',
    category: 'rosarios',
    description:
      'Cuentas en tono azul grisáceo mate con delicados engarces dorados. Un detalle sereno para acompañar tus momentos de oración.',
    details: 'Incluye bolsita de resguardo.',
    price: 250,
    stock: 5,
    image: '/assets/products/rosario-azul.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: true,
    pouchNote: 'Este detalle incluye bolsita tipo monedero sin costo adicional. Elige el color que prefieras.',
    customizable: true,
    customizationOptions: 'Opción de elegir medalla o inicial en la cruz.',
    isExample: false,
  },
  {
    id: 'ros-002',
    code: 'ROS-002',
    name: 'Rosario Perla y Olivo',
    category: 'rosarios',
    description:
      'Combinación suave de tonos verde salvia y perla marfil, pensado como un regalo atemporal lleno de paz.',
    details: 'Presentación lista para obsequio.',
    price: 280,
    stock: 4,
    image: '/assets/products/rosario-olivo.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: true,
    pouchNote: 'Este detalle incluye bolsita tipo monedero sin costo adicional. Elige el color que prefieras.',
    customizable: true,
    customizationOptions: 'Se puede agregar tarjeta con dedicatoria breve.',
    isExample: false,
  },
  {
    id: 'can-001',
    code: 'CAN-001',
    name: 'Rosario de Canilla Arena',
    category: 'rosarios-de-canilla',
    description:
      'Un pequeño detalle en tonos crema y dorado suave para llevar contigo todos los días y recordar la oración.',
    details: 'Formato ligero y práctico.',
    price: 190,
    stock: 6,
    image: '/assets/products/rosario-canilla-arena.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    customizable: false,
    customizationOptions: '',
    isExample: false,
  },
  {
    id: 'can-002',
    code: 'CAN-002',
    name: 'Rosario de Canilla Rosa Polvo',
    category: 'rosarios-de-canilla',
    description:
      'Diseño delicado en tono rosa empolvado con acabado dorado sutil. Cercano, femenino y sencillo.',
    details: 'Elaboración bajo pedido disponible.',
    price: 195,
    stock: 5,
    image: '/assets/products/rosario-canilla-rosa.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: false,
    pouchNote: '',
    customizable: true,
    customizationOptions: 'Posibilidad de añadir inicial dorada.',
    isExample: false,
  },
  {
    id: 'den-001',
    code: 'DEN-001',
    name: 'Denario Paz Interior',
    category: 'denarios',
    description:
      'Denario compacto en verde salvia suave, ideal para llevar en la bolsa, el coche o la mesa de noche.',
    details: 'Diez cuentas con cruz minimalista.',
    price: 120,
    stock: 8,
    image: '/assets/products/denario-paz.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    customizable: false,
    customizationOptions: '',
    isExample: false,
  },
  {
    id: 'den-002',
    code: 'DEN-002',
    name: 'Denario Marfil Clásico',
    category: 'denarios',
    description:
      'Cuentas tono marfil con acento azul profundo y medalla delicada. Sencillez que acompaña cada día.',
    details: 'Ideal para recuerdos o detalles personales.',
    price: 135,
    stock: 7,
    image: '/assets/products/denario-marfil.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: false,
    pouchNote: '',
    customizable: true,
    customizationOptions: 'Disponible para pedidos de recuerdos con tarjeta personalizada.',
    isExample: false,
  },
  {
    id: 'pul-001',
    code: 'PUL-001',
    name: 'Pulsera Camino de Gracia',
    category: 'pulseras',
    description:
      'Hilo tejido en tono arena natural con pequeña cruz dorada y detalle azul grisáceo. Discreta y cómoda para el uso diario.',
    details: 'Nudo deslizable ajustable.',
    price: 150,
    stock: 6,
    image: '/assets/products/pulsera-gracia.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: false,
    pouchNote: '',
    customizable: true,
    customizationOptions: 'Puedes indicar si prefieres medida estándar o más pequeña.',
    isExample: false,
  },
  {
    id: 'pul-002',
    code: 'PUL-002',
    name: 'Pulsera Medalla Serena',
    category: 'pulseras',
    description:
      'Cadena fina dorada con pequeña medalla ovalada y dos perlas sutiles. Un recordatorio discreto y luminoso.',
    details: 'Acabado delicado con broche ajustable.',
    price: 210,
    stock: 0,
    image: '/assets/products/pulsera-medalla.jpg',
    available: false,
    availabilityLabel: 'Por confirmar / Agotado',
    customizable: false,
    customizationOptions: '',
    isExample: false,
  },
  {
    id: 'lla-001',
    code: 'LLA-001',
    name: 'Llavero Refugio',
    category: 'llaveros',
    description:
      'Llavero artesanal en tonos azul grisáceo y arena con medalla pequeña y borla de algodón natural.',
    details: 'Ligero para llaves o bolsa.',
    price: 165,
    stock: 4,
    image: '/assets/products/llavero-refugio.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: false,
    pouchNote: '',
    customizable: true,
    customizationOptions: 'Puedes solicitar cambio de medalla sujeto a disponibilidad.',
    isExample: false,
  },
  {
    id: 'det-001',
    code: 'DET-001',
    name: 'Cajita de Oración UCQV',
    category: 'detalles-especiales',
    description:
      'Set de regalo en caja de papel algodón con listón salvia, pensado para acompañar momentos especiales de fe.',
    details: 'Incluye empaque especial y tarjeta.',
    price: 390,
    stock: 3,
    image: '/assets/products/detalle-cajita.jpg',
    available: true,
    availabilityLabel: 'Disponible',
    includesPouch: false,
    pouchNote: '',
    customizable: true,
    customizationOptions: 'Incluye mensaje personalizado escrito a mano en la tarjeta.',
    isExample: false,
  },
];

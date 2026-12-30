/**
 * =============================================================================
 * CATEGORÍAS DEL CATÁLOGO — UCQV
 * =============================================================================
 * Para agregar una nueva categoría, añade un nuevo objeto con `id` único y `label`.
 * Después asigna ese mismo `id` en el campo `category` de tus productos en
 * `src/data/products.js`.
 */

export const CATEGORIES = [
  { id: 'todos', label: 'Todos' },
  { id: 'rosarios', label: 'Rosarios' },
  { id: 'rosarios-de-canilla', label: 'Rosarios de canilla' },
  { id: 'denarios', label: 'Denarios' },
  { id: 'pulseras', label: 'Pulseras' },
  { id: 'llaveros', label: 'Llaveros' },
  { id: 'bolsitas-monedero', label: 'Bolsitas monedero' },
  { id: 'detalles-especiales', label: 'Detalles especiales' },
];

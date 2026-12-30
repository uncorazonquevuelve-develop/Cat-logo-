/**
 * =============================================================================
 * HELPER DE BOLSITAS TIPO MONEDERO — UCQV
 * =============================================================================
 * Detecta automáticamente la categoría de bolsitas/monederos (por ejemplo
 * "Bolsitas monedero", "Bolsitas", "Monederos") para tomar en automático sus
 * fotografías en miniatura, nombres/colores y precios sin duplicar fotos.
 */

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isPouchCategory(category) {
  if (!category) return false;
  const idText = normalizeText(category.id);
  const labelText = normalizeText(category.label);
  return (
    idText.includes('bolsit') ||
    idText.includes('moneder') ||
    labelText.includes('bolsit') ||
    labelText.includes('moneder')
  );
}

export function isPouchProduct(product, categories = []) {
  if (!product) return false;
  const catId = normalizeText(product.category);
  if (catId.includes('bolsit') || catId.includes('moneder')) return true;
  const matchedCategory = categories.find((c) => c.id === product.category);
  return isPouchCategory(matchedCategory);
}

export function getAvailablePouchProducts(products = [], categories = []) {
  return products.filter(
    (product) => product.available && isPouchProduct(product, categories)
  );
}

export function getProductCoverImage(product) {
  if (!product) return '';
  if (Array.isArray(product.images) && product.images.length > 0) {
    return product.images[0];
  }
  return product.image || '';
}

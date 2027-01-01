/**
 * Ordenamiento inteligente de productos UCQV:
 * 1. Primero los productos con más unidades vendidas confirmadas (mayor a menor).
 * 2. En caso de empate (o sin ventas aún), por código interno en orden natural
 *    ascendente (ej. 001, 002, 010 o ROS-1, ROS-2, ROS-10).
 * 3. Desempate final alfabético por nombre.
 */
export function compareProductCodes(codeA, codeB) {
  const a = String(codeA || '').trim();
  const b = String(codeB || '').trim();
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });
}

export function compareProductsBySalesAndCode(a, b) {
  const salesA = Number(a?.salesCount) || 0;
  const salesB = Number(b?.salesCount) || 0;
  if (salesB !== salesA) return salesB - salesA;

  const codeDiff = compareProductCodes(a?.code, b?.code);
  if (codeDiff !== 0) return codeDiff;

  return String(a?.name || '').localeCompare(String(b?.name || ''), 'es', {
    sensitivity: 'base',
  });
}

export function sortProductsBySalesAndCode(products = []) {
  return [...(Array.isArray(products) ? products : [])].sort(
    compareProductsBySalesAndCode
  );
}

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  calculateOrderTotals,
  createOrderNote,
  loadDraftItems,
  loadGeneratedOrders,
  saveDraftItems,
} from '../services/orderService';

const EMPTY_CUSTOMER = {
  name: '',
  phone: '',
  email: '',
  instagram: '',
  city: '',
  requestedDate: '',
  customization: '',
  notes: '',
};

function getItemKey(item) {
  return item.lineKey || item.id;
}

/**
 * Hook de estado para la nota de pedido de UCQV.
 * Soporta selección de productos (incluyendo variantes de color de bolsita
 * tipo monedero incluida), borrador persistente, generación de notas con folio
 * y edición completa manteniendo el mismo folio.
 */
export function useOrder() {
  const [items, setItems] = useState(() => loadDraftItems());
  const [latestNote, setLatestNote] = useState(() => {
    const history = loadGeneratedOrders();
    return history.length > 0 ? history[0] : null;
  });
  const [editingFolio, setEditingFolio] = useState(null);
  const [customerDraft, setCustomerDraft] = useState(EMPTY_CUSTOMER);

  useEffect(() => {
    saveDraftItems(items);
  }, [items]);

  const totals = useMemo(() => calculateOrderTotals(items), [items]);

  const getItemQuantity = useCallback(
    (productId) =>
      items
        .filter((item) => item.id === productId)
        .reduce((sum, item) => sum + item.quantity, 0),
    [items]
  );

  const addItem = useCallback((product, quantityToAdd = 1, options = {}) => {
    if (!product) return;
    const variantChoice =
      options.variantChoice && options.variantChoice.name
        ? {
            id: options.variantChoice.id || '',
            name: options.variantChoice.name,
            image: options.variantChoice.image || '',
          }
        : null;

    const customSelection =
      options.customSelection && typeof options.customSelection === 'object'
        ? {
            mode:
              options.customSelection.mode === 'in_stock_photo'
                ? 'in_stock_photo'
                : 'custom',
            madeToOrder: Boolean(options.customSelection.madeToOrder),
            beadColor: String(options.customSelection.beadColor || '').trim(),
            wristSize: String(options.customSelection.wristSize || '').trim(),
            fields: Array.isArray(options.customSelection.fields)
              ? options.customSelection.fields
                  .map((f) => ({
                    label: String(f?.label || '').trim(),
                    value: String(f?.value || '').trim(),
                  }))
                  .filter((f) => f.label && f.value)
              : [],
            referenceLabel: String(options.customSelection.referenceLabel || '').trim(),
            referenceImage: String(options.customSelection.referenceImage || '').trim(),
            notes: String(options.customSelection.notes || '').trim(),
          }
        : null;

    const canAllow =
      Boolean(product.available) ||
      Boolean(variantChoice) ||
      Boolean(customSelection);
    if (!canAllow) return;

    const pouchChoice =
      options.pouchChoice && options.pouchChoice.name
        ? {
            id: options.pouchChoice.id || '',
            name: options.pouchChoice.name,
            image: options.pouchChoice.image || '',
            included: Boolean(options.pouchChoice.included),
          }
        : null;

    const keyParts = [product.id];
    if (variantChoice) keyParts.push(`var__${variantChoice.id || variantChoice.name}`);
    if (customSelection) {
      const fieldsSig = (customSelection.fields || [])
        .map((f) => `${f.label}=${f.value}`)
        .join('|');
      keyParts.push(
        `custom__${customSelection.mode}__${customSelection.referenceLabel}__${fieldsSig}__${customSelection.beadColor}__${customSelection.wristSize}__${customSelection.notes}`.toLowerCase()
      );
    }
    if (pouchChoice) keyParts.push(`pouch__${pouchChoice.id || pouchChoice.name}`);
    const lineKey = keyParts.join('__');

    const unitPrice =
      options.unitPrice !== undefined && options.unitPrice !== null
        ? Number(options.unitPrice)
        : product.price;

    const coverImage =
      customSelection?.referenceImage ||
      variantChoice?.image ||
      (Array.isArray(product.images) && product.images.length > 0
        ? product.images[0]
        : product.image);

    setItems((prev) => {
      const existing = prev.find((item) => getItemKey(item) === lineKey);
      if (existing) {
        return prev.map((item) =>
          getItemKey(item) === lineKey
            ? { ...item, quantity: item.quantity + quantityToAdd }
            : item
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          lineKey,
          code: product.code,
          name: product.name,
          price: unitPrice,
          image: coverImage,
          quantity: quantityToAdd,
          variantChoice,
          customSelection,
          pouchChoice,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((lineKeyOrId, nextQuantity) => {
    if (nextQuantity <= 0) {
      setItems((prev) =>
        prev.filter((item) => getItemKey(item) !== lineKeyOrId)
      );
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        getItemKey(item) === lineKeyOrId
          ? { ...item, quantity: nextQuantity }
          : item
      )
    );
  }, []);

  const removeItem = useCallback((lineKeyOrId) => {
    setItems((prev) =>
      prev.filter((item) => getItemKey(item) !== lineKeyOrId)
    );
  }, []);

  const beginEditingNote = useCallback((note) => {
    if (!note) return;
    setItems(
      note.items.map((item) => ({
        id: item.id,
        lineKey: item.lineKey || item.id,
        code: item.code,
        name: item.name,
        price: item.price,
        image: item.image,
        quantity: item.quantity,
        variantChoice: item.variantChoice || null,
        customSelection: item.customSelection || null,
        pouchChoice: item.pouchChoice || null,
      }))
    );
    setCustomerDraft({
      name: note.customer?.name || '',
      phone: note.customer?.phone || note.customer?.whatsapp || '',
      email: note.customer?.email || '',
      instagram: note.customer?.instagram || '',
      city: note.customer?.city || '',
      requestedDate: note.customer?.requestedDate || '',
      customization: note.customer?.customization || '',
      notes: note.customer?.notes || '',
    });
    setEditingFolio(note.folio);
  }, []);

  const startFreshOrder = useCallback(() => {
    setEditingFolio(null);
    setItems([]);
    setCustomerDraft(EMPTY_CUSTOMER);
  }, []);

  const generateOrder = useCallback(
    async (customer) => {
      if (items.length === 0) return null;
      const note = await createOrderNote({
        items,
        customer,
        existingFolio: editingFolio,
      });
      setLatestNote(note);
      setCustomerDraft({
        name: note.customer.name,
        phone: note.customer.phone,
        email: note.customer.email,
        instagram: note.customer.instagram,
        city: note.customer.city,
        requestedDate: note.customer.requestedDate || '',
        customization: note.customer.customization,
        notes: note.customer.notes,
      });
      setEditingFolio(null);
      setItems([]);
      return note;
    },
    [items, editingFolio]
  );

  return {
    items,
    totals,
    latestNote,
    editingFolio,
    customerDraft,
    setCustomerDraft,
    getItemQuantity,
    addItem,
    updateQuantity,
    removeItem,
    beginEditingNote,
    startFreshOrder,
    generateOrder,
  };
}

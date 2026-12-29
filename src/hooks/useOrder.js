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

/**
 * Hook de estado para la nota de pedido de UCQV.
 * Soporta selección de productos, borrador persistente, generación de notas
 * con folio y edición completa de notas ya generadas (datos y productos)
 * manteniendo el mismo folio.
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
    (productId) => {
      const found = items.find((item) => item.id === productId);
      return found ? found.quantity : 0;
    },
    [items]
  );

  const addItem = useCallback((product, quantityToAdd = 1) => {
    if (!product || !product.available) return;
    setItems((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + quantityToAdd }
            : item
        );
      }
      return [
        ...prev,
        {
          id: product.id,
          code: product.code,
          name: product.name,
          price: product.price,
          image: product.image,
          quantity: quantityToAdd,
        },
      ];
    });
  }, []);

  const updateQuantity = useCallback((productId, nextQuantity) => {
    if (nextQuantity <= 0) {
      setItems((prev) => prev.filter((item) => item.id !== productId));
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, quantity: nextQuantity } : item
      )
    );
  }, []);

  const removeItem = useCallback((productId) => {
    setItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  /**
   * Carga una nota generada nuevamente en modo edición (productos + datos)
   * conservando su mismo folio para que la clienta pueda corregir datos o
   * agregar/quitar productos sin perder su folio.
   */
  const beginEditingNote = useCallback((note) => {
    if (!note) return;
    setItems(
      note.items.map((item) => ({
        id: item.id,
        code: item.code,
        name: item.name,
        price: item.price,
        image: item.image,
        quantity: item.quantity,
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

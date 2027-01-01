import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  getAvailablePouchProducts,
  isPouchProduct,
} from './config/pouchHelper';
import { useOrder } from './hooks/useOrder';
import { useCatalogData } from './hooks/useCatalogData';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { EditorialShowcase } from './components/EditorialShowcase';
import { AboutSection } from './components/AboutSection';
import { EventsSection } from './components/EventsSection';
import { HowItWorksStrip } from './components/HowItWorksStrip';
import { Catalog } from './components/Catalog';
import { SpecialOrderSection } from './components/SpecialOrderSection';
import { ProductModal } from './components/ProductModal';
import { OrderDrawer } from './components/OrderDrawer';
import { MobileOrderBar } from './components/MobileOrderBar';
import { Footer } from './components/Footer';

export function App() {
  const {
    products,
    categories,
    hero,
    showcase,
    about,
    events,
    upcomingEvents,
    specialOrders,
    loading,
  } = useCatalogData();
  const pouchProducts = useMemo(
    () => getAvailablePouchProducts(products, categories),
    [products, categories]
  );

  const {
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
  } = useOrder();

  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [orderInitialStep, setOrderInitialStep] = useState('review');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [productModalDirty, setProductModalDirty] = useState(false);
  const [orderDrawerDirty, setOrderDrawerDirty] = useState(false);
  const [inquiryFormDirty, setInquiryFormDirty] = useState(false);
  const scrollRestoredRef = useRef(false);
  const modalRestoredRef = useRef(false);

  const hasUnsavedWork = productModalDirty || orderDrawerDirty || inquiryFormDirty;

  // Restaurar ventana abierta (producto o Mi pedido) si se recargó la página estando ahí
  useEffect(() => {
    if (loading || modalRestoredRef.current) return;
    modalRestoredRef.current = true;
    try {
      const raw = window.sessionStorage.getItem('ucqv_public_open_modal');
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.type === 'product' && saved.id) {
        const match = products.find((p) => p.id === saved.id);
        if (match) setSelectedProduct(match);
      } else if (saved?.type === 'order') {
        setOrderInitialStep(saved.step || 'review');
        setIsOrderOpen(true);
      }
    } catch {
      // Ignorar si sessionStorage está restringido
    }
  }, [loading, products]);

  // Guardar ventana abierta en sessionStorage
  useEffect(() => {
    if (!modalRestoredRef.current) return;
    try {
      if (selectedProduct) {
        window.sessionStorage.setItem(
          'ucqv_public_open_modal',
          JSON.stringify({ type: 'product', id: selectedProduct.id })
        );
      } else if (isOrderOpen) {
        window.sessionStorage.setItem(
          'ucqv_public_open_modal',
          JSON.stringify({ type: 'order', step: orderInitialStep })
        );
      } else {
        window.sessionStorage.removeItem('ucqv_public_open_modal');
      }
    } catch {
      // Ignorar
    }
  }, [selectedProduct, isOrderOpen, orderInitialStep]);

  // Recordar posición de navegación al recargar (quedarse exactamente donde estábamos)
  useEffect(() => {
    if (loading || scrollRestoredRef.current) return;
    scrollRestoredRef.current = true;
    try {
      const savedY = Number(window.sessionStorage.getItem('ucqv_public_scroll_y') || 0);
      if (savedY > 0) {
        window.requestAnimationFrame(() => {
          window.scrollTo(0, savedY);
        });
      }
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [loading]);

  useEffect(() => {
    let timer = null;
    const handleScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        try {
          window.sessionStorage.setItem('ucqv_public_scroll_y', String(window.scrollY || 0));
        } catch {
          // Ignorar
        }
      }, 150);
    };

    const handleBeforeUnload = (event) => {
      try {
        window.sessionStorage.setItem('ucqv_public_scroll_y', String(window.scrollY || 0));
      } catch {
        // Ignorar
      }
      if (hasUnsavedWork) {
        event.preventDefault();
        event.returnValue = '';
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [hasUnsavedWork]);

  const openOrderDrawer = useCallback((step = 'review') => {
    setOrderInitialStep(step);
    setIsOrderOpen(true);
  }, []);

  const closeOrderDrawer = useCallback(() => {
    setIsOrderOpen(false);
  }, []);

  const handleExploreCatalog = useCallback(() => {
    const el = document.getElementById('catalogo');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  return (
    <>
      <Header
        itemCount={totals.totalQuantity}
        isOrderOpen={isOrderOpen}
        onOpenOrder={() => openOrderDrawer('review')}
      />

      <main>
        <Hero hero={hero} loading={loading} onExploreCatalog={handleExploreCatalog} />
        <EditorialShowcase
          products={products}
          showcase={showcase}
          onInspectProduct={setSelectedProduct}
          onExploreCatalog={handleExploreCatalog}
        />
        <AboutSection about={about} onExploreCatalog={handleExploreCatalog} />
        <EventsSection events={events} upcomingEvents={upcomingEvents} />
        <HowItWorksStrip />
        <Catalog
          products={products}
          categories={categories}
          pouchProducts={pouchProducts}
          loading={loading}
          itemCount={totals.totalQuantity}
          getItemQuantity={getItemQuantity}
          onAddItem={addItem}
          onUpdateQuantity={updateQuantity}
          onInspectProduct={setSelectedProduct}
          onOpenOrder={() => openOrderDrawer('review')}
        />
        <SpecialOrderSection
          specialOrders={specialOrders}
          onDirtyChange={setInquiryFormDirty}
        />
      </main>

      <Footer
        onOpenOrder={() => openOrderDrawer('review')}
        onOpenTracker={() => openOrderDrawer('track')}
      />

      <MobileOrderBar
        totalQuantity={totals.totalQuantity}
        subtotal={totals.subtotal}
        onOpenOrder={() => openOrderDrawer('review')}
      />

      <ProductModal
        product={selectedProduct}
        pouchProducts={pouchProducts}
        isSelfPouch={
          selectedProduct ? isPouchProduct(selectedProduct, categories) : false
        }
        quantityInOrder={selectedProduct ? getItemQuantity(selectedProduct.id) : 0}
        onClose={() => setSelectedProduct(null)}
        onAdd={addItem}
        onOpenOrder={() => openOrderDrawer('review')}
        onDirtyChange={setProductModalDirty}
      />

      <OrderDrawer
        isOpen={isOrderOpen}
        initialStep={orderInitialStep}
        items={items}
        totals={totals}
        latestNote={latestNote}
        editingFolio={editingFolio}
        customerDraft={customerDraft}
        onChangeCustomer={setCustomerDraft}
        onClose={closeOrderDrawer}
        onUpdateQuantity={updateQuantity}
        onRemoveItem={removeItem}
        onBeginEditingNote={beginEditingNote}
        onStartFreshOrder={startFreshOrder}
        onGenerateOrder={generateOrder}
        onDirtyChange={setOrderDrawerDirty}
      />
    </>
  );
}

export default App;

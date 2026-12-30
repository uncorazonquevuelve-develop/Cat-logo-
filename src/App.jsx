import { useState, useCallback, useMemo } from 'react';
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
import { HowItWorksStrip } from './components/HowItWorksStrip';
import { Catalog } from './components/Catalog';
import { ProductModal } from './components/ProductModal';
import { OrderDrawer } from './components/OrderDrawer';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { MobileOrderBar } from './components/MobileOrderBar';
import { Footer } from './components/Footer';

export function App() {
  const { products, categories, hero, about } = useCatalogData();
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
  const [isTrackerOpen, setIsTrackerOpen] = useState(false);
  const [orderInitialStep, setOrderInitialStep] = useState('review');
  const [selectedProduct, setSelectedProduct] = useState(null);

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
        isTrackerOpen={isTrackerOpen}
        onOpenOrder={() => openOrderDrawer('review')}
        onOpenTracker={() => setIsTrackerOpen(true)}
      />

      <main>
        <Hero hero={hero} onExploreCatalog={handleExploreCatalog} />
        <EditorialShowcase
          products={products}
          onInspectProduct={setSelectedProduct}
          onExploreCatalog={handleExploreCatalog}
        />
        <AboutSection about={about} onExploreCatalog={handleExploreCatalog} />
        <HowItWorksStrip />
        <Catalog
          products={products}
          categories={categories}
          pouchProducts={pouchProducts}
          itemCount={totals.totalQuantity}
          getItemQuantity={getItemQuantity}
          onAddItem={addItem}
          onUpdateQuantity={updateQuantity}
          onInspectProduct={setSelectedProduct}
          onOpenOrder={() => openOrderDrawer('review')}
        />
      </main>

      <Footer
        onOpenOrder={() => openOrderDrawer('review')}
        onOpenTracker={() => setIsTrackerOpen(true)}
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
      />

      <OrderTrackerModal
        isOpen={isTrackerOpen}
        onClose={() => setIsTrackerOpen(false)}
      />
    </>
  );
}

export default App;

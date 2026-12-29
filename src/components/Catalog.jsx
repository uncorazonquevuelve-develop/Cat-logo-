import { useMemo, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { CATEGORIES as DEFAULT_CATEGORIES } from '../data/categories';
import { PRODUCTS as DEFAULT_PRODUCTS } from '../data/products';
import { BrandWave } from './BrandWave';
import { CategoryFilter } from './CategoryFilter';
import { ProductCard } from './ProductCard';

export function Catalog({
  products = DEFAULT_PRODUCTS,
  categories = DEFAULT_CATEGORIES,
  itemCount,
  getItemQuantity,
  onAddItem,
  onUpdateQuantity,
  onInspectProduct,
  onOpenOrder,
}) {
  const [activeCategory, setActiveCategory] = useState('todos');

  const safeCategories = useMemo(() => {
    const hasAll = categories.some((c) => c.id === 'todos');
    return hasAll ? categories : [{ id: 'todos', label: 'Todos' }, ...categories];
  }, [categories]);

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'todos') return products;
    return products.filter((product) => product.category === activeCategory);
  }, [activeCategory, products]);

  const activeCategoryLabel =
    safeCategories.find((cat) => cat.id === activeCategory)?.label || 'Todos';

  const hasExamples = products.some((p) => p.isExample);

  return (
    <section id="catalogo" className="catalog-section" aria-labelledby="catalog-heading">
      <div className="container">
        <div className="catalog-header">
          <div>
            <h2 id="catalog-heading" className="catalog-header__title">
              {BRAND_CONFIG.catalog.title}
            </h2>
            <p className="catalog-header__subtitle">
              {BRAND_CONFIG.catalog.subtitle}
            </p>
          </div>

          {hasExamples && (
            <p className="catalog-sample-note">
              <span className="catalog-sample-note__dot" aria-hidden="true" />
              <span>{BRAND_CONFIG.catalog.sampleNotice}</span>
            </p>
          )}
        </div>

        <CategoryFilter
          categories={safeCategories}
          activeCategory={activeCategory}
          onSelectCategory={setActiveCategory}
        />

        <div className="catalog-meta">
          <span>{activeCategoryLabel}</span>
          <span>
            {filteredProducts.length}{' '}
            {filteredProducts.length === 1 ? 'detalle' : 'detalles'}
          </span>
        </div>

        {filteredProducts.length === 0 ? (
          <div className="order-empty">
            <h3 className="order-empty__title">Próximamente en esta categoría</h3>
            <p className="order-empty__text">
              Aún estamos preparando piezas nuevas aquí. Mientras tanto puedes
              explorar toda la colección.
            </p>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => setActiveCategory('todos')}
            >
              Ver toda la colección
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {filteredProducts.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                index={index}
                quantityInOrder={getItemQuantity(product.id)}
                onAdd={onAddItem}
                onUpdateQuantity={onUpdateQuantity}
                onInspect={onInspectProduct}
              />
            ))}

            {/* Tarjeta editorial de cierre inspirada en la referencia */}
            <div className="catalog-closing-tile">
              <BrandWave width={88} />
              <p className="catalog-closing-tile__text">
                {itemCount > 0
                  ? '¿Lista para enviar tu nota? Revisa tus detalles elegidos y genera tu folio UCQV.'
                  : 'Elige tus detalles favoritos a tu ritmo y arma tu nota de pedido en un instante.'}
              </p>
              <button
                type="button"
                className="btn btn--outline"
                onClick={onOpenOrder}
              >
                {itemCount > 0
                  ? `Preparar mi pedido (${itemCount})`
                  : 'Ver mi pedido'}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function CategoryFilter({ categories, activeCategory, onSelectCategory }) {
  return (
    <div className="category-bar-wrap">
      <div className="category-bar" role="tablist" aria-label="Categorías del catálogo">
        {categories.map((category) => {
          const isActive = category.id === activeCategory;
          return (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`category-pill ${isActive ? 'category-pill--active' : ''}`}
              onClick={() => onSelectCategory(category.id)}
            >
              {category.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import type { CatalogProduct } from "../../../shared/api";

export function CatalogPage({ products }: { products: CatalogProduct[] }) {
  return (
    <section aria-labelledby="products">
      <h2 id="products" tabIndex={-1}>
        Все продукты
      </h2>
      {products.length === 0 ? (
        <p>У вас пока нет доступных продуктов.</p>
      ) : (
        <ul>
          {products.map((product) => (
            <li key={product.id}>
              <a href={`#products/${product.id}/issues`}>{product.name}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

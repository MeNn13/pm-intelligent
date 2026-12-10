import { lazy, StrictMode, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { getLoginUrl, listProducts, type CatalogProduct } from "./api/generated/client";
import "./styles.css";

const Catalog = lazy(() => import("./Catalog"));

function App() {
  const [result, setResult] = useState<CatalogProduct[] | "loading" | "anonymous" | "error">(
    "loading",
  );
  useEffect(() => {
    const controller = new AbortController();
    listProducts({ signal: controller.signal })
      .then((response) => {
        if (!controller.signal.aborted) {
          setResult(
            response.status === 401
              ? "anonymous"
              : response.status === 200
                ? response.data
                : "error",
          );
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult("error");
      });
    return () => controller.abort();
  }, []);
  const loading = <output>Загрузка каталога…</output>;
  return (
    <main>
      <h1>PM Intelligent</h1>
      {result === "loading" ? (
        loading
      ) : result === "anonymous" ? (
        <a href={getLoginUrl()}>Войти через Keycloak</a>
      ) : result === "error" ? (
        <p role="alert">
          Не удалось загрузить каталог. <a href="/">Повторить</a>
        </p>
      ) : (
        <Suspense fallback={loading}>
          <Catalog products={result} />
        </Suspense>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (root === null) throw new Error("Missing root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

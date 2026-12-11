import { Button, Input } from "glisse";
import { useState, type FormEvent } from "react";
import { productErrorMessage } from "../../../entities/product";
import { createProduct, type ProductConnection } from "../../../shared/api";
import "./styles.css";

export default function AddProductPage({
  onCreated,
}: {
  onCreated: (product: ProductConnection) => void;
}) {
  const [name, setName] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await createProduct({ name, repositoryUrl, token });
      if (response.status === 201) {
        onCreated(response.data);
      } else {
        setError(productErrorMessage(response, "Не удалось создать продукт."));
      }
    } catch {
      setError("Не удалось создать продукт. Повторите попытку.");
    } finally {
      setToken("");
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="add-product">
      <h2 id="add-product" tabIndex={-1}>
        Добавить продукт
      </h2>
      <form className="product-form" onSubmit={submit}>
        <label htmlFor="product-name">Название продукта</label>
        <Input
          id="product-name"
          required
          maxLength={120}
          value={name}
          onValueChange={setName}
          disabled={saving}
        />
        <label htmlFor="repository-url">URL репозитория</label>
        <Input
          id="repository-url"
          type="url"
          required
          maxLength={512}
          value={repositoryUrl}
          onValueChange={setRepositoryUrl}
          disabled={saving}
        />
        <label htmlFor="connection-token">Токен подключения</label>
        <Input
          id="connection-token"
          type="password"
          autoComplete="off"
          required
          maxLength={512}
          value={token}
          onValueChange={setToken}
          disabled={saving}
          aria-describedby="token-permission"
        />
        <p id="token-permission">Токену GitHub или GitLab нужен доступ на чтение задач.</p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="filled" loading={saving}>
          Создать продукт
        </Button>
      </form>
    </section>
  );
}

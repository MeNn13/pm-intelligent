import { Button, Input } from "glisse";
import { useState, type FormEvent } from "react";
import { productErrorMessage } from "../../../entities/product";
import { replaceConnectionToken, type ProductConnection } from "../../../shared/api";

export default function ConnectionSettings({ id, role, repositoryUrl }: ProductConnection) {
  return (
    <>
      <h3>Подключение</h3>
      {repositoryUrl ? (
        <>
          <p>
            <a href={repositoryUrl}>{repositoryUrl}</a>
          </p>
          {role === "admin" && <ConnectionTokenForm id={id} />}
        </>
      ) : (
        <p>К этому продукту ещё не подключён репозиторий.</p>
      )}
    </>
  );
}

function ConnectionTokenForm({ id }: { id: string }) {
  const [token, setToken] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setSaved(false);
    const fallback = "Не удалось заменить токен. Повторите попытку.";
    try {
      const response = await replaceConnectionToken(id, { token });
      if (response.status === 204) {
        setSaved(true);
      } else {
        setError(
          response.status === 403
            ? "У вас нет прав управлять подключением."
            : productErrorMessage(response, fallback),
        );
      }
    } catch {
      setError(fallback);
    } finally {
      setToken("");
      setSaving(false);
    }
  }

  return (
    <form className="connection-form" onSubmit={submit}>
      <label htmlFor="replacement-token">Новый токен подключения</label>
      <Input
        id="replacement-token"
        type="password"
        autoComplete="off"
        required
        maxLength={512}
        value={token}
        onValueChange={setToken}
        disabled={saving}
      />
      {error && <p role="alert">{error}</p>}
      <Button type="submit" variant="filled" loading={saving}>
        Проверить и заменить токен
      </Button>
      <output>{saved ? "Токен подключения обновлён." : ""}</output>
    </form>
  );
}

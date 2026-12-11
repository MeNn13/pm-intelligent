import type { ProductAccessErrorCode, ProductErrorCode } from "../../../shared/api";

const messages: Record<ProductErrorCode | ProductAccessErrorCode, string> = {
  invalidRequest: "Не удалось обработать запрос. Проверьте введённые данные.",
  unsupportedMediaType: "Сервер ожидает данные в формате JSON.",
  invalidIssuePage: "Запрошенная страница задач недоступна.",
  lastProductAdmin: "В продукте должен остаться хотя бы один админ.",
  invalidProductName: "Введите название продукта длиной до 120 символов.",
  invalidRepositoryUrl: "Введите HTTPS-адрес проекта на GitHub.com или разрешённом сервере GitLab.",
  invalidToken: "Введите токен подключения.",
  githubInvalidToken: "GitHub отклонил токен. Проверьте его и повторите попытку.",
  githubRepositoryUnavailable:
    "GitHub не дал доступ к задачам. Проверьте адрес репозитория и права токена.",
  githubRateLimited: "Достигнут лимит запросов к GitHub. Повторите попытку позже.",
  githubUnavailable: "GitHub временно недоступен. Повторите попытку позже.",
  connectionMissing: "К этому продукту ещё не подключён репозиторий.",
  connectionUnavailable: "Не удалось открыть сохранённое подключение.",
};

function isProductErrorCode(code: unknown): code is ProductErrorCode | ProductAccessErrorCode {
  return typeof code === "string" && Object.hasOwn(messages, code);
}

export function productErrorMessage(
  response: { status: number; data?: unknown },
  fallback: string,
) {
  if (response.status === 401) return "Сессия завершилась. Войдите снова.";
  if (response.status === 403) return "У вас нет прав управлять доступом.";
  if (response.status === 404) return "Запрошенная страница недоступна.";
  const data = response.data;
  if (typeof data !== "object" || !data || !("code" in data) || !isProductErrorCode(data.code)) {
    return fallback;
  }
  const message = messages[data.code];
  return "provider" in data && data.provider === "gitlab"
    ? message.replace("GitHub", "GitLab")
    : message;
}

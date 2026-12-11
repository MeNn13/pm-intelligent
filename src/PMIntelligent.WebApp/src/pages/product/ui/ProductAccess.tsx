import { Button, Input, Select } from "glisse";
import { useId, useRef, useState } from "react";
import { productErrorMessage } from "../../../entities/product";
import {
  findProductEmployees,
  listProductMemberships,
  revokeProductAccess,
  setProductRole,
  type ProductEmployee,
  type ProductMembership,
  type ProductRole,
} from "../../../shared/api";

const roles: { value: ProductRole; label: string }[] = [
  { value: "reader", label: "Читатель" },
  { value: "editor", label: "Редактор" },
  { value: "admin", label: "Админ продукта" },
];

export default function ProductAccess({
  id,
  initialMembers,
  refreshAccess,
}: {
  id: string;
  initialMembers: ProductMembership[];
  refreshAccess: () => void;
}) {
  const [members, setMembers] = useState(initialMembers);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProductEmployee[]>();
  const [searching, setSearching] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const searchId = useId();
  const searchField = useRef<HTMLInputElement>(null);
  const matches = results?.filter(
    (employee) => !members.some((member) => member.employee.id === employee.id),
  );

  async function search() {
    if (searching || !query.trim()) return;
    setSearching(true);
    setError("");
    setStatus("");
    setResults(undefined);
    const fallback = "Не удалось найти сотрудников.";
    try {
      const response = await findProductEmployees(id, { q: query.trim() });
      if (response.status === 200) setResults(response.data);
      else if (response.status === 403 || response.status === 404) refreshAccess();
      else setError(productErrorMessage(response, fallback));
    } catch {
      setError(fallback);
    } finally {
      setSearching(false);
    }
  }

  async function change(employee: ProductEmployee, role: ProductRole | undefined) {
    if (updating) return;
    setUpdating(true);
    setError("");
    setStatus("");
    const fallback = "Не удалось сохранить права сотрудника.";
    try {
      const response = role
        ? await setProductRole(id, employee.id, { role })
        : await revokeProductAccess(id, employee.id);
      if (response.status === 403 || response.status === 404) {
        refreshAccess();
        return;
      }
      if (response.status !== 204) {
        setError(productErrorMessage(response, fallback));
        return;
      }
      setStatus(role ? "Роль сохранена." : "Доступ отозван.");
      const updated = await listProductMemberships(id);
      if (updated.status === 200) {
        setMembers(updated.data);
        if (!role) setResults((previous) => previous?.filter((entry) => entry.id !== employee.id));
        searchField.current?.focus();
      } else if (updated.status === 403 || updated.status === 404) {
        refreshAccess();
      } else {
        setError(productErrorMessage(updated, "Не удалось обновить список участников."));
      }
    } catch {
      setError(fallback);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <>
      <form
        className="access-form"
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label htmlFor={searchId}>Имя или логин сотрудника</label>
        <div className="access-controls">
          <Input
            id={searchId}
            ref={searchField}
            maxLength={120}
            value={query}
            onValueChange={setQuery}
          />
          <Button type="submit" variant="filled" loading={searching} disabled={!query.trim()}>
            Найти
          </Button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      <output>{status}</output>
      {matches && (
        <>
          <h4>Результаты поиска</h4>
          {matches.length ? (
            <ul className="access-list">
              {matches.map((employee) => (
                <AccessRow
                  key={employee.id}
                  employee={employee}
                  updating={updating}
                  change={change}
                />
              ))}
            </ul>
          ) : (
            <p>Сотрудники без доступа не найдены.</p>
          )}
        </>
      )}
      <h4>Участники</h4>
      <ul className="access-list">
        {members.map(({ employee, role }) => (
          <AccessRow
            key={`${employee.id}/${role}`}
            employee={employee}
            currentRole={role}
            updating={updating}
            change={change}
          />
        ))}
      </ul>
    </>
  );
}

function AccessRow({
  employee,
  currentRole,
  updating,
  change,
}: {
  employee: ProductEmployee;
  currentRole?: ProductRole;
  updating: boolean;
  change: (employee: ProductEmployee, role: ProductRole | undefined) => Promise<void>;
}) {
  const [role, setRole] = useState(currentRole ?? "reader");
  const label =
    employee.name && employee.username && employee.name !== employee.username
      ? `${employee.name} (${employee.username})`
      : employee.name || employee.username || employee.id;
  const action = currentRole ? "Сохранить роль" : "Выдать доступ";

  return (
    <li>
      <form
        className="access-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (role !== currentRole) void change(employee, role);
        }}
      >
        <span>{label}</span>
        <div className="access-controls">
          <Select
            aria-label={`Роль ${label}`}
            items={roles}
            value={role}
            disabled={updating}
            onValueChange={(value) => {
              const selected = roles.find((item) => item.value === value);
              if (selected) setRole(selected.value);
            }}
          />
          <Button
            type="submit"
            aria-label={`${action} ${label}`}
            disabled={role === currentRole || updating}
          >
            {action}
          </Button>
          {currentRole && (
            <Button
              type="button"
              aria-label={`Отозвать доступ ${label}`}
              destructive
              disabled={updating}
              onClick={() => void change(employee, undefined)}
            >
              Отозвать доступ
            </Button>
          )}
        </div>
      </form>
    </li>
  );
}

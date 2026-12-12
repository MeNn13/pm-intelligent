import { useState } from "react";
import { Dialog, Modal } from "glisse";
import { Panel } from "../layout/Panel.jsx";
import { Button, Checkbox, Combobox, Input } from "../action/index.js";
import { permissions, roleMembers } from "./participation.js";

function PermissionScope({ permission, products, value, onChange }) {
  const { id, label } = permission;
  const mode = value === "all" ? "all" : Array.isArray(value) ? "selected" : "none";
  const selected = Array.isArray(value) ? value : [];

  return (
    <fieldset className="permission-scope">
      <legend>{label}</legend>
      <Combobox
        aria-label={`Область разрешения «${label}»`}
        value={mode}
        onValueChange={(next) => {
          if (next && next !== mode) onChange(id, next === "selected" ? [] : next);
        }}
        items={[
          { value: "none", label: "Нет доступа" },
          { value: "all", label: "Все продукты" },
          { value: "selected", label: "Выбранные продукты", disabled: !products.length },
        ]}
      />
      {mode === "selected" && (
        <div className="permission-products">
          {products.map(({ name, repositoryUrl }) => (
            <label key={repositoryUrl} className="permission-option">
              <Checkbox
                checked={selected.includes(repositoryUrl)}
                onCheckedChange={(checked) =>
                  onChange(
                    id,
                    checked
                      ? [...selected, repositoryUrl]
                      : selected.filter((item) => item !== repositoryUrl),
                  )
                }
              />
              {name}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
}

function RoleEditor({ role, products, onAction, onClose }) {
  const [draft, setDraft] = useState(
    () => role ?? { id: crypto.randomUUID(), name: "", permissions: {} },
  );
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    const emptySelection = permissions.find(
      ({ id }) => Array.isArray(draft.permissions[id]) && !draft.permissions[id].length,
    );
    if (emptySelection) {
      setError(`Выберите продукты для разрешения «${emptySelection.label}».`);
      return;
    }
    const response = onAction({ type: "saveRole", role: draft });
    if (response.error) setError(response.error);
    else onClose();
  }

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      className="workspace-modal participation-overlay"
    >
      <Modal.Header>
        <Modal.Title>{role ? "Редактировать роль" : "Создать роль"}</Modal.Title>
        <Modal.Close size="sm" aria-label="Закрыть" />
      </Modal.Header>
      <Modal.Body>
        <form className="workspace-form" id="role-editor" onSubmit={submit}>
          <label className="field" htmlFor="participation-role-name">
            Название роли
            <Input
              id="participation-role-name"
              required
              maxLength={70}
              value={draft.name}
              onValueChange={(name) => setDraft((current) => ({ ...current, name }))}
            />
          </label>
          <p className="muted">Изменения разрешений действуют для всех сотрудников с этой ролью.</p>
          {permissions.map((permission) => (
            <PermissionScope
              key={permission.id}
              permission={permission}
              products={products}
              value={draft.permissions[permission.id]}
              onChange={(id, scope) =>
                setDraft((current) => ({
                  ...current,
                  permissions: { ...current.permissions, [id]: scope },
                }))
              }
            />
          ))}
          {error && <p role="alert">{error}</p>}
        </form>
      </Modal.Body>
      <Modal.Footer>
        <Button onClick={onClose}>Отмена</Button>
        <Button form="role-editor" type="submit" variant="filled">
          Сохранить роль
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

function RoleDeletion({ role, workspace, onAction, onClose }) {
  const [replacements, setReplacements] = useState({});
  const [error, setError] = useState("");
  const affected = roleMembers(workspace, role.id);
  const active = affected.filter((employee) => employee.active);
  const inactive = affected.filter((employee) => !employee.active);
  const alternatives = workspace.roles
    .filter(({ id }) => id !== role.id)
    .map(({ id, name }) => ({ value: id, label: name }));

  function remove() {
    const response = onAction({ type: "deleteRole", roleId: role.id, replacements });
    if (response.error) setError(response.error);
    else onClose();
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      className="participation-overlay"
      title={`Удалить роль «${role.name}»?`}
      description={
        active.length
          ? "Назначьте новую роль действующим сотрудникам."
          : !affected.length
            ? "Эта роль пока никому не назначена."
            : undefined
      }
      actions={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button
            variant="filled"
            destructive
            disabled={active.some(
              ({ id }) => !alternatives.some(({ value }) => value === replacements[id]),
            )}
            onClick={remove}
          >
            {active.length ? "Переназначить и удалить" : "Удалить роль"}
          </Button>
        </>
      }
    >
      {!!affected.length && (
        <div className="workspace-form role-deletion">
          {!!active.length && !alternatives.length && (
            <p className="muted">Сначала создайте другую роль в настройках.</p>
          )}
          {active.map(({ id, name }) => (
            <label key={id} className="field" htmlFor={`replacement-${id}`}>
              {name} · действующий
              <Combobox
                id={`replacement-${id}`}
                aria-label={`Новая роль для ${name}`}
                placeholder="Выберите роль"
                disabled={!alternatives.length}
                value={replacements[id] ?? null}
                onValueChange={(value) =>
                  setReplacements((current) => ({ ...current, [id]: value }))
                }
                items={alternatives}
              />
            </label>
          ))}
          {!!inactive.length && (
            <div className="permission-scope">
              <strong>Неактивные сотрудники</strong>
              <ul>
                {inactive.map(({ id, name }) => (
                  <li key={id}>{name}</li>
                ))}
              </ul>
              <p className="muted">Им можно удалить роль без переназначения.</p>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}

function EmployeeRow({ employee, roles, onAssign }) {
  const { id, name, email, active, roleId } = employee;
  return (
    <li className="participation-row" tabIndex={-1} data-search-target={`employee:${id}`}>
      <div>
        <strong>{name}</strong>
        <p className="muted">
          {email} · {active ? "Действующий" : "Неактивный"}
        </p>
      </div>
      <Combobox
        className="employee-role"
        aria-label={`Роль сотрудника ${name}`}
        disabled={!roles.length}
        value={roleId ?? "unassigned"}
        items={[{ value: "unassigned", label: "Без роли" }, ...roles]}
        onValueChange={(next) => {
          if (next) onAssign(id, next === "unassigned" ? null : next);
        }}
      />
    </li>
  );
}

export function ParticipationSettings({ workspace, onAction }) {
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [status, setStatus] = useState("");
  const { roles, projects } = workspace;
  const employees = Object.values(workspace.employees);
  const queue = employees.filter(({ active, roleId }) => active && !roleId);
  const otherEmployees = employees.filter(({ active, roleId }) => !active || roleId);
  const options = roles.map(({ id, name }) => ({ value: id, label: name }));

  function assign(employeeId, roleId) {
    const result = onAction({ type: "assignRole", employeeId, roleId });
    const employee = workspace.employees[employeeId].name;
    setStatus(
      result.error ?? (roleId ? `Роль назначена: ${employee}.` : `Роль снята: ${employee}.`),
    );
  }

  return (
    <div className="participation-settings">
      <Panel className="content-card participation-card">
        <h2>
          Ожидают назначения роли <span className="muted">({queue.length})</span>
        </h2>
        {queue.length ? (
          <ul className="participation-list">
            {queue.map((employee) => (
              <EmployeeRow
                key={employee.id}
                employee={employee}
                roles={options}
                onAssign={assign}
              />
            ))}
          </ul>
        ) : (
          <p className="muted">Сотрудников без роли пока нет.</p>
        )}
      </Panel>
      <Panel className="content-card participation-card">
        <div className="participation-heading">
          <h2>Роли</h2>
          <Button size="sm" variant="filled" onClick={() => setEditor({ role: undefined })}>
            Создать роль
          </Button>
        </div>
        <p className="muted">
          Единственный администратор системы закреплён за исходной учётной записью.
        </p>
        {roles.length ? (
          <ul className="participation-list">
            {roles.map((role) => (
              <li
                key={role.id}
                className="participation-row"
                tabIndex={-1}
                data-search-target={`role:${role.id}`}
              >
                <div>
                  <strong>{role.name}</strong>
                  <p className="muted">
                    Назначено сотрудникам: {roleMembers(workspace, role.id).length}
                  </p>
                </div>
                <div className="actions">
                  <Button
                    size="sm"
                    aria-label={`Редактировать роль ${role.name}`}
                    onClick={() => setEditor({ role })}
                  >
                    Редактировать
                  </Button>
                  <Button
                    size="sm"
                    destructive
                    aria-label={`Удалить роль ${role.name}`}
                    onClick={() => setDeleting(role)}
                  >
                    Удалить
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Роли ещё не созданы.</p>
        )}
      </Panel>
      {!!otherEmployees.length && (
        <Panel className="content-card participation-card">
          <h2>Остальные сотрудники</h2>
          <ul className="participation-list">
            {otherEmployees.map((employee) => (
              <EmployeeRow
                key={employee.id}
                employee={employee}
                roles={options}
                onAssign={assign}
              />
            ))}
          </ul>
        </Panel>
      )}
      <output>{status}</output>
      {editor && (
        <RoleEditor
          role={editor.role}
          products={projects}
          onAction={onAction}
          onClose={() => setEditor(null)}
        />
      )}
      {deleting && (
        <RoleDeletion
          role={deleting}
          workspace={workspace}
          onAction={onAction}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

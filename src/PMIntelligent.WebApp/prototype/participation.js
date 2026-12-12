export const systemAdminId = "anna";

export const permissions = [
  { id: "readTasks", label: "Просмотр задач" },
  { id: "editTasks", label: "Редактирование задач" },
  { id: "useAssistant", label: "Работа с ИИ-агентом" },
];

export function getParticipation(workspace, employeeId) {
  const isAdmin = employeeId === systemAdminId;
  const employee = workspace.employees[employeeId];
  const role = employee?.active
    ? workspace.roles.find(({ id }) => id === employee.roleId)
    : undefined;

  function allows(permission, product) {
    if (isAdmin) return true;
    const scope = role?.permissions[permission];
    return scope === "all" || (Array.isArray(scope) && scope.includes(product.repositoryUrl));
  }

  const products = workspace.projects.filter(
    (product) => allows("readTasks", product) || allows("useAssistant", product),
  );
  const taskProducts = products.filter((product) => allows("readTasks", product));
  const assistantProducts = products.filter((product) => allows("useAssistant", product));

  return {
    isAdmin,
    role,
    active: isAdmin || !!employee?.active,
    products,
    taskProducts,
    assistantProducts,
    canEdit: (product) => !!product && allows("readTasks", product) && allows("editTasks", product),
    canAskAbout: (product) =>
      !!product && allows("readTasks", product) && allows("useAssistant", product),
  };
}

export function registerEmployee(workspace, identity) {
  if (identity.id === systemAdminId || workspace.employees[identity.id]) return workspace;
  const { id, name, email } = identity;
  return {
    ...workspace,
    employees: {
      ...workspace.employees,
      [id]: { id, name, email, active: identity.active !== false, roleId: null },
    },
  };
}

export function roleMembers(workspace, roleId) {
  return Object.values(workspace.employees).filter((employee) => employee.roleId === roleId);
}

export function changeParticipation(workspace, actorId, action) {
  if (actorId !== systemAdminId) return { error: "Управлять ролями может администратор системы." };
  const { roles, employees } = workspace;

  if (action.type === "saveRole") {
    const { id, permissions: draft } = action.role;
    const name = action.role.name.trim();
    if (!name) return { error: "Укажите название роли." };
    const normalized = name.toLocaleLowerCase("ru");
    if (
      /^(админ|администратор|админ системы|администратор системы)$/u.test(normalized) ||
      roles.some((role) => role.id !== id && role.name.toLocaleLowerCase("ru") === normalized)
    ) {
      return { error: "Это название роли уже используется." };
    }

    const productIds = new Set(workspace.projects.map(({ repositoryUrl }) => repositoryUrl));
    const scopes = {};
    for (const { id: permission } of permissions) {
      const scope = draft[permission];
      if (scope === "all") scopes[permission] = scope;
      else if (Array.isArray(scope)) {
        const selected = [...new Set(scope.filter((productId) => productIds.has(productId)))];
        if (selected.length) scopes[permission] = selected;
      }
    }
    const role = { id, name, permissions: scopes };
    return {
      workspace: {
        ...workspace,
        roles: roles.some((item) => item.id === id)
          ? roles.map((item) => (item.id === id ? role : item))
          : [...roles, role],
      },
    };
  }

  if (action.type === "assignRole") {
    const employee = employees[action.employeeId];
    if (
      !employee ||
      employee.id === systemAdminId ||
      (action.roleId !== null && !roles.some(({ id }) => id === action.roleId))
    ) {
      return { error: "Выберите сотрудника и существующую роль." };
    }
    return {
      workspace: {
        ...workspace,
        employees: { ...employees, [employee.id]: { ...employee, roleId: action.roleId } },
      },
    };
  }

  if (action.type === "deleteRole") {
    const remaining = roles.filter(({ id }) => id !== action.roleId);
    if (remaining.length === roles.length) return { error: "Роль уже удалена." };
    const affected = roleMembers(workspace, action.roleId);
    const unresolved = affected.filter(
      ({ id, active }) => active && !remaining.some((role) => role.id === action.replacements[id]),
    );
    if (unresolved.length) {
      return { error: `Назначьте новую роль: ${unresolved.map(({ name }) => name).join(", ")}.` };
    }
    const reassigned = { ...employees };
    for (const employee of affected) {
      reassigned[employee.id] = {
        ...employee,
        roleId: employee.active ? action.replacements[employee.id] : null,
      };
    }
    return { workspace: { ...workspace, roles: remaining, employees: reassigned } };
  }

  return { error: "Неизвестное действие." };
}

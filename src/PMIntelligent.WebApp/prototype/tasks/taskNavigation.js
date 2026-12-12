const defaultFilters = { status: "open", search: "", project: "", assignee: "" };

export function createNavigation(screen) {
  return {
    entries: [screen],
    index: 0,
    mode: "list",
    filters: defaultFilters,
    task: null,
  };
}

export function changeNavigation(state, action) {
  switch (action.type) {
    case "openScreen": {
      const current = state.entries[state.index];
      const { screen } = action;
      if (
        screen.view === current.view &&
        screen.projectName === current.projectName &&
        screen.section === current.section &&
        screen.issueNumber === current.issueNumber &&
        screen.target === current.target
      ) {
        return state;
      }
      return {
        ...state,
        entries: [...state.entries.slice(0, state.index + 1), screen],
        index: state.index + 1,
        filters: defaultFilters,
        task: null,
      };
    }
    case "moveHistory": {
      const index = state.index + action.offset;
      if (index < 0 || index >= state.entries.length || index === state.index) return state;
      return { ...state, index, filters: defaultFilters, task: null };
    }
    case "setMode":
      return state.mode === action.mode ? state : { ...state, mode: action.mode, task: null };
    case "setFilter":
      return { ...state, filters: { ...state.filters, [action.field]: action.value } };
    case "selectTask": {
      const { task } = action;
      const alreadySelected =
        state.task?.projectName === task.projectName &&
        state.task?.issueNumber === task.issueNumber;
      return { ...state, task: alreadySelected ? null : task };
    }
    case "closeTask":
      return state.task ? { ...state, task: null } : state;
    default:
      return state;
  }
}

# PM Intelligent

## Ветки

Все изменения дизайн-прототипа вноси только в общую ветку
`prototype/workspace-redesign`.

Для остальных задач начинай каждую новую реализацию в отдельной ветке от
`master`. Продолжай в текущей ветке, когда пользователь явно просит об этом.

## Agent skills

### Issue tracker

Задачи и спецификации проекта ведём в GitHub Issues. См.
`docs/agents/issue-tracker.md`.

### Triage labels

Для разбора задач используем пять стандартных меток. См.
`docs/agents/triage-labels.md`.

### Domain docs

У проекта один предметный контекст. Словарь хранится в `GLOSSARY.md`,
архитектурные решения — в `docs/adr/`. См. `docs/agents/domain.md`.

### Архитектура

При изменении серверных слоёв, EF Core или структуры WebApp см.
`docs/agents/architecture.md`.

### Проверки

При изменении HTTP-контракта редактируй TypeSpec, запускай `mise run generate`
и включай в коммит OpenAPI, клиент WebApp и серверные DTO. Перед отправкой
изменений выполни `mise run check`.

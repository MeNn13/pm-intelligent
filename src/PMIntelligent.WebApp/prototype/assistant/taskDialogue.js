import { useEffect, useRef, useState } from "react";
import { statuses } from "../data/workspace.js";
import { productGit } from "../data/productGit.js";

const emptyThread = { draft: "", issueNumbers: [], references: [], messages: [], pending: null };
const firstSession = { active: 1, ids: [1], next: 2 };
const progressStages = [
  [850, "Сверяю задачи проекта"],
  [1750, "Готовлю ответ"],
];

function findAllowedProduct(participation, repositoryUrl) {
  return participation.taskProducts.find(
    (product) => product.repositoryUrl === repositoryUrl && participation.canAskAbout(product),
  );
}

function resolveTasks(product, issueNumbers) {
  return issueNumbers.flatMap((number) => {
    const issue = product.issues.find((item) => item.number === number);
    return issue ? [{ projectName: product.name, issue }] : [];
  });
}

function resolveReferences(product, references) {
  const { reviews, releases } = productGit(product.repositoryUrl);
  return references.flatMap(({ id, kind, title, detail, description }) => {
    if (kind === "result") {
      return [{ id, kind, title, label: detail, description }];
    }
    const item =
      kind === "review"
        ? reviews.find(({ number }) => number === id)
        : releases.find(({ tag }) => tag === id);
    if (!item) return [];
    const label =
      kind === "release" ? item.tag : product.tracker === "GitLab" ? `MR !${id}` : `PR #${id}`;
    const status = kind === "release" ? "Выпущен" : item.state === "merged" ? "Влит" : "Открыт";
    return [
      { id, kind, title: item.title, label, status, date: item.date, projectName: product.name },
    ];
  });
}

function answerQuestion(product, question, tasks, references) {
  if (references.length) {
    const facts = references.map(({ kind, label, title, status, date, description }) =>
      kind === "result"
        ? [title, label, description].filter(Boolean).join(" · ")
        : `${label} «${title}» — ${status.toLowerCase()}, ${date}.`,
    );
    if (tasks.length) facts.push(answerQuestion(product, question, tasks, []));
    return facts.join("\n\n");
  }
  if (tasks.length) {
    return tasks
      .map(
        ({ projectName, issue }) =>
          `${projectName} #${issue.number} «${issue.title}» — ${statuses[issue.state].toLowerCase()}. ${issue.state === "closed" ? "Проверьте, где команда использует результат." : "Уточните критерии готовности и зависимости перед планированием."}`,
      )
      .join("\n\n");
  }

  if (/итог|спринт|недел/i.test(question)) {
    const closed = product.issues.filter(
      ({ previousSprint, state }) => previousSprint && state === "closed",
    );
    return closed.length
      ? `За прошлую неделю завершены задачи: ${closed.map(({ title }) => `«${title}»`).join(", ")}.`
      : "За прошлую неделю у этого проекта нет завершённых задач в демо-данных.";
  }

  const openIssue = product.issues.find(({ state }) => state === "open");
  return openIssue
    ? `Предлагаю обсудить #${openIssue.number} «${openIssue.title}» на планировании. Уточните, кого затрагивает задача и какой результат нужен команде.`
    : "У проекта пока нет открытых задач для обсуждения.";
}

export function useTaskDialogue(participation, readParticipation) {
  const [threads, setThreads] = useState(() => new Map());
  const [sessions, setSessions] = useState(() => new Map());
  const requests = useRef(new Map());

  function updateThread(key, update) {
    setThreads((current) => {
      const thread = current.get(key) ?? emptyThread;
      const next = update(thread);
      return next === thread ? current : new Map(current).set(key, next);
    });
  }

  function activeKey(repositoryUrl) {
    return JSON.stringify([repositoryUrl, (sessions.get(repositoryUrl) ?? firstSession).active]);
  }

  function updateSessions(repositoryUrl, update) {
    setSessions((current) =>
      new Map(current).set(repositoryUrl, update(current.get(repositoryUrl) ?? firstSession)),
    );
  }

  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const timers of active.values()) timers.forEach(clearTimeout);
      active.clear();
    };
  }, []);

  useEffect(() => {
    for (const [key, timers] of requests.current) {
      const [repositoryUrl] = JSON.parse(key);
      if (findAllowedProduct(participation, repositoryUrl)) continue;
      timers.forEach(clearTimeout);
      requests.current.delete(key);
      updateThread(key, (thread) => ({ ...thread, pending: null }));
    }
  }, [participation]);

  function attachReference(repositoryUrl, reference) {
    const { kind, id } = reference;
    const product = findAllowedProduct(readParticipation(), repositoryUrl);
    if (!product) return false;
    if (kind !== "issue") {
      if (!resolveReferences(product, [reference]).length) return false;
      updateThread(activeKey(repositoryUrl), (thread) =>
        thread.references.some((item) => item.kind === kind && item.id === id)
          ? thread
          : { ...thread, references: [...thread.references, reference] },
      );
      return true;
    }
    if (!product.issues.some(({ number }) => number === id)) return false;
    updateThread(activeKey(repositoryUrl), (thread) =>
      thread.issueNumbers.includes(id)
        ? thread
        : { ...thread, issueNumbers: [...thread.issueNumbers, id] },
    );
    return true;
  }

  function send(repositoryUrl, key, text) {
    const product = findAllowedProduct(readParticipation(), repositoryUrl);
    if (!product || requests.current.has(key)) return;

    const thread = threads.get(key) ?? emptyThread;
    const tasks = resolveTasks(product, thread.issueNumbers);
    const references = resolveReferences(product, thread.references);
    const question =
      text.trim() ||
      (references.length
        ? "Расскажи о прикреплённых материалах"
        : tasks.length
          ? "Предложи следующий шаг по этим задачам"
          : "");
    if (!question) return;

    const timers = progressStages.map(([delay, progress]) =>
      setTimeout(
        () =>
          updateThread(key, (current) =>
            current.pending ? { ...current, pending: { ...current.pending, progress } } : current,
          ),
        delay,
      ),
    );
    timers.push(
      setTimeout(() => {
        requests.current.delete(key);
        const source = findAllowedProduct(readParticipation(), repositoryUrl);
        const currentTasks = source ? resolveTasks(source, thread.issueNumbers) : [];
        const currentReferences = source ? resolveReferences(source, thread.references) : [];
        const message = source && {
          question,
          tasks: currentTasks,
          references: currentReferences,
          answer: answerQuestion(source, question, currentTasks, currentReferences),
        };
        updateThread(key, (current) => ({
          ...current,
          pending: null,
          messages: message ? [...current.messages, message] : current.messages,
        }));
      }, 2700),
    );
    requests.current.set(key, timers);
    updateThread(key, (current) => ({
      ...current,
      draft: "",
      issueNumbers: [],
      references: [],
      pending: { question, tasks, references, progress: "Читаю запрос" },
    }));
  }

  function conversation(repositoryUrl) {
    const product = findAllowedProduct(participation, repositoryUrl);
    const { active, ids } = sessions.get(repositoryUrl) ?? firstSession;
    const key = activeKey(repositoryUrl);
    const thread = (product && threads.get(key)) || emptyThread;
    return {
      active,
      sessionItems: ids.map((id) => ({ value: String(id), label: `Сессия ${id}` })),
      addSession: () =>
        updateSessions(repositoryUrl, ({ ids, next }) => ({
          ids: [...ids, next],
          active: next,
          next: next + 1,
        })),
      selectSession: (active) =>
        updateSessions(repositoryUrl, (current) => ({ ...current, active })),
      deleteSession: (id) => {
        const deletedKey = JSON.stringify([repositoryUrl, id]);
        requests.current.get(deletedKey)?.forEach(clearTimeout);
        requests.current.delete(deletedKey);
        setThreads((current) => {
          const remaining = new Map(current);
          remaining.delete(deletedKey);
          return remaining;
        });
        updateSessions(repositoryUrl, ({ ids, active, next }) => {
          const remaining = ids.filter((entry) => entry !== id);
          if (!remaining.length) return { ids: [next], active: next, next: next + 1 };
          return {
            ids: remaining,
            active:
              active === id ? remaining[Math.min(ids.indexOf(id), remaining.length - 1)] : active,
            next,
          };
        });
      },
      draft: thread.draft,
      attachments: product ? resolveTasks(product, thread.issueNumbers) : [],
      referenceAttachments: product ? resolveReferences(product, thread.references) : [],
      messages: thread.messages,
      pending: thread.pending,
      canDiscuss: !!product,
      setDraft: (draft) => updateThread(key, (current) => ({ ...current, draft })),
      removeTask: (number) =>
        updateThread(key, (current) => ({
          ...current,
          issueNumbers: current.issueNumbers.filter((item) => item !== number),
        })),
      removeReference: (kind, id) =>
        updateThread(key, (current) => ({
          ...current,
          references: current.references.filter((item) => item.kind !== kind || item.id !== id),
        })),
      send: (text) => send(repositoryUrl, key, text),
    };
  }

  return { attachReference, conversation };
}

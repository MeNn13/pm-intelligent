import { useEffect, useRef, useState } from "react";
import { statuses } from "./workspace.js";

const emptyThread = { draft: "", issueNumbers: [], messages: [], pending: null };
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

function answerQuestion(product, question, tasks) {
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
  const requests = useRef(new Map());

  function updateThread(repositoryUrl, update) {
    setThreads((current) => {
      const thread = current.get(repositoryUrl) ?? emptyThread;
      const next = update(thread);
      return next === thread ? current : new Map(current).set(repositoryUrl, next);
    });
  }

  useEffect(() => {
    const active = requests.current;
    return () => {
      for (const timers of active.values()) timers.forEach(clearTimeout);
      active.clear();
    };
  }, []);

  useEffect(() => {
    for (const [repositoryUrl, timers] of requests.current) {
      if (findAllowedProduct(participation, repositoryUrl)) continue;
      timers.forEach(clearTimeout);
      requests.current.delete(repositoryUrl);
      updateThread(repositoryUrl, (thread) => ({ ...thread, pending: null }));
    }
  }, [participation]);

  function attachTask(repositoryUrl, issueNumber) {
    const product = findAllowedProduct(readParticipation(), repositoryUrl);
    if (!product?.issues.some(({ number }) => number === issueNumber)) return false;
    updateThread(repositoryUrl, (thread) =>
      thread.issueNumbers.includes(issueNumber)
        ? thread
        : { ...thread, issueNumbers: [...thread.issueNumbers, issueNumber] },
    );
    return true;
  }

  function send(repositoryUrl, text) {
    const product = findAllowedProduct(readParticipation(), repositoryUrl);
    if (!product || requests.current.has(repositoryUrl)) return;

    const thread = threads.get(repositoryUrl) ?? emptyThread;
    const tasks = resolveTasks(product, thread.issueNumbers);
    const question = text.trim() || (tasks.length ? "Предложи следующий шаг по этим задачам" : "");
    if (!question) return;

    const timers = progressStages.map(([delay, progress]) =>
      setTimeout(
        () =>
          updateThread(repositoryUrl, (current) =>
            current.pending ? { ...current, pending: { ...current.pending, progress } } : current,
          ),
        delay,
      ),
    );
    timers.push(
      setTimeout(() => {
        requests.current.delete(repositoryUrl);
        const source = findAllowedProduct(readParticipation(), repositoryUrl);
        const currentTasks = source ? resolveTasks(source, thread.issueNumbers) : [];
        const message = source && {
          question,
          tasks: currentTasks,
          answer: answerQuestion(source, question, currentTasks),
        };
        updateThread(repositoryUrl, (current) => ({
          ...current,
          pending: null,
          messages: message ? [...current.messages, message] : current.messages,
        }));
      }, 2700),
    );
    requests.current.set(repositoryUrl, timers);
    updateThread(repositoryUrl, (current) => ({
      ...current,
      draft: "",
      issueNumbers: [],
      pending: { question, tasks, progress: "Читаю запрос" },
    }));
  }

  function conversation(repositoryUrl) {
    const product = findAllowedProduct(participation, repositoryUrl);
    const thread = (product && threads.get(repositoryUrl)) || emptyThread;
    return {
      draft: thread.draft,
      attachments: product ? resolveTasks(product, thread.issueNumbers) : [],
      messages: thread.messages,
      pending: thread.pending,
      canDiscuss: !!product,
      setDraft: (draft) => updateThread(repositoryUrl, (current) => ({ ...current, draft })),
      removeTask: (number) =>
        updateThread(repositoryUrl, (current) => ({
          ...current,
          issueNumbers: current.issueNumbers.filter((item) => item !== number),
        })),
      send: (text) => send(repositoryUrl, text),
    };
  }

  return { attachTask, conversation };
}

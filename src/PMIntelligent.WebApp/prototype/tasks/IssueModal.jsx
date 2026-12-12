import { useState } from "react";
import { Dialog, Modal } from "glisse";
import { Button } from "../action/index.js";
import { GitIcon } from "../layout/GitIcon.jsx";
import { Icon } from "../layout/Icon.jsx";
import { ScrollFade } from "../layout/ScrollFade.jsx";
import { IssueEditor } from "./IssueEditor.jsx";
import { IssueReadout } from "./IssueReadout.jsx";
import { BusinessBadge, IssueStatus } from "./IssueStatus.jsx";

export function IssueModal({
  issue,
  project,
  businessEligible,
  editing,
  onEdit,
  onSave,
  onCancel,
  onStateChange,
  onDelete,
  onOpenProject,
  onOpenTask,
  onDismiss,
  onClosed,
}) {
  const [confirmingDeletion, setConfirmingDeletion] = useState(false);
  return (
    <>
      <Modal
        open={!!issue}
        aria-label={issue?.title}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmingDeletion(false);
            onDismiss();
          }
        }}
        onClose={onClosed}
        className="workspace-modal"
      >
        <Modal.Header className="issue-modal-header">
          <ScrollFade className="issue-modal-fade" />
          <div className="issue-modal-title">
            <Modal.Title>
              {issue && (
                <button
                  className="issue-context-link"
                  type="button"
                  onClick={onOpenTask}
                  title="Перейти к задаче"
                >
                  {issue.title}
                </button>
              )}
            </Modal.Title>
            <div className="issue-modal-actions">
              {issue && onEdit && !editing && (
                <Button
                  size="sm"
                  icon={<Icon name="edit" />}
                  aria-label="Редактировать"
                  title="Редактировать"
                  onClick={onEdit}
                />
              )}
              <Modal.Close size="sm" aria-label="Закрыть" />
            </div>
          </div>
          {issue && (
            <div className="modal-issue-context">
              <p className="muted git-reference">
                <GitIcon state={issue.state} />
                <button className="issue-context-link" type="button" onClick={onOpenProject}>
                  {project.name}
                </button>
                <span>· {project.tracker} ·</span>
                <button className="issue-context-link" type="button" onClick={onOpenTask}>
                  #{issue.number}
                </button>
              </p>
              <div className="issue-badges">
                <BusinessBadge issue={issue} eligible={businessEligible} />
                <IssueStatus
                  state={issue.state}
                  onChange={onStateChange}
                  onDelete={onDelete ? () => setConfirmingDeletion(true) : undefined}
                />
              </div>
            </div>
          )}
        </Modal.Header>
        <Modal.Body>
          {issue && (
            <>
              {editing && onEdit ? (
                <IssueEditor
                  issue={issue}
                  businessEligible={businessEligible}
                  onSave={onSave}
                  onCancel={onCancel}
                />
              ) : (
                <IssueReadout key={issue.sourceKey} issue={issue} />
              )}
            </>
          )}
        </Modal.Body>
      </Modal>
      <Dialog
        open={!!issue && !!onDelete && confirmingDeletion}
        onOpenChange={setConfirmingDeletion}
        title="Удалить задачу?"
        description={issue ? `#${issue.number} · ${issue.title}` : undefined}
        actions={
          <>
            <Button onClick={() => setConfirmingDeletion(false)}>Отмена</Button>
            <Button
              destructive
              onClick={() => {
                setConfirmingDeletion(false);
                onDelete?.();
              }}
            >
              Удалить
            </Button>
          </>
        }
      >
        <p>Задача исчезнет из списка и роадмапа прототипа.</p>
      </Dialog>
    </>
  );
}

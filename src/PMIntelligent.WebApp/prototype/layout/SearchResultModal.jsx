import { Modal } from "glisse";
import { Button } from "../action/index.js";

export function SearchResultModal({ entry, onDismiss, onOpen, onClosed }) {
  return (
    <Modal
      open={!!entry}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
      onClose={onClosed}
      className="workspace-modal"
    >
      <Modal.Header>
        <Modal.Title>{entry?.title}</Modal.Title>
        <Modal.Close size="sm" aria-label="Закрыть" />
      </Modal.Header>
      {entry && (
        <Modal.Body>
          <div className="detail-content">
            <p className="muted">{entry.detail}</p>
            {entry.description && <p className="description">{entry.description}</p>}
            <div className="actions">
              <Button variant="filled" onClick={() => onOpen(entry)}>
                {entry.openLabel ?? "Перейти"}
              </Button>
            </div>
          </div>
        </Modal.Body>
      )}
    </Modal>
  );
}

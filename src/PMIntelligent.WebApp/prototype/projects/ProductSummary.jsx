import { useState } from "react";
import { Modal } from "glisse";
import { Button } from "../action/index.js";
import { Icon } from "../layout/Icon.jsx";
import { Panel } from "../layout/Panel.jsx";

export function ProductSummary({ product, onSave }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  return (
    <>
      <Panel className="content-card product-summary-card">
        <div>
          <h2>О продукте</h2>
          <p className="muted description">
            {product.summary || "Описание продукта ещё не добавлено."}
          </p>
        </div>
        {onSave && (
          <Button
            size="sm"
            icon={<Icon name="edit" />}
            onClick={() => {
              setDraft(product.summary ?? "");
              setEditing(true);
            }}
          >
            Редактировать описание
          </Button>
        )}
      </Panel>
      {onSave && (
        <Modal open={editing} onOpenChange={setEditing} className="workspace-modal">
          <Modal.Header>
            <Modal.Title>Описание продукта</Modal.Title>
            <Modal.Close size="sm" aria-label="Закрыть" />
          </Modal.Header>
          <Modal.Body>
            <form
              className="workspace-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (onSave(draft.trim())) setEditing(false);
              }}
            >
              <textarea
                aria-label="Описание продукта"
                className="product-summary-input"
                rows={5}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <div className="actions">
                <Button onClick={() => setEditing(false)}>Отмена</Button>
                <Button
                  type="submit"
                  variant="filled"
                  disabled={draft.trim() === (product.summary ?? "")}
                >
                  Сохранить
                </Button>
              </div>
            </form>
          </Modal.Body>
        </Modal>
      )}
    </>
  );
}

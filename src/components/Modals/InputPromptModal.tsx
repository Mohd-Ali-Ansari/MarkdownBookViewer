import React, { useEffect, useRef, useState } from "react";

export interface PromptRequest {
  title: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  submitLabel?: string;
  onConfirm: (value: string) => Promise<void> | void;
}

interface InputPromptModalProps {
  request: PromptRequest;
  onClose: () => void;
}

export const InputPromptModal: React.FC<InputPromptModalProps> = ({ request, onClose }) => {
  const [value, setValue] = useState(request.defaultValue ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setValue(request.defaultValue ?? "");
    setError("");
    requestAnimationFrame(() => {
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    });
  }, [request]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Please enter a value.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await request.onConfirm(trimmed);
      onClose();
    } catch (err: any) {
      setError(err?.message || "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div
        className="modal-panel"
        style={{ width: 440 }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busy) {
            e.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="modal-header">
          <span>{request.title}</span>
          <button className="tool-btn" disabled={busy} onClick={onClose}>
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {request.label && (
              <label className="form-field">
                <span>{request.label}</span>
                <input
                  ref={inputRef}
                  type="text"
                  className="form-input"
                  value={value}
                  placeholder={request.placeholder}
                  disabled={busy}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
            )}
            {!request.label && (
              <input
                ref={inputRef}
                type="text"
                className="form-input"
                value={value}
                placeholder={request.placeholder}
                disabled={busy}
                onChange={(e) => setValue(e.target.value)}
              />
            )}
            {error && (
              <div style={{ color: "var(--accent-red)", fontSize: 12 }}>
                {error}
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="tool-btn" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="tool-btn tool-btn-primary" disabled={busy}>
              {busy ? "Working..." : request.submitLabel || "Confirm"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

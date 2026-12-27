import React, { useEffect, useState } from "react";

interface ImageLightboxProps {
  src: string | null;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, onClose }) => {
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    setScale(1);
    setRotation(0);
    setFlipH(1);
    setPan({ x: 0, y: 0 });
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel modal-fullscreen" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span>🖼 Image Viewer ({Math.round(scale * 100)}%)</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button className="tool-btn" onClick={() => setScale((s) => Math.max(0.2, s * 0.85))}>－</button>
            <button className="tool-btn" onClick={() => setScale((s) => Math.min(8, s * 1.15))}>＋</button>
            <button className="tool-btn" onClick={() => setRotation((r) => (r + 90) % 360)}>↻ 90°</button>
            <button className="tool-btn" onClick={() => setFlipH((f) => f * -1)}>↔ Flip</button>
            <button
              className="tool-btn"
              onClick={() => {
                setScale(1);
                setRotation(0);
                setFlipH(1);
                setPan({ x: 0, y: 0 });
              }}
            >
              Reset
            </button>
            <button className="tool-btn" onClick={onClose}>✕</button>
          </div>
        </div>
        <div
          style={{
            flex: 1,
            background: "#0d0d0d",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: dragging ? "grabbing" : "grab",
          }}
          onWheel={(e) => {
            e.preventDefault();
            setScale((s) => Math.min(8, Math.max(0.2, s * (e.deltaY < 0 ? 1.12 : 0.88))));
          }}
          onMouseDown={(e) => {
            setDragging(true);
            setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
          }}
          onMouseMove={(e) => {
            if (!dragging) return;
            setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
          }}
          onMouseUp={() => setDragging(false)}
          onMouseLeave={() => setDragging(false)}
        >
          <img
            src={src}
            alt="Preview"
            draggable={false}
            style={{
              maxWidth: "88%",
              maxHeight: "88%",
              transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${scale * flipH}, ${scale})`,
              transition: dragging ? "none" : "transform 0.08s ease-out",
            }}
          />
        </div>
      </div>
    </div>
  );
};

import React, { useRef, useState } from 'react';

/**
 * Reusable drag-and-drop + click file input.
 * Props:
 *   label        — heading text
 *   hint         — subtext (accepted formats etc.)
 *   accept       — file input accept string
 *   onFile       — called with the File object when selected
 *   file         — currently selected File (controlled)
 *   disabled     — greys out the zone
 *   id           — unique id for the input (required for accessibility)
 */
export default function FileDropzone({ label, hint, accept = '.xlsx,.csv', onFile, file, disabled, id }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files[0];
    if (dropped) onFile?.(dropped);
  };

  const handleChange = (e) => {
    const selected = e.target.files[0];
    if (selected) onFile?.(selected);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onFile?.(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div
      className={`dropzone ${dragging ? 'drag-over' : ''} ${file ? 'has-file' : ''} ${disabled ? 'disabled' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      style={{ opacity: disabled ? 0.5 : 1, pointerEvents: disabled ? 'none' : 'auto' }}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        onChange={handleChange}
        disabled={disabled}
        aria-label={label}
      />
      <div className="dropzone-icon">{file ? '✅' : '📁'}</div>
      <div className="dropzone-label">{file ? 'File loaded' : label}</div>
      <div className="dropzone-hint">{file ? '' : hint}</div>
      {file && (
        <div className="dropzone-file">
          <span>📄 {file.name}</span>
          <button
            type="button"
            onClick={handleClear}
            style={{ background: 'none', border: 'none', color: 'var(--red)', cursor: 'pointer', fontSize: 14 }}
            title="Remove file"
          >✕</button>
        </div>
      )}
    </div>
  );
}

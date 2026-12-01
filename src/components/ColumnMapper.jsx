import React from 'react';

/**
 * ColumnMapper
 * Lets users confirm or override detected column mappings for uploaded tabular files.
 *
 * Props:
 *  - headers: string[] available column headers
 *  - mapping: { skuCol?: string|null, catalogCol?: string|null, costCol?: string|null }
 *  - onChange: (nextMapping) => void
 *  - fields?: array of { key, label, required?, hint? } to render (defaults to cost-file fields)
 */
const DEFAULT_FIELDS = [
  { key: 'skuCol', label: 'SKU column', required: false, hint: 'Primary product identifier (if available)' },
  { key: 'catalogCol', label: 'Catalog ID column', required: false, hint: 'Fallback identifier when SKU is missing/garbled' },
  { key: 'costCol', label: 'Cost column', required: true, hint: 'Purchase/unit cost used for COGS' },
];

export default function ColumnMapper({ headers = [], mapping = {}, onChange, fields = DEFAULT_FIELDS }) {
  const handleChange = (key, value) => {
    const next = { ...mapping, [key]: value || null };
    onChange?.(next);
  };

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-title">Column Mapping</div>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
        Confirm the detected columns or map them manually if your file uses different headers.
      </p>
      <div style={{ display: 'grid', gap: 12 }}>
        {fields.map((field) => (
          <div className="form-group" key={field.key} style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor={`column-map-${field.key}`}>
              {field.label}{field.required ? ' *' : ''}
            </label>
            <select
              id={`column-map-${field.key}`}
              className="form-input"
              value={mapping[field.key] || ''}
              onChange={(e) => handleChange(field.key, e.target.value)}
            >
              <option value="">{field.required ? 'Select a column…' : 'None (not mapped)'}</option>
              {headers.map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
            {field.hint && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{field.hint}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

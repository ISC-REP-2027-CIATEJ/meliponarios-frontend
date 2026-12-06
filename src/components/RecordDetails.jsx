export function RecordFacts({ items }) {
  return <dl className="km-record-facts">{items.map(([label, value, featured]) => <div key={label} className={featured ? 'km-record-featured' : undefined}>
    <dt>{label}</dt><dd>{value ?? 'Sin información'}</dd>
  </div>)}</dl>;
}

export function RecordNote({ title, children }) {
  if (!children) return null;
  return <div className="km-record-note"><strong>{title}</strong><p>{children}</p></div>;
}

export function RecordState({ label, tone = '' }) {
  return <span className="km-record-state" data-tone={tone || undefined}>{label}</span>;
}

export default function WorkspaceHeader({ title, description, children, className = '' }) {
  return <header className={'km-work-banner km-page-heading ' + className}>
    <div>
      <h1 className="km-page-title">{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {children && <div className="km-work-actions">{children}</div>}
  </header>;
}

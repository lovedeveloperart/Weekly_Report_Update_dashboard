export function EditorialCard({
  title,
  actions,
  children,
  className = '',
  id,
}: {
  title?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`card ${className}`}>
      {title || actions ? (
        <header className="card-head">
          <h2 className="section-title">{title}</h2>
          {actions}
        </header>
      ) : null}
      <div className="card-body">{children}</div>
    </section>
  );
}

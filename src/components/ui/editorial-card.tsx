export function EditorialCard({
  title,
  description,
  actions,
  children,
  className = '',
  flush = false,
  id,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  flush?: boolean;
  id?: string;
}) {
  return (
    <section id={id} className={`card overflow-hidden ${className}`}>
      {title || actions || description ? (
        <header className="card-head">
          <div className="min-w-0">
            {title ? <h2 className="section-title">{title}</h2> : null}
            {description ? <p className="caption mt-0.5">{description}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </header>
      ) : null}
      <div className={flush ? '' : 'card-body'}>{children}</div>
    </section>
  );
}

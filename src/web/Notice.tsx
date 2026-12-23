type NoticeProps = { title: string; text: string; action: string; onAction: () => void };

export function Notice({ title, text, action, onAction }: NoticeProps) {
  return (
    <aside className="notice" aria-label={title}>
      <img src="/icon.svg" alt="" width="40" height="40" />
      <div>
        <strong>{title}</strong>
        <p className="muted">{text}</p>
      </div>
      <button className="primary" onClick={onAction}>
        {action}
      </button>
    </aside>
  );
}

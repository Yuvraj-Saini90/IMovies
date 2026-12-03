export default function EmptyState({ title, description, action }) {
  return (
    <div className="im-card p-4 p-md-5 text-center my-3">
      <h2 className="h5 mb-2">{title}</h2>
      {description && <p className="im-muted mb-3">{description}</p>}
      {action}
    </div>
  )
}

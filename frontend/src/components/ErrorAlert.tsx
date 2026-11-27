export function ErrorAlert({ title = 'Impossible de continuer', errors }: { title?: string; errors?: string[] }) {
  if (!errors || errors.length === 0) return null;
  return (
    <div className="error" role="alert">
      <strong>{title}</strong>
      {errors.length === 1 ? <p>{errors[0]}</p> : (
        <ul>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

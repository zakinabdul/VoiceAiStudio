export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading records"
      className="workspace-skeleton"
    >
      <span />
      <span />
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} />
      ))}
    </div>
  );
}

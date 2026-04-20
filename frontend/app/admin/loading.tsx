export default function AdminLoading() {
  return (
    <div className="p-8 flex flex-col gap-6">
      <div className="h-8 w-48 bg-bg-card animate-pulse" />
      <div className="flex gap-6">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-16 w-32 bg-bg-card border border-bg-border animate-pulse" />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-14 bg-bg-card border border-bg-border animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export default function DeveloperLoading() {
  return (
    <div className="p-8 flex flex-col gap-6">
      <div className="h-8 w-48 bg-bg-card animate-pulse" />
      <div className="flex flex-col gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 bg-bg-card border border-bg-border animate-pulse" />
        ))}
      </div>
    </div>
  );
}

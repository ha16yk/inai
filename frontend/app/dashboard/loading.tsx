export default function DashboardLoading() {
  return (
    <div className="p-8 flex flex-col gap-6">
      <div className="h-8 w-48 bg-bg-card animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 bg-bg-card border border-bg-border animate-pulse" />
        ))}
      </div>
    </div>
  );
}

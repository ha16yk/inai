import { SolutionsBrowser } from "@/components/solutions/SolutionsBrowser";
import { CatalogueError, listSolutions } from "@/lib/data/solutions.server";
import { toSolution } from "@/lib/data/solution-meta";

// Server component: reads the catalogue, hands it to the client browser.
// It used to import a hardcoded six-item array at module scope, which is why
// the admin console's solutions editor had no visible effect anywhere.
export const revalidate = 300;

export default async function SolutionsPage() {
  try {
    const solutions = (await listSolutions()).map((row) => toSolution(row));
    return <SolutionsBrowser solutions={solutions} />;
  } catch (err) {
    if (!(err instanceof CatalogueError)) throw err;
    return (
      <p className="max-w-7xl mx-auto px-6 py-24 font-mono text-sm text-text-muted">
        The catalogue could not be loaded. Refresh the page in a moment.
      </p>
    );
  }
}

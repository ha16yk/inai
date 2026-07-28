import { SolutionsBrowser } from "@/components/solutions/SolutionsBrowser";
import { listSolutions } from "@/lib/data/solutions.server";
import { toSolution } from "@/lib/data/solution-meta";

// Server component: reads the catalogue, hands it to the client browser.
// It used to import a hardcoded six-item array at module scope, which is why
// the admin console's solutions editor had no visible effect anywhere.
export const revalidate = 300;

export default async function SolutionsPage() {
  const solutions = (await listSolutions()).map((row) => toSolution(row));
  return <SolutionsBrowser solutions={solutions} />;
}

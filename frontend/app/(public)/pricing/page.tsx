import { redirect } from "next/navigation";

// Pricing has moved — redirect to the Book Demo page which includes pricing info
export default function PricingPage() {
  redirect("/book-demo");
}

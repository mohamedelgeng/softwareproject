import { ButtonLink } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/card";

export default function NotFound() {
  return <StatusMessage eyebrow="Error 404" title="Page not found" description="The page you are looking for does not exist or is no longer available." actions={<ButtonLink href="/">Go to the home page</ButtonLink>} />;
}

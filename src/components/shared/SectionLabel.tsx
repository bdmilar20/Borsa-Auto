import { cn } from "@/lib/utils";

const SectionLabel = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <h2 className={cn("section-label", className)}>{children}</h2>
);

export default SectionLabel;

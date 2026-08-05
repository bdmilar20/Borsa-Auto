import { cn } from "@/lib/utils";

interface SectionLabelProps {
  children: React.ReactNode;
  className?: string;
  /** For `aria-labelledby` on the section this label heads. */
  id?: string;
}

const SectionLabel = ({ children, className, id }: SectionLabelProps) => (
  <h2 id={id} className={cn("section-label", className)}>
    {children}
  </h2>
);

export default SectionLabel;

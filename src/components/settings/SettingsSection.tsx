import type { ReactNode } from "react";

/** One settings section: title and description on the left, controls on the right. */
const SettingsSection = ({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section
    aria-labelledby={id}
    className="grid gap-6 border-t border-border py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16"
  >
    <div>
      <h2 id={id} className="text-base font-semibold text-foreground">
        {title}
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
    <div className="min-w-0 max-w-2xl">{children}</div>
  </section>
);

export default SettingsSection;

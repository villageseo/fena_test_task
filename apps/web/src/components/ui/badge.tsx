import type { ReactNode } from "react";
import type { Category } from "../../api";
import { statusTone } from "../../format";

export function Badge({
  status,
  category,
  children,
}: {
  status?: string;
  category?: Exclude<Category, null> | "none";
  children: ReactNode;
}) {
  return (
    <span className="badge" data-tone={status ? statusTone(status) : undefined} data-category={category}>
      {children}
    </span>
  );
}

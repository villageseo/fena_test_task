import { Field } from "@base-ui/react/field";
import type { ComponentProps } from "react";

export function Label({ className, ...props }: ComponentProps<typeof Field.Label>) {
  return <Field.Label className={["label", className].filter(Boolean).join(" ")} {...props} />;
}

export function FieldRoot({ className, ...props }: ComponentProps<typeof Field.Root>) {
  return <Field.Root className={["field", className].filter(Boolean).join(" ")} {...props} />;
}

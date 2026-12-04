import { Button as BaseButton } from "@base-ui/react/button";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof BaseButton> & {
  variant?: "primary" | "quiet" | "danger";
};

export function Button({ variant = "primary", className, ...props }: Props) {
  return <BaseButton className={["button", `button-${variant}`, className].filter(Boolean).join(" ")} {...props} />;
}

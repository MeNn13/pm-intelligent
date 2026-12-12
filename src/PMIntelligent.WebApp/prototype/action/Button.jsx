import { Button as GlisseButton } from "glisse";

export function Button({ variant = "glass", ...props }) {
  return <GlisseButton variant={variant} {...props} />;
}

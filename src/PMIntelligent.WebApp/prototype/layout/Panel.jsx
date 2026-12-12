import { Glass } from "glisse";

export function Panel({ className, ...props }) {
  const classes = className ? `app-panel ${className}` : "app-panel";
  return <Glass {...props} className={classes} variant="clear" />;
}

/**
 * Partnership distributor labels. When masked, the real name is not returned at all, so it cannot
 * end up in text, `title` tooltips, aria labels or print HTML (RF-4).
 */
export function formatCycleEntityLabel(
  entity: { display_name: string; alias_code: string },
  maskAliases: boolean,
): { primary: string; secondary: string | null } {
  if (maskAliases) return { primary: entity.alias_code, secondary: null };
  return { primary: entity.display_name, secondary: entity.alias_code };
}

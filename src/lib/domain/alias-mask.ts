export function formatCycleEntityLabel(
  entity: { display_name: string; alias_code: string },
  maskAliases: boolean,
): { primary: string; secondary: string | null } {
  return maskAliases
    ? { primary: entity.alias_code, secondary: null }
    : { primary: entity.display_name, secondary: entity.alias_code };
}

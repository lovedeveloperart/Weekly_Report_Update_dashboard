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

/**
 * Deep copy of a snapshot payload with every distributor real name replaced by its alias, for
 * server-side use before HTML/RSC serialization (print with maskAliases=true never ships the name).
 */
export function maskPayloadNames<P extends { workstreams: { cycles: { entities: { display_name: string; alias_code: string }[] }[] }[] }>(payload: P): P {
  return {
    ...payload,
    workstreams: payload.workstreams.map((w) => ({
      ...w,
      cycles: w.cycles.map((c) => ({ ...c, entities: c.entities.map((e) => ({ ...e, display_name: e.alias_code })) })),
    })),
  };
}

import { buildOrgChartMaps, orgUnitLookupKey } from './personnelOrgUnit';

type OrgUnitRow = { id?: string; name?: string };
type PersonnelEmbed = { full_name?: string; unit?: string; org_unit_id?: string };

export function resolvePersonnelEmbed(raw: unknown): PersonnelEmbed | null {
  if (!raw) return null;
  if (Array.isArray(raw)) return (raw[0] as PersonnelEmbed) ?? null;
  if (typeof raw === 'object') return raw as PersonnelEmbed;
  return null;
}

export function enrichPerformanceEvaluation(
  row: Record<string, unknown>,
  orgById?: Map<string, OrgUnitRow>
): Record<string, unknown> {
  const personnel = resolvePersonnelEmbed(row.personnel);
  const unitFromOrg =
    personnel?.org_unit_id && orgById ? orgById.get(personnel.org_unit_id)?.name : undefined;
  return {
    ...row,
    personnel_name: row.personnel_name || personnel?.full_name || '—',
    unit: row.unit || unitFromOrg || personnel?.unit || '—',
    period: row.period || '—',
  };
}

export const PERFORMANCE_LIST_SELECT = '*, personnel(full_name, unit, org_unit_id)';

/** org_unit_id پرسنل — از FK یا تطبیق نام واحد متنی با org_chart */
export function resolvePersonOrgUnitId(
  person: { org_unit_id?: string | null; unit?: string | null } | null | undefined,
  orgUnits: OrgUnitRow[]
): string | undefined {
  if (!person) return undefined;
  if (person.org_unit_id) return person.org_unit_id;
  const { orgByName } = buildOrgChartMaps(orgUnits as { id: string; name?: string }[]);
  return orgByName.get(orgUnitLookupKey(person.unit))?.id;
}

/** شاخص‌های مرتبط با واحد سازمانی پرسنل (+ شاخص‌های عمومی بدون واحد) */
export function filterEvaluationCriteriaForPerson(
  allCriteria: Array<{ id?: string; org_unit_id?: string | null; title?: string; name?: string; max_score?: number }>,
  person: { org_unit_id?: string | null; unit?: string | null } | null | undefined,
  orgUnits: OrgUnitRow[]
): typeof allCriteria {
  const orgUnitId = resolvePersonOrgUnitId(person, orgUnits);
  const personUnitKey = orgUnitLookupKey(person?.unit);
  const { orgById } = buildOrgChartMaps(orgUnits as { id: string; name?: string }[]);

  return allCriteria.filter((c) => {
    if (!c.org_unit_id) return true;
    if (orgUnitId && c.org_unit_id === orgUnitId) return true;
    if (personUnitKey) {
      const critName = orgById.get(c.org_unit_id)?.name;
      if (critName && orgUnitLookupKey(critName) === personUnitKey) return true;
    }
    return false;
  });
}

export function personUnitDisplayName(
  person: { org_unit_id?: string | null; unit?: string | null } | null | undefined,
  orgUnits: OrgUnitRow[]
): string {
  if (!person) return '—';
  const { orgById } = buildOrgChartMaps(orgUnits as { id: string; name?: string }[]);
  const id = resolvePersonOrgUnitId(person, orgUnits);
  return (id ? orgById.get(id)?.name : undefined) || person.unit || '—';
}

/** کلید یکسان برای تطبیق نام واحد سازمانی (متن آزاد ↔ org_chart.name) */
export function orgUnitLookupKey(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-]+/g, '');
}

export type OrgChartRow = { id: string; name?: string; code?: string };

export function buildOrgChartMaps(orgUnits: OrgChartRow[]) {
  const orgById = new Map<string, OrgChartRow>();
  const orgByName = new Map<string, OrgChartRow>();
  for (const o of orgUnits) {
    if (!o?.id) continue;
    orgById.set(o.id, o);
    const key = orgUnitLookupKey(o.name);
    if (key && !orgByName.has(key)) orgByName.set(key, o);
  }
  return { orgById, orgByName };
}

/** نمایش لیست: نام واحد از join یا org_unit_id یا متن legacy */
export function enrichPersonnelOrgDisplay<T extends Record<string, unknown>>(
  item: T,
  orgById: Map<string, OrgChartRow>
): T & { org_unit_name: string } {
  const embedded =
    item.org_chart && typeof item.org_chart === 'object'
      ? (item.org_chart as OrgChartRow)
      : null;
  const orgUnitId = item.org_unit_id as string | undefined;
  const legacyUnit = item.unit as string | undefined;
  const org_unit_name =
    embedded?.name ||
    (orgUnitId ? orgById.get(orgUnitId)?.name : undefined) ||
    legacyUnit ||
    '---';
  return { ...item, org_unit_name };
}

/** هنگام ویرایش: اگر فقط unit متنی دارد، org_unit_id را از چارت پیدا کن */
export function resolvePersonnelOrgUnitId<T extends Record<string, unknown>>(
  item: T,
  orgByName: Map<string, OrgChartRow>
): T {
  if (item.org_unit_id) return item;
  const key = orgUnitLookupKey(item.unit);
  if (!key) return item;
  const found = orgByName.get(key);
  return found ? { ...item, org_unit_id: found.id } : item;
}

export function unitTextFromOrgUnitId(
  orgUnitId: string | null | undefined,
  orgById: Map<string, OrgChartRow>
): string | undefined {
  if (!orgUnitId) return undefined;
  return orgById.get(orgUnitId)?.name;
}

/** پرسنل با unit متنی و بدون org_unit_id را یک‌بار به چارت سازمانی وصل می‌کند */
export async function backfillPersonnelOrgUnitIds(
  apiClient: { from: (table: string) => any },
  orgUnits: OrgChartRow[]
): Promise<number> {
  const { orgByName } = buildOrgChartMaps(orgUnits);
  const { data: rows, error } = await apiClient
    .from('personnel')
    .select('id, unit')
    .is('org_unit_id', null)
    .not('unit', 'is', null)
    .limit(2000);
  if (error || !rows?.length) return 0;

  let updated = 0;
  for (const row of rows as { id: string; unit?: string }[]) {
    const found = orgByName.get(orgUnitLookupKey(row.unit));
    if (!found) continue;
    const { error: upErr } = await apiClient
      .from('personnel')
      .update({ org_unit_id: found.id })
      .eq('id', row.id);
    if (!upErr) updated += 1;
  }
  return updated;
}

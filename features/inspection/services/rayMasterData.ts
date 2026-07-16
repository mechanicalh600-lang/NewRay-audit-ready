/**
 * داده‌های پایه بازرسی — از جداول مشترک NewRay (نه defined_* ماژول مستقل)
 */
import { api } from '../../../apiClient';
import type { AssetMaster } from '@inspection/types';

type EquipmentRow = { id: string; code: string; name: string; description?: string | null };
type ActivityCardRow = { id: string; code: string; name: string };
type MaintenancePlanRow = {
  id: string;
  code: string | null;
  name: string;
  equipment_id: string;
  activity_card_id?: string | null;
};
type ChecklistItemRow = { id: string; sort_order: number | null; description: string };

let assetsCache: AssetMaster[] | null = null;
let assetsCacheAt = 0;
const ASSETS_CACHE_MS = 60_000;

let activityCardsById = new Map<string, ActivityCardRow>();
let activityCardsByCode = new Map<string, ActivityCardRow>();
let activityCardsLoadedAt = 0;

async function loadActivityCards(): Promise<void> {
  if (activityCardsLoadedAt && Date.now() - activityCardsLoadedAt < ASSETS_CACHE_MS) return;
  const { data } = await api.from('activity_cards').select('id, code, name');
  activityCardsById = new Map();
  activityCardsByCode = new Map();
  for (const row of (data || []) as ActivityCardRow[]) {
    activityCardsById.set(row.id, row);
    activityCardsByCode.set(row.code, row);
  }
  activityCardsLoadedAt = Date.now();
}

export async function getMasterAssets(): Promise<AssetMaster[]> {
  if (assetsCache && Date.now() - assetsCacheAt < ASSETS_CACHE_MS) {
    return assetsCache;
  }

  const [{ data: equipment }, { data: localNames }] = await Promise.all([
    api.from('equipment').select('id, code, name, description'),
    api.from('equipment_local_names').select('local_name, class_id, group_id'),
  ]);

  const localByKey = new Map<string, string>();
  for (const ln of (localNames || []) as { local_name?: string; class_id?: string; group_id?: string }[]) {
    const key = `${ln.class_id || ''}:${ln.group_id || ''}`;
    if (ln.local_name) localByKey.set(key, ln.local_name);
  }

  assetsCache = ((equipment || []) as EquipmentRow[]).map((e) => ({
    code: e.code,
    name: e.name,
    description: e.description || '',
    traditionalName: e.description || '',
  }));
  assetsCacheAt = Date.now();
  return assetsCache;
}

export function clearMasterDataCache(): void {
  assetsCache = null;
  assetsCacheAt = 0;
  activityCardsLoadedAt = 0;
}

export interface AssetScheduleRow {
  job_card_code: string;
  job_card_name: string;
  asset_number: string;
  plan_code: string;
}

/** پلن‌های نت تجهیز → کارت فعالیت (maintenance_plans + activity_cards) */
export async function getAssetSchedules(equipmentCode: string): Promise<AssetScheduleRow[]> {
  const { data: eq } = await api
    .from('equipment')
    .select('id, code')
    .eq('code', equipmentCode)
    .maybeSingle();

  if (!eq) return [];

  await loadActivityCards();

  const { data: plans } = await api
    .from('maintenance_plans')
    .select('id, code, name, equipment_id, activity_card_id')
    .eq('equipment_id', (eq as EquipmentRow).id);

  const rows: AssetScheduleRow[] = [];
  for (const plan of (plans || []) as MaintenancePlanRow[]) {
    let card: ActivityCardRow | undefined;
    if (plan.activity_card_id) {
      card = activityCardsById.get(plan.activity_card_id);
    }
    if (card) {
      rows.push({
        plan_code: plan.code || plan.id,
        asset_number: equipmentCode,
        job_card_code: card.code,
        job_card_name: card.name,
      });
    } else if (plan.code) {
      // سازگاری با پلن‌های بدون activity_card_id: تطبیق با کد کارت فعالیت
      card = activityCardsByCode.get(plan.code);
      if (card) {
        rows.push({
          plan_code: plan.code,
          asset_number: equipmentCode,
          job_card_code: card.code,
          job_card_name: card.name,
        });
      } else {
        rows.push({
          plan_code: plan.code,
          asset_number: equipmentCode,
          job_card_code: plan.code,
          job_card_name: plan.name,
        });
      }
    }
  }
  return rows;
}

export interface ChecklistTaskRow {
  id: string;
  task: string;
  description?: string;
  sequence?: number;
}

/** آیتم‌های چک‌لیست کارت فعالیت (checklist_items + activity_cards) */
export async function getChecklistForJobCard(jobCardCode: string): Promise<ChecklistTaskRow[]> {
  await loadActivityCards();
  const card = activityCardsByCode.get(jobCardCode);
  if (!card) return [];

  const { data: items, error } = await api
    .from('checklist_items')
    .select('id, sort_order, description')
    .eq('activity_card_id', card.id)
    .order('sort_order', { ascending: true });

  if (error || !items?.length) return [];

  return (items as ChecklistItemRow[]).map((item, index) => ({
    id: item.id,
    task: item.description,
    description: '',
    sequence: item.sort_order ?? index + 1,
  }));
}

export async function getEquipmentDescriptionMap(codes: string[]): Promise<Map<string, string>> {
  if (!codes.length) return new Map();
  const { data } = await api.from('equipment').select('code, description').in('code', codes.slice(0, 200));
  const map = new Map<string, string>();
  for (const row of (data || []) as EquipmentRow[]) {
    if (row.description) map.set(row.code, row.description);
  }
  return map;
}

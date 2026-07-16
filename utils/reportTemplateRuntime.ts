import { api } from '../apiClient';
import {
  BandType,
  ExecutedDatasets,
  ExecuteDatasetOptions,
  ReportElement,
  ReportTemplate,
  executeTemplateDatasets,
} from '../services/reportTemplates';
import { TEMPLATE_TABLE_COLUMNS, TemplateDataSource } from '../config/reportTemplateDataSources';

export const getNestedValue = (obj: unknown, path: string): unknown =>
  String(path || '')
    .split('.')
    .filter(Boolean)
    .reduce((acc: unknown, key: string) => {
      if (acc === null || acc === undefined || typeof acc !== 'object') return undefined;
      return (acc as Record<string, unknown>)[key];
    }, obj);

export const toDisplayValue = (value: unknown): string => {
  if (value === null || value === undefined || value === '') return '---';
  if (typeof value === 'number') return value.toLocaleString('fa-IR');
  if (typeof value === 'boolean') return value ? 'بله' : 'خیر';
  if (Array.isArray(value)) return value.map(v => String(v ?? '')).filter(Boolean).join('، ') || '---';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
};

export const resolveTemplateText = (text: string, context: Record<string, unknown>) =>
  String(text || '').replace(/\{\{([^}]+)\}\}/g, (_, raw) => {
    const key = String(raw || '').trim();
    if (!key) return '';
    return toDisplayValue(getNestedValue(context, key) ?? context[key]);
  });

const isTemplateDataSource = (v: string): v is TemplateDataSource => v in TEMPLATE_TABLE_COLUMNS;

export const collectTemplateDataSources = (template: ReportTemplate): Set<string> => {
  const sources = new Set<string>();
  for (const el of template.elements || []) {
    if (el.props?.dataSource) sources.add(String(el.props.dataSource));
  }
  for (const ds of template.datasets || []) {
    sources.add(ds.source);
    ds.joins?.forEach(j => sources.add(j.source));
  }
  return sources;
};

export const fetchTemplateSourceData = async (
  template: ReportTemplate,
  record: Record<string, unknown>
): Promise<Record<string, unknown[]>> => {
  const sources = collectTemplateDataSources(template);
  const out: Record<string, unknown[]> = {};

  for (const source of sources) {
    if (!isTemplateDataSource(source)) continue;
    try {
      let query = api.from(source).select('*').limit(500);
      const filterEl = (template.elements || []).find(
        el => el.props?.dataSource === source && el.props?.filterByField && el.props?.filterValueFromRecordField
      );
      if (filterEl?.props?.filterByField && filterEl.props.filterValueFromRecordField) {
        const fv = getNestedValue(record, String(filterEl.props.filterValueFromRecordField));
        if (fv != null && fv !== '') {
          query = query.eq(String(filterEl.props.filterByField), fv);
        }
      }
      const { data, error } = await query;
      if (error) throw error;
      out[source] = (data || []) as unknown[];
    } catch (e) {
      console.warn('fetchTemplateSourceData', source, e);
      out[source] = [];
    }
  }
  return out;
};

export const buildTemplateRuntimeContext = async (
  template: ReportTemplate,
  record: Record<string, unknown>,
  runtimeParameters: Record<string, unknown> = {}
) => {
  const sourceData = await fetchTemplateSourceData(template, record);
  const executed = executeTemplateDatasets(template, { record, runtimeParameters, sourceData } as ExecuteDatasetOptions);
  return { sourceData, executed };
};

export const resolveElementRows = (
  el: ReportElement,
  record: Record<string, unknown>,
  executed: ExecutedDatasets,
  sourceData: Record<string, unknown[]>
): Record<string, unknown>[] => {
  const props = el.props || {};
  if (props.datasetId && executed[String(props.datasetId)]?.length) {
    return executed[String(props.datasetId)] as Record<string, unknown>[];
  }

  const ds = props.dataSource ? String(props.dataSource) : '';
  if (ds && sourceData[ds]?.length) {
    let rows = [...sourceData[ds]] as Record<string, unknown>[];
    if (props.filterByField && props.filterValueFromRecordField) {
      const fv = getNestedValue(record, String(props.filterValueFromRecordField));
      rows = rows.filter(r => String(getNestedValue(r, String(props.filterByField)) ?? '') === String(fv ?? ''));
    }
    if (props.sortBy) {
      const key = String(props.sortBy);
      const dir = props.sortDirection === 'desc' ? -1 : 1;
      rows.sort((a, b) => String(getNestedValue(a, key) ?? '').localeCompare(String(getNestedValue(b, key) ?? ''), 'fa') * dir);
    }
    if (props.rowLimit) rows = rows.slice(0, Number(props.rowLimit));
    return rows.length ? rows : [record];
  }

  const nestedKeys = [props.nestedField, props.valueField, props.labelField].filter(Boolean) as string[];
  for (const key of nestedKeys) {
    const nested = getNestedValue(record, key);
    if (Array.isArray(nested) && nested.length) {
      return nested.map((item, i) => (typeof item === 'object' && item ? (item as Record<string, unknown>) : { value: item, _index: i }));
    }
  }

  return [record];
};

export interface ChartDatum {
  name: string;
  value: number;
}

export const buildChartData = (rows: Record<string, unknown>[], props: Record<string, unknown>): ChartDatum[] => {
  const labelField = String(props.labelField || props.chartGroupBy || 'name');
  const valueField = String(props.valueField || 'value');
  const groupBy = props.chartGroupBy ? String(props.chartGroupBy) : '';

  if (groupBy) {
    const map = new Map<string, number>();
    for (const row of rows) {
      const k = String(getNestedValue(row, groupBy) ?? '—');
      const v = Number(getNestedValue(row, valueField)) || 0;
      map.set(k, (map.get(k) || 0) + v);
    }
    let data = Array.from(map.entries()).map(([name, value]) => ({ name, value }));
    if (props.sortChartBy === 'value') data.sort((a, b) => b.value - a.value);
    if (props.topN) data = data.slice(0, Number(props.topN));
    return data;
  }

  let data = rows
    .map(r => ({
      name: String(getNestedValue(r, labelField) ?? ''),
      value: Number(getNestedValue(r, valueField)) || 0,
    }))
    .filter(d => d.name);
  if (props.sortChartBy === 'value') data.sort((a, b) => b.value - a.value);
  if (props.topN) data = data.slice(0, Number(props.topN));
  return data.length ? data : [{ name: '—', value: 0 }];
};

export const groupElementsByBand = (elements: ReportElement[]): Record<BandType, ReportElement[]> => {
  const bands: Record<BandType, ReportElement[]> = {
    reportHeader: [],
    pageHeader: [],
    groupHeader: [],
    detail: [],
    groupFooter: [],
    reportFooter: [],
    pageFooter: [],
  };
  for (const el of elements) {
    const band = (el.band || 'detail') as BandType;
    if (bands[band]) bands[band].push(el);
    else bands.detail.push(el);
  }
  return bands;
};

export const bandContainerHeight = (elements: ReportElement[]): number => {
  if (!elements.length) return 0;
  return Math.max(...elements.map(el => (el.layout?.y || 0) + (el.layout?.height || 0))) + 8;
};

export const BAND_LABELS: Record<BandType, string> = {
  reportHeader: 'سربرگ گزارش',
  pageHeader: 'سربرگ صفحه',
  groupHeader: 'سربرگ گروه',
  detail: 'جزئیات',
  groupFooter: 'پاورقی گروه',
  reportFooter: 'پاورقی گزارش',
  pageFooter: 'پاورقی صفحه',
};

export const STATIC_BANDS: BandType[] = ['reportHeader', 'pageHeader', 'groupHeader', 'groupFooter', 'reportFooter', 'pageFooter'];

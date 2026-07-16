import React, { useEffect, useMemo, useState } from 'react';

import { useLocation, useNavigate } from 'react-router-dom';

import { ArrowRight, Printer } from 'lucide-react';

import {

  getActiveReportTemplateByModule,

  hydrateReportTemplatesFromDb,

  ReportElement,

  ReportPageSettings,

  ReportTemplate,

  BandType,

} from '../../services/reportTemplates';

import { api } from '../../apiClient';

import { MODULE_TABLE_MAP } from '../../config/reportTemplateDataSources';

import {

  buildChartData,

  buildTemplateRuntimeContext,

  bandContainerHeight,

  BAND_LABELS,

  getNestedValue,

  groupElementsByBand,

  resolveElementRows,

  resolveTemplateText,

  STATIC_BANDS,

  toDisplayValue,

} from '../../utils/reportTemplateRuntime';

import { TemplateChart } from '../../components/reportTemplate/TemplateChart';

import { TemplateTable } from '../../components/reportTemplate/TemplateTable';



const PAGE_SIZES_MM: Record<string, { w: number; h: number }> = {

  A4: { w: 210, h: 297 },

  A3: { w: 297, h: 420 },

  Letter: { w: 215.9, h: 279.4 },

};



const getPageDimensions = (page?: ReportPageSettings): { width: string; height: string; padding: string } => {

  const base = PAGE_SIZES_MM[page?.size || 'A4'] || PAGE_SIZES_MM.A4;

  const landscape = page?.orientation === 'landscape';

  const w = landscape ? base.h : base.w;

  const h = landscape ? base.w : base.h;

  const mT = page?.marginTop ?? 12;

  const mR = page?.marginRight ?? 12;

  const mB = page?.marginBottom ?? 12;

  const mL = page?.marginLeft ?? 12;

  return {

    width: `${w}mm`,

    height: `${h}mm`,

    padding: `${mT}mm ${mR}mm ${mB}mm ${mL}mm`,

  };

};



const textStyleToProps = (style?: Record<string, unknown>): React.CSSProperties => ({

  fontFamily: (style?.fontFamily as string) || 'Vazirmatn',

  fontSize: style?.fontSize as number | undefined,

  fontWeight: style?.bold ? 'bold' : 'normal',

  fontStyle: style?.italic ? 'italic' : 'normal',

  textDecoration: style?.underline ? 'underline' : 'none',

  color: style?.color as string | undefined,

  textAlign: style?.align as React.CSSProperties['textAlign'],

});



interface TemplateElementProps {

  el: ReportElement;

  record: Record<string, unknown>;

  rowContext: Record<string, unknown>;

  orgLogo: string | null;

  runtime: Awaited<ReturnType<typeof buildTemplateRuntimeContext>>;

}



const TemplateElement: React.FC<TemplateElementProps> = ({ el, record, rowContext, orgLogo, runtime }) => {

  const style: React.CSSProperties = {

    position: 'absolute',

    left: el.layout.x,

    top: el.layout.y,

    width: el.layout.width,

    height: el.layout.height,

    overflow: 'hidden',

    backgroundColor: (el.props.backgroundColor as string) || 'transparent',

    border: Number(el.props.borderWidth) > 0 ? `${el.props.borderWidth}px solid ${el.props.borderColor || '#d1d5db'}` : undefined,

    borderRadius: 8,

  };



  const context = { ...record, ...rowContext, row: rowContext, rows: runtime.executed };



  if (el.type === 'HEADER') {

    const details = el.props.detailsProps?.items || [];

    return (

      <div style={style} className="p-3 flex items-center justify-between">

        <div className="w-16 h-16 flex items-center justify-center text-xs bg-gray-100 rounded">

          {orgLogo ? <img src={orgLogo} alt="logo" className="w-full h-full object-contain" /> : 'LOGO'}

        </div>

        <div className="text-center flex-1 px-4">

          <h1 style={textStyleToProps(el.props.titleProps)}>{resolveTemplateText(el.props.titleProps?.text || '', context)}</h1>

          <h2 style={textStyleToProps(el.props.subtitleProps)}>{resolveTemplateText(el.props.subtitleProps?.text || '', context)}</h2>

        </div>

        <div className="w-44 text-xs space-y-1">

          {details.map((item: { id: string; label: string; value: string }) => (

            <div key={item.id} className="flex items-center justify-between border-b border-dashed border-gray-300 pb-1">

              <span style={textStyleToProps(el.props.detailsProps?.labelStyle)}>{item.label}</span>

              <span style={textStyleToProps(el.props.detailsProps?.valueStyle)}>

                {resolveTemplateText(`{{${item.value}}}`, context)}

              </span>

            </div>

          ))}

        </div>

      </div>

    );

  }



  if (el.type === 'TEXT') {

    return (

      <div style={style} className="p-2">

        <div style={textStyleToProps(el.props.textProps)}>{resolveTemplateText(el.props.textProps?.text || '', context)}</div>

      </div>

    );

  }



  if (el.type === 'STAT_CARD') {

    const val = el.props.valueField ? getNestedValue(rowContext, String(el.props.valueField)) : el.props.valueProps?.text;

    return (

      <div style={style} className="p-3 text-center">

        <div style={textStyleToProps(el.props.labelProps)}>{el.props.labelProps?.text}</div>

        <div style={textStyleToProps(el.props.valueProps)}>{toDisplayValue(val)}</div>

        {el.props.unitProps?.text ? <div style={textStyleToProps(el.props.unitProps)}>{el.props.unitProps.text}</div> : null}

      </div>

    );

  }



  if (el.type === 'TABLE') {

    const rows = resolveElementRows(el, record, runtime.executed, runtime.sourceData);

    return (

      <div style={{ ...style, height: 'auto', minHeight: el.layout.height, overflow: 'visible' }} className="p-2">

        <TemplateTable el={el} rows={rows} record={record} />

      </div>

    );

  }



  if (el.type === 'IMAGE') {

    const src = el.props.src || el.props.url || el.props.imageUrl || (el.props.useOrgLogo ? orgLogo : null);

    return (

      <div style={style} className="flex items-center justify-center">

        {src ? (

          <img src={String(src)} alt={String(el.props.alt || '')} style={{ width: '100%', height: '100%', objectFit: (el.props.objectFit as React.CSSProperties['objectFit']) || 'contain' }} />

        ) : (

          <span className="text-gray-300 text-xs">تصویر</span>

        )}

      </div>

    );

  }



  if (el.type.startsWith('CHART')) {

    const rows = resolveElementRows(el, record, runtime.executed, runtime.sourceData);

    const chartData = buildChartData(rows, el.props);

    return (

      <div style={style}>

        <TemplateChart el={el} data={chartData} />

      </div>

    );

  }



  return (

    <div style={style} className="flex items-center justify-center text-gray-400 text-xs border border-dashed rounded">

      {el.type}

    </div>

  );

};



const BandSection: React.FC<{

  band: BandType;

  elements: ReportElement[];

  record: Record<string, unknown>;

  orgLogo: string | null;

  runtime: Awaited<ReturnType<typeof buildTemplateRuntimeContext>>;

  detailRows?: Record<string, unknown>[];

}> = ({ band, elements, record, orgLogo, runtime, detailRows }) => {

  if (!elements.length) return null;

  const height = bandContainerHeight(elements);



  if (band === 'detail' && detailRows && detailRows.length > 1) {

    return (

      <div className="relative print:break-inside-auto" style={{ minHeight: height }}>

        <div className="text-[10px] text-gray-400 mb-1 print:hidden">{BAND_LABELS[band]}</div>

        {detailRows.map((rowCtx, rowIdx) => (

          <div key={rowIdx} className="relative" style={{ minHeight: height, marginTop: rowIdx > 0 ? 12 : 0 }}>

            {elements.map(el => (

              <TemplateElement

                key={`${el.id}-${rowIdx}`}

                el={el}

                record={record}

                rowContext={rowCtx}

                orgLogo={orgLogo}

                runtime={runtime}

              />

            ))}

          </div>

        ))}

      </div>

    );

  }



  return (

    <div className="relative" style={{ minHeight: height }}>

      <div className="text-[10px] text-gray-400 mb-1 print:hidden">{BAND_LABELS[band]}</div>

      {elements.map(el => (

        <TemplateElement

          key={el.id}

          el={el}

          record={record}

          rowContext={record}

          orgLogo={orgLogo}

          runtime={runtime}

        />

      ))}

    </div>

  );

};



export const ReportTemplatePreview: React.FC = () => {

  const location = useLocation();

  const navigate = useNavigate();

  const state = (location.state || {}) as { moduleId?: string; record?: Record<string, unknown>; runtimeParams?: Record<string, unknown> };

  const moduleId = state.moduleId || '';

  const inputRecord = state.record || null;

  const runtimeParams = state.runtimeParams || {};



  const [record, setRecord] = useState<Record<string, unknown>>(inputRecord || {});

  const [orgLogo, setOrgLogo] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);

  const [template, setTemplate] = useState<ReportTemplate | null>(null);

  const [runtime, setRuntime] = useState<Awaited<ReturnType<typeof buildTemplateRuntimeContext>> | null>(null);



  useEffect(() => {

    let alive = true;

    (async () => {

      if (!moduleId) return;

      await hydrateReportTemplatesFromDb();

      if (alive) setTemplate(getActiveReportTemplateByModule(moduleId));

    })();

    return () => { alive = false; };

  }, [moduleId]);



  useEffect(() => {

    const loadRecord = async () => {

      if (!moduleId || !inputRecord) return;

      setLoading(true);

      try {

        const table = MODULE_TABLE_MAP[moduleId];

        let fetched: Record<string, unknown> | null = null;

        if (table && inputRecord?.id) {

          const { data } = await api.from(table).select('*').eq('id', inputRecord.id).maybeSingle();

          fetched = (data as Record<string, unknown>) || null;

        }

        const merged: Record<string, unknown> = {

          ...(inputRecord || {}),

          ...(fetched || {}),

          ...((inputRecord?.full_data as Record<string, unknown>) || {}),

          ...((fetched?.full_data as Record<string, unknown>) || {}),

          ...((inputRecord?.payload as Record<string, unknown>) || {}),

        };

        setRecord(merged);

      } finally {

        setLoading(false);

      }

    };

    loadRecord();

  }, [moduleId, inputRecord]);



  useEffect(() => {

    if (!template || !record || loading) return;

    let alive = true;

    buildTemplateRuntimeContext(template, record, runtimeParams).then(ctx => {

      if (alive) setRuntime(ctx);

    });

    return () => { alive = false; };

  }, [template, record, loading, runtimeParams]);



  useEffect(() => {

    const loadLogo = async () => {

      const { data } = await api.from('app_settings').select('org_logo').order('created_at', { ascending: true }).limit(1);

      setOrgLogo((data && data[0]?.org_logo) || null);

    };

    loadLogo();

  }, []);



  const bands = useMemo(() => (template ? groupElementsByBand(template.elements) : null), [template]);



  const detailRows = useMemo(() => {

    if (!template || !runtime || !bands) return [record];

    const tableEls = bands.detail.filter(el => el.type === 'TABLE');

    if (!tableEls.length) return [record];

    let maxRows = [record];

    for (const el of tableEls) {

      const rows = resolveElementRows(el, record, runtime.executed, runtime.sourceData);

      if (rows.length > maxRows.length) maxRows = rows;

    }

    return maxRows;

  }, [template, runtime, bands, record]);



  if (!inputRecord || !moduleId) {

    return (

      <div className="w-full max-w-full py-16 text-center">

        <p className="text-gray-500 mb-4">داده‌ای برای پیش‌نمایش قالب ارسال نشده است.</p>

        <button onClick={() => navigate('/')} className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200">بازگشت</button>

      </div>

    );

  }



  if (!template) {

    return (

      <div className="w-full max-w-full py-16 text-center">

        <p className="text-gray-500 mb-2">برای این ماژول هنوز قالبی ذخیره نشده است.</p>

        <button onClick={() => navigate('/')} className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200">بازگشت</button>

      </div>

    );

  }



  const pageDims = getPageDimensions(template.pageSettings);



  return (

    <div className="w-full max-w-full pb-10 space-y-4">

      <div className="bg-white dark:bg-gray-800 rounded-xl border p-3 flex items-center justify-between print:hidden">

        <button onClick={() => navigate('/')} className="px-4 py-2 rounded-lg bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 flex items-center gap-2">

          <ArrowRight className="w-4 h-4" />

          بازگشت

        </button>

        <button onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-primary text-white hover:bg-red-900 flex items-center gap-2">

          <Printer className="w-4 h-4" />

          چاپ

        </button>

      </div>



      <div className="overflow-auto p-4 bg-gray-100 dark:bg-gray-900 rounded-xl">

        {loading && <div className="mb-2 text-xs text-gray-500">در حال بازیابی داده...</div>}

        {!runtime && !loading && <div className="mb-2 text-xs text-gray-500">در حال آماده‌سازی datasets...</div>}

        <div

          className="mx-auto bg-white shadow relative print:shadow-none space-y-2"

          style={{ width: pageDims.width, minHeight: pageDims.height, padding: pageDims.padding }}

        >

          {runtime && bands && (

            <>

              {STATIC_BANDS.filter(b => b !== 'detail').map(band => (

                <BandSection

                  key={band}

                  band={band}

                  elements={bands[band]}

                  record={record}

                  orgLogo={orgLogo}

                  runtime={runtime}

                />

              ))}

              <BandSection

                band="detail"

                elements={bands.detail}

                record={record}

                orgLogo={orgLogo}

                runtime={runtime}

                detailRows={detailRows}

              />

            </>

          )}

        </div>

      </div>

    </div>

  );

};



export default ReportTemplatePreview;


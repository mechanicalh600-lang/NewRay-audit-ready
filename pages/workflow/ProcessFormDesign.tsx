import React, { useCallback, useEffect, useMemo, useState } from 'react';

import {

  FormInput,

  Save,

  Eye,

  Upload,

  ToggleLeft,

  ToggleRight,

} from 'lucide-react';

import { User } from '../../types';

import { DataPage } from '../../components/DataPage';

import { FormDesignWorkspace } from '../../components/formDesign/FormDesignWorkspace';

import { deriveSectionsFromFields } from '../../components/formDesign/deriveSections';

import {

  ProcessFormDefinition,

  blankProcessField,

  getAllProcessFormDefinitions,

  getProcessFormBySlug,

  importProcessFormPreset,

  publishProcessForm,

  saveProcessFormDraft,

  setProcessFormDynamicEnabled,

} from '../../services/processFormDefinitions';

import { ReportFieldSchema, ReportFormGroup, ReportTabSchema } from '../../services/reportDefinitions';

import { PROCESS_FORM_DESIGN_GUIDE } from '../../config/entityFormPresets';

import { fetchMasterData } from '../../workflowStore';

import { showSaveSuccess, showWarning, showError } from '../../utils/feedback';



interface Props {

  user?: User | null;

}



export const ProcessFormDesign: React.FC<Props> = ({ user }) => {

  const [defs, setDefs] = useState<ProcessFormDefinition[]>([]);

  const [loading, setLoading] = useState(false);

  const [viewMode, setViewMode] = useState<'LIST' | 'EDIT'>('LIST');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [activeSlug, setActiveSlug] = useState('');

  const [fields, setFields] = useState<ReportFieldSchema[]>([]);

  const [tabs, setTabs] = useState<ReportTabSchema[]>([{ id: 'tab-main', label: 'اطلاعات اصلی', color: '#2563eb', icon: 'clipboard' }]);

  const [groups, setGroups] = useState<ReportFormGroup[]>([]);

  const [previewValue, setPreviewValue] = useState<Record<string, unknown>>({});

  const [personnel, setPersonnel] = useState<unknown[]>([]);

  const [useDynamic, setUseDynamic] = useState(false);



  const load = useCallback(async () => {

    setLoading(true);

    try {

      setDefs(await getAllProcessFormDefinitions());

    } finally {

      setLoading(false);

    }

  }, []);



  useEffect(() => {

    load();

    fetchMasterData('personnel').then(setPersonnel);

    const onChange = () => load();

    window.addEventListener('process-modules-changed', onChange);

    return () => window.removeEventListener('process-modules-changed', onChange);

  }, [load]);



  const openEditor = async (slug: string) => {

    const row = await getProcessFormBySlug(slug);

    if (!row) return;

    setActiveSlug(slug);

    const loadedTabs = row.form_schema?.tabs?.length

      ? row.form_schema.tabs

      : [{ id: 'tab-main', label: 'اطلاعات اصلی', color: '#2563eb', icon: 'clipboard' as const }];

    setTabs(loadedTabs as ReportTabSchema[]);

    setGroups((row.form_schema?.groups as ReportFormGroup[]) || []);

    setFields(

      row.form_schema?.fields?.length

        ? (row.form_schema.fields as ReportFieldSchema[])

        : [{ ...blankProcessField(), label: 'فیلد ۱', tabId: loadedTabs[0].id }]

    );

    setUseDynamic(!!row.use_dynamic_form);

    setPreviewValue({});

    setViewMode('EDIT');

  };



  const saveDraft = async () => {

    const effective = fields.filter(f => f.type === 'container' || ((f.key || '').trim() && (f.label || '').trim()));

    if (!effective.some(f => f.type !== 'container')) {

      showWarning('حداقل یک فیلد با کلید و برچسب لازم است.');

      return;

    }

    const keys = effective.filter(f => f.type !== 'container').map(f => f.key.trim());

    if (new Set(keys).size !== keys.length) {

      showWarning('کلید فیلدها باید یکتا باشد.');

      return;

    }

    try {

      await saveProcessFormDraft({

        slug: activeSlug,

        form_schema: { tabs, fields: effective, groups, sections: deriveSectionsFromFields(effective) },

        use_dynamic_form: useDynamic,

        updated_by: user?.username,

      });

      showSaveSuccess('پیش‌نویس ذخیره شد.');

      await load();

    } catch (e) {

      showError(e instanceof Error ? e.message : String(e));

    }

  };



  const handlePublish = async () => {

    try {

      await saveDraft();

      await publishProcessForm(activeSlug, user?.id);

      showSaveSuccess('فرم منتشر شد.');

      await load();

    } catch (e) {

      showError(e instanceof Error ? e.message : String(e));

    }

  };



  const handleImportPreset = async () => {

    try {

      await importProcessFormPreset(activeSlug, user?.username);

      await openEditor(activeSlug);

      showSaveSuccess('قالب آماده بارگذاری شد.');

      await load();

    } catch (e) {

      showError(e instanceof Error ? e.message : String(e));

    }

  };



  const toggleDynamic = async (row: ProcessFormDefinition) => {

    await setProcessFormDynamicEnabled(row.slug, !row.use_dynamic_form);

    await load();

  };



  const activeModule = useMemo(() => defs.find(d => d.slug === activeSlug), [defs, activeSlug]);



  const listColumns = [

    { header: 'فرم / فرآیند', sortKey: 'title', accessor: (row: ProcessFormDefinition) => row.title },

    { header: 'مسیر', sortKey: 'form_route', accessor: (row: ProcessFormDefinition) => row.form_route },

    { header: 'جدول', sortKey: 'entity_table', accessor: (row: ProcessFormDefinition) => row.entity_table },

    {

      header: 'وضعیت فرم',

      sortKey: 'published_form_version',

      accessor: (row: ProcessFormDefinition) => (

        <span className={`text-xs px-2 py-0.5 rounded ${row.use_dynamic_form && row.published_form_version ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>

          {row.use_dynamic_form && row.published_form_version

            ? `داینامیک (v${row.published_form_version})`

            : row.form_schema?.fields?.length

              ? 'پیش‌نویس'

              : 'فرم ثابت'}

        </span>

      ),

    },

    {

      header: 'فعال',

      sortKey: 'use_dynamic_form',

      accessor: (row: ProcessFormDefinition) => (

        <button type="button" onClick={() => toggleDynamic(row)} className="text-primary">

          {row.use_dynamic_form ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6 text-gray-400" />}

        </button>

      ),

    },

  ];



  if (viewMode === 'EDIT') {

    return (

      <div className="p-4 max-w-[1600px] mx-auto pb-8">

        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">

          <div>

            <h1 className="text-xl font-bold">طراحی فرم: {activeModule?.title}</h1>

            <p className="text-sm text-gray-500">جدول: {activeModule?.entity_table} — کلید فیلد = نام ستون DB</p>

          </div>

          <div className="flex flex-wrap gap-2">

            <button type="button" onClick={() => setViewMode('LIST')} className="px-3 py-2 border rounded-lg text-sm">بازگشت</button>

            <button type="button" onClick={handleImportPreset} className="px-3 py-2 border rounded-lg text-sm flex items-center gap-1">

              <Upload className="w-4 h-4" /> قالب آماده

            </button>

            <button type="button" onClick={saveDraft} className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-1">

              <Save className="w-4 h-4" /> ذخیره پیش‌نویس

            </button>

            <button type="button" onClick={handlePublish} className="px-3 py-2 bg-green-600 text-white rounded-lg text-sm flex items-center gap-1">

              <Eye className="w-4 h-4" /> انتشار

            </button>

          </div>

        </div>



        <FormDesignWorkspace

          fields={fields}

          tabs={tabs}

          groups={groups}

          onFieldsChange={setFields}

          onTabsChange={setTabs}

          onGroupsChange={setGroups}

          previewValue={previewValue}

          onPreviewChange={setPreviewValue}

          personnel={personnel}

          keyLabel="کلید (ستون DB)"

        />

      </div>

    );

  }



  return (

    <DataPage

      title="طراحی فرم‌های عملیاتی"

      icon={FormInput}

      data={defs}

      isLoading={loading}

      columns={listColumns}

      selectedIds={selectedIds}

      onSelect={setSelectedIds}

      onEdit={(row) => void openEditor(row.slug)}

      onViewDetails={(row) => void openEditor(row.slug)}

      onReload={load}

      exportName="process-forms"

      filterContent={

        <div className="rounded-xl border border-blue-100 dark:border-blue-900/40 bg-blue-50/80 dark:bg-blue-950/20 p-4 text-sm leading-relaxed space-y-1">

          <p className="font-bold text-blue-800 dark:text-blue-300 mb-2">راهنمای طراحی فرم</p>

          {PROCESS_FORM_DESIGN_GUIDE.map(line => (

            <p key={line} className="text-gray-700 dark:text-gray-300">{line}</p>

          ))}

        </div>

      }

    />

  );

};



export default ProcessFormDesign;


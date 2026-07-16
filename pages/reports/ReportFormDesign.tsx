import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, Link } from 'react-router-dom';
import {
  LayoutTemplate,
  Plus,
  Save,
  UploadCloud,
  Trash2,
  Wand2,
  Eye,
  SlidersHorizontal,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Undo2,
  Redo2,
  ClipboardList,
  Users,
  Factory,
  Clock3,
  Settings2,
  Activity,
  Package,
  Database,
  Monitor,
  FlaskConical,
  Warehouse,
  Scale,
  ShieldCheck,
  HardHat,
  Wrench,
  AlertTriangle,
  Layers,
  BarChart3,
  FileText,
  Hash,
  Calendar,
  ListChecks,
  CheckSquare,
  Timer,
  Grid3X3,
  // ── new icons ──
  Truck,
  Flame,
  Thermometer,
  Droplets,
  Zap,
  Gauge,
  MapPin,
  Globe,
  Phone,
  Mail,
  Bell,
  Bookmark,
  Star,
  Heart,
  Flag,
  Tag,
  Key,
  Lock,
  Unlock,
  Search,
  Filter,
  RefreshCw,
  Download,
  Upload,
  Printer,
  Camera,
  Image as ImageIcon,
  Sun,
  Moon,
  Cloud,
  CloudRain,
  Wind,
  Umbrella,
  Building2,
  Home,
  DoorOpen,
  CircleDollarSign,
  Banknote,
  CreditCard,
  PieChart,
  TrendingUp,
  Target,
  Award,
  Trophy,
  GraduationCap,
  BookOpen,
  Clipboard,
  FileCheck,
  FolderOpen,
  Inbox,
  Send,
  MessageSquare,
  UserPlus,
  UserCheck,
  UserX,
  ShieldAlert,
  Siren,
  Construction,
  Hammer,
  Cog,
  Cpu,
  Wifi,
  Radio,
  BatteryCharging,
  PlugZap,
  Pipette,
  TestTube2,
  Microscope,
  Stethoscope,
  HeartPulse,
  Bike,
  Car,
  Ship,
  Plane,
  Rocket,
  TreePine,
  Leaf,
  Recycle,
  Snowflake,
  CalendarDays,
  Copy,
  Check,
  Magnet,
  // ── تجهیزات صنعتی ──
  Fan,
  Drill,
  Fuel,
  Nut,
  Bolt,
  Cylinder,
  AirVent,
  RotateCw,
  Settings,
  Forklift,
  Cable,
  Boxes,
  Workflow,
  Radius,
  Pickaxe,
  Newspaper,
  Minimize,
  Mailbox,
  Layers2,
  GalleryVerticalEnd,
  AlignVerticalDistributeStart,
  // ── فلش، تیک، زنگ، مکعب ──
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowDownLeft,
  ChevronRight,
  ChevronLeft,
  CheckCircle,
  CheckCheck,
  BellDot,
  BellRing,
  Box,
} from 'lucide-react';
import { DataPage } from '../../components/DataPage';
import { ConfirmModal } from '../../components/ConfirmModal';
import DynamicFormRenderer from '../../components/DynamicFormRenderer';
import { ShiftReportFormContent, SHIFT_TABS_PRESET } from '../../features/reports';
import {
  findDesignOptionBySlug,
  loadAllReportDesignLinkStatuses,
  loadReportDesignOptions,
  ReportDesignLinkStatus,
  ReportDesignOption,
} from '../../services/reportDesignRegistry';
import { normalizeReportModulePath } from '../../services/reportModules';
import {
  ReportDefinition,
  ReportFieldSchema,
  ReportFormGroup,
  ReportTabSchema,
  getAllReportDefinitions,
  publishReportDefinition,
  setDefinitionActiveState,
  upsertReportDefinitionDraft,
  generateSqlForDefinition,
} from '../../services/reportDefinitions';
import { fetchMasterData } from '../../workflowStore';
import { getShamsiDate, getPersianDayName } from '../../utils';
import { User } from '../../types';
import { HelpHint } from '../../components/formDesign/FieldPropertiesEditor';
import { SectionHeader } from '../../components/formDesign/SectionHeader';
import { ReportFormFieldsPanel } from '../../components/formDesign/ReportFormFieldsPanel';

/** ۹ تب گزارش شیفت (همان ساختار منوی گزارش شیفت) - برای استفاده در DynamicReportRuntime */
export { SHIFT_TABS_PRESET } from '../../features/reports/presets/shift/tabsPreset';

// ثابت‌ها و توابع خالص به ماژول جدا منتقل شده‌اند (کاهش حجم فایل)
import {
  blankField,
  getNextFieldLabel,
  blankTab,
  COLOR_SWATCHES,
  toSqlColumnName,
  toSqlTableName,
  mapFieldTypeToSql,
  PRODUCTION_TIMES,
  SHIFT_LIKE_PRESET,
  DOWNTIME_ABC_PRESET,
} from './reportFormDesign.constants';
import { showSaveSuccess, showError, showWarning } from '../../utils/feedback';

const OmegaIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 20h4.5a.5.5 0 0 0 .5-.5v-.282a.52.52 0 0 0-.247-.437 8 8 0 1 1 8.494-.001.52.52 0 0 0-.247.438v.282a.5.5 0 0 0 .5.5H21"/>
  </svg>
);

const TAB_ICON_OPTIONS: Array<{ id: ReportTabSchema['icon']; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  /* ── فلش ── */
  { id: 'arrowup', label: 'فلش بالا', Icon: ArrowUp },
  { id: 'arrowdown', label: 'فلش پایین', Icon: ArrowDown },
  { id: 'arrowleft', label: 'فلش چپ', Icon: ArrowLeft },
  { id: 'arrowright', label: 'فلش راست', Icon: ArrowRight },
  { id: 'arrowupright', label: 'فلش بالا راست', Icon: ArrowUpRight },
  { id: 'arrowdownleft', label: 'فلش پایین چپ', Icon: ArrowDownLeft },
  { id: 'chevronright', label: 'فلش کشیده راست', Icon: ChevronRight },
  { id: 'chevronleft', label: 'فلش کشیده چپ', Icon: ChevronLeft },
  /* ── تیک ── */
  { id: 'check', label: 'تیک', Icon: Check },
  { id: 'checkcircle', label: 'تیک دایره', Icon: CheckCircle },
  { id: 'checksquare', label: 'تیک مربع', Icon: CheckSquare },
  { id: 'checkcheck', label: 'دوتیک', Icon: CheckCheck },
  /* ── زنگ ── */
  { id: 'bell', label: 'زنگ', Icon: Bell },
  { id: 'belldot', label: 'زنگ با نقطه', Icon: BellDot },
  { id: 'bellring', label: 'زنگ در حال نواختن', Icon: BellRing },
  /* ── مکعب / جعبه ── */
  { id: 'box', label: 'مکعب / جعبه', Icon: Box },
  /* ── General / Office ── */
  { id: 'clipboard', label: 'کلیپ‌بورد', Icon: ClipboardList },
  { id: 'clipboardcheck', label: 'چک‌لیست', Icon: Clipboard },
  { id: 'file', label: 'فایل', Icon: FileText },
  { id: 'filecheck', label: 'فایل تأیید', Icon: FileCheck },
  { id: 'folder', label: 'پوشه', Icon: FolderOpen },
  { id: 'book', label: 'کتاب', Icon: BookOpen },
  { id: 'inbox', label: 'صندوق', Icon: Inbox },
  { id: 'layers', label: 'لایه‌ها', Icon: Layers },
  { id: 'tag', label: 'برچسب', Icon: Tag },
  { id: 'bookmark', label: 'نشانک', Icon: Bookmark },
  /* ── People ── */
  { id: 'users', label: 'کاربران', Icon: Users },
  { id: 'userplus', label: 'کاربر جدید', Icon: UserPlus },
  { id: 'usercheck', label: 'کاربر تأیید', Icon: UserCheck },
  { id: 'userx', label: 'کاربر حذف', Icon: UserX },
  { id: 'graduation', label: 'آموزش', Icon: GraduationCap },
  /* ── Industrial / Factory ── */
  { id: 'factory', label: 'کارخانه', Icon: Factory },
  { id: 'warehouse', label: 'انبار', Icon: Warehouse },
  { id: 'construction', label: 'ساختمان', Icon: Construction },
  { id: 'hardhat', label: 'HSE', Icon: HardHat },
  { id: 'hammer', label: 'چکش', Icon: Hammer },
  { id: 'wrench', label: 'تعمیرات', Icon: Wrench },
  { id: 'magnet', label: 'مگنت', Icon: Magnet },
  { id: 'cog', label: 'چرخ‌دنده', Icon: Cog },
  { id: 'gears', label: 'گیربکس / چرخدنده‌ها', Icon: Settings },
  { id: 'fan', label: 'فن', Icon: Fan },
  { id: 'drill', label: 'دریل / پیچ‌گوشتی', Icon: Drill },
  { id: 'fuel', label: 'پمپ سوخت', Icon: Fuel },
  { id: 'nut', label: 'مهره', Icon: Nut },
  { id: 'bolt', label: 'پیچ', Icon: Bolt },
  { id: 'cylinder', label: 'سیلندر', Icon: Cylinder },
  { id: 'airvent', label: 'هواکش', Icon: AirVent },
  { id: 'rotatecw', label: 'موتور / الکتروموتور', Icon: RotateCw },
  { id: 'forklift', label: 'جرثقیل / لیفتراک', Icon: Forklift },
  { id: 'cable', label: 'کابل / سیم', Icon: Cable },
  { id: 'boxes', label: 'جعبه / انبار', Icon: Boxes },
  { id: 'workflow', label: 'گردش کار', Icon: Workflow },
  { id: 'radius', label: 'شعاع / دایره', Icon: Radius },
  { id: 'pickaxe', label: 'کلنگ', Icon: Pickaxe },
  { id: 'newspaper', label: 'روزنامه / خبر', Icon: Newspaper },
  { id: 'minimize', label: 'کوچک‌سازی', Icon: Minimize },
  { id: 'mailbox', label: 'صندوق پستی', Icon: Mailbox },
  { id: 'layers2', label: 'لایه‌های چندگانه', Icon: Layers2 },
  { id: 'galleryverticalend', label: 'گالری عمودی', Icon: GalleryVerticalEnd },
  { id: 'alignverticaldistributestart', label: 'تراز عمودی بالا', Icon: AlignVerticalDistributeStart },
  { id: 'omega', label: 'امگا', Icon: OmegaIcon },
  { id: 'building', label: 'ساختمان', Icon: Building2 },
  { id: 'home', label: 'خانه', Icon: Home },
  { id: 'door', label: 'درب', Icon: DoorOpen },
  /* ── Energy / Environment ── */
  { id: 'flame', label: 'شعله', Icon: Flame },
  { id: 'thermometer', label: 'دما', Icon: Thermometer },
  { id: 'droplets', label: 'آب / پمپ آب', Icon: Droplets },
  { id: 'zap', label: 'برق', Icon: Zap },
  { id: 'gauge', label: 'فشارسنج', Icon: Gauge },
  { id: 'plug', label: 'پریز', Icon: PlugZap },
  { id: 'battery', label: 'باتری', Icon: BatteryCharging },
  { id: 'sun', label: 'آفتاب', Icon: Sun },
  { id: 'moon', label: 'ماه', Icon: Moon },
  { id: 'cloud', label: 'ابر', Icon: Cloud },
  { id: 'cloudrain', label: 'باران', Icon: CloudRain },
  { id: 'wind', label: 'باد', Icon: Wind },
  { id: 'umbrella', label: 'چتر', Icon: Umbrella },
  { id: 'snowflake', label: 'برف', Icon: Snowflake },
  { id: 'tree', label: 'درخت', Icon: TreePine },
  { id: 'leaf', label: 'برگ', Icon: Leaf },
  { id: 'recycle', label: 'بازیافت', Icon: Recycle },
  /* ── Science / Lab ── */
  { id: 'flask', label: 'آزمایشگاه', Icon: FlaskConical },
  { id: 'pipette', label: 'قطره‌چکان', Icon: Pipette },
  { id: 'testtube', label: 'لوله آزمایش', Icon: TestTube2 },
  { id: 'microscope', label: 'میکروسکوپ', Icon: Microscope },
  /* ── Medical / Health ── */
  { id: 'stethoscope', label: 'بهداشت', Icon: Stethoscope },
  { id: 'heartpulse', label: 'ضربان قلب', Icon: HeartPulse },
  { id: 'activity', label: 'فعالیت', Icon: Activity },
  /* ── Data / IT ── */
  { id: 'database', label: 'پایگاه داده', Icon: Database },
  { id: 'monitor', label: 'مانیتور', Icon: Monitor },
  { id: 'cpu', label: 'پردازنده', Icon: Cpu },
  { id: 'wifi', label: 'وای‌فای', Icon: Wifi },
  { id: 'radio', label: 'رادیو', Icon: Radio },
  /* ── Transport ── */
  { id: 'truck', label: 'کامیون', Icon: Truck },
  { id: 'car', label: 'خودرو', Icon: Car },
  { id: 'bike', label: 'دوچرخه', Icon: Bike },
  { id: 'ship', label: 'کشتی', Icon: Ship },
  { id: 'plane', label: 'هواپیما', Icon: Plane },
  { id: 'rocket', label: 'موشک', Icon: Rocket },
  /* ── Finance ── */
  { id: 'dollar', label: 'دلار', Icon: CircleDollarSign },
  { id: 'banknote', label: 'اسکناس', Icon: Banknote },
  { id: 'creditcard', label: 'کارت بانکی', Icon: CreditCard },
  /* ── Charts / Status ── */
  { id: 'chart', label: 'نمودار', Icon: BarChart3 },
  { id: 'piechart', label: 'دایره‌ای', Icon: PieChart },
  { id: 'trending', label: 'روند صعودی', Icon: TrendingUp },
  { id: 'target', label: 'هدف', Icon: Target },
  /* ── Communication ── */
  { id: 'phone', label: 'تلفن', Icon: Phone },
  { id: 'letter', label: 'نامه', Icon: Mail },
  { id: 'send', label: 'ارسال', Icon: Send },
  { id: 'message', label: 'پیام', Icon: MessageSquare },
  /* ── Security ── */
  { id: 'shield', label: 'سپر', Icon: ShieldCheck },
  { id: 'shieldalert', label: 'هشدار امنیتی', Icon: ShieldAlert },
  { id: 'lock', label: 'قفل', Icon: Lock },
  { id: 'unlock', label: 'باز', Icon: Unlock },
  { id: 'key', label: 'کلید', Icon: Key },
  { id: 'alert', label: 'هشدار', Icon: AlertTriangle },
  { id: 'siren', label: 'آژیر', Icon: Siren },
  /* ── Actions ── */
  { id: 'search', label: 'جستجو', Icon: Search },
  { id: 'filter', label: 'فیلتر', Icon: Filter },
  { id: 'refresh', label: 'بازنشانی', Icon: RefreshCw },
  { id: 'download', label: 'دانلود', Icon: Download },
  { id: 'upload', label: 'آپلود', Icon: Upload },
  { id: 'printer', label: 'پرینتر', Icon: Printer },
  { id: 'camera', label: 'دوربین', Icon: Camera },
  { id: 'image', label: 'تصویر', Icon: ImageIcon },
  /* ── Other / Rewards ── */
  { id: 'clock', label: 'ساعت', Icon: Clock3 },
  { id: 'settings', label: 'تنظیمات', Icon: Settings2 },
  { id: 'package', label: 'بسته', Icon: Package },
  { id: 'scale', label: 'ترازو', Icon: Scale },
  { id: 'mappin', label: 'مکان', Icon: MapPin },
  { id: 'globe', label: 'کره زمین', Icon: Globe },
  { id: 'star', label: 'ستاره', Icon: Star },
  { id: 'heart', label: 'قلب', Icon: Heart },
  { id: 'flag', label: 'پرچم', Icon: Flag },
  { id: 'award', label: 'مدال', Icon: Award },
  { id: 'trophy', label: 'جام', Icon: Trophy },
];

interface ReportFormDesignProps {
  user?: User | null;
}

export const ReportFormDesign: React.FC<ReportFormDesignProps> = ({ user }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [defs, setDefs] = useState<ReportDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'FORM'>('LIST');
  const [viewOnlyDef, setViewOnlyDef] = useState<ReportDefinition | null>(null);
  const [viewOnlyValue, setViewOnlyValue] = useState<Record<string, any>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('گزارشات');
  const [selectedReportSlug, setSelectedReportSlug] = useState('');
  const [iconPickerTabId, setIconPickerTabId] = useState<string | null>(null);
  const iconPickerTargetRef = useRef<{ tabId: string; tabIndex: number } | null>(null);
  const [tabs, setTabs] = useState<ReportTabSchema[]>([{ id: 'main', label: 'عمومی', color: '#800020', icon: 'clipboard' }]);
  const [groups, setGroups] = useState<ReportFormGroup[]>([]);
  const [themeColor, setThemeColor] = useState('#800020');
  const [fields, setFields] = useState<ReportFieldSchema[]>([{ ...blankField(), label: 'فیلد جدید 1' }]);
  const [activeDesignTabId, setActiveDesignTabId] = useState<string>('main');
  const [activeDesignBoxSectionId, setActiveDesignBoxSectionId] = useState<string | null>(null);
  const [selectedDesignFieldId, setSelectedDesignFieldId] = useState<string | null>(null);
  const [lastCreatedBoxSectionId, setLastCreatedBoxSectionId] = useState<string | null>(null);
  const [previewActiveTab, setPreviewActiveTab] = useState<number>(1);
  const [visibleTools, setVisibleTools] = useState<Record<string, boolean>>({
    shift: true, shiftType: true, shiftDuration: true, date: true, weekday: true, supervisor: true, attendance: true,
  });
  const [previewValue, setPreviewValue] = useState<Record<string, any>>({});
  const [personnel, setPersonnel] = useState<any[]>([]);
  const [isSqlCopied, setIsSqlCopied] = useState(false);
  const [isRequiredSqlCopied, setIsRequiredSqlCopied] = useState(false);
  const [isSqlExpanded, setIsSqlExpanded] = useState(false);
  const [isMetaOpen, setIsMetaOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isFieldsOpen, setIsFieldsOpen] = useState(true);
  const [publishConfirmTarget, setPublishConfirmTarget] = useState<ReportDefinition | null>(null);
  const [publishResult, setPublishResult] = useState<{ success: boolean; sql?: string; error?: string; def?: ReportDefinition } | null>(null);
  const [publishSqlCopied, setPublishSqlCopied] = useState(false);
  const [reportOptions, setReportOptions] = useState<ReportDesignOption[]>([]);
  const [linkStatuses, setLinkStatuses] = useState<ReportDesignLinkStatus[]>([]);

  type FormSnapshot = { fields: ReportFieldSchema[]; tabs: ReportTabSchema[]; groups: ReportFormGroup[] };
  const [historyPast, setHistoryPast] = useState<FormSnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<FormSnapshot[]>([]);
  const skipHistoryRef = useRef(false);
  const historyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (viewMode !== 'FORM') return;
    historyDebounceRef.current = setTimeout(() => {
      if (skipHistoryRef.current) {
        skipHistoryRef.current = false;
        return;
      }
      setHistoryPast(prev => [...prev.slice(-49), { fields: JSON.parse(JSON.stringify(fields)), tabs: JSON.parse(JSON.stringify(tabs)), groups: JSON.parse(JSON.stringify(groups)) }]);
      setHistoryFuture([]);
    }, 400);
    return () => {
      if (historyDebounceRef.current) clearTimeout(historyDebounceRef.current);
    };
  }, [fields, tabs, groups, viewMode]);

  // با زدن فلش بازگشت در هدر Layout به لیست رکوردها برگرد
  useEffect(() => {
    const handler = () => {
      setViewMode('LIST');
      resetForm();
    };
    window.addEventListener('report-form-design-back-to-list', handler);
    return () => window.removeEventListener('report-form-design-back-to-list', handler);
  }, []);

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    skipHistoryRef.current = true;
    setHistoryPast(prev => prev.slice(0, -1));
    setHistoryFuture(prev => [{ fields: JSON.parse(JSON.stringify(fields)), tabs: JSON.parse(JSON.stringify(tabs)), groups: JSON.parse(JSON.stringify(groups)) }, ...prev].slice(0, 40));
    setFields(previous.fields);
    setTabs(previous.tabs);
    setGroups(previous.groups);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    skipHistoryRef.current = true;
    setHistoryFuture(prev => prev.slice(1));
    setHistoryPast(prev => [...prev.slice(-49), { fields: JSON.parse(JSON.stringify(fields)), tabs: JSON.parse(JSON.stringify(tabs)), groups: JSON.parse(JSON.stringify(groups)) }]);
    setFields(next.fields);
    setTabs(next.tabs);
    setGroups(next.groups);
  };

  const loadDefs = async () => {
    setLoading(true);
    const data = await getAllReportDefinitions();
    setDefs(data);
    setLoading(false);
    return data;
  };

  const handleRefresh = async () => {
    const data = await loadDefs();
    if (editingId) {
      const row = data.find((d: ReportDefinition) => d.id === editingId);
      if (row) handleEdit(row);
    }
  };

  useEffect(() => {
    const loadOptions = async () => {
      const [options, statuses] = await Promise.all([
        loadReportDesignOptions(),
        loadAllReportDesignLinkStatuses(),
      ]);
      setReportOptions(options);
      setLinkStatuses(statuses);
    };
    loadDefs();
    loadOptions();
    window.addEventListener('report-modules-changed', loadOptions);
    window.addEventListener('report-definitions-changed', loadOptions);
    return () => {
      window.removeEventListener('report-modules-changed', loadOptions);
      window.removeEventListener('report-definitions-changed', loadOptions);
    };
  }, []);

  useEffect(() => {
    const slugParam = searchParams.get('slug');
    if (!slugParam || !reportOptions.length || viewMode !== 'LIST') return;
    const opt = findDesignOptionBySlug(reportOptions, slugParam);
    const row = defs.find(d => d.slug === (opt?.definitionSlug || slugParam));
    if (row) {
      handleEdit(row);
    } else if (opt) {
      resetForm();
      setSelectedReportSlug(opt.slug);
      setTitle(`${opt.title} - فرم گزارش`);
      setSlug(opt.definitionSlug);
      setIsMetaOpen(true);
      setViewMode('FORM');
    }
    setSearchParams({}, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deep link once
  }, [defs.length, reportOptions.length, searchParams]);

  const handleUndoRef = useRef(handleUndo);
  const handleRedoRef = useRef(handleRedo);
  handleUndoRef.current = handleUndo;
  handleRedoRef.current = handleRedo;
  useEffect(() => {
    if (viewMode !== 'FORM') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedoRef.current();
        else handleUndoRef.current();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        e.preventDefault();
        handleRedoRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode]);

  useEffect(() => {
    if (viewMode === 'FORM') {
      fetchMasterData('personnel').then((data: any) => {
        const list = Array.isArray(data) ? data : [];
        setPersonnel(list.map((p: any) => ({ id: p.id, full_name: p.full_name ?? p.fullName ?? p.name ?? '' })));
      });
    }
  }, [viewMode]);

  const selectedReport = useMemo(
    () => findDesignOptionBySlug(reportOptions, selectedReportSlug || slug),
    [reportOptions, selectedReportSlug, slug]
  );

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setCategory('گزارشات');
    setSelectedReportSlug('');
    setTabs([{ id: 'main', label: 'عمومی', color: '#800020', icon: 'clipboard' }]);
    setThemeColor('#800020');
    setFields([{ ...blankField(), label: 'فیلد جدید 1' }]);
    setActiveDesignTabId('main');
    setVisibleTools({ shift: true, shiftType: true, shiftDuration: true, date: true, weekday: true, supervisor: true, attendance: true });
    setPreviewValue({});
    setIsSqlExpanded(false);
    setGroups([]);
    setHistoryPast([]);
    setHistoryFuture([]);
  };

  const columns = useMemo(
    () => [
      {
        header: 'گزارش',
        accessor: (i: ReportDefinition) => {
          const opt = findDesignOptionBySlug(reportOptions, i.slug) ||
            reportOptions.find(o => (i.template_schema as any)?.modulePath === o.path);
          return opt?.title || i.category || '—';
        },
      },
      { header: 'عنوان فرم', accessor: (i: ReportDefinition) => i.title, sortKey: 'title' },
      { header: 'شناسه فرم', accessor: (i: ReportDefinition) => <span className="font-mono">{i.slug}</span>, sortKey: 'slug' },
      { header: 'دسته', accessor: (i: ReportDefinition) => i.category, sortKey: 'category' },
      { header: 'نسخه', accessor: (i: ReportDefinition) => i.version, sortKey: 'version' },
      { header: 'نسخه منتشرشده', accessor: (i: ReportDefinition) => i.published_version || 0, sortKey: 'published_version' },
      {
        header: 'قالب چاپ',
        accessor: (i: ReportDefinition) => {
          const status = linkStatuses.find(s => s.option.definitionSlug === i.slug);
          if (!status?.hasTemplate) {
            return <span className="text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30 px-2 py-1 rounded text-xs">بدون قالب</span>;
          }
          return <span className="text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded text-xs">متصل</span>;
        },
      },
      {
        header: 'وضعیت',
        accessor: (i: ReportDefinition) => {
          const isDraft = (i.version || 0) > (i.published_version || 0);
          if (isDraft) return <span className="text-cyan-700 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-900/30 px-2 py-1 rounded text-xs font-medium">پیش‌نویس</span>;
          if (i.is_active) return <span className="text-green-700 dark:text-green-400 bg-green-50 dark:bg-green-900/30 px-2 py-1 rounded text-xs font-medium">فعال</span>;
          return <span className="text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/30 px-2 py-1 rounded text-xs font-medium">غیرفعال</span>;
        },
        sortKey: 'is_active',
      },
    ],
    [reportOptions, linkStatuses]
  );

  const saveDraft = async () => {
    try {
      if (!selectedReport && !editingId) {
        showWarning('ابتدا گزارش مورد نظر را انتخاب کنید. گزارش جدید را از «طراحی گزارش» بسازید.');
        return;
      }
      if (!title.trim() || !slug.trim()) {
        showWarning('عنوان و slug الزامی است.');
        return;
      }
      // فیلدهای کاملاً خالی (بدون key و label) را قبل از ذخیره حذف می‌کنیم
      const effectiveFields = fields.filter(f => (f.key || '').trim() || (f.label || '').trim());
      if (!effectiveFields.length) {
        showWarning('حداقل یک فیلد برای فرم لازم است.');
        return;
      }
      if (effectiveFields.some(f => !(f.key || '').trim())) {
        showWarning('کلید فنی همه فیلدها باید کامل باشد.');
        return;
      }
      const keys = effectiveFields.map(f => (f.key || '').trim());
      const dupKey = keys.find((k, i) => keys.indexOf(k) !== i);
      if (dupKey) {
        showWarning(`کلید تکراری در فرم وجود دارد: ${dupKey}`);
        return;
      }
      for (const f of effectiveFields) {
        if (f.type === 'select' && (!f.options || !f.options.length)) {
          showWarning(`فیلد انتخابی «${f.label || f.key}» باید حداقل یک گزینه داشته باشد.`);
          return;
        }
        if (f.type === 'matrix' && (!f.matrixConfig?.rows?.length || !f.matrixConfig?.columns?.length)) {
          showWarning(`برای فیلد ماتریسی «${f.label || f.key}»، ردیف و ستون الزامی است.`);
          return;
        }
      }
      const listColumns = effectiveFields.map(f => ({ key: (f.key || '').trim(), label: f.label || '', visible: true }));
      const result = await upsertReportDefinitionDraft({
        id: editingId || undefined,
        title: title.trim(),
        slug: slug.trim(),
        category: 'گزارشات',
        form_schema: {
          tabs,
          fields: effectiveFields,
          groups,
          sections: Array.from(new Set(effectiveFields.map(f => f.sectionId).filter(Boolean))).map((s, i) => ({
            id: `s-${i + 1}`,
            title: s as string,
            fieldKeys: effectiveFields.filter(f => f.sectionId === s).map(f => (f.key || '').trim()),
          })),
        },
        list_schema: { columns: listColumns },
        template_schema: {
          moduleId: selectedReport?.moduleId || (selectedReportSlug ? selectedReportSlug.replace(/-/g, '') : slug.trim()),
          modulePath: selectedReport?.path || normalizeReportModulePath(slug),
        },
      } as any);
      // اگر فیلدهای خالی حذف شده باشند، state را به نسخه تمیز به‌روز می‌کنیم
      setFields(effectiveFields);
      result.usedFallback
        ? showWarning(`پیش‌نویس در مرورگر ذخیره شد. خطای سرور: ${(result as { error?: string }).error || 'نامشخص'}. جدول report_definitions و RLS در Supabase را بررسی کنید.`)
        : showSaveSuccess('پیش‌نویس فرم ذخیره شد.');
      await loadDefs();
      setViewMode('LIST');
      resetForm();
    } catch (err) {
      console.error('خطا در ذخیره فرم:', err);
      showError(`خطا در ذخیره: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handlePublishConfirm = async () => {
    if (!publishConfirmTarget) return;
    const target = publishConfirmTarget;
    setPublishConfirmTarget(null);
    try {
      await publishReportDefinition(target.slug);
      const sql = generateSqlForDefinition({ ...target, published_version: target.version });
      setPublishResult({ success: true, sql, def: target });
      await loadDefs();
    } catch (err) {
      setPublishResult({ success: false, error: err instanceof Error ? err.message : String(err) });
    }
  };

  const toggleActiveSelected = async () => {
    if (selectedIds.length !== 1) {
      showWarning('یک فرم را انتخاب کنید.');
      return;
    }
    const selected = defs.find(d => d.id === selectedIds[0]);
    if (!selected) return;
    await setDefinitionActiveState(selected.id, !selected.is_active);
    await loadDefs();
  };

  const handleView = (row: ReportDefinition) => {
    setViewOnlyDef(row);
    setViewOnlyValue({
      report_date: getShamsiDate(),
      supervisor_name: user?.fullName ?? '',
    });
  };

  const handleEdit = (row: ReportDefinition) => {
    setEditingId(row.id);
    setTitle(row.title);
    setSlug(row.slug);
    setCategory(row.category);
    const opt =
      findDesignOptionBySlug(reportOptions, row.slug) ||
      reportOptions.find(o => (row.template_schema as any)?.modulePath === o.path);
    setSelectedReportSlug(opt?.slug || row.slug);
    setIsMetaOpen(true);
    const loadedTabs = row.form_schema?.tabs?.length
      ? row.form_schema.tabs
      : [{ id: 'main', label: 'عمومی', color: '#800020', icon: 'clipboard' }];
    setTabs(loadedTabs as ReportTabSchema[]);
    const firstColor = String(loadedTabs[0]?.color || '#800020');
    setThemeColor(firstColor);
    setFields((row.form_schema?.fields || []).length ? row.form_schema.fields : [{ ...blankField(), label: 'فیلد جدید 1' }]);
    setGroups((row.form_schema as any)?.groups || []);
    setActiveDesignTabId(loadedTabs[0]?.id || 'main');
    setPreviewValue({});
    setHistoryPast([]);
    setHistoryFuture([]);
    setViewMode('FORM');
  };

  const addPreset = (preset: ReportFieldSchema[]) => {
    const normalized = preset.map(item => ({
      ...item,
      id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      key: item.key,
      label: item.label,
    }));
    setTabs(SHIFT_TABS_PRESET);
    const firstPresetColor = SHIFT_TABS_PRESET[0]?.color || '#2563eb';
    setThemeColor(firstPresetColor);
    setFields(normalized);
    setActiveDesignTabId(SHIFT_TABS_PRESET[0]?.id || 'tab-1');
    if (preset[0]?.key === 'shift_name') {
      setVisibleTools({ shift: true, shiftType: true, shiftDuration: true, date: true, weekday: true, supervisor: true, attendance: true });
    }
    const today = getShamsiDate();
    setPreviewValue({
      report_date: today,
      shift_duration: '12:00',
      weekday: getPersianDayName(today),
      supervisor_name: user?.fullName || '',
    });
  };

  const addShiftReadyField = useCallback((tool: 'tabs' | 'shift' | 'shiftType' | 'shiftDuration' | 'weekday' | 'date' | 'supervisor' | 'attendance') => {
    if (tool === 'tabs') {
      setTabs(prev => {
        const allExists = SHIFT_TABS_PRESET.every(t => prev.some(p => p.id === t.id));
        if (allExists) {
          const single = [{ id: 'main', label: 'عمومی', color: themeColor, icon: 'clipboard' as ReportTabSchema['icon'] }];
          queueMicrotask(() => {
            setFields(current => current.map(f => ({ ...f, tabId: single[0].id })));
            setActiveDesignTabId(single[0].id);
          });
          return single;
        }
        setActiveDesignTabId(SHIFT_TABS_PRESET[0].id);
        setThemeColor(SHIFT_TABS_PRESET[0].color || themeColor);
        return SHIFT_TABS_PRESET;
      });
      return;
    }

    const baseTabId = activeDesignTabId || tabs[0]?.id || 'main';

    setFields(prev => {
      const hasKey = (k: string) => prev.some(f => f.key === k);
      const add = (field: Omit<ReportFieldSchema, 'id' | 'tabId'>) => ({
        ...field,
        id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tabId: baseTabId,
      });

      if (tool === 'shift') {
        if (hasKey('shift_name')) return prev.filter(f => f.key !== 'shift_name');
        return [...prev, add({ key: 'shift_name', label: 'شیفت', type: 'select', optionsTable: 'shifts', required: true, sectionId: 'اطلاعات پایه' })];
      }
      if (tool === 'shiftType') {
        if (hasKey('shift_type')) return prev.filter(f => f.key !== 'shift_type');
        return [...prev, add({ key: 'shift_type', label: 'نوبت کاری', type: 'select', optionsTable: 'shift_types', required: true, sectionId: 'اطلاعات پایه' })];
      }
      if (tool === 'shiftDuration') {
        if (hasKey('shift_duration')) return prev.filter(f => f.key !== 'shift_duration');
        return [...prev, add({ key: 'shift_duration', label: 'مدت شیفت', type: 'time', required: true, sectionId: 'اطلاعات پایه', defaultValue: '12:00' })];
      }
      if (tool === 'date') {
        if (hasKey('report_date')) return prev.filter(f => f.key !== 'report_date');
        return [...prev, add({ key: 'report_date', label: 'تاریخ', type: 'date', required: true, sectionId: 'اطلاعات پایه' })];
      }
      if (tool === 'weekday') {
        if (hasKey('weekday')) return prev.filter(f => f.key !== 'weekday');
        return [...prev, add({ key: 'weekday', label: 'روز هفته', type: 'text', required: true, sectionId: 'اطلاعات پایه', readOnly: true } as any)];
      }
      if (tool === 'supervisor') {
        if (hasKey('supervisor_name')) return prev.filter(f => f.key !== 'supervisor_name');
        return [...prev, add({ key: 'supervisor_name', label: 'ثبت کننده گزارش', type: 'text', required: true, sectionId: 'اطلاعات پایه', readOnly: true })];
      }
      if (tool === 'attendance') {
        const hasAny = hasKey('present_count') || hasKey('leave_count') || hasKey('absent_count') || hasKey('attendance_widget') || hasKey('personnel_attendance');
        if (hasAny) {
          return prev.filter(f => !['present_count', 'leave_count', 'absent_count', 'attendance_widget', 'personnel_attendance'].includes(f.key))
            .filter(f => !(f.type === 'container' && f.sectionId === 'وضعیت حضور و غیاب پرسنل'));
        }
        const sectionId = 'وضعیت حضور و غیاب پرسنل';
        const hasContainer = prev.some(f => f.type === 'container' && f.sectionId === sectionId);
        const containerIfNeeded = hasContainer ? [] : [add({ key: 'attendance_section', label: 'باکس جدید', type: 'container', sectionId, width: 4, color: '#22c55e' })];
        return [...prev, ...containerIfNeeded, add({ key: 'personnel_attendance', label: 'وضعیت حضور و غیاب پرسنل', type: 'attendance', required: true, sectionId, width: 2 })];
      }
      return prev;
    });
    setIsFieldsOpen(true);
  }, [activeDesignTabId, tabs, themeColor]);

  const applyUnifiedColor = (hex: string) => {
    setThemeColor(hex);
    setTabs(prev => prev.map(tab => ({ ...tab, color: hex })));
  };

  /** کوئری اجباری: برای کار کردن دکمه ذخیره در همه فرم‌های داینامیک (یک بار در Supabase اجرا شود) */
  const requiredSaveSql = `-- SQL مورد نیاز برای ذخیره فرم (اجباری) — یک بار در Supabase اجرا کنید
create extension if not exists pgcrypto;

create table if not exists public.report_definitions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  category text not null default 'گزارشات',
  is_active boolean not null default true,
  form_schema jsonb not null default '{"fields":[]}'::jsonb,
  list_schema jsonb not null default '{"columns":[]}'::jsonb,
  template_schema jsonb not null default '{}'::jsonb,
  data_source jsonb not null default '{"mode":"generic","table":"report_records"}'::jsonb,
  version int not null default 1,
  published_version int not null default 0,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.report_records (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.report_definitions(id) on delete cascade,
  tracking_code text,
  report_date text,
  payload jsonb not null default '{}'::jsonb,
  payload_version int not null default 1,
  created_by text,
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists ux_report_definitions_slug on public.report_definitions(slug);
create index if not exists ix_report_definitions_active on public.report_definitions(is_active);
create index if not exists ix_report_definitions_updated_at on public.report_definitions(updated_at desc);
create index if not exists ix_report_records_definition_id on public.report_records(definition_id);
create index if not exists ix_report_records_report_date on public.report_records(report_date);
create index if not exists ix_report_records_created_at on public.report_records(created_at desc);

create or replace function public.set_report_builder_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists trg_report_definitions_updated_at on public.report_definitions;
create trigger trg_report_definitions_updated_at before update on public.report_definitions for each row execute function public.set_report_builder_updated_at();
drop trigger if exists trg_report_records_updated_at on public.report_records;
create trigger trg_report_records_updated_at before update on public.report_records for each row execute function public.set_report_builder_updated_at();

alter table public.report_definitions enable row level security;
alter table public.report_records enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_definitions' and policyname='report_definitions_select_open') then
    create policy report_definitions_select_open on public.report_definitions for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_definitions' and policyname='report_definitions_insert_open') then
    create policy report_definitions_insert_open on public.report_definitions for insert to anon, authenticated with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_definitions' and policyname='report_definitions_update_open') then
    create policy report_definitions_update_open on public.report_definitions for update to anon, authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_records' and policyname='report_records_select_open') then
    create policy report_records_select_open on public.report_records for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_records' and policyname='report_records_insert_open') then
    create policy report_records_insert_open on public.report_records for insert to anon, authenticated with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_records' and policyname='report_records_update_open') then
    create policy report_records_update_open on public.report_records for update to anon, authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='report_records' and policyname='report_records_delete_open') then
    create policy report_records_delete_open on public.report_records for delete to anon, authenticated using (true);
  end if;
end $$;

grant select, insert, update on public.report_definitions to anon, authenticated;
grant select, insert, update, delete on public.report_records to anon, authenticated;
`;

  const suggestedSql = useMemo(() => {
    const tableName = toSqlTableName(slug);
    const cols: string[] = [];
    const used = new Set<string>(['id', 'tracking_code', 'report_date', 'created_at', 'updated_at']);
    fields.forEach(f => {
      if (f.type === 'container') return;
      const col = toSqlColumnName(f.key);
      if (!col || used.has(col)) return;
      used.add(col);
      const notNull = f.required ? ' not null' : '';
      cols.push(`  ${col} ${mapFieldTypeToSql(f.type)}${notNull}`);
    });

    return `-- Suggested SQL for form: ${title || 'New Report Form'}
create extension if not exists pgcrypto;

create table if not exists public.${tableName} (
  id uuid primary key default gen_random_uuid(),
  definition_slug text not null default '${toSqlColumnName(slug) || 'new_form'}',
  tracking_code text,
  report_date text,
${cols.join(',\n')}${cols.length ? ',\n' : ''}  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ix_${tableName}_report_date on public.${tableName}(report_date);
create index if not exists ix_${tableName}_created_at on public.${tableName}(created_at desc);

alter table public.${tableName} enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='${tableName}' and policyname='${tableName}_select_open'
  ) then
    create policy ${tableName}_select_open on public.${tableName}
      for select to anon, authenticated using (true);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='${tableName}' and policyname='${tableName}_insert_open'
  ) then
    create policy ${tableName}_insert_open on public.${tableName}
      for insert to anon, authenticated with check (true);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='${tableName}' and policyname='${tableName}_update_open'
  ) then
    create policy ${tableName}_update_open on public.${tableName}
      for update to anon, authenticated using (true) with check (true);
  end if;
end $$;

grant select, insert, update on public.${tableName} to anon, authenticated;`;
  }, [slug, fields, title]);

  useEffect(() => {
    if (!tabs.some(t => t.id === activeDesignTabId)) {
      setActiveDesignTabId(tabs[0]?.id || 'main');
    }
  }, [tabs, activeDesignTabId]);

  const activeBoxEntries = useMemo(
    () =>
      fields
        .map((f, index) => ({ field: f, index }))
        .filter(x => x.field.type === 'container' && (x.field.tabId || tabs[0]?.id || 'main') === activeDesignTabId),
    [fields, activeDesignTabId, tabs]
  );

  useEffect(() => {
    const boxSectionIds = new Set(activeBoxEntries.map(({ field }) => field.sectionId ?? ''));
    if (activeDesignBoxSectionId && !boxSectionIds.has(activeDesignBoxSectionId)) {
      setActiveDesignBoxSectionId(activeBoxEntries[0]?.field?.sectionId ?? null);
    }
  }, [activeDesignTabId, activeBoxEntries, activeDesignBoxSectionId]);

  const activeFieldEntries = useMemo(
    () =>
      fields
        .map((f, index) => ({ field: f, index }))
        .filter(x => x.field.type !== 'container' && (x.field.tabId || tabs[0]?.id || 'main') === activeDesignTabId),
    [fields, activeDesignTabId, tabs]
  );

  const selectableFieldEntries = useMemo(
    () =>
      activeDesignBoxSectionId
        ? activeFieldEntries.filter(({ field }) => field.sectionId === activeDesignBoxSectionId)
        : activeFieldEntries,
    [activeFieldEntries, activeDesignBoxSectionId]
  );

  useEffect(() => {
    const inSelectable = selectableFieldEntries.some(({ field }) => field.id === selectedDesignFieldId);
    if (selectedDesignFieldId && !inSelectable) {
      setSelectedDesignFieldId(selectableFieldEntries[0]?.field?.id ?? null);
    }
  }, [selectableFieldEntries, selectedDesignFieldId]);

  if (viewOnlyDef) {
    const schema = viewOnlyDef.form_schema!;
    const vTabs = schema?.tabs || [];
    const vFields = schema?.fields || [];
    const vGroups = schema?.groups || [];
    const useShift = SHIFT_TABS_PRESET.length > 0 && vTabs.length >= 9 && SHIFT_TABS_PRESET.every(pt => vTabs.some(t => t.id === pt.id));
    return (
      <div className="h-[calc(100vh-64px)] flex flex-col bg-gray-100 dark:bg-gray-900 overflow-hidden">
        <div className="flex-none bg-white dark:bg-gray-800 border-b px-4 py-3 flex items-center gap-2">
          <Eye className="w-6 h-6 text-primary" />
          <h1 className="text-xl font-bold">{viewOnlyDef.title}</h1>
          <button
            type="button"
            onClick={() => setViewOnlyDef(null)}
            className="mr-auto px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600"
          >
            بازگشت
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {schema && (useShift ? (() => {
            const allDesignTabs = vTabs.map(t => ({ id: t.id, label: t.label, icon: t.icon, color: t.color }));
            const containerSectionIds = new Set(vFields.filter((f: any) => f.type === 'container').map((f: any) => f.sectionId).filter(Boolean));
            const customBoxes = vFields.filter((f: any) => f.type === 'container' || (f.sectionId && containerSectionIds.has(f.sectionId))).map((f: any) => ({ id: f.id, key: f.key, label: f.label, type: f.type, tabId: f.tabId, sectionId: f.sectionId ?? '', placeholder: f.placeholder, options: f.options, optionsTable: f.optionsTable, defaultValue: f.defaultValue, readOnly: f.readOnly, required: f.required, width: f.width, color: f.color, helpText: f.helpText, validation: f.validation, repeatableListConfig: f.repeatableListConfig, timePairConfig: f.timePairConfig, matrixConfig: f.matrixConfig }));
            return (
              <div className="w-full max-w-full border border-gray-200 dark:border-gray-600 rounded-xl overflow-hidden bg-white dark:bg-gray-800">
                <ShiftReportFormContent
                  embed
                  readOnly
                  personnel={personnel}
                  showNavButtons={true}
                  showSubmitButton={false}
                  initialValue={{ shiftInfo: { supervisorName: user?.fullName ?? '' }, feedLinesActive: { lineA: false, lineB: false } }}
                  dynamicFeedColumns={false}
                  customBoxes={customBoxes}
                  customBoxValue={viewOnlyValue}
                  designTabs={allDesignTabs}
                />
              </div>
            );
          })() : (
            <div className="w-full max-w-full border border-gray-200 dark:border-gray-600 rounded-xl overflow-hidden bg-white dark:bg-gray-800 p-4">
              <DynamicFormRenderer
                fields={vFields}
                tabs={vTabs}
                groups={vGroups}
                value={viewOnlyValue}
                onChange={() => {}}
                readOnly
                personnel={personnel}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (viewMode === 'FORM') {
    return (
      <div className="h-[calc(100vh-64px)] flex flex-col bg-gray-100 dark:bg-gray-900 overflow-hidden">
        <div className="flex-none bg-white dark:bg-gray-800 border-b px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setViewMode('LIST'); resetForm(); }}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              title="بازگشت به لیست رکوردها"
            >
              <LayoutTemplate className="w-7 h-7 text-primary" />
            </button>
            <h1 className="text-xl font-bold">طراحی فرم گزارش</h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 mr-2 border-r border-gray-200 dark:border-gray-600 pr-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={historyPast.length === 0}
                className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="بازگشت (Undo)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={historyFuture.length === 0}
                className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                title="انجام مجدد (Redo)"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              className="p-2 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:opacity-40 transition-colors"
              title="بروزرسانی لیست و بارگذاری مجدد"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="flex-1 flex overflow-hidden">
          <div className="w-[max(280px,32%)] max-w-[420px] flex-shrink-0 overflow-y-auto p-4 space-y-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <SectionHeader index={1} title="عنوان و مشخصات فرم" help="گزارش را از لیست «طراحی گزارش» انتخاب کنید. slug و مسیر ماژول خودکار از همان گزارش پر می‌شوند." />
            <button
              type="button"
              className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500"
              onClick={() => setIsMetaOpen(v => !v)}
              aria-label={isMetaOpen ? 'جمع کردن بخش عنوان' : 'نمایش بخش عنوان'}
            >
              {isMetaOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
          {isMetaOpen && (
            <>
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-bold text-gray-500 flex items-center gap-1">
                انتخاب گزارش <span className="text-red-500">*</span>
                <HelpHint text="گزارشی که در «طراحی گزارش» ساخته‌اید. فرم به همان گزارش در منو و دیتابیس متصل می‌شود. گزارش جدید را ابتدا از طراحی گزارش بسازید." />
              </div>
              <select
                className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700"
                value={selectedReportSlug}
                onChange={e => {
                  const next = e.target.value;
                  setSelectedReportSlug(next);
                  const opt = findDesignOptionBySlug(reportOptions, next);
                  if (opt && !editingId) {
                    setTitle(`${opt.title} - فرم گزارش`);
                    setSlug(opt.definitionSlug);
                    setCategory('گزارشات');
                  }
                }}
                disabled={!!editingId}
              >
                <option value="">انتخاب گزارش...</option>
                {reportOptions.map(opt => (
                  <option key={opt.slug} value={opt.slug}>
                    {opt.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-gray-500">
                گزارش جدید؟{' '}
                <Link to="/report-design" className="text-primary hover:underline font-medium">
                  طراحی گزارش
                </Link>
              </p>
            </div>
          </div>
          {(selectedReportSlug || editingId) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t">
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-500 flex items-center gap-1">
                  نام فرم <span className="text-red-500">*</span>
                  <HelpHint text="نام نمایشی فرم که در منوی گزارش‌ها و عنوان بالای صفحه ثبت دیده می‌شود." />
                </div>
                <input className="w-full p-2 border rounded-lg bg-white dark:bg-gray-700" placeholder="مثال: فرم گزارش شیفت کوره ۱" value={title} onChange={e => setTitle(e.target.value)} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-500 flex items-center gap-1">
                  ID فرم (slug) <span className="text-red-500">*</span>
                  <HelpHint text="شناسه یکتا برای اتصال به قالب چاپ و ذخیره داده‌ها. از «طراحی گزارش» تعیین می‌شود." />
                </div>
                <input className="w-full p-2 border rounded-lg bg-gray-50 dark:bg-gray-900/40 font-mono" placeholder="مثال: shift-report" value={slug} readOnly={!!selectedReport} onChange={e => setSlug(e.target.value)} />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-500 flex items-center gap-1">کلید ماژول</div>
                <input
                  className="w-full p-2 border rounded-lg bg-gray-50 dark:bg-gray-900/40 font-mono"
                  value={selectedReport?.moduleId || ''}
                  placeholder="خودکار از گزارش"
                  readOnly
                />
              </div>
              <div className="space-y-1">
                <div className="text-xs font-bold text-gray-500 flex items-center gap-1">مسیر ماژول</div>
                <input
                  className="w-full p-2 border rounded-lg bg-gray-50 dark:bg-gray-900/40 font-mono"
                  value={selectedReport?.path || ''}
                  placeholder="خودکار از گزارش"
                  readOnly
                />
              </div>
            </div>
          )}
            </>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border p-4 space-y-2">
          <div className="flex items-center justify-between">
            <SectionHeader index={2} title="SQL ساخت جدول" help="برای کار کردن دکمه «ذخیره» در فرم گزارش، ابتدا کوئری «اجباری» را یک بار در Supabase اجرا کنید. کوئری «جدول اختصاصی» اختیاری است و در نسخه فعلی برای ذخیره استفاده نمی‌شود." />
            <button
              type="button"
              onClick={() => setIsSqlExpanded(v => !v)}
              className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500"
              aria-label={isSqlExpanded ? 'جمع کردن SQL' : 'نمایش SQL'}
            >
              {isSqlExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
          {isSqlExpanded && (
            <>
              <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">۱. SQL مورد نیاز برای ذخیره (اجباری)</p>
              <p className="text-[11px] text-gray-500">اگر جداول report_definitions و report_records را در Supabase نساخته‌اید، این کوئری را یک بار در Supabase SQL Editor اجرا کنید تا دکمه ذخیره کار کند.</p>
              <div className="relative">
                <textarea
                  value={requiredSaveSql}
                  readOnly
                  className="w-full min-h-[200px] p-2 pr-12 text-xs font-mono border rounded bg-gray-50 dark:bg-gray-900/40"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(requiredSaveSql);
                      setIsRequiredSqlCopied(true);
                      setTimeout(() => setIsRequiredSqlCopied(false), 2000);
                    } catch {
                      showError('کپی SQL ناموفق بود. دستی کپی کنید.');
                    }
                  }}
                  className="absolute top-2 right-2 p-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 hover:text-primary transition"
                  title={isRequiredSqlCopied ? 'کپی شد' : 'کپی SQL اجباری'}
                >
                  {isRequiredSqlCopied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 font-medium mt-4">۲. SQL جدول اختصاصی این فرم (اختیاری)</p>
              <p className="text-[11px] text-gray-500">برای ذخیره در جدول جداگانه با ستون‌های مشخص؛ در نسخه فعلی اپ از report_records استفاده می‌شود.</p>
              <div className="relative">
                <textarea
                  value={suggestedSql}
                  readOnly
                  className="w-full min-h-[220px] p-2 pr-12 text-xs font-mono border rounded bg-gray-50 dark:bg-gray-900/40"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(suggestedSql);
                      setIsSqlCopied(true);
                      setTimeout(() => setIsSqlCopied(false), 2000);
                    } catch {
                      showError('کپی SQL ناموفق بود. دستی کپی کنید.');
                    }
                  }}
                  className="absolute top-2 right-2 p-2 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 hover:text-primary transition"
                  title={isSqlCopied ? 'کپی شد' : 'کپی SQL جدول اختصاصی'}
                >
                  {isSqlCopied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <SectionHeader index={3} title="ویرایشگر فرم" help="قالب‌های آماده (فرم شبیه گزارش شیفت، توقفات A/B/C) و ابزارهای افزودن فیلد خالی یا فیلدهای آماده فرم شیفت (شیفت، نوبت کاری، تاریخ، حضور و غیاب و...) را اینجا می‌بینی. باکس با سه زیرباکس رنگی برای ساخت بخش حضور و غیاب با باکس‌های سبز، نارنجی و قرمز استفاده می‌شود." />
            <button
              type="button"
              onClick={() => setIsEditorOpen(v => !v)}
              className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-500"
              aria-label={isEditorOpen ? 'جمع کردن ویرایشگر فرم' : 'نمایش ویرایشگر فرم'}
            >
              {isEditorOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {isEditorOpen && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wide sm:col-span-3">قالب سریع</span>
              <button
                onClick={() => addPreset(SHIFT_LIKE_PRESET)}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm hover:shadow transition-all"
              >
                فرم اولیه پیشنهادی
              </button>
              <button
                onClick={() => setTabs(prev => [...prev, blankTab()])}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl bg-gray-700 hover:bg-gray-800 text-white shadow-sm transition-all"
              >
                تب جدید
              </button>
              <button
                onClick={() => {
                  const normalized = DOWNTIME_ABC_PRESET.map(item => ({
                    ...item,
                    id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  }));
                  setTabs(prev => {
                    if (prev.some(t => t.id === 'downtime')) return prev;
                    return [...prev, { id: 'downtime', label: 'توقفات', color: themeColor, icon: 'clock' }];
                  });
                  setFields(prev => {
                    const existingKeys = new Set(prev.map(f => f.key));
                    return [...prev, ...normalized.filter(x => !existingKeys.has(x.key))];
                  });
                  setActiveDesignTabId('downtime');
                }}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl bg-amber-600 hover:bg-amber-700 text-white shadow-sm hover:shadow transition-all"
              >
                تب توقفات
              </button>
              <button
                onClick={() => {
                  const isDefaultForm = tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9';
                  const tabId = isDefaultForm ? `tab-${previewActiveTab}` : (activeDesignTabId || tabs[0]?.id || 'main');
                  const existingBoxSections = new Set(fields.filter(f => (f.tabId || tabs[0]?.id) === tabId).map(f => f.sectionId).filter(Boolean));
                  let boxNum = 1;
                  while (existingBoxSections.has(`باکس جدید ${boxNum}`)) boxNum++;
                  const sectionId = `باکس جدید ${boxNum}`;
                  const key = `box_${Date.now()}`;
                  setFields(prev => [...prev, {
                    id: `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    key,
                    label: 'باکس جدید',
                    type: 'container',
                    sectionId,
                    tabId,
                    width: 4,
                    color: '#6b7280',
                  }]);
                  setLastCreatedBoxSectionId(sectionId);
                  setActiveDesignBoxSectionId(sectionId);
                  setIsFieldsOpen(true);
                }}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm hover:shadow transition-all"
              >
                افزودن باکس
              </button>
              {(() => {
                const isDefaultForm = tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9';
                const tabId = isDefaultForm ? `tab-${previewActiveTab}` : (activeDesignTabId || tabs[0]?.id || 'main');
                const boxesInTab = fields.filter(f => f.type === 'container' && (f.tabId || tabs[0]?.id) === tabId);
                const hasBoxes = boxesInTab.length > 0;
                const boxSectionIds = new Set(boxesInTab.map(b => b.sectionId ?? '').filter(Boolean));
                const targetSectionId = hasBoxes
                  ? ((boxSectionIds.has(activeDesignBoxSectionId ?? '') ? activeDesignBoxSectionId : null)
                    || (boxSectionIds.has(lastCreatedBoxSectionId ?? '') ? lastCreatedBoxSectionId : null)
                    || boxesInTab[0]?.sectionId
                    || '')
                  : '';
                return (
                  <>
                    <button
                      onClick={() => {
                        if (!hasBoxes) return;
                        const newField = { ...blankField(), label: getNextFieldLabel(fields), tabId, sectionId: targetSectionId };
                        setFields(prev => [...prev, newField]);
                        setLastCreatedBoxSectionId(targetSectionId || lastCreatedBoxSectionId || null);
                        setSelectedDesignFieldId(newField.id);
                        setIsFieldsOpen(true);
                      }}
                      disabled={!hasBoxes}
                      title={!hasBoxes ? 'ابتدا با «افزودن باکس» باکسی ایجاد کنید' : undefined}
                      className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl shadow-sm transition-all ${hasBoxes ? 'bg-blue-600 hover:bg-blue-700 text-white hover:shadow cursor-pointer' : 'bg-gray-300 text-gray-500 cursor-not-allowed'}`}
                    >
                      افزودن فیلد داخل باکس
                    </button>
                    <button
                      onClick={() => {
                        const newField = { ...blankField(), label: getNextFieldLabel(fields), tabId };
                        setFields(prev => [...prev, newField]);
                        setSelectedDesignFieldId(newField.id);
                        setIsFieldsOpen(true);
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl bg-amber-300 hover:bg-amber-400 text-amber-900 shadow-sm hover:shadow transition-all"
                    >
                      افزودن فیلد
                    </button>
                  </>
                );
              })()}
            </div>

            <div className="pt-3 border-t border-gray-200 dark:border-gray-600">
              <span className="text-xs font-bold text-gray-600 dark:text-gray-400 uppercase tracking-wide block mb-2">ابزار آماده</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => addShiftReadyField('tabs')}
                  className="inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 text-white bg-violet-600 hover:bg-violet-700 shadow-sm transition-all"
                >
                  باکس تب‌ها
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, shift: !p.shift }))
                    : addShiftReadyField('shift')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.shift ? 'bg-gray-400 text-gray-200' : 'text-white bg-indigo-600 hover:bg-indigo-700'}`}
                >
                  شیفت
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, shiftType: !p.shiftType }))
                    : addShiftReadyField('shiftType')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.shiftType ? 'bg-gray-400 text-gray-200' : 'text-white bg-blue-600 hover:bg-blue-700'}`}
                >
                  نوبت کاری
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, shiftDuration: !p.shiftDuration }))
                    : addShiftReadyField('shiftDuration')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.shiftDuration ? 'bg-gray-400 text-gray-200' : 'text-white bg-cyan-600 hover:bg-cyan-700'}`}
                >
                  مدت شیفت
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, date: !p.date }))
                    : addShiftReadyField('date')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.date ? 'bg-gray-400 text-gray-200' : 'text-white bg-emerald-600 hover:bg-emerald-700'}`}
                >
                  تاریخ
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, weekday: !p.weekday }))
                    : addShiftReadyField('weekday')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.weekday ? 'bg-gray-400 text-gray-200' : 'text-white bg-teal-600 hover:bg-teal-700'}`}
                >
                  روز هفته
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, supervisor: !p.supervisor }))
                    : addShiftReadyField('supervisor')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.supervisor ? 'bg-gray-400 text-gray-200' : 'text-white bg-amber-600 hover:bg-amber-700'}`}
                >
                  ثبت کننده گزارش
                </button>
                <button
                  type="button"
                  onClick={() => (tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9')
                    ? setVisibleTools(p => ({ ...p, attendance: !p.attendance }))
                    : addShiftReadyField('attendance')}
                  className={`inline-flex items-center gap-2 px-3 py-2 text-sm rounded-xl border-0 shadow-sm transition-all ${tabs.length === 9 && tabs[0]?.id === 'tab-1' && tabs[8]?.id === 'tab-9' && !visibleTools.attendance ? 'bg-gray-400 text-gray-200' : 'text-white bg-green-600 hover:bg-green-700'}`}
                >
                  حضور و غیاب پرسنل
                </button>
              </div>
            </div>
          </div>
          )}
        </div>

        <ReportFormFieldsPanel
          open={isFieldsOpen}
          onToggleOpen={() => setIsFieldsOpen(v => !v)}
          fields={fields}
          tabs={tabs}
          groups={groups}
          onFieldsChange={setFields}
          onTabsChange={setTabs}
          onGroupsChange={setGroups}
          previewValue={previewValue}
          onPreviewChange={setPreviewValue}
          personnel={personnel}
          selectedFieldId={selectedDesignFieldId}
          onSelectedFieldChange={setSelectedDesignFieldId}
          activeTabId={activeDesignTabId}
          onActiveTabChange={setActiveDesignTabId}
          onPickTabIcon={(tabId, tabIndex) => {
            setIconPickerTabId(tabId);
            iconPickerTargetRef.current = { tabId, tabIndex };
          }}
        />
        <div className="flex items-center gap-2">
          <button type="button" onClick={saveDraft} className="px-4 py-2 rounded-lg bg-primary text-white flex items-center gap-2">
            <Save className="w-4 h-4" /> ذخیره پیش‌نویس
          </button>
        </div>
          </div>

          <div className="flex-1 min-w-[min(480px,45%)] border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-y-auto">
            <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-4 py-3 flex items-center gap-2 z-10">
              <Eye className="w-5 h-5 text-primary" />
              <span className="font-bold text-sm">پیش‌نمایش</span>
            </div>
            <div className="p-4">
              {SHIFT_TABS_PRESET.every(pt => tabs.some(t => t.id === pt.id)) ? (
                (() => {
                  const allDesignTabs = tabs.map(t => ({ id: t.id, label: t.label, icon: t.icon, color: t.color }));
                  const activeIdx = allDesignTabs.findIndex(t => t.id === activeDesignTabId);
                  const controlledTab = activeIdx >= 0 ? activeIdx + 1 : 1;
                  return (
                <div className="border border-gray-200 dark:border-gray-600 rounded-xl overflow-hidden">
                  <ShiftReportFormContent
                    embed
                    readOnly={false}
                    personnel={personnel}
                    showNavButtons={true}
                    showSubmitButton={false}
                    initialValue={{ shiftInfo: { supervisorName: user?.fullName ?? '' }, feedLinesActive: { lineA: false, lineB: false } }}
                    dynamicFeedColumns={true}
                    customBoxes={(() => {
                      const containerSectionIds = new Set(fields.filter(f => f.type === 'container').map(f => f.sectionId).filter(Boolean));
                      return fields.filter(f =>
                        f.type === 'container' ||
                        (f.sectionId && containerSectionIds.has(f.sectionId)) ||
                        (!f.sectionId && f.tabId)
                      ).map(f => ({ id: f.id, key: f.key, label: f.label, type: f.type, tabId: f.tabId, sectionId: f.sectionId ?? '', placeholder: f.placeholder, options: f.options, optionsTable: f.optionsTable, defaultValue: f.defaultValue, readOnly: f.readOnly, required: f.required, width: f.width, color: f.color, helpText: f.helpText, validation: f.validation, repeatableListConfig: f.repeatableListConfig, timePairConfig: f.timePairConfig, matrixConfig: f.matrixConfig }));
                    })()}
                    customBoxValue={previewValue}
                    onCustomBoxChange={(key, val) => setPreviewValue(prev => ({ ...prev, [key]: typeof val === 'function' ? val(prev[key]) : val }))}
                    onPreviewTabChange={(idx) => { setPreviewActiveTab(idx); setActiveDesignTabId(allDesignTabs[idx - 1]?.id ?? `tab-${idx}`); }}
                    controlledActiveTab={controlledTab}
                    visibleTools={visibleTools}
                    designTabs={allDesignTabs}
                    onFieldClick={(id) => {
                      const f = fields.find(x => x.id === id || x.key === id);
                      if (f?.sectionId) setActiveDesignBoxSectionId(f.sectionId);
                      else if (f) setActiveDesignBoxSectionId(null);
                      setSelectedDesignFieldId(id);
                      setIsFieldsOpen(true);
                    }}
                  />
                </div>
                  );
                })()
              ) : (
                <DynamicFormRenderer fields={fields} tabs={tabs} groups={groups} value={previewValue} onChange={setPreviewValue} activeTabId={activeDesignTabId} onTabChange={setActiveDesignTabId} personnel={personnel} onFieldClick={(id) => {
                    const f = fields.find(x => x.id === id || x.key === id);
                    if (f?.sectionId) setActiveDesignBoxSectionId(f.sectionId);
                    else if (f) setActiveDesignBoxSectionId(null);
                    setSelectedDesignFieldId(id);
                    setIsFieldsOpen(true);
                  }} />
              )}
            </div>
          </div>
        </div>

        {iconPickerTabId && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
            onClick={() => { setIconPickerTabId(null); iconPickerTargetRef.current = null; }}
          >
            <div
              className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-gray-200 dark:border-gray-600 flex items-center justify-between">
                <h3 className="font-bold">انتخاب آیکون تب <span className="text-gray-500 font-normal text-sm">({TAB_ICON_OPTIONS.length} آیکون)</span></h3>
                <button
                  type="button"
                  onClick={() => { setIconPickerTabId(null); iconPickerTargetRef.current = null; }}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500"
                >
                  ×
                </button>
              </div>
              <div className="p-4 overflow-y-auto flex-1">
                <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                  {TAB_ICON_OPTIONS.map(opt => {
                    const Icon = opt.Icon;
                    const target = iconPickerTargetRef.current;
                    const tabIdx = target ? target.tabIndex : tabs.findIndex(t => t.id === iconPickerTabId);
                    const isSelected = tabIdx >= 0 && (tabs[tabIdx]?.icon || 'clipboard') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          const tgt = iconPickerTargetRef.current;
                          const iconId = opt.id;
                          if (tgt) {
                            setTabs(prev =>
                              prev.map(t => (t.id === tgt.tabId ? { ...t, icon: iconId } : t))
                            );
                            setIconPickerTabId(null);
                            iconPickerTargetRef.current = null;
                          }
                        }}
                        className={`flex flex-col items-center gap-1 p-3 rounded-xl border-2 transition ${
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-transparent hover:bg-gray-100 dark:hover:bg-gray-700'
                        }`}
                      >
                        <Icon className="w-6 h-6" />
                        <span className="text-[10px] truncate w-full text-center">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <ConfirmModal
        isOpen={!!publishConfirmTarget}
        onClose={() => setPublishConfirmTarget(null)}
        onConfirm={handlePublishConfirm}
        title="انتشار فرم گزارش"
        message={publishConfirmTarget ? `آیا از انتشار فرم «${publishConfirmTarget.title}» اطمینان دارید؟ پس از انتشار، این فرم در صفحه گزارش مربوطه فعال می‌شود و فرم قبلی (در صورت وجود) غیرفعال خواهد شد. برای ذخیره داده‌های گزارش، ممکن است نیاز به اجرای کوئری SQL مربوطه در دیتابیس باشید.` : ''}
        confirmText="بله، انتشار دهم"
        cancelText="انصراف"
        variant="warning"
      />
      {publishResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className={`p-6 ${publishResult.success ? 'bg-green-50 dark:bg-green-900/20' : 'bg-red-50 dark:bg-red-900/20'}`}>
              <div className="flex items-center gap-4">
                <div className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 ${publishResult.success ? 'bg-green-200 dark:bg-green-800' : 'bg-red-200 dark:bg-red-800'}`}>
                  {publishResult.success ? <CheckCircle className="w-8 h-8 text-green-700 dark:text-green-300" /> : <AlertTriangle className="w-8 h-8 text-red-700 dark:text-red-300" />}
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-gray-800 dark:text-white">{publishResult.success ? 'فرم با موفقیت منتشر شد' : 'خطا در انتشار'}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {publishResult.success ? 'فرم اکنون در صفحه گزارش مربوطه فعال است.' : publishResult.error}
                  </p>
                </div>
              </div>
            </div>
            {publishResult.success && publishResult.sql && (
              <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex-1 overflow-auto">
                <p className="text-xs font-bold text-gray-600 dark:text-gray-400 mb-2">کوئری پیشنهادی برای ساخت جدول در دیتابیس:</p>
                <div className="relative">
                  <textarea readOnly value={publishResult.sql} className="w-full min-h-[200px] p-3 text-xs font-mono bg-gray-50 dark:bg-gray-900 border rounded-lg resize-none" />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(publishResult!.sql!);
                        setPublishSqlCopied(true);
                        setTimeout(() => setPublishSqlCopied(false), 2000);
                      } catch { showError('کپی ناموفق'); }
                    }}
                    className="absolute top-2 left-2 p-2 rounded-lg bg-white dark:bg-gray-700 border hover:bg-gray-50 dark:hover:bg-gray-600"
                    title="کپی"
                  >
                    {publishSqlCopied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
            <div className="p-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                type="button"
                onClick={() => setPublishResult(null)}
                className="px-6 py-2.5 rounded-xl bg-primary text-white hover:opacity-90 font-medium"
              >
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
      <DataPage
        title="طراحی فرم گزارش"
        icon={LayoutTemplate}
        data={defs}
        columns={columns}
        isLoading={loading}
        selectedIds={selectedIds}
        onSelect={setSelectedIds}
        onAdd={() => {
          resetForm();
          setIsMetaOpen(true);
          setViewMode('FORM');
        }}
        onReload={loadDefs}
        onEdit={handleEdit}
        onViewDetails={handleView}
        exportName="ReportFormDefinitions"
        publishAction={{ onClick: (row) => setPublishConfirmTarget(row), title: 'انتشار' }}
      />
    </>
  );
};

export default ReportFormDesign;

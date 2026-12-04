import React, { useState, useMemo } from 'react';
import {
  MapPin,
  CalendarDays,
  Users,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle2,
  AlertCircle,
  Download,
  RotateCcw,
  LayoutList,
  CalendarRange,
  X,
  Save,
  UserPlus,
} from 'lucide-react';
import {
  OutreachActivity,
  OutreachCategory,
  OutreachStatus,
} from '../types/portal';
import {
  OUTREACH_CATEGORY_META,
  OUTREACH_STATUS_META,
  OUTREACH_STAFF_SUGGESTIONS,
  OUTREACH_LOCATION_SUGGESTIONS,
  formatThaiShortDateFromISO,
} from '../data/outreachData';
import { THAI_MONTHS, formatMonthKey, formatThaiMonthYear } from '../data/rosterData';

interface OutreachScheduleViewProps {
  activities: OutreachActivity[];
  onSaveActivity: (activity: OutreachActivity) => Promise<void>;
  onDeleteActivity: (activityId: string) => Promise<void>;
  onResetDefaults: () => Promise<void>;
}

export const OutreachScheduleView: React.FC<OutreachScheduleViewProps> = ({
  activities,
  onSaveActivity,
  onDeleteActivity,
  onResetDefaults,
}) => {
  // Filters & View Mode
  const [viewMode, setViewMode] = useState<'monthly' | 'table'>('monthly');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | OutreachCategory>('all');
  const [selectedStaff, setSelectedStaff] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | OutreachStatus>('all');

  // Feedback state
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<OutreachActivity | null>(null);
  const [formYearAD, setFormYearAD] = useState<number>(2026);
  const [formMonth, setFormMonth] = useState<number>(12);
  const [formCategory, setFormCategory] = useState<OutreachCategory>('herbal_unit');
  const [formTitle, setFormTitle] = useState('');
  const [formHasExactDate, setFormHasExactDate] = useState<boolean>(false);
  const [formDateISO, setFormDateISO] = useState('');
  const [formDateLabel, setFormDateLabel] = useState('ยังไม่ระบุวัน');
  const [formLocation, setFormLocation] = useState('');
  const [formStaffNames, setFormStaffNames] = useState<string[]>([]);
  const [customStaffInput, setCustomStaffInput] = useState('');
  const [formStatus, setFormStatus] = useState<OutreachStatus>('pending_date');
  const [formNote, setFormNote] = useState('');
  const [formOrder, setFormOrder] = useState<number>(1);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3200);
  };

  // Distinct monthKeys sorted chronologically
  const availableMonths = useMemo(() => {
    const map = new Map<string, { monthKey: string; yearAD: number; month: number }>();
    activities.forEach((act) => {
      if (!map.has(act.monthKey)) {
        map.set(act.monthKey, {
          monthKey: act.monthKey,
          yearAD: act.yearAD,
          month: act.month,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [activities]);

  // Distinct staff names + defaults
  const allStaffPool = useMemo(() => {
    const set = new Set<string>(OUTREACH_STAFF_SUGGESTIONS);
    activities.forEach((act) => {
      act.staffNames.forEach((name) => {
        if (name.trim()) set.add(name.trim());
      });
    });
    return Array.from(set);
  }, [activities]);

  // Summary counters across entire dataset
  const summaryStats = useMemo(() => {
    const total = activities.length;
    const scheduled = activities.filter((a) => a.status === 'scheduled').length;
    const pending = activities.filter((a) => a.status === 'pending_date').length;
    const completed = activities.filter((a) => a.status === 'completed').length;

    const workloadMap = new Map<string, number>();
    activities.forEach((act) => {
      act.staffNames.forEach((name) => {
        const clean = name.trim();
        if (clean) {
          workloadMap.set(clean, (workloadMap.get(clean) || 0) + 1);
        }
      });
    });

    const staffCounts = Array.from(workloadMap.entries()).sort((a, b) => b[1] - a[1]);

    return { total, scheduled, pending, completed, staffCounts };
  }, [activities]);

  // Filtered activities
  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((act) => {
      if (selectedMonthKey !== 'all' && act.monthKey !== selectedMonthKey) return false;
      if (selectedCategory !== 'all' && act.category !== selectedCategory) return false;
      if (selectedStatus !== 'all' && act.status !== selectedStatus) return false;
      if (selectedStaff !== 'all' && !act.staffNames.includes(selectedStaff)) return false;

      if (!q) return true;
      return (
        act.title.toLowerCase().includes(q) ||
        act.location.toLowerCase().includes(q) ||
        act.dateLabel.toLowerCase().includes(q) ||
        (act.note || '').toLowerCase().includes(q) ||
        act.staffNames.some((s) => s.toLowerCase().includes(q)) ||
        formatThaiMonthYear(act.yearAD, act.month).toLowerCase().includes(q)
      );
    });
  }, [
    activities,
    searchQuery,
    selectedMonthKey,
    selectedCategory,
    selectedStaff,
    selectedStatus,
  ]);

  // Group filtered items by monthKey for monthly view
  const groupedByMonth = useMemo(() => {
    const groups = new Map<
      string,
      { monthKey: string; yearAD: number; month: number; items: OutreachActivity[] }
    >();
    filteredActivities.forEach((act) => {
      const existing = groups.get(act.monthKey);
      if (existing) {
        existing.items.push(act);
      } else {
        groups.set(act.monthKey, {
          monthKey: act.monthKey,
          yearAD: act.yearAD,
          month: act.month,
          items: [act],
        });
      }
    });
    return Array.from(groups.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  }, [filteredActivities]);

  const openCreateModal = (presetYearAD?: number, presetMonth?: number) => {
    const defaultYear = presetYearAD ?? 2026;
    const defaultMonth = presetMonth ?? 12;
    const targetMonthKey = formatMonthKey(defaultYear, defaultMonth);
    const sameMonthCount = activities.filter((a) => a.monthKey === targetMonthKey).length;

    setEditingActivity(null);
    setFormYearAD(defaultYear);
    setFormMonth(defaultMonth);
    setFormCategory('herbal_unit');
    setFormTitle(OUTREACH_CATEGORY_META.herbal_unit.defaultTitle);
    setFormHasExactDate(false);
    setFormDateISO('');
    setFormDateLabel('ยังไม่ระบุวัน');
    setFormLocation('Wellness center');
    setFormStaffNames(['ภก.ศักดิ์ชาย']);
    setCustomStaffInput('');
    setFormStatus('pending_date');
    setFormNote('');
    setFormOrder(sameMonthCount + 1);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (activity: OutreachActivity) => {
    setEditingActivity(activity);
    setFormYearAD(activity.yearAD);
    setFormMonth(activity.month);
    setFormCategory(activity.category);
    setFormTitle(activity.title);
    const hasIso = Boolean(activity.dateISO);
    setFormHasExactDate(hasIso);
    setFormDateISO(activity.dateISO || '');
    setFormDateLabel(activity.dateLabel || 'ยังไม่ระบุวัน');
    setFormLocation(activity.location || '');
    setFormStaffNames([...activity.staffNames]);
    setCustomStaffInput('');
    setFormStatus(activity.status);
    setFormNote(activity.note || '');
    setFormOrder(activity.order ?? 1);
    setFormError('');
    setIsModalOpen(true);
  };

  const handleCategoryChange = (nextCategory: OutreachCategory) => {
    const previousDefault = OUTREACH_CATEGORY_META[formCategory].defaultTitle;
    setFormCategory(nextCategory);
    if (!formTitle.trim() || formTitle.trim() === previousDefault) {
      setFormTitle(OUTREACH_CATEGORY_META[nextCategory].defaultTitle);
    }
    if (nextCategory === 'one_day_care' || nextCategory === 'shoe_fitting') {
      if (!formLocation.trim() || formLocation.trim() === 'รอระบุพื้นที่') {
        setFormLocation('Wellness center');
      }
    }
  };

  const handleDateISOChange = (nextISO: string) => {
    setFormDateISO(nextISO);
    if (nextISO) {
      setFormHasExactDate(true);
      setFormDateLabel(formatThaiShortDateFromISO(nextISO));
      const match = nextISO.match(/^(\d{4})-(\d{2})-\d{2}$/);
      if (match) {
        setFormYearAD(Number(match[1]));
        setFormMonth(Number(match[2]));
      }
      if (formStatus === 'pending_date') {
        setFormStatus('scheduled');
      }
    }
  };

  const toggleStaffInForm = (name: string) => {
    setFormStaffNames((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleAddCustomStaff = () => {
    const clean = customStaffInput.trim();
    if (!clean) return;
    if (!formStaffNames.includes(clean)) {
      setFormStaffNames((prev) => [...prev, clean]);
    }
    setCustomStaffInput('');
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!formTitle.trim()) {
      setFormError('กรุณาระบุชื่อกิจกรรมหรือรายการออกหน่วย');
      return;
    }

    const finalDateISO = formHasExactDate ? formDateISO.trim() : '';
    const finalDateLabel = formHasExactDate
      ? formDateISO
        ? formatThaiShortDateFromISO(formDateISO)
        : formDateLabel.trim() || 'ยังไม่ระบุวัน'
      : formDateLabel.trim() || 'ยังไม่ระบุวัน';

    const monthKey = formatMonthKey(formYearAD, formMonth);

    const payload: OutreachActivity = {
      id: editingActivity?.id || `outreach-${Date.now()}`,
      monthKey,
      yearAD: formYearAD,
      month: formMonth,
      category: formCategory,
      title: formTitle.trim().slice(0, 200),
      dateISO: finalDateISO,
      dateLabel: finalDateLabel.slice(0, 100),
      location: (formLocation.trim() || 'รอระบุพื้นที่').slice(0, 200),
      staffNames: formStaffNames.slice(0, 20),
      status: formStatus,
      note: formNote.trim().slice(0, 500),
      order: formOrder,
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    try {
      await onSaveActivity(payload);
      setIsModalOpen(false);
      showToast(
        editingActivity ? 'บันทึกการแก้ไขตารางออกหน่วยแล้ว' : 'เพิ่มกิจกรรมออกหน่วยลงแผนเรียบร้อยแล้ว'
      );
    } catch {
      setFormError('เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSaving(false);
    }
  };

  const handleInlineStatusChange = async (
    activity: OutreachActivity,
    nextStatus: OutreachStatus
  ) => {
    setErrorMsg('');
    setUpdatingId(activity.id);
    try {
      await onSaveActivity({
        ...activity,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      showToast(`อัปเดตสถานะ "${activity.title}" เป็น ${OUTREACH_STATUS_META[nextStatus].label}`);
    } catch {
      setErrorMsg('ไม่สามารถอัปเดตสถานะได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (activity: OutreachActivity) => {
    if (!confirm(`ต้องการลบ "${activity.title}" (${formatThaiMonthYear(activity.yearAD, activity.month)}) หรือไม่?`)) {
      return;
    }
    setErrorMsg('');
    setUpdatingId(activity.id);
    try {
      await onDeleteActivity(activity.id);
      showToast('ลบรายการออกจากตารางแล้ว');
    } catch {
      setErrorMsg('ไม่สามารถลบรายการได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => `"${(val || '').replace(/"/g, '""')}"`;
    const headers = [
      'เดือน/ปี',
      'ประเภทกิจกรรม',
      'กิจกรรม',
      'วันที่ปฏิบัติงาน',
      'สถานที่',
      'ผู้ปฏิบัติงาน',
      'สถานะ',
      'หมายเหตุ',
    ];
    const rows = filteredActivities.map((act) => [
      formatThaiMonthYear(act.yearAD, act.month),
      OUTREACH_CATEGORY_META[act.category].label,
      act.title,
      act.dateLabel,
      act.location,
      act.staffNames.join(' + '),
      OUTREACH_STATUS_META[act.status].label,
      act.note || '',
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `outreach_wellness_schedule_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedMonthKey !== 'all' ||
    selectedCategory !== 'all' ||
    selectedStaff !== 'all' ||
    selectedStatus !== 'all';

  return (
    <div className="space-y-6">
      {/* Feedback Toast */}
      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg('')}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-700"
            aria-label="ปิดการแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Header & Primary Actions */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white/88 backdrop-blur-md border border-[#1E223D]/10 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#1E223D] text-[#E6D5B7] flex items-center justify-center shrink-0 shadow-sm">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#1E223D]">
                แผนปฏิบัติงาน & ตารางเวรออกหน่วย (Wellness Center)
              </h3>
              <p className="text-xs sm:text-sm text-[#4B5277]">
                กิจกรรมตามนโยบายเศรษฐกิจสุขภาพสร้างรายได้ · เพิ่ม แก้ไขวัน-สถานที่ และปรับผู้ปฏิบัติงานได้ตลอดเวลา
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex p-1 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/10">
              <button
                type="button"
                onClick={() => setViewMode('monthly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'monthly'
                    ? 'bg-[#1E223D] text-white shadow-2xs'
                    : 'text-[#4B5277] hover:text-[#1E223D]'
                }`}
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span>รายเดือน</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === 'table'
                    ? 'bg-[#1E223D] text-white shadow-2xs'
                    : 'text-[#4B5277] hover:text-[#1E223D]'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>ตารางรวม</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] border border-[#1E223D]/10 text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#F54F1B]" />
              <span>ส่งออก CSV</span>
            </button>

            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-4 py-2 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-md shadow-[#F54F1B]/20 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มกิจกรรมออกหน่วย</span>
            </button>
          </div>
        </div>

        {/* Clean Key Metrics Strip + Staff Workload Filter Strip */}
        <div className="pt-4 border-t border-[#1E223D]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4B5277]">
            <div>
              ทั้งหมด <strong className="text-[#1E223D] font-bold tabular-nums">{summaryStats.total}</strong> งาน
            </div>
            <span aria-hidden="true">·</span>
            <div>
              กำหนดวันแล้ว{' '}
              <strong className="text-sky-700 font-bold tabular-nums">{summaryStats.scheduled}</strong>
            </div>
            <span aria-hidden="true">·</span>
            <div>
              รอกำหนดวัน{' '}
              <strong className="text-amber-700 font-bold tabular-nums">{summaryStats.pending}</strong>
            </div>
            <span aria-hidden="true">·</span>
            <div>
              ดำเนินการแล้ว{' '}
              <strong className="text-emerald-700 font-bold tabular-nums">{summaryStats.completed}</strong>
            </div>
          </div>

          {/* Interactive Staff Workload Quick-Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#4B5277] mr-1">กรองรายคน:</span>
            <button
              type="button"
              onClick={() => setSelectedStaff('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedStaff === 'all'
                  ? 'bg-[#1E223D] text-white'
                  : 'bg-[#F4EFE6] text-[#4B5277] hover:text-[#1E223D]'
              }`}
            >
              ทุกคน
            </button>
            {summaryStats.staffCounts.map(([name, count]) => (
              <button
                key={name}
                type="button"
                onClick={() => setSelectedStaff(selectedStaff === name ? 'all' : name)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  selectedStaff === name
                    ? 'bg-[#F54F1B] text-white'
                    : 'bg-[#F4EFE6] text-[#1E223D] hover:bg-[#E6D5B7]'
                }`}
              >
                {name} ({count})
              </button>
            ))}
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#4B5277] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหากิจกรรม สถานที่ ชื่อเจ้าหน้าที่..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs text-[#1E223D] placeholder:text-[#4B5277]/70 outline-none focus:border-[#F54F1B]"
            />
          </div>

          <select
            value={selectedMonthKey}
            onChange={(e) => setSelectedMonthKey(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs font-medium text-[#1E223D] outline-none cursor-pointer"
            aria-label="กรองตามเดือน"
          >
            <option value="all">ทุกเดือน ({activities.length} กิจกรรม)</option>
            {availableMonths.map((m) => (
              <option key={m.monthKey} value={m.monthKey}>
                {formatThaiMonthYear(m.yearAD, m.month)}
              </option>
            ))}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as 'all' | OutreachCategory)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs font-medium text-[#1E223D] outline-none cursor-pointer"
            aria-label="กรองตามประเภทกิจกรรม"
          >
            <option value="all">ทุกประเภทกิจกรรม</option>
            {(Object.keys(OUTREACH_CATEGORY_META) as OutreachCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {OUTREACH_CATEGORY_META[cat].label}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as 'all' | OutreachStatus)}
            className="px-3 py-2 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs font-medium text-[#1E223D] outline-none cursor-pointer"
            aria-label="กรองตามสถานะ"
          >
            <option value="all">ทุกสถานะ</option>
            {(Object.keys(OUTREACH_STATUS_META) as OutreachStatus[]).map((st) => (
              <option key={st} value={st}>
                {OUTREACH_STATUS_META[st].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content Area: Empty vs Monthly View vs Table View */}
      {filteredActivities.length === 0 ? (
        <div className="py-14 px-6 text-center rounded-3xl bg-white/88 border border-[#1E223D]/10 space-y-3 shadow-xs">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1E223D]/5 text-[#1E223D] flex items-center justify-center">
            <CalendarDays className="w-6 h-6" />
          </div>
          <h4 className="text-base font-bold text-[#1E223D]">
            {hasActiveFilters
              ? 'ไม่พบรายการออกหน่วยที่ตรงกับเงื่อนไขที่เลือก'
              : 'ยังไม่มีรายการในตารางเวรออกหน่วย'}
          </h4>
          <p className="text-xs sm:text-sm text-[#4B5277] max-w-md mx-auto">
            {hasActiveFilters
              ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหาเพื่อดูแผนปฏิบัติงานทั้งหมด'
              : 'เริ่มต้นโดยเพิ่มกิจกรรมออกหน่วยใหม่ หรือคืนค่าแผนปฏิบัติงาน Wellness Center ตั้งต้น'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedMonthKey('all');
                  setSelectedCategory('all');
                  setSelectedStaff('all');
                  setSelectedStatus('all');
                }}
                className="px-4 py-2 rounded-xl bg-[#1E223D] text-white text-xs font-semibold hover:bg-[#2A3159] transition-colors"
              >
                แสดงกิจกรรมทั้งหมด
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="px-4 py-2 rounded-xl bg-[#F54F1B] text-white text-xs font-bold hover:bg-[#e04514] transition-colors"
              >
                + เพิ่มกิจกรรมแรก
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'monthly' ? (
        /* Monthly Grouped Board */
        <div className="space-y-5">
          {groupedByMonth.map((group) => (
            <section
              key={group.monthKey}
              className="rounded-2xl bg-white/90 border border-[#1E223D]/10 shadow-xs overflow-hidden"
            >
              {/* Month Group Header */}
              <div className="px-5 py-3.5 bg-[#F9F5EE] border-b border-[#1E223D]/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CalendarDays className="w-4 h-4 text-[#F54F1B] shrink-0" />
                  <h4 className="text-sm sm:text-base font-bold text-[#1E223D] truncate">
                    {formatThaiMonthYear(group.yearAD, group.month)}
                  </h4>
                  <span className="text-xs text-[#4B5277] tabular-nums shrink-0">
                    · {group.items.length} กิจกรรม
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openCreateModal(group.yearAD, group.month)}
                  className="text-xs font-semibold text-[#F54F1B] hover:text-[#1E223D] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มในเดือนนี้</span>
                </button>
              </div>

              {/* Month Activity Rows */}
              <div className="divide-y divide-[#1E223D]/8">
                {group.items.map((act) => {
                  const catMeta = OUTREACH_CATEGORY_META[act.category];
                  const statusMeta = OUTREACH_STATUS_META[act.status];
                  const isBusy = updatingId === act.id;

                  return (
                    <div
                      key={act.id}
                      className="px-5 py-4 hover:bg-[#F9F5EE]/60 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          <span className={`font-bold ${catMeta.textColor}`}>
                            {catMeta.label}
                          </span>
                          <span className="text-[#1E223D]/25" aria-hidden="true">·</span>
                          <span
                            className={`font-semibold tabular-nums ${
                              act.dateISO ? 'text-[#1E223D]' : 'text-amber-700'
                            }`}
                          >
                            {act.dateLabel}
                          </span>
                          <span className="text-[#1E223D]/25" aria-hidden="true">·</span>
                          <span className="text-[#4B5277] font-medium">
                            ณ {act.location || 'รอระบุพื้นที่'}
                          </span>
                        </div>

                        <h5 className="text-sm sm:text-base font-bold text-[#1E223D]">
                          {act.title}
                        </h5>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5277]">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#1E223D]">
                            <Users className="w-3.5 h-3.5 text-[#F54F1B] shrink-0" />
                            <span>
                              {act.staffNames.length > 0
                                ? act.staffNames.join(' + ')
                                : 'ยังไม่ระบุผู้ปฏิบัติงาน'}
                            </span>
                          </span>
                          {act.note && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#4B5277]">{act.note}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Controls: Inline Status Selector + Edit + Delete */}
                      <div className="flex items-center justify-end gap-2 shrink-0">
                        <select
                          value={act.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            handleInlineStatusChange(act, e.target.value as OutreachStatus)
                          }
                          aria-label={`เปลี่ยนสถานะ ${act.title}`}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold outline-none cursor-pointer disabled:opacity-50 ${statusMeta.colorClass}`}
                        >
                          {(Object.keys(OUTREACH_STATUS_META) as OutreachStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {OUTREACH_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => openEditModal(act)}
                          disabled={isBusy}
                          className="px-3 py-1.5 rounded-lg bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-[#F54F1B]" />
                          <span>แก้ไข</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(act)}
                          disabled={isBusy}
                          className="p-1.5 rounded-lg text-[#4B5277] hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                          title="ลบรายการ"
                          aria-label={`ลบ ${act.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        /* High-Density Table View */
        <div className="rounded-2xl bg-white/95 border border-[#1E223D]/10 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#1E223D] text-white">
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">เดือน / ปี</th>
                  <th className="py-3 px-4 font-semibold">กิจกรรม</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">วันที่</th>
                  <th className="py-3 px-4 font-semibold">สถานที่</th>
                  <th className="py-3 px-4 font-semibold">ผู้ปฏิบัติงาน</th>
                  <th className="py-3 px-4 font-semibold whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 font-semibold text-right whitespace-nowrap">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E223D]/8">
                {filteredActivities.map((act) => {
                  const catMeta = OUTREACH_CATEGORY_META[act.category];
                  const statusMeta = OUTREACH_STATUS_META[act.status];
                  const isBusy = updatingId === act.id;

                  return (
                    <tr key={act.id} className="hover:bg-[#F9F5EE]/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#1E223D] whitespace-nowrap tabular-nums">
                        {formatThaiMonthYear(act.yearAD, act.month)}
                      </td>
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="font-bold text-[#1E223D]">{act.title}</div>
                        <div className={`text-[11px] font-medium ${catMeta.textColor}`}>
                          {catMeta.label}
                        </div>
                        {act.note && (
                          <div className="text-[11px] text-[#4B5277] mt-0.5">{act.note}</div>
                        )}
                      </td>
                      <td
                        className={`py-3 px-4 whitespace-nowrap tabular-nums font-medium ${
                          act.dateISO ? 'text-[#1E223D]' : 'text-amber-700'
                        }`}
                      >
                        {act.dateLabel}
                      </td>
                      <td className="py-3 px-4 text-[#4B5277] min-w-[140px]">
                        {act.location || 'รอระบุพื้นที่'}
                      </td>
                      <td className="py-3 px-4 text-[#1E223D] font-medium min-w-[170px]">
                        {act.staffNames.length > 0 ? act.staffNames.join(' + ') : '-'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <select
                          value={act.status}
                          disabled={isBusy}
                          onChange={(e) =>
                            handleInlineStatusChange(act, e.target.value as OutreachStatus)
                          }
                          className={`px-2 py-1 rounded-lg border text-[11px] font-semibold outline-none cursor-pointer ${statusMeta.colorClass}`}
                        >
                          {(Object.keys(OUTREACH_STATUS_META) as OutreachStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {OUTREACH_STATUS_META[st].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(act)}
                            className="p-1.5 rounded-lg text-[#4B5277] hover:text-[#1E223D] hover:bg-[#F4EFE6] transition-colors"
                            title="แก้ไข"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(act)}
                            className="p-1.5 rounded-lg text-[#4B5277] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="ลบ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Guidance Footer Note & Restore Plan Option */}
      <div className="p-4 rounded-2xl bg-white/75 border border-[#1E223D]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#4B5277]">
        <div className="space-y-0.5">
          <p className="font-semibold text-[#1E223D]">
            เจ้าหน้าที่ปฏิบัติงาน หัวหน้ากลุ่มงานจะกำหนดโดยพิจารณาจากการลาพักผ่อนล่วงหน้า
          </p>
          <p>
            หมายเหตุ: แผนปฏิบัติงานอาจมีการปรับเปลี่ยนจำนวนครั้ง วัน หรือสถานที่ตามสถานการณ์จริง
          </p>
        </div>

        <button
          type="button"
          disabled={isResetting}
          onClick={async () => {
            if (
              confirm(
                'ต้องการคืนค่าตารางเวรออกหน่วยทั้งหมดกลับเป็นแผน Wellness Center ปีงบฯ 2570 ตั้งต้นหรือไม่?'
              )
            ) {
              setIsResetting(true);
              try {
                await onResetDefaults();
                showToast('คืนค่าแผนออกหน่วยตั้งต้นเรียบร้อยแล้ว');
              } catch {
                setErrorMsg('ไม่สามารถคืนค่าตั้งต้นได้ กรุณาลองใหม่อีกครั้ง');
              } finally {
                setIsResetting(false);
              }
            }
          }}
          className="px-3 py-1.5 rounded-lg bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] text-[11px] font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{isResetting ? 'กำลังคืนค่า...' : 'คืนค่าแผนตั้งต้น'}</span>
        </button>
      </div>

      {/* Add / Edit Activity Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1E223D]/60 backdrop-blur-md">
          <div className="w-full max-w-2xl max-h-[92vh] rounded-3xl bg-white border border-[#1E223D]/15 shadow-2xl flex flex-col overflow-hidden text-[#1E223D]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#1E223D] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F54F1B] flex items-center justify-center text-white shrink-0">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {editingActivity ? 'แก้ไขรายการเวรออกหน่วย' : 'เพิ่มกิจกรรมเวรออกหน่วยใหม่'}
                  </h3>
                  <p className="text-xs text-[#E6D5B7]">
                    กำหนดวัน สถานที่ และรายชื่อเจ้าหน้าที่ผู้รับผิดชอบ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form onSubmit={handleSaveForm} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Month + Year BE */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">เดือน *</label>
                  <select
                    value={formMonth}
                    onChange={(e) => setFormMonth(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  >
                    {THAI_MONTHS.map((mName, idx) => (
                      <option key={mName} value={idx + 1}>
                        {mName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">ปี พ.ศ. *</label>
                  <select
                    value={formYearAD}
                    onChange={(e) => setFormYearAD(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B] tabular-nums"
                  >
                    {[2026, 2027, 2028].map((yr) => (
                      <option key={yr} value={yr}>
                        พ.ศ. {yr + 543}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category + Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">ประเภทกิจกรรม *</label>
                  <select
                    value={formCategory}
                    onChange={(e) => handleCategoryChange(e.target.value as OutreachCategory)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  >
                    {(Object.keys(OUTREACH_CATEGORY_META) as OutreachCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {OUTREACH_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">สถานะ *</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as OutreachStatus)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  >
                    {(Object.keys(OUTREACH_STATUS_META) as OutreachStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {OUTREACH_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Activity Title */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1E223D]">ชื่อกิจกรรม / รายการ *</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="เช่น ออกหน่วยจ่ายยาสมุนไพร หรือ กิจกรรม One day care 2 วัน"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                />
              </div>

              {/* Exact Date vs Pending Date */}
              <div className="p-3.5 rounded-2xl bg-[#F9F5EE] border border-[#1E223D]/10 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E223D]">วันปฏิบัติงาน</span>
                  <div className="inline-flex p-1 rounded-xl bg-white border border-[#1E223D]/10">
                    <button
                      type="button"
                      onClick={() => {
                        setFormHasExactDate(false);
                        setFormDateISO('');
                        setFormDateLabel('ยังไม่ระบุวัน');
                        if (formStatus === 'scheduled') setFormStatus('pending_date');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        !formHasExactDate
                          ? 'bg-[#1E223D] text-white'
                          : 'text-[#4B5277] hover:text-[#1E223D]'
                      }`}
                    >
                      ยังไม่ระบุวัน
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormHasExactDate(true);
                        if (formStatus === 'pending_date') setFormStatus('scheduled');
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        formHasExactDate
                          ? 'bg-[#F54F1B] text-white'
                          : 'text-[#4B5277] hover:text-[#1E223D]'
                      }`}
                    >
                      กำหนดวันที่แน่นอน
                    </button>
                  </div>
                </div>

                {formHasExactDate ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="date"
                      value={formDateISO}
                      onChange={(e) => handleDateISOChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B] tabular-nums"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      value={formDateLabel}
                      onChange={(e) => setFormDateLabel(e.target.value)}
                      placeholder="ข้อความวันที่แสดงผล เช่น 15 ธ.ค. 2569"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                    />
                  </div>
                ) : (
                  <input
                    type="text"
                    maxLength={100}
                    value={formDateLabel}
                    onChange={(e) => setFormDateLabel(e.target.value)}
                    placeholder="เช่น ยังไม่ระบุวัน หรือ รอนัดหมายพื้นที่"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  />
                )}
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1E223D]">สถานที่ปฏิบัติงาน</label>
                <input
                  type="text"
                  maxLength={200}
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="เช่น Wellness center, รร.ห้วยเกิ้งพิท, เทศบาลตำบล..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {OUTREACH_LOCATION_SUGGESTIONS.map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setFormLocation(loc)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                        formLocation === loc
                          ? 'bg-[#1E223D] text-white'
                          : 'bg-[#F4EFE6] text-[#4B5277] hover:text-[#1E223D]'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Assigned Staff Multi-Select */}
              <div className="p-3.5 rounded-2xl bg-[#F9F5EE] border border-[#1E223D]/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1E223D]">
                    เจ้าหน้าที่ปฏิบัติงาน ({formStaffNames.length} คน)
                  </span>
                  <span className="text-[11px] text-[#4B5277]">คลิกเพื่อเลือกหรือยกเลิก</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...allStaffPool, ...formStaffNames])).map((name) => {
                    const selected = formStaffNames.includes(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => toggleStaffInForm(name)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          selected
                            ? 'bg-[#F54F1B] text-white shadow-2xs'
                            : 'bg-white border border-[#1E223D]/12 text-[#1E223D] hover:bg-[#E6D5B7]'
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={customStaffInput}
                    onChange={(e) => setCustomStaffInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomStaff();
                      }
                    }}
                    placeholder="เพิ่มชื่อเจ้าหน้าที่อื่น เช่น ภญ. ..."
                    className="flex-1 px-3 py-1.5 rounded-xl bg-white border border-[#1E223D]/12 text-xs outline-none focus:border-[#F54F1B]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomStaff}
                    className="px-3 py-1.5 rounded-xl bg-[#1E223D] hover:bg-[#2A3159] text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>เพิ่มชื่อ</span>
                  </button>
                </div>
              </div>

              {/* Optional Note */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#1E223D]">หมายเหตุเพิ่มเติม</label>
                <input
                  type="text"
                  maxLength={500}
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="เช่น จำนวนผู้รับบริการ อุปกรณ์ หรือการสลับเวร"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                />
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-[#1E223D]/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-4 h-4" />
                  <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกตารางออกหน่วย'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

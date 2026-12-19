import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Archive,
  ArrowRightCircle,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FolderCheck,
  Lock,
  MessageSquare,
  Phone,
  RotateCcw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordAuditLog } from '../../services/auditService';
import {
  findAutoCloseEligibleEnquiries,
  getEnquiryDisplayBadge,
  isEnquiryClosed,
  isEnquiryConverted,
  normalizeEnquiryRecord,
  runClientEnquiryAutoClose,
} from '../../services/enquiryLifecycle';
import {
  classifyEnquiryCategory,
  getEnquiryCategoryMeta,
  getEnquiryPmsEligibility,
  type EnquiryCategory,
} from '../../utils/enquiryClassification';
import type { RolePermissions } from '../../utils/rbac';
import { buildWhatsAppUrl } from '../../utils/whatsapp';
import type { EnquiryRecord, EnquiryStatus, StaffRole } from '../../types/admin';

function normalizeGuestWhatsAppDigits(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.length >= 8 ? digits : '';
}

interface EnquiriesInboxTabProps {
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  permissions: RolePermissions;
  onConvertEnquiryToPms: (enq: EnquiryRecord) => void;
  onOpenPmsBooking?: (bookingId: string) => void;
}

type InboxBucket = 'active' | 'closed' | 'all';
type SortOrder = 'newest' | 'oldest' | 'checkin_asc' | 'name_asc';

const WORKFLOW_SUB_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All Workflows' },
  { value: 'new', label: 'Enquiry Received' },
  { value: 'whatsapp_handoff', label: 'WA Handoff Opened' },
  { value: 'contacted', label: 'Staff Contacted' },
  { value: 'follow_up', label: 'Follow-Up Due' },
  { value: 'converted', label: 'Converted to PMS Booking' },
  { value: 'closed_inactive', label: 'Closed — Inactive' },
  { value: 'closed_manual', label: 'Closed Manually' },
  { value: 'rejected', label: 'Rejected / Not Proceeding' },
];

const ACTIVE_EDIT_STATUS_OPTIONS: { value: EnquiryStatus; label: string }[] = [
  { value: 'enquiry_received', label: 'Enquiry Received' },
  { value: 'whatsapp_handoff_initiated', label: 'WA Handoff Initiated' },
  { value: 'staff_contacted', label: 'Staff Contacted' },
  { value: 'follow_up_required', label: 'Follow-Up Required' },
  { value: 'closed', label: 'Closed Manually' },
  { value: 'archived', label: 'Archived' },
];

export function EnquiriesInboxTab({
  isCloudAuthed,
  actorEmail,
  actorRole,
  permissions,
  onConvertEnquiryToPms,
  onOpenPmsBooking,
}: EnquiriesInboxTabProps) {
  const { settings } = useSiteContent();

  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [bucket, setBucket] = useState<InboxBucket>('active');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EnquiryCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [workflowFilter, setWorkflowFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryRecord | null>(null);

  const [editStatus, setEditStatus] = useState<EnquiryStatus>('enquiry_received');
  const [editAssigned, setEditAssigned] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editKeepOpen, setEditKeepOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [runningAutoClose, setRunningAutoClose] = useState(false);

  useEffect(() => {
    if (!isCloudAuthed) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(250));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: EnquiryRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(normalizeEnquiryRecord(docSnap.id, docSnap.data() as Record<string, unknown>));
        });
        setEnquiries(list);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message || 'Unable to load cloud enquiries.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [isCloudAuthed]);

  useEffect(() => {
    if (!selectedEnquiry) return;
    const latest = enquiries.find((e) => e.id === selectedEnquiry.id);
    if (latest) {
      setSelectedEnquiry(latest);
    }
  }, [enquiries, selectedEnquiry]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedEnquiry(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const autoCloseEnabled = settings.enquiryAutoCloseEnabled ?? true;
  const autoCloseDays: 2 | 3 = settings.enquiryAutoCloseDays === 2 ? 2 : 3;

  const autoCloseEligible = useMemo(
    () =>
      findAutoCloseEligibleEnquiries(enquiries, {
        enabled: autoCloseEnabled,
        days: autoCloseDays,
      }),
    [autoCloseDays, autoCloseEnabled, enquiries]
  );

  const counts = useMemo(() => {
    let active = 0;
    let closed = 0;
    let converted = 0;
    let autoClosed = 0;
    for (const enq of enquiries) {
      if (isEnquiryClosed(enq)) {
        closed += 1;
        if (isEnquiryConverted(enq)) converted += 1;
        if (enq.workflowStatus === 'closed_inactive') autoClosed += 1;
      } else {
        active += 1;
      }
    }
    return { active, closed, converted, autoClosed, total: enquiries.length };
  }, [enquiries]);

  const categoryCounts = useMemo(() => {
    const countsByCat: Record<EnquiryCategory, number> = {
      room: 0,
      banquet: 0,
      dining: 0,
      general: 0,
      unknown: 0,
    };
    for (const enq of enquiries) {
      countsByCat[classifyEnquiryCategory(enq)] += 1;
    }
    return countsByCat;
  }, [enquiries]);

  const enquiryTypes = useMemo(
    () =>
      Array.from(
        new Set(enquiries.map((e) => e.enquiryType || 'Unclassified Enquiry'))
      ).sort(),
    [enquiries]
  );

  const filteredEnquiries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = enquiries.filter((enq) => {
      const closed = isEnquiryClosed(enq);
      if (bucket === 'active' && closed) return false;
      if (bucket === 'closed' && !closed) return false;
      if (categoryFilter !== 'all' && classifyEnquiryCategory(enq) !== categoryFilter) {
        return false;
      }
      if (workflowFilter !== 'all' && enq.workflowStatus !== workflowFilter) return false;
      const effectiveType = enq.enquiryType || 'Unclassified Enquiry';
      if (typeFilter !== 'all' && effectiveType !== typeFilter) return false;
      const createdDay = enq.createdAt.slice(0, 10);
      if (dateFrom && createdDay < dateFrom) return false;
      if (dateTo && createdDay > dateTo) return false;
      if (!q) return true;
      return (
        enq.fullName.toLowerCase().includes(q) ||
        enq.mobileNumber.toLowerCase().includes(q) ||
        enq.reference.toLowerCase().includes(q) ||
        (enq.convertedBookingReference || enq.linkedBookingRef || '').toLowerCase().includes(q) ||
        enq.summary.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sortOrder === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sortOrder === 'name_asc') return a.fullName.localeCompare(b.fullName);
      if (sortOrder === 'checkin_asc') {
        return (a.checkInDate || '9999-12-31').localeCompare(b.checkInDate || '9999-12-31');
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [
    bucket,
    categoryFilter,
    dateFrom,
    dateTo,
    enquiries,
    searchTerm,
    sortOrder,
    typeFilter,
    workflowFilter,
  ]);

  const openDrawer = (enq: EnquiryRecord) => {
    setSelectedEnquiry(enq);
    setEditStatus(enq.status);
    setEditAssigned(enq.assignedStaff || '');
    setEditFollowUp(enq.followUpDate || '');
    setEditNotes(enq.staffNotes || '');
    setEditKeepOpen(Boolean(enq.keepOpen));
    setErrorMsg('');
    setStatusMessage('');
  };

  const handleRunAutoClose = async () => {
    if (runningAutoClose || !isCloudAuthed) return;
    setRunningAutoClose(true);
    setErrorMsg('');
    setStatusMessage('');
    try {
      const res = await runClientEnquiryAutoClose({
        enquiries,
        autoCloseEnabled,
        autoCloseDays,
        actorEmail,
        actorRole,
      });
      if (res.closedCount === 0) {
        setStatusMessage('No unconverted enquiries exceeded the inactivity threshold.');
      } else {
        setStatusMessage(
          `Automatically closed ${res.closedCount} inactive enquiry(s) (${autoCloseDays}-day rule).`
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run automatic enquiry closure.');
    } finally {
      setRunningAutoClose(false);
    }
  };

  const handleSaveEnquiry = async (
    mode: 'save' | 'close_manual' | 'reject' | 'archive' | 'reopen' = 'save'
  ) => {
    if (!selectedEnquiry || saving) return;
    const converted = isEnquiryConverted(selectedEnquiry);

    if (converted && mode !== 'save') {
      setErrorMsg(
        'Converted enquiries are permanently linked to a PMS booking and cannot be closed manually or reopened.'
      );
      return;
    }

    setSaving(true);
    setErrorMsg('');
    setStatusMessage('');

    const nowIso = new Date().toISOString();
    const baseUpdate: Record<string, unknown> = {
      staffNotes: editNotes.trim().slice(0, 800),
      assignedStaff: editAssigned.trim().slice(0, 120),
      followUpDate: editFollowUp.trim().slice(0, 20),
      keepOpen: editKeepOpen,
      lastActivityAt: nowIso,
      updatedAt: serverTimestamp(),
    };

    let auditAction = 'enquiry_updated';
    let summaryDesc = '';

    if (mode === 'reopen') {
      baseUpdate.status = 'staff_contacted';
      baseUpdate.workflowStatus = 'contacted';
      baseUpdate.isClosed = false;
      baseUpdate.closedReason = deleteField();
      baseUpdate.closedAt = deleteField();
      auditAction = 'enquiry_reopened';
      summaryDesc = 'Reopened closed enquiry back to Active queue';
    } else if (mode === 'close_manual') {
      baseUpdate.status = 'closed';
      baseUpdate.workflowStatus = 'closed_manual';
      baseUpdate.isClosed = true;
      baseUpdate.closedReason = 'manual_close';
      baseUpdate.closedAt = nowIso;
      baseUpdate.keepOpen = false;
      auditAction = 'enquiry_closed_manual';
      summaryDesc = 'Closed manually by staff';
    } else if (mode === 'reject') {
      baseUpdate.status = 'closed';
      baseUpdate.workflowStatus = 'rejected';
      baseUpdate.isClosed = true;
      baseUpdate.closedReason = 'rejected';
      baseUpdate.closedAt = nowIso;
      baseUpdate.keepOpen = false;
      auditAction = 'enquiry_rejected';
      summaryDesc = 'Marked Rejected / Not Proceeding';
    } else if (mode === 'archive') {
      baseUpdate.status = 'archived';
      baseUpdate.workflowStatus = 'closed_manual';
      baseUpdate.isClosed = true;
      baseUpdate.closedReason = 'archived';
      baseUpdate.closedAt = nowIso;
      baseUpdate.keepOpen = false;
      auditAction = 'enquiry_archived';
      summaryDesc = 'Archived and closed';
    } else if (converted) {
      // Converted enquiries keep conversion lifecycle immutable; allow notes/follow-up updates only.
      auditAction = 'enquiry_updated';
      summaryDesc = `Updated notes on converted enquiry (${selectedEnquiry.convertedBookingReference || selectedEnquiry.linkedBookingRef || 'PMS'})`;
    } else {
      const targetStatus = editStatus;
      baseUpdate.status = targetStatus;
      if (targetStatus === 'closed' || targetStatus === 'archived') {
        baseUpdate.workflowStatus = 'closed_manual';
        baseUpdate.isClosed = true;
        baseUpdate.closedReason = targetStatus === 'archived' ? 'archived' : 'manual_close';
        baseUpdate.closedAt = nowIso;
        baseUpdate.keepOpen = false;
      } else {
        baseUpdate.isClosed = false;
        baseUpdate.closedReason = deleteField();
        baseUpdate.closedAt = deleteField();
        baseUpdate.workflowStatus =
          targetStatus === 'whatsapp_handoff_initiated'
            ? 'whatsapp_handoff'
            : targetStatus === 'staff_contacted' || targetStatus === 'contacted'
              ? 'contacted'
              : targetStatus === 'follow_up_required'
                ? 'follow_up'
                : 'new';
      }
      summaryDesc = `${targetStatus}${editAssigned ? ` · Assigned: ${editAssigned}` : ''}${editKeepOpen ? ' · Held Open' : ''}`;
    }

    try {
      await updateDoc(doc(db, 'enquiries', selectedEnquiry.id), baseUpdate);
      await recordAuditLog({
        action: auditAction,
        entityType: 'enquiry',
        entityId: selectedEnquiry.id,
        reference: selectedEnquiry.reference,
        oldSummary: selectedEnquiry.workflowStatus || selectedEnquiry.status,
        newSummary: summaryDesc,
        actorEmail,
        actorRole,
      });

      if (mode === 'reopen') {
        setEditStatus('staff_contacted');
        setStatusMessage(`Reopened enquiry ${selectedEnquiry.reference} to Active queue.`);
      } else if (mode === 'close_manual') {
        setEditStatus('closed');
        setEditKeepOpen(false);
        setStatusMessage(`Closed enquiry ${selectedEnquiry.reference} manually.`);
      } else if (mode === 'reject') {
        setEditStatus('closed');
        setEditKeepOpen(false);
        setStatusMessage(`Marked ${selectedEnquiry.reference} as Rejected / Not Proceeding.`);
      } else if (mode === 'archive') {
        setEditStatus('archived');
        setEditKeepOpen(false);
        setStatusMessage(`Archived enquiry ${selectedEnquiry.reference}.`);
      } else {
        setStatusMessage(`Saved changes to enquiry ${selectedEnquiry.reference}.`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update enquiry.');
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    if (!permissions.canExportCsv) return;
    const headers = [
      'Reference',
      'Created At',
      'Source Page',
      'Enquiry Type',
      'Guest Name',
      'Mobile',
      'Email',
      'Queue Status',
      'Workflow Status',
      'Closed Reason',
      'Keep Open',
      'WA Handoff',
      'Check In',
      'Check Out',
      'Rooms',
      'Adults',
      'Children',
      'Assigned Staff',
      'Follow Up',
      'Converted PMS Booking',
      'Summary',
      'Staff Notes',
    ];
    const rows = filteredEnquiries.map((e) => [
      e.reference,
      e.createdAt,
      e.sourcePage,
      e.enquiryType,
      e.fullName,
      e.mobileNumber,
      e.email,
      isEnquiryClosed(e) ? 'Closed' : 'Active',
      getEnquiryDisplayBadge(e).label,
      e.closedReason || '',
      e.keepOpen ? 'Yes' : 'No',
      e.whatsappHandoffStatus,
      e.checkInDate || '',
      e.checkOutDate || '',
      String(e.numberOfRooms || ''),
      String(e.adults ?? ''),
      String(e.children ?? ''),
      e.assignedStaff || '',
      e.followUpDate || '',
      e.convertedBookingReference || e.linkedBookingRef || '',
      e.summary,
      e.staffNotes,
    ]);
    const csv = [headers, ...rows]
      .map((row) =>
        row.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sri-enquiries-${bucket}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedIsConverted = Boolean(selectedEnquiry && isEnquiryConverted(selectedEnquiry));
  const selectedIsClosed = Boolean(selectedEnquiry && isEnquiryClosed(selectedEnquiry));
  const selectedEligibility = useMemo(
    () => getEnquiryPmsEligibility(selectedEnquiry),
    [selectedEnquiry]
  );
  const selectedCategoryMeta = getEnquiryCategoryMeta(selectedEligibility.category);
  const selectedBookingId =
    selectedEnquiry?.convertedBookingId || selectedEnquiry?.linkedBookingId;
  const selectedBookingRef =
    selectedEnquiry?.convertedBookingReference || selectedEnquiry?.linkedBookingRef;

  return (
    <div className="space-y-5">
      {!isCloudAuthed && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            Connect Google Admin Sign-In above to read and manage guest enquiries in Firestore.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}
      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Lifecycle Queue Selector & Auto-Close Banner */}
      <div className="bg-white border border-[#202D29]/12 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Enquiry queue sections">
            <button
              type="button"
              role="tab"
              aria-selected={bucket === 'active'}
              onClick={() => {
                setBucket('active');
                setWorkflowFilter('all');
              }}
              className={`min-h-[38px] px-4 text-xs font-medium border transition-colors cursor-pointer ${
                bucket === 'active'
                  ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                  : 'bg-[#FCFAF6] text-[#202D29] border-[#202D29]/15 hover:border-[#A88A5C]'
              }`}
            >
              Active Enquiries ({counts.active})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bucket === 'closed'}
              onClick={() => {
                setBucket('closed');
                setWorkflowFilter('all');
              }}
              className={`min-h-[38px] px-4 text-xs font-medium border transition-colors cursor-pointer ${
                bucket === 'closed'
                  ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                  : 'bg-[#FCFAF6] text-[#202D29] border-[#202D29]/15 hover:border-[#A88A5C]'
              }`}
            >
              Completed / Closed ({counts.closed})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={bucket === 'all'}
              onClick={() => {
                setBucket('all');
                setWorkflowFilter('all');
              }}
              className={`min-h-[38px] px-4 text-xs font-medium border transition-colors cursor-pointer ${
                bucket === 'all'
                  ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                  : 'bg-[#FCFAF6] text-[#202D29] border-[#202D29]/15 hover:border-[#A88A5C]'
              }`}
            >
              All Enquiries ({counts.total})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#525852] tabular-nums">
            <span className="px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-900">
              {counts.converted} Converted to PMS
            </span>
            <span className="px-2.5 py-1 bg-stone-100 border border-stone-200 text-stone-700">
              {counts.autoClosed} Closed — Inactive
            </span>
          </div>
        </div>

        {/* Category Workflow Tabs */}
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#202D29]/8"
          aria-label="Filter enquiries by workflow category"
        >
          {(
            [
              { key: 'all', label: `All (${counts.total})` },
              { key: 'room', label: `Room (${categoryCounts.room})` },
              { key: 'banquet', label: `Banquet & Events (${categoryCounts.banquet})` },
              { key: 'dining', label: `Dining (${categoryCounts.dining})` },
              { key: 'general', label: `General (${categoryCounts.general})` },
              ...(categoryCounts.unknown > 0
                ? [{ key: 'unknown', label: `Needs Review (${categoryCounts.unknown})` }]
                : []),
            ] as Array<{ key: 'all' | EnquiryCategory; label: string }>
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setCategoryFilter(item.key)}
              className={`min-h-[32px] px-3 text-[11px] font-medium border transition-colors cursor-pointer ${
                categoryFilter === item.key
                  ? 'bg-[#A88A5C] text-[#FCFAF6] border-[#A88A5C]'
                  : 'bg-white text-[#525852] border-[#202D29]/15 hover:border-[#A88A5C]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Auto-Close Stale Enquiries Banner */}
        <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-[#525852]">
            <Clock className="w-4 h-4 text-[#8C7046] shrink-0 mt-0.5 sm:mt-0" />
            <span>
              Auto-closure rule:{' '}
              <strong className="text-[#202D29]">
                {autoCloseEnabled ? `Enabled (${autoCloseDays} days IST inactivity)` : 'Disabled'}
              </strong>
              . Converted bookings, Keep-Open holds, and upcoming follow-ups remain protected.
            </span>
          </div>
          {autoCloseEnabled && isCloudAuthed && (
            <button
              type="button"
              onClick={() => void handleRunAutoClose()}
              disabled={runningAutoClose || autoCloseEligible.length === 0}
              className={`min-h-[34px] px-3 text-xs font-medium border inline-flex items-center gap-1.5 ${
                autoCloseEligible.length > 0
                  ? 'bg-[#A88A5C] text-[#FCFAF6] border-[#A88A5C] hover:bg-[#8C7046] cursor-pointer'
                  : 'bg-white text-[#6F7D70] border-[#202D29]/15 cursor-not-allowed'
              }`}
            >
              <FolderCheck className="w-3.5 h-3.5" />
              <span>
                {runningAutoClose
                  ? 'Closing...'
                  : autoCloseEligible.length > 0
                    ? `Close ${autoCloseEligible.length} Stale Enquiry(s)`
                    : '0 Stale Due'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-[#202D29]/12 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name, phone, booking ref..."
                className="w-full h-10 pl-9 pr-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29] focus:border-[#A88A5C] focus:outline-none"
              />
            </div>

            <select
              value={workflowFilter}
              onChange={(e) => setWorkflowFilter(e.target.value)}
              aria-label="Filter by enquiry workflow status"
              className="h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
            >
              {WORKFLOW_SUB_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by enquiry category"
              className="h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
            >
              <option value="all">All Categories</option>
              {enquiryTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>

            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              aria-label="Sort enquiries"
              className="h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
            >
              <option value="newest">Sort: Newest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="checkin_asc">Sort: Check-in Date</option>
              <option value="name_asc">Sort: Guest Name (A–Z)</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-[#6F7D70] tabular-nums">
              Showing {filteredEnquiries.length} of {enquiries.length}
            </span>
            {permissions.canExportCsv && (
              <button
                type="button"
                onClick={exportCsv}
                className="h-10 px-3.5 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs pt-2 border-t border-[#202D29]/8">
          <span className="text-[#6F7D70]">Date Submitted:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Filter from date"
            className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29] max-w-[160px]"
          />
          <span className="text-[#6F7D70]">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Filter to date"
            className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29] max-w-[160px]"
          />
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs text-[#8C7046] underline cursor-pointer"
            >
              Clear Dates
            </button>
          )}
        </div>
      </div>

      {/* Main Split: Inbox List + Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            selectedEnquiry ? 'xl:col-span-7' : 'xl:col-span-12'
          } bg-white border border-[#202D29]/12 overflow-hidden`}
        >
          {loading ? (
            <div className="p-8 text-center text-xs text-[#6F7D70]">
              Loading cloud enquiries inbox...
            </div>
          ) : filteredEnquiries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-display text-lg text-[#202D29]">
                No {bucket === 'active' ? 'active' : bucket === 'closed' ? 'closed' : ''} matching
                enquiries
              </p>
              <p className="text-xs text-[#6F7D70]">
                Switch between Active Enquiries and Completed / Closed tabs or clear filters.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#202D29]/10">
              {filteredEnquiries.map((enq) => {
                const badge = getEnquiryDisplayBadge(enq);
                const selected = selectedEnquiry?.id === enq.id;
                const bId = enq.convertedBookingId || enq.linkedBookingId;
                const bRef = enq.convertedBookingReference || enq.linkedBookingRef;
                return (
                  <div
                    key={enq.id}
                    className={`p-4 hover:bg-[#FCFAF6] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      selected ? 'bg-[#F2EEE5]/70' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openDrawer(enq)}
                      className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#202D29]">
                          {enq.reference}
                        </span>
                        <span className="text-[#6F7D70]">·</span>
                        <span className="font-medium text-[#202D29]">{enq.fullName}</span>
                        <span className="text-[#6F7D70]">·</span>
                        <span className="font-mono text-[#525852] tabular-nums">
                          {enq.mobileNumber}
                        </span>
                        {enq.keepOpen && !isEnquiryClosed(enq) && (
                          <span className="px-1.5 py-0.5 text-[10px] bg-amber-50 text-amber-900 border border-amber-200 inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Held Open</span>
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#525852] line-clamp-2">{enq.summary}</p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6F7D70] tabular-nums">
                        <span
                          className={`px-1.5 py-0.5 border text-[10px] font-medium ${
                            getEnquiryCategoryMeta(classifyEnquiryCategory(enq)).tone
                          }`}
                        >
                          {enq.enquiryType || 'Unclassified Enquiry'}
                        </span>
                        <span>·</span>
                        <span>
                          {enq.whatsappHandoffStatus === 'initiated'
                            ? 'WhatsApp handoff opened'
                            : 'Website cloud saved only'}
                        </span>
                        {enq.assignedStaff && (
                          <>
                            <span>·</span>
                            <span>Staff: {enq.assignedStaff}</span>
                          </>
                        )}
                        {bRef && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-800 font-mono">
                              Booking {bRef}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex sm:flex-col items-end justify-between gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 border text-[11px] font-medium whitespace-nowrap ${badge.tone}`}
                      >
                        {badge.label}
                      </span>
                      <div className="flex items-center gap-2">
                        {bId && permissions.canManageBookings && onOpenPmsBooking && (
                          <button
                            type="button"
                            onClick={() => onOpenPmsBooking(bId)}
                            className="text-[11px] font-mono text-emerald-800 hover:underline cursor-pointer"
                          >
                            Open {bRef || 'Folio'} →
                          </button>
                        )}
                        <span className="text-[11px] text-[#6F7D70] font-mono tabular-nums">
                          {new Date(enq.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Enquiry Detail Inspector */}
        {selectedEnquiry && (
          <div className="xl:col-span-5 bg-white border border-[#202D29]/15 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#202D29]/10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-mono text-[#8C7046] break-all">
                    {selectedEnquiry.reference} · {selectedEnquiry.enquiryType || 'Unclassified Enquiry'}
                  </p>
                  <span
                    className={`px-2 py-0.5 border text-[10px] font-medium ${selectedCategoryMeta.tone}`}
                  >
                    {selectedCategoryMeta.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 border text-[10px] font-medium ${
                      getEnquiryDisplayBadge(selectedEnquiry).tone
                    }`}
                  >
                    {getEnquiryDisplayBadge(selectedEnquiry).label}
                  </span>
                </div>
                <h2 className="font-display text-xl text-[#202D29] mt-0.5">
                  {selectedEnquiry.fullName}
                </h2>
                <p className="text-[11px] text-[#6F7D70] mt-0.5 tabular-nums">
                  Submitted {new Date(selectedEnquiry.createdAt).toLocaleString()} · Source:{' '}
                  <span className="font-mono">{selectedEnquiry.sourcePage}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                aria-label="Close enquiry detail"
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center text-[#525852] hover:text-[#202D29] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Converted to PMS Banner with Direct Folio Jump */}
            {selectedIsConverted && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">Converted to PMS Booking</p>
                    <p className="text-[11px] text-emerald-800 font-mono mt-0.5">
                      Booking Reference: {selectedBookingRef || selectedBookingId}
                      {selectedEnquiry.convertedAt
                        ? ` · ${new Date(selectedEnquiry.convertedAt).toLocaleString()}`
                        : ''}
                    </p>
                    {selectedEnquiry.convertedBy && (
                      <p className="text-[11px] text-emerald-800">
                        Converted by {selectedEnquiry.convertedBy}
                      </p>
                    )}
                  </div>
                  {selectedBookingId && permissions.canManageBookings && onOpenPmsBooking && (
                    <button
                      type="button"
                      onClick={() => onOpenPmsBooking(selectedBookingId)}
                      className="min-h-[36px] px-3 bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Open PMS Booking</span>
                      <ArrowRightCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Closed Metadata (Non-Converted) */}
            {!selectedIsConverted && selectedIsClosed && (
              <div className="p-3.5 bg-stone-50 border border-stone-200 text-xs text-stone-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">
                    Enquiry Closed ({selectedEnquiry.closedReason || 'manual_close'})
                  </p>
                  <p className="text-[11px] text-stone-600 tabular-nums">
                    {selectedEnquiry.closedAt
                      ? `Closed on ${new Date(selectedEnquiry.closedAt).toLocaleString()}`
                      : 'Closed in queue'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveEnquiry('reopen')}
                  className="min-h-[34px] px-3 bg-white border border-stone-300 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reopen Enquiry</span>
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">Guest Contact</p>
                <p className="font-mono font-medium text-[#202D29] mt-0.5 tabular-nums">
                  {selectedEnquiry.mobileNumber}
                </p>
                {selectedEnquiry.email && (
                  <p className="text-[11px] text-[#525852] break-all mt-0.5">
                    {selectedEnquiry.email}
                  </p>
                )}
              </div>
              <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10">
                <p className="text-[#6F7D70]">WhatsApp Handoff &amp; Activity</p>
                <p className="font-medium text-[#202D29] mt-0.5">
                  {selectedEnquiry.whatsappHandoffStatus === 'initiated'
                    ? 'Opened by Guest'
                    : 'Not Initiated Yet'}
                </p>
                <p className="text-[11px] text-[#6F7D70] mt-0.5 tabular-nums">
                  Last activity:{' '}
                  {new Date(
                    selectedEnquiry.lastActivityAt || selectedEnquiry.createdAt
                  ).toLocaleString()}
                </p>
              </div>
            </div>

            {/* Structured Fields Breakdown */}
            <div className="p-3.5 bg-[#FCFAF6] border border-[#202D29]/10 text-xs space-y-2">
              <p className="font-medium text-[#202D29]">Structured Enquiry Details</p>
              {(selectedEnquiry.checkInDate ||
                selectedEnquiry.checkOutDate ||
                selectedEnquiry.numberOfRooms !== undefined ||
                selectedEnquiry.adults !== undefined) && (
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 py-2 border-y border-[#202D29]/8 text-[11px] tabular-nums">
                  {selectedEnquiry.checkInDate && (
                    <div>
                      <span className="text-[#6F7D70]">Check-in:</span>{' '}
                      <strong className="text-[#202D29]">{selectedEnquiry.checkInDate}</strong>
                    </div>
                  )}
                  {selectedEnquiry.checkOutDate && (
                    <div>
                      <span className="text-[#6F7D70]">Check-out:</span>{' '}
                      <strong className="text-[#202D29]">{selectedEnquiry.checkOutDate}</strong>
                    </div>
                  )}
                  {selectedEnquiry.numberOfRooms !== undefined && (
                    <div>
                      <span className="text-[#6F7D70]">Rooms:</span>{' '}
                      <strong className="text-[#202D29]">{selectedEnquiry.numberOfRooms}</strong>
                    </div>
                  )}
                  {(selectedEnquiry.adults !== undefined ||
                    selectedEnquiry.children !== undefined) && (
                    <div>
                      <span className="text-[#6F7D70]">Guests:</span>{' '}
                      <strong className="text-[#202D29]">
                        {selectedEnquiry.adults !== undefined
                          ? `${selectedEnquiry.adults} Adults`
                          : 'Adults not specified'}
                        {selectedEnquiry.children !== undefined
                          ? `, ${selectedEnquiry.children} Children`
                          : ''}
                      </strong>
                    </div>
                  )}
                  {selectedEnquiry.stayPurpose && (
                    <div className="col-span-2">
                      <span className="text-[#6F7D70]">Purpose:</span>{' '}
                      <strong className="text-[#202D29]">{selectedEnquiry.stayPurpose}</strong>
                    </div>
                  )}
                </div>
              )}

              {(selectedEnquiry.eventType ||
                selectedEnquiry.diningVenue ||
                selectedEnquiry.expectedGuestCount) && (
                <div className="text-[11px] space-y-1 py-1.5 border-b border-[#202D29]/8">
                  {selectedEnquiry.eventType && (
                    <p>
                      <span className="text-[#6F7D70]">Event:</span>{' '}
                      <strong>{selectedEnquiry.eventType}</strong> (
                      {selectedEnquiry.eventDate || 'TBD'})
                    </p>
                  )}
                  {selectedEnquiry.diningVenue && (
                    <p>
                      <span className="text-[#6F7D70]">Dining Venue:</span>{' '}
                      <strong>{selectedEnquiry.diningVenue}</strong>
                      {selectedEnquiry.cuisinePreference
                        ? ` · ${selectedEnquiry.cuisinePreference}`
                        : ''}
                    </p>
                  )}
                  {selectedEnquiry.expectedGuestCount && (
                    <p>
                      <span className="text-[#6F7D70]">Expected Guests:</span>{' '}
                      <strong>{selectedEnquiry.expectedGuestCount}</strong>
                    </p>
                  )}
                </div>
              )}

              <p className="text-[#525852] leading-relaxed">{selectedEnquiry.summary}</p>
              {(selectedEnquiry.earlyCheckIn ||
                selectedEnquiry.lateCheckOut ||
                selectedEnquiry.extraBed) && (
                <p className="text-[#8C7046]">
                  Preferences:{' '}
                  {[
                    selectedEnquiry.earlyCheckIn ? 'Early Check-in' : '',
                    selectedEnquiry.lateCheckOut ? 'Late Check-out' : '',
                    selectedEnquiry.extraBed ? 'Extra Bed' : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {selectedEnquiry.specialRequests && (
                <p className="text-[#242724] pt-1 border-t border-[#202D29]/8">
                  Requests &amp; Notes: &ldquo;{selectedEnquiry.specialRequests}&rdquo;
                </p>
              )}
            </div>

            {/* Quick Communication Links */}
            <div className="flex flex-wrap gap-2">
              <a
                href={`tel:${selectedEnquiry.mobileNumber.replace(/[^\d+]/g, '')}`}
                className="flex-1 min-h-[40px] px-3 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Guest</span>
              </a>
              {(() => {
                const guestDigits = normalizeGuestWhatsAppDigits(selectedEnquiry.mobileNumber);
                if (!guestDigits) {
                  return (
                    <button
                      type="button"
                      disabled
                      title="Guest mobile number does not contain enough digits for WhatsApp"
                      className="flex-1 min-h-[40px] px-3 border border-[#202D29]/15 text-xs font-medium text-[#6F7D70] opacity-60 cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>WhatsApp Unavailable</span>
                    </button>
                  );
                }
                return (
                  <a
                    href={buildWhatsAppUrl(
                      `Namaste ${selectedEnquiry.fullName}, regarding your enquiry ${selectedEnquiry.reference} at ${settings.name}, Anpara:`,
                      guestDigits
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[40px] px-3 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                    <span>WhatsApp Guest</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                );
              })()}
            </div>

            {/* Workflow Controls */}
            <div className="space-y-3 pt-2 border-t border-[#202D29]/10">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-[#525852] mb-1">
                    Enquiry Status
                  </label>
                  <select
                    value={editStatus}
                    disabled={selectedIsConverted}
                    onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29] disabled:opacity-60"
                  >
                    {selectedIsConverted && <option value="converted">Converted to PMS Booking</option>}
                    {ACTIVE_EDIT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#525852] mb-1">
                    Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={editFollowUp}
                    onChange={(e) => setEditFollowUp(e.target.value)}
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
                  />
                </div>
              </div>

              {!selectedIsConverted && !selectedIsClosed && (
                <label className="inline-flex items-center gap-2 text-xs text-[#202D29] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editKeepOpen}
                    onChange={(e) => setEditKeepOpen(e.target.checked)}
                    className="w-4 h-4 accent-[#202D29]"
                  />
                  <span>Keep Open Manually (exempt from automatic inactivity closure)</span>
                </label>
              )}

              <div>
                <label className="block text-[11px] font-medium text-[#525852] mb-1">
                  Assigned Staff Member
                </label>
                <div className="relative">
                  <UserCheck className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={editAssigned}
                    onChange={(e) => setEditAssigned(e.target.value)}
                    placeholder="e.g. Front Desk / Manager"
                    className="w-full h-10 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#525852] mb-1">
                  Internal Reception Notes
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Call outcome, tariff quoted, guest arrival time..."
                  className="w-full p-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveEnquiry('save')}
                  disabled={saving}
                  className="flex-1 min-h-[40px] px-4 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Notes & Status'}
                </button>

                {!selectedIsConverted && !selectedIsClosed && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleSaveEnquiry('close_manual')}
                      disabled={saving}
                      className="min-h-[40px] px-3 border border-[#202D29]/20 text-[#202D29] hover:border-[#A88A5C] text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FolderCheck className="w-3.5 h-3.5" />
                      <span>Close Manually</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveEnquiry('reject')}
                      disabled={saving}
                      className="min-h-[40px] px-3 border border-red-200 text-red-800 hover:bg-red-50 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSaveEnquiry('archive')}
                      disabled={saving}
                      className="min-h-[40px] px-3 border border-[#202D29]/20 text-[#525852] hover:text-[#202D29] text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                  </>
                )}

                {permissions.canManageBookings && (
                  <div className="w-full pt-2 border-t border-[#202D29]/10 space-y-2">
                    <button
                      type="button"
                      disabled={selectedIsConverted || !selectedEligibility.eligible}
                      onClick={() => {
                        if (!selectedEligibility.eligible) return;
                        onConvertEnquiryToPms(selectedEnquiry);
                      }}
                      title={selectedEligibility.reason}
                      className={`w-full min-h-[42px] px-4 text-xs font-medium inline-flex items-center justify-center gap-1.5 ${
                        selectedIsConverted
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-not-allowed'
                          : selectedEligibility.eligible
                            ? 'bg-[#A88A5C] text-[#FCFAF6] hover:bg-[#8C7046] cursor-pointer'
                            : 'bg-stone-100 text-stone-500 border border-stone-300 cursor-not-allowed'
                      }`}
                    >
                      <span>
                        {selectedIsConverted
                          ? `Converted (${selectedBookingRef || 'PMS'})`
                          : 'Convert to PMS Booking'}
                      </span>
                      <ArrowRightCircle className="w-4 h-4" />
                    </button>
                    {!selectedIsConverted && !selectedEligibility.eligible && (
                      <p className="text-[11px] text-stone-600 bg-stone-50 border border-stone-200 px-3 py-2 leading-relaxed">
                        {selectedEligibility.reason}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

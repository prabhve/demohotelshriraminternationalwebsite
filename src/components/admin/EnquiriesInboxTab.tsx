import { useEffect, useMemo, useState } from 'react';
import {
  collection,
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
  ArrowRightCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  MessageSquare,
  Phone,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import { recordAuditLog } from '../../services/auditService';
import type { RolePermissions } from '../../utils/rbac';
import type { EnquiryRecord, EnquiryStatus, StaffRole } from '../../types/admin';

interface EnquiriesInboxTabProps {
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  permissions: RolePermissions;
  onConvertEnquiryToPms: (enq: EnquiryRecord) => void;
}

const STATUS_OPTIONS: { value: EnquiryStatus; label: string }[] = [
  { value: 'enquiry_received', label: 'Enquiry Received' },
  { value: 'whatsapp_handoff_initiated', label: 'WA Handoff Initiated' },
  { value: 'staff_contacted', label: 'Staff Contacted' },
  { value: 'follow_up_required', label: 'Follow-Up Required' },
  { value: 'converted', label: 'Converted to Booking' },
  { value: 'closed', label: 'Closed' },
  { value: 'archived', label: 'Archived' },
];

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeStatusBadge(status: EnquiryStatus): { label: string; tone: string } {
  switch (status) {
    case 'enquiry_received':
    case 'new':
      return { label: 'Enquiry Received', tone: 'bg-sky-50 text-sky-900 border-sky-200' };
    case 'whatsapp_handoff_initiated':
      return { label: 'WA Handoff Opened', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200' };
    case 'staff_contacted':
    case 'contacted':
      return { label: 'Staff Contacted', tone: 'bg-[#F2EEE5] text-[#202D29] border-[#A88A5C]/40' };
    case 'follow_up_required':
      return { label: 'Follow-Up Due', tone: 'bg-amber-50 text-amber-900 border-amber-300' };
    case 'converted':
      return { label: 'Converted', tone: 'bg-emerald-100 text-emerald-950 border-emerald-300' };
    case 'closed':
      return { label: 'Closed', tone: 'bg-slate-100 text-slate-700 border-slate-200' };
    case 'archived':
      return { label: 'Archived', tone: 'bg-stone-100 text-stone-600 border-stone-200' };
    default:
      return { label: status, tone: 'bg-[#F6F4EF] text-[#202D29] border-[#202D29]/15' };
  }
}

export function EnquiriesInboxTab({
  isCloudAuthed,
  actorEmail,
  actorRole,
  permissions,
  onConvertEnquiryToPms,
}: EnquiriesInboxTabProps) {
  const { buildQuickWhatsAppUrl } = useSiteContent();

  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryRecord | null>(null);

  const [editStatus, setEditStatus] = useState<EnquiryStatus>('enquiry_received');
  const [editAssigned, setEditAssigned] = useState('');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isCloudAuthed) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: EnquiryRecord[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data() as Record<string, unknown>;
          list.push({
            id: docSnap.id,
            reference: String(d.reference || docSnap.id),
            enquiryType: String(d.enquiryType || 'Room Reservation'),
            fullName: String(d.fullName || ''),
            mobileNumber: String(d.mobileNumber || ''),
            email: String(d.email || ''),
            summary: String(d.summary || ''),
            sourcePage: String(d.sourcePage || '/'),
            status: (d.status as EnquiryStatus) || 'enquiry_received',
            whatsappHandoffStatus:
              (d.whatsappHandoffStatus as EnquiryRecord['whatsappHandoffStatus']) ||
              'not_initiated',
            whatsappHandoffAt: d.whatsappHandoffAt ? toIsoString(d.whatsappHandoffAt) : undefined,
            checkInDate: d.checkInDate ? String(d.checkInDate) : undefined,
            checkOutDate: d.checkOutDate ? String(d.checkOutDate) : undefined,
            numberOfRooms: typeof d.numberOfRooms === 'number' ? d.numberOfRooms : undefined,
            adults: typeof d.adults === 'number' ? d.adults : undefined,
            children: typeof d.children === 'number' ? d.children : undefined,
            stayPurpose: d.stayPurpose ? String(d.stayPurpose) : undefined,
            earlyCheckIn: Boolean(d.earlyCheckIn),
            lateCheckOut: Boolean(d.lateCheckOut),
            extraBed: Boolean(d.extraBed),
            eventType: d.eventType ? String(d.eventType) : undefined,
            eventDate: d.eventDate ? String(d.eventDate) : undefined,
            expectedGuestCount: d.expectedGuestCount ? String(d.expectedGuestCount) : undefined,
            diningVenue: d.diningVenue ? String(d.diningVenue) : undefined,
            cuisinePreference: d.cuisinePreference ? String(d.cuisinePreference) : undefined,
            specialRequests: d.specialRequests ? String(d.specialRequests) : undefined,
            assignedStaff: d.assignedStaff ? String(d.assignedStaff) : '',
            followUpDate: d.followUpDate ? String(d.followUpDate) : '',
            linkedBookingId: d.linkedBookingId ? String(d.linkedBookingId) : undefined,
            linkedBookingRef: d.linkedBookingRef ? String(d.linkedBookingRef) : undefined,
            staffNotes: String(d.staffNotes || ''),
            updatedAt: d.updatedAt ? toIsoString(d.updatedAt) : undefined,
            createdAt: toIsoString(d.createdAt),
          });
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

  const enquiryTypes = useMemo(
    () => Array.from(new Set(enquiries.map((e) => e.enquiryType))).sort(),
    [enquiries]
  );

  const filteredEnquiries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return enquiries.filter((enq) => {
      if (statusFilter === 'active') {
        if (enq.status === 'closed' || enq.status === 'archived') return false;
      } else if (statusFilter !== 'all' && enq.status !== statusFilter) {
        return false;
      }
      if (typeFilter !== 'all' && enq.enquiryType !== typeFilter) return false;
      if (!q) return true;
      return (
        enq.fullName.toLowerCase().includes(q) ||
        enq.mobileNumber.toLowerCase().includes(q) ||
        enq.reference.toLowerCase().includes(q) ||
        enq.summary.toLowerCase().includes(q)
      );
    });
  }, [enquiries, searchTerm, statusFilter, typeFilter]);

  const openDrawer = (enq: EnquiryRecord) => {
    setSelectedEnquiry(enq);
    setEditStatus(enq.status);
    setEditAssigned(enq.assignedStaff || '');
    setEditFollowUp(enq.followUpDate || '');
    setEditNotes(enq.staffNotes || '');
    setErrorMsg('');
    setStatusMessage('');
  };

  const handleSaveEnquiry = async () => {
    if (!selectedEnquiry || saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await updateDoc(doc(db, 'enquiries', selectedEnquiry.id), {
        status: editStatus,
        staffNotes: editNotes.trim().slice(0, 800),
        assignedStaff: editAssigned.trim().slice(0, 120),
        followUpDate: editFollowUp.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        action: 'enquiry_updated',
        entityType: 'enquiry',
        entityId: selectedEnquiry.id,
        reference: selectedEnquiry.reference,
        oldSummary: selectedEnquiry.status,
        newSummary: `${editStatus}${editAssigned ? ` · Assigned: ${editAssigned}` : ''}`,
        actorEmail,
        actorRole,
      });
      setStatusMessage(`Updated enquiry ${selectedEnquiry.reference}.`);
      setSelectedEnquiry((prev) =>
        prev
          ? {
              ...prev,
              status: editStatus,
              staffNotes: editNotes.trim(),
              assignedStaff: editAssigned.trim(),
              followUpDate: editFollowUp.trim(),
            }
          : null
      );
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
      'Enquiry Type',
      'Guest Name',
      'Mobile',
      'Email',
      'Status',
      'WA Handoff',
      'Check In',
      'Check Out',
      'Rooms',
      'Assigned Staff',
      'Follow Up',
      'Summary',
      'Staff Notes',
    ];
    const rows = filteredEnquiries.map((e) => [
      e.reference,
      e.createdAt,
      e.enquiryType,
      e.fullName,
      e.mobileNumber,
      e.email,
      e.status,
      e.whatsappHandoffStatus,
      e.checkInDate || '',
      e.checkOutDate || '',
      String(e.numberOfRooms || ''),
      e.assignedStaff || '',
      e.followUpDate || '',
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
    a.download = `sri-enquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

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

      {/* Filters Bar */}
      <div className="bg-white border border-[#202D29]/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, phone, ref..."
              className="w-full h-10 pl-9 pr-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29] focus:border-[#A88A5C] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by enquiry status"
            className="h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
          >
            <option value="active">Active Enquiries</option>
            <option value="all">All Statuses</option>
            {STATUS_OPTIONS.map((opt) => (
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
              <p className="font-display text-lg text-[#202D29]">No matching enquiries found</p>
              <p className="text-xs text-[#6F7D70]">
                Try clearing filters or wait for new submissions from the Contact, Dining, or
                Banquet pages.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#202D29]/10">
              {filteredEnquiries.map((enq) => {
                const badge = normalizeStatusBadge(enq.status);
                const selected = selectedEnquiry?.id === enq.id;
                return (
                  <button
                    key={enq.id}
                    type="button"
                    onClick={() => openDrawer(enq)}
                    className={`w-full text-left p-4 hover:bg-[#FCFAF6] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer ${
                      selected ? 'bg-[#F2EEE5]/70' : ''
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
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
                      </div>

                      <p className="text-xs text-[#525852] line-clamp-2">{enq.summary}</p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6F7D70] tabular-nums">
                        <span>{enq.enquiryType}</span>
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
                        {enq.linkedBookingRef && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-800 font-mono">
                              Booking {enq.linkedBookingRef}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-end justify-between gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 border text-[11px] font-medium whitespace-nowrap ${badge.tone}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[11px] text-[#6F7D70] font-mono tabular-nums">
                        {new Date(enq.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Enquiry Detail Inspector */}
        {selectedEnquiry && (
          <div className="xl:col-span-5 bg-white border border-[#202D29]/15 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#202D29]/10">
              <div>
                <p className="text-[11px] font-mono text-[#8C7046]">
                  {selectedEnquiry.reference} · {selectedEnquiry.enquiryType}
                </p>
                <h2 className="font-display text-xl text-[#202D29] mt-0.5">
                  {selectedEnquiry.fullName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEnquiry(null)}
                aria-label="Close enquiry detail"
                className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center text-[#525852] hover:text-[#202D29] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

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
                <p className="text-[#6F7D70]">WhatsApp Handoff Status</p>
                <p className="font-medium text-[#202D29] mt-0.5">
                  {selectedEnquiry.whatsappHandoffStatus === 'initiated'
                    ? 'Initiated by Guest'
                    : 'Not Initiated Yet'}
                </p>
                {selectedEnquiry.whatsappHandoffAt && (
                  <p className="text-[11px] text-[#6F7D70] mt-0.5 tabular-nums">
                    {new Date(selectedEnquiry.whatsappHandoffAt).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            <div className="p-3.5 bg-[#FCFAF6] border border-[#202D29]/10 text-xs space-y-1.5">
              <p className="font-medium text-[#202D29]">Structured Enquiry Details</p>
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
                  Guest Note: &ldquo;{selectedEnquiry.specialRequests}&rdquo;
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
              <a
                href={buildQuickWhatsAppUrl(
                  `Namaste ${selectedEnquiry.fullName}, regarding your enquiry ${selectedEnquiry.reference} at Hotel Shri Ram International, Anpara:`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[40px] px-3 border border-[#202D29]/20 text-xs font-medium text-[#202D29] hover:border-[#A88A5C] inline-flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                <span>Open WhatsApp</span>
                <ExternalLink className="w-3 h-3" />
              </a>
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
                    onChange={(e) => setEditStatus(e.target.value as EnquiryStatus)}
                    className="w-full h-10 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20 text-xs text-[#202D29]"
                  >
                    {STATUS_OPTIONS.map((opt) => (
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

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleSaveEnquiry()}
                  disabled={saving}
                  className="flex-1 min-h-[42px] px-4 bg-[#202D29] text-[#FCFAF6] text-xs font-medium hover:bg-[#2F413B] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Notes & Status'}
                </button>

                {permissions.canManageBookings && (
                  <button
                    type="button"
                    onClick={() => onConvertEnquiryToPms(selectedEnquiry)}
                    className="min-h-[42px] px-4 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium hover:bg-[#8C7046] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Convert to PMS Booking</span>
                    <ArrowRightCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

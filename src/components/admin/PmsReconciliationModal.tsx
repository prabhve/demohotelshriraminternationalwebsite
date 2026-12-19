import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import type {
  AuditLogRecord,
  PmsBookingRecord,
  PmsRoomRecord,
  StaffRole,
} from '../../types/admin';
import type { RolePermissions } from '../../utils/rbac';
import { compareTimestampsDesc, toIsoTimestampString } from '../../utils/timestamp';
import {
  applyReconciliationFixesTransaction,
  detectInventoryDiscrepancies,
  runPaginatedInventoryDryRun,
  summarizeInventoryDiscrepancies,
  verifyGoogleAdminWriteSession,
  type AdminWriteSessionCheck,
  type InventoryDiscrepancy,
  type InventoryDryRunReport,
  type ReconciliationApplyResult,
} from '../../services/pmsService';

type ReconFilterKey =
  | 'all'
  | 'high'
  | 'fixable'
  | 'review_required'
  | 'blocked'
  | 'conflict'
  | 'already_resolved';

interface PmsReconciliationModalProps {
  open: boolean;
  onClose: () => void;
  rooms: PmsRoomRecord[];
  bookings: PmsBookingRecord[];
  todayIso: string;
  actorEmail: string;
  actorRole: StaffRole;
  permissions: RolePermissions;
  isCloudAuthed: boolean;
  onConnectGoogleAuth?: () => Promise<void>;
  onActionNotice: (message: string) => void;
  onApplied?: () => void;
}

const CLASSIFICATION_BADGE: Record<InventoryDiscrepancy['classification'], string> = {
  fixable: 'bg-emerald-50 border-emerald-300 text-emerald-900',
  review_required: 'bg-amber-50 border-amber-300 text-amber-900',
  blocked: 'bg-red-50 border-red-300 text-red-900',
  conflict: 'bg-red-100 border-red-300 text-red-950',
  already_resolved: 'bg-sky-50 border-sky-200 text-sky-900',
};

const CLASSIFICATION_LABEL: Record<InventoryDiscrepancy['classification'], string> = {
  fixable: 'Fixable',
  review_required: 'Review Required',
  blocked: 'Blocked',
  conflict: 'Conflict',
  already_resolved: 'Already Resolved',
};

const RECON_AUDIT_ACTIONS = [
  'pms_reconciliation_applied',
  'early_checkout_inventory_released',
  'early_checkout_inventory_retained',
];

export function PmsReconciliationModal({
  open,
  onClose,
  rooms,
  bookings,
  todayIso,
  actorEmail,
  actorRole,
  permissions,
  isCloudAuthed,
  onConnectGoogleAuth,
  onActionNotice,
  onApplied,
}: PmsReconciliationModalProps) {
  const [viewMode, setViewMode] = useState<'discrepancies' | 'history'>('discrepancies');
  const [report, setReport] = useState<InventoryDryRunReport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [filter, setFilter] = useState<ReconFilterKey>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [decisionsById, setDecisionsById] = useState<Record<string, 'release' | 'retain'>>({});
  const [retainReasonsById, setRetainReasonsById] = useState<Record<string, string>>({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<ReconciliationApplyResult | null>(null);
  const [sessionCheck, setSessionCheck] = useState<AdminWriteSessionCheck | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);

  const [historyLogs, setHistoryLogs] = useState<AuditLogRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const refreshSessionCheck = useCallback(async () => {
    const check = await verifyGoogleAdminWriteSession({
      actorRole,
      requireManagerOrOwner: true,
      forceRefreshToken: false,
    });
    setSessionCheck(check);
    return check;
  }, [actorRole]);

  const runDryRun = useCallback(async () => {
    setScanning(true);
    setScanError('');
    try {
      const check = await refreshSessionCheck();
      if (isCloudAuthed && auth.currentUser) {
        const freshReport = await runPaginatedInventoryDryRun({ todayIso });
        setReport(freshReport);
        setSelectedIds([]);
      } else {
        // Fallback read-only local scan when Firebase Google session is disconnected
        const localItems = detectInventoryDiscrepancies({ rooms, bookings, todayIso });
        setReport({
          dryRunId: `local-${todayIso.replace(/-/g, '')}`,
          scannedAt: new Date().toISOString(),
          todayIso,
          roomsScanned: rooms.length,
          bookingsScanned: bookings.length,
          bookingPagesRead: 0,
          malformedDocsCount: 0,
          scanComplete: false,
          rooms,
          bookings,
          discrepancies: localItems,
          summary: summarizeInventoryDiscrepancies(localItems),
        });
        setSelectedIds([]);
        if (!check.ok) {
          setScanError(
            check.message ||
              'Connect your verified Google Owner/Manager account to scan live Firestore records.'
          );
        }
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? `Dry run scan failed: ${err.message}`
          : 'Dry run scan failed. Verify your Google Admin session.'
      );
    } finally {
      setScanning(false);
    }
  }, [bookings, isCloudAuthed, refreshSessionCheck, rooms, todayIso]);

  const loadHistory = useCallback(async () => {
    if (!isCloudAuthed || !auth.currentUser || !permissions.canViewAuditLogs) {
      setHistoryLogs([]);
      setHistoryError(
        !isCloudAuthed
          ? 'Sign in with your verified Google Owner/Manager account to inspect Reconciliation History.'
          : 'Audit history requires Owner or Manager permissions.'
      );
      return;
    }
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const snap = await getDocs(
        query(
          collection(db, 'audit_logs'),
          where('action', 'in', RECON_AUDIT_ACTIONS),
          limit(60)
        )
      );
      const list: AuditLogRecord[] = [];
      snap.forEach((d) => {
        const raw = d.data() as Record<string, unknown>;
        list.push({
          id: d.id,
          ...(raw as Omit<AuditLogRecord, 'id'>),
          createdAt: toIsoTimestampString(raw.createdAt),
        });
      });
      list.sort((a, b) => compareTimestampsDesc(a.createdAt, b.createdAt));
      setHistoryLogs(list);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? `Could not load reconciliation history: ${err.message}`
          : 'Could not load reconciliation history.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [isCloudAuthed, permissions.canViewAuditLogs]);

  useEffect(() => {
    if (!open) return;
    setApplyResult(null);
    setPreviewId(null);
    setViewMode('discrepancies');
    void runDryRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isCloudAuthed]);

  useEffect(() => {
    if (open && viewMode === 'history') {
      void loadHistory();
    }
  }, [open, viewMode, loadHistory]);

  const filteredItems = useMemo(() => {
    const items = report?.discrepancies || [];
    switch (filter) {
      case 'high':
        return items.filter((i) => i.severity === 'high');
      case 'fixable':
        return items.filter((i) => i.classification === 'fixable');
      case 'review_required':
        return items.filter((i) => i.classification === 'review_required');
      case 'blocked':
        return items.filter((i) => i.classification === 'blocked');
      case 'conflict':
        return items.filter((i) => i.classification === 'conflict');
      case 'already_resolved':
        return items.filter((i) => i.classification === 'already_resolved');
      default:
        return items;
    }
  }, [filter, report]);

  const previewItem = useMemo(
    () => (report?.discrepancies || []).find((i) => i.id === previewId) || null,
    [previewId, report]
  );

  const canApplyNow = Boolean(
    permissions.canApplyInventoryFix && isCloudAuthed && sessionCheck?.ok
  );

  const handleReconnectGoogle = async () => {
    if (!onConnectGoogleAuth || connectingGoogle) return;
    setConnectingGoogle(true);
    try {
      await onConnectGoogleAuth();
      await refreshSessionCheck();
      await runDryRun();
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleApplySelected = async () => {
    if (!report || applying || selectedIds.length === 0) return;

    const liveCheck = await refreshSessionCheck();
    if (!liveCheck.ok) {
      setApplyResult({
        operationId: 'auth-blocked',
        dryRunId: report.dryRunId,
        appliedCount: 0,
        alreadyResolvedCount: 0,
        blockedCount: selectedIds.length,
        skippedCount: 0,
        errors: [
          liveCheck.message ||
            'Your Owner/Manager session is not connected. Please sign in with the authorized Google Admin account.',
        ],
        authError: liveCheck.message,
        itemResults: [],
      });
      return;
    }

    const selectedItems = report.discrepancies.filter(
      (i) =>
        selectedIds.includes(i.id) &&
        i.actionType !== 'manual_review' &&
        i.classification !== 'conflict'
    );
    if (selectedItems.length === 0) return;

    // Validate mandatory retain reasons client-side before sending any transaction
    for (const item of selectedItems) {
      if (decisionsById[item.id] === 'retain' && (retainReasonsById[item.id] || '').trim().length < 3) {
        setScanError(
          `Please enter a mandatory retention reason (at least 3 characters) for Room ${item.roomNumber}${item.bookingReference ? ` (${item.bookingReference})` : ''}.`
        );
        return;
      }
    }

    setApplying(true);
    setScanError('');
    setApplyResult(null);
    try {
      const result = await applyReconciliationFixesTransaction({
        discrepancies: selectedItems,
        allRooms: report.rooms,
        allBookings: report.bookings,
        actorEmail,
        actorRole,
        dryRunId: report.dryRunId,
        decisionsById,
        retainReasonsById,
      });
      setApplyResult(result);
      setSelectedIds([]);
      setPreviewId(null);

      const summaryParts = [
        `${result.appliedCount} applied`,
        result.alreadyResolvedCount ? `${result.alreadyResolvedCount} already resolved` : '',
        result.blockedCount ? `${result.blockedCount} blocked` : '',
        result.errors.length ? `${result.errors.length} failed` : '',
      ].filter(Boolean);
      onActionNotice(`PMS Inventory Reconciliation (${result.dryRunId}): ${summaryParts.join(', ')}.`);

      if (result.appliedCount > 0 || result.alreadyResolvedCount > 0) {
        onApplied?.();
        // Verify resolution with a fresh Dry Run
        const verifyReport = await runPaginatedInventoryDryRun({ todayIso });
        setReport(verifyReport);
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'Unexpected error while applying reconciliation fixes.'
      );
    } finally {
      setApplying(false);
    }
  };

  if (!open) return null;

  const summary = report?.summary || {
    total: 0,
    highPriority: 0,
    reviewRequired: 0,
    fixable: 0,
    blocked: 0,
    conflict: 0,
    alreadyResolved: 0,
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/55 flex items-center justify-center p-4 sm:p-6">
      <div className="bg-white border border-[#202D29]/20 max-w-4xl w-full max-h-[85dvh] sm:max-h-[84vh] flex flex-col overflow-hidden text-xs shadow-2xl">
        {/* Header */}
        <div className="p-5 pb-4 border-b border-[#202D29]/12 flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="font-mono text-[#8C7046] uppercase tracking-wider text-[10px]">
              Owner / Manager Tool · Dry Run First
            </p>
            <h3 className="font-display text-2xl text-[#202D29] mt-0.5">
              PMS Inventory Reconciliation
            </h3>
            <p className="text-[#525852] mt-1">
              Read-only paginated scan across all rooms and booking records. Nothing is changed until you preview and explicitly confirm Apply.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reconciliation modal"
            className="w-9 h-9 border border-[#202D29]/15 inline-flex items-center justify-center hover:bg-[#F6F4EF] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth Session Status Bar */}
        <div
          className={`px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
            canApplyNow
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {canApplyNow ? (
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            )}
            <span className="leading-snug">
              {canApplyNow
                ? `Google Admin session verified: ${sessionCheck?.email} (${actorRole})`
                : sessionCheck?.message ||
                  'Your Owner/Manager session is not connected. Please sign in with the authorized Google Admin account.'}
            </span>
          </div>
          {!canApplyNow && onConnectGoogleAuth && permissions.canApplyInventoryFix && (
            <button
              type="button"
              disabled={connectingGoogle}
              onClick={() => void handleReconnectGoogle()}
              className="px-3 h-8 bg-[#202D29] text-[#FCFAF6] font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
            >
              {connectingGoogle ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5 text-[#D6BE96]" />
              )}
              <span>{connectingGoogle ? 'Connecting...' : 'Sign In with Google'}</span>
            </button>
          )}
        </div>

        {/* Sub-Tabs */}
        <div className="px-5 pt-3 border-b border-[#202D29]/10 flex items-center justify-between gap-3 shrink-0 bg-[#FCFAF6]">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setViewMode('discrepancies')}
              className={`px-3.5 py-2 font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'discrepancies'
                  ? 'border-[#202D29] text-[#202D29]'
                  : 'border-transparent text-[#525852] hover:text-[#202D29]'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Discrepancies ({summary.total})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              className={`px-3.5 py-2 font-medium border-b-2 cursor-pointer inline-flex items-center gap-1.5 ${
                viewMode === 'history'
                  ? 'border-[#202D29] text-[#202D29]'
                  : 'border-transparent text-[#525852] hover:text-[#202D29]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Reconciliation History</span>
            </button>
          </div>
          {report && (
            <span className="text-[10px] font-mono text-[#6F7D70] pb-2">
              {report.dryRunId} · {report.scanComplete ? 'Complete scan' : 'Partial / local scan'}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {viewMode === 'discrepancies' ? (
            <>
              {/* Top Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                {[
                  { label: 'Rooms Scanned', value: report?.roomsScanned ?? 0, tone: 'bg-[#FCFAF6]' },
                  { label: 'Bookings', value: report?.bookingsScanned ?? 0, tone: 'bg-[#FCFAF6]' },
                  { label: 'Discrepancies', value: summary.total, tone: 'bg-[#FCFAF6]' },
                  { label: 'High Priority', value: summary.highPriority, tone: summary.highPriority ? 'bg-red-50 text-red-900' : 'bg-[#FCFAF6]' },
                  { label: 'Review Req.', value: summary.reviewRequired, tone: summary.reviewRequired ? 'bg-amber-50 text-amber-900' : 'bg-[#FCFAF6]' },
                  { label: 'Fixable', value: summary.fixable, tone: summary.fixable ? 'bg-emerald-50 text-emerald-900' : 'bg-[#FCFAF6]' },
                  { label: 'Conflict / Blk', value: summary.conflict + summary.blocked, tone: summary.conflict + summary.blocked ? 'bg-red-50 text-red-900' : 'bg-[#FCFAF6]' },
                  { label: 'Resolved', value: summary.alreadyResolved, tone: 'bg-sky-50 text-sky-900' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className={`border border-[#202D29]/12 px-2.5 py-2 ${stat.tone}`}
                  >
                    <p className="text-[10px] text-[#525852] leading-tight">{stat.label}</p>
                    <p className="text-base font-mono font-bold mt-0.5 tabular-nums">{stat.value}</p>
                  </div>
                ))}
              </div>

              {report && report.malformedDocsCount > 0 && (
                <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  Skipped {report.malformedDocsCount} malformed document(s) during scan.
                </div>
              )}

              {scanError && (
                <div
                  className="p-3 bg-red-50 border border-red-200 text-red-900 flex items-start gap-2"
                  role="alert"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Structured Per-Item Apply Report */}
              {applyResult && (
                <div
                  className={`p-3.5 border space-y-2 ${
                    applyResult.authError || applyResult.errors.length > 0
                      ? 'bg-red-50/70 border-red-300 text-red-950'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      Operation {applyResult.operationId}: {applyResult.appliedCount} applied ·{' '}
                      {applyResult.alreadyResolvedCount} already resolved ·{' '}
                      {applyResult.blockedCount} blocked · {applyResult.errors.length} failed
                    </p>
                    <span className="text-[10px] font-mono">Dry Run: {applyResult.dryRunId}</span>
                  </div>
                  {applyResult.authError && (
                    <p className="text-[11px] font-medium">{applyResult.authError}</p>
                  )}
                  {applyResult.itemResults.length > 0 && (
                    <ul className="space-y-1 pt-1 border-t border-current/15">
                      {applyResult.itemResults.map((res) => (
                        <li
                          key={`${res.discrepancyId}-${res.action}`}
                          className="text-[11px] flex flex-wrap items-baseline gap-1.5"
                        >
                          <span className="font-mono font-bold uppercase text-[9px] px-1.5 py-0.5 bg-white/80 border border-current/25">
                            {res.status}
                          </span>
                          <span className="font-mono font-semibold">
                            Room {res.roomNumber}
                            {res.bookingReference ? ` (${res.bookingReference})` : ''}
                          </span>
                          <span>— {res.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Preview Fix Drawer */}
              {previewItem && (
                <div className="p-4 bg-[#F6F4EF] border border-[#A88A5C] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-wider text-[#8C7046]">
                        Before / After Preview · Room {previewItem.roomNumber}
                        {previewItem.bookingReference ? ` · ${previewItem.bookingReference}` : ''}
                      </p>
                      <p className="font-semibold text-[#202D29] mt-0.5">
                        {decisionsById[previewItem.id] === 'retain'
                          ? 'Action B — Retain Remaining Nights (Documented Reason)'
                          : 'Proposed Action — ' + previewItem.recommendedCorrection}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewId(null)}
                      className="text-[11px] underline cursor-pointer shrink-0"
                    >
                      Close Preview
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                    <div className="p-2.5 bg-white border border-[#202D29]/12">
                      <p className="font-semibold text-red-900 mb-1">Before (Current Record)</p>
                      <p className="text-[#242724]">{previewItem.conflictingData}</p>
                    </div>
                    <div className="p-2.5 bg-white border border-emerald-200">
                      <p className="font-semibold text-emerald-900 mb-1">After (Proposed State)</p>
                      <p className="text-[#242724]">
                        {decisionsById[previewItem.id] === 'retain'
                          ? `Remaining nights stay blocked with recorded Owner/Manager reason: "${retainReasonsById[previewItem.id] || '(enter reason below)'}".`
                          : previewItem.expectedData}
                      </p>
                    </div>
                  </div>
                  {previewItem.dateRange && (
                    <p className="text-[11px] text-[#202D29]">
                      <strong>Affected dates:</strong> {previewItem.dateRange.startDate} →{' '}
                      {previewItem.dateRange.endDate} ({previewItem.dateRange.nightsCount} night(s))
                      · <strong>Financial impact:</strong> None — original booking dates, totals, and payments remain preserved with no auto-refund.
                    </p>
                  )}
                </div>
              )}

              {/* Filters & Bulk Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['high', 'High Priority'],
                      ['fixable', 'Fixable'],
                      ['review_required', 'Review Required'],
                      ['conflict', 'Conflict'],
                      ['blocked', 'Blocked'],
                      ['already_resolved', 'Already Resolved'],
                    ] as Array<[ReconFilterKey, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-2.5 py-1 border text-[11px] cursor-pointer ${
                        filter === key
                          ? 'bg-[#202D29] text-[#FCFAF6] border-[#202D29]'
                          : 'bg-white text-[#242724] border-[#202D29]/15 hover:bg-[#F6F4EF]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        (report?.discrepancies || [])
                          .filter((i) => i.classification === 'fixable')
                          .map((i) => i.id)
                      )
                    }
                    className="underline cursor-pointer"
                  >
                    Select Fixable
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="underline cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>
              </div>

              {/* Discrepancy List */}
              {scanning ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-[#525852]">
                  <Loader2 className="w-6 h-6 animate-spin text-[#8C7046]" />
                  <span>Scanning all rooms and paginated booking records (read-only)...</span>
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="p-8 bg-emerald-50/60 border border-emerald-200 text-center space-y-1.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto" />
                  <p className="font-semibold text-emerald-950">
                    {summary.total === 0
                      ? 'All clear — zero inventory discrepancies detected.'
                      : 'No discrepancies match the selected filter.'}
                  </p>
                  <p className="text-[#525852]">
                    {report
                      ? `Scanned ${report.roomsScanned} room(s) and ${report.bookingsScanned} booking(s) at ${new Date(report.scannedAt).toLocaleTimeString()}.`
                      : 'Room Board, Room Details, Timeline, and Bookings are aligned.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredItems.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    const disabled =
                      item.actionType === 'manual_review' || item.classification === 'conflict';
                    const decision = decisionsById[item.id] || 'release';
                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 border space-y-2 ${
                          disabled
                            ? 'bg-red-50/50 border-red-200'
                            : checked
                              ? 'bg-amber-50/60 border-amber-400'
                              : 'bg-[#FCFAF6] border-[#202D29]/15'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            disabled={disabled}
                            checked={checked}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked
                                  ? [...prev, item.id]
                                  : prev.filter((id) => id !== item.id)
                              )
                            }
                            aria-label={`Select Room ${item.roomNumber} ${item.bookingReference || ''}`}
                            className="mt-1 accent-[#202D29] cursor-pointer disabled:cursor-not-allowed"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-[#202D29]">
                                Room {item.roomNumber}
                              </span>
                              {item.bookingReference && (
                                <span className="font-mono text-[#8C7046]">
                                  {item.bookingReference}
                                </span>
                              )}
                              <span
                                className={`px-1.5 py-0.5 text-[9px] uppercase font-semibold border ${
                                  item.severity === 'high'
                                    ? 'bg-red-100 border-red-300 text-red-900'
                                    : item.severity === 'medium'
                                      ? 'bg-amber-100 border-amber-300 text-amber-900'
                                      : 'bg-stone-100 border-stone-300 text-stone-800'
                                }`}
                              >
                                {item.severity}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 text-[9px] uppercase font-semibold border ${CLASSIFICATION_BADGE[item.classification]}`}
                              >
                                {CLASSIFICATION_LABEL[item.classification]}
                              </span>
                              <span className="px-1.5 py-0.5 text-[9px] bg-white border border-[#202D29]/15 text-[#525852]">
                                Permission: {item.requiredPermission}
                              </span>
                              <span className="px-1.5 py-0.5 text-[9px] bg-white border border-[#202D29]/15 text-[#525852] capitalize">
                                Status: {item.resolutionStatus}
                              </span>
                            </div>

                            <p className="font-semibold text-[#202D29]">{item.problem}</p>
                            <p className="text-[11px] text-[#525852]">
                              <strong>Existing:</strong> {item.conflictingData}
                            </p>
                            <p className="text-[11px] text-[#525852]">
                              <strong>Evidence:</strong> {item.evidence}
                            </p>
                            <p className="text-[11px] text-[#202D29]">
                              <strong>Expected / Recommended:</strong> {item.recommendedCorrection}
                            </p>

                            {item.dateRange && (
                              <p className="text-[11px] font-mono text-[#202D29] bg-white/80 border border-[#202D29]/10 px-2 py-1 inline-block">
                                {item.dateRange.startDate} → {item.dateRange.endDate} ({item.dateRange.nightsCount} night(s))
                              </p>
                            )}

                            {/* Explicit Two-Option Owner Decision for Unexplained Early Check-Out */}
                            {item.supportsRetainDecision && !disabled && (
                              <div className="mt-2 p-2.5 bg-white border border-[#202D29]/15 space-y-2">
                                <p className="font-medium text-[#202D29] text-[11px]">
                                  Owner Decision (financial totals &amp; payment history stay untouched):
                                </p>
                                <div className="flex flex-wrap gap-3">
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="radio"
                                      name={`decision-${item.id}`}
                                      checked={decision === 'release'}
                                      onChange={() => {
                                        setDecisionsById((prev) => ({
                                          ...prev,
                                          [item.id]: 'release',
                                        }));
                                        setSelectedIds((prev) =>
                                          prev.includes(item.id) ? prev : [...prev, item.id]
                                        );
                                      }}
                                      className="accent-[#202D29]"
                                    />
                                    <span>
                                      <strong>Action A:</strong> Release Remaining Nights (Recommended)
                                    </span>
                                  </label>
                                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                    <input
                                      type="radio"
                                      name={`decision-${item.id}`}
                                      checked={decision === 'retain'}
                                      onChange={() => {
                                        setDecisionsById((prev) => ({
                                          ...prev,
                                          [item.id]: 'retain',
                                        }));
                                        setSelectedIds((prev) =>
                                          prev.includes(item.id) ? prev : [...prev, item.id]
                                        );
                                      }}
                                      className="accent-[#202D29]"
                                    />
                                    <span>
                                      <strong>Action B:</strong> Retain Remaining Nights (Reason Required)
                                    </span>
                                  </label>
                                </div>
                                {decision === 'retain' && (
                                  <input
                                    type="text"
                                    value={retainReasonsById[item.id] || ''}
                                    onChange={(e) =>
                                      setRetainReasonsById((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Mandatory retention reason (e.g., Corporate hold approved by GM)..."
                                    className="w-full h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/25 text-[11px]"
                                  />
                                )}
                              </div>
                            )}

                            <div className="pt-1 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewId(item.id)}
                                className="px-2.5 h-7 border border-[#202D29]/20 bg-white hover:bg-[#F6F4EF] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Preview Fix</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Immutable Reconciliation Audit History */
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-[#525852]">
                  Durable read-only audit trail of reconciliation runs, early check-out inventory releases, and documented retentions. Deletion is disabled.
                </p>
                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  className="px-3 h-8 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              </div>
              {historyLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-[#525852]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#8C7046]" />
                  <span>Loading reconciliation history...</span>
                </div>
              ) : historyError ? (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950">
                  {historyError}
                </div>
              ) : historyLogs.length === 0 ? (
                <div className="p-6 bg-[#FCFAF6] border border-[#202D29]/12 text-center text-[#525852]">
                  No reconciliation or early check-out inventory decisions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto border border-[#202D29]/15">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[#F6F4EF] border-b border-[#202D29]/15">
                      <tr>
                        <th className="p-2.5 font-semibold">Date</th>
                        <th className="p-2.5 font-semibold">Ref</th>
                        <th className="p-2.5 font-semibold">Action</th>
                        <th className="p-2.5 font-semibold">Staff</th>
                        <th className="p-2.5 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202D29]/10">
                      {historyLogs.map((log) => (
                        <tr key={log.id} className="align-top bg-white">
                          <td className="p-2.5 font-mono whitespace-nowrap text-[#525852]">
                            {log.createdAt ? new Date(log.createdAt).toLocaleString('en-IN') : '—'}
                          </td>
                          <td className="p-2.5 font-mono whitespace-nowrap text-[#8C7046]">
                            {log.reference || log.entityId}
                          </td>
                          <td className="p-2.5 whitespace-nowrap font-medium text-[#202D29]">
                            {log.action.replace(/_/g, ' ')}
                          </td>
                          <td className="p-2.5 whitespace-nowrap">
                            <div>{log.actorEmail}</div>
                            <div className="text-[10px] text-[#6F7D70] capitalize">{log.actorRole}</div>
                          </td>
                          <td className="p-2.5 text-[#242724]">
                            {log.oldSummary && (
                              <p className="text-[#6F7D70]">Prev: {log.oldSummary}</p>
                            )}
                            <p>{log.newSummary || '—'}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#202D29]/12 bg-[#FCFAF6] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            disabled={scanning}
            onClick={() => void runDryRun()}
            className="px-3.5 h-9 border border-[#202D29]/25 bg-white hover:bg-[#F6F4EF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? 'Scanning...' : 'Run Dry Run'}</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-9 border border-[#202D29]/20 bg-white hover:bg-[#F6F4EF] cursor-pointer"
            >
              Close
            </button>
            {viewMode === 'discrepancies' && (
              <button
                type="button"
                disabled={selectedIds.length === 0 || applying || !canApplyNow}
                onClick={() => void handleApplySelected()}
                title={
                  !canApplyNow
                    ? 'Sign in with the authorized Google Owner/Manager account to apply fixes.'
                    : undefined
                }
                className="px-4 h-9 bg-[#202D29] text-[#FCFAF6] font-medium disabled:opacity-45 cursor-pointer inline-flex items-center gap-1.5"
              >
                {applying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {applying
                    ? 'Applying Fixes...'
                    : `Apply ${selectedIds.length} Selected Fix(es)`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

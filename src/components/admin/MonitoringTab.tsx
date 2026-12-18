import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import {
  Activity,
  ArrowUpRight,
  BedDouble,
  CalendarPlus,
  Check,
  Inbox,
  MessageSquare,
  RefreshCw,
  Search,
  Server,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useSiteContent } from '../../context/SiteContentContext';
import type {
  EnquiryRecord,
  MonitoringEventRecord,
  PmsRoomRecord,
} from '../../types/admin';

interface SystemHealthReport {
  ok: boolean;
  timestamp: string;
  uptimeSeconds: number;
  memoryRssMb: number;
  nodeVersion: string;
  smtpConfigured: boolean;
  resendConfigured: boolean;
  googleMapsConfigured: boolean;
  adminPasscodeEnvConfigured: boolean;
}

export interface MonitoringTabProps {
  isCloudAuthed: boolean;
  serverToken: string | null;
  onConvertEnquiryToPms: (enquiry: EnquiryRecord) => void;
}

function toIsoDate(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && 'toDate' in (raw as Timestamp)) {
    try {
      return (raw as Timestamp).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

export function MonitoringTab({
  isCloudAuthed,
  serverToken,
  onConvertEnquiryToPms,
}: MonitoringTabProps) {
  const { buildQuickWhatsAppUrl, cloudConnected } = useSiteContent();

  const [events, setEvents] = useState<MonitoringEventRecord[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryRecord[]>([]);
  const [rooms, setRooms] = useState<PmsRoomRecord[]>([]);
  const [health, setHealth] = useState<SystemHealthReport | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'all' | EnquiryRecord['status']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [savingEnquiryId, setSavingEnquiryId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const fetchServerHealth = useCallback(async () => {
    if (!serverToken) return;
    setHealthLoading(true);
    try {
      const res = await fetch('/api/admin/health', {
        headers: { Authorization: `Bearer ${serverToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as SystemHealthReport;
        if (data.ok) setHealth(data);
      }
    } catch {
      // Ignore if running in static preview without API runtime
    } finally {
      setHealthLoading(false);
    }
  }, [serverToken]);

  useEffect(() => {
    void fetchServerHealth();
  }, [fetchServerHealth]);

  useEffect(() => {
    if (!isCloudAuthed) return;

    const unsubEvents = onSnapshot(
      query(collection(db, 'monitoring_events'), limit(150)),
      (snap) => {
        const list: MonitoringEventRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          list.push({
            id: docSnap.id,
            eventType: (data.eventType as MonitoringEventRecord['eventType']) || 'page_view',
            path: typeof data.path === 'string' ? data.path : '/',
            label: typeof data.label === 'string' ? data.label : '',
            viewportClass:
              (data.viewportClass as MonitoringEventRecord['viewportClass']) || 'desktop',
            createdAt: toIsoDate(data.createdAt),
          });
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setEvents(list);
      },
      () => {}
    );

    const unsubEnquiries = onSnapshot(
      query(collection(db, 'enquiries'), limit(100)),
      (snap) => {
        const list: EnquiryRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          list.push({
            id: docSnap.id,
            reference: typeof data.reference === 'string' ? data.reference : docSnap.id,
            enquiryType: typeof data.enquiryType === 'string' ? data.enquiryType : 'Enquiry',
            fullName: typeof data.fullName === 'string' ? data.fullName : 'Guest',
            mobileNumber: typeof data.mobileNumber === 'string' ? data.mobileNumber : '',
            email: typeof data.email === 'string' ? data.email : '',
            summary: typeof data.summary === 'string' ? data.summary : '',
            sourcePage: typeof data.sourcePage === 'string' ? data.sourcePage : '/',
            status: (data.status as EnquiryRecord['status']) || 'new',
            staffNotes: typeof data.staffNotes === 'string' ? data.staffNotes : '',
            createdAt: toIsoDate(data.createdAt),
          });
        });
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setEnquiries(list);
      },
      () => {}
    );

    const unsubRooms = onSnapshot(
      query(collection(db, 'pms_rooms'), limit(60)),
      (snap) => {
        const list: PmsRoomRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Omit<PmsRoomRecord, 'id'>;
          list.push({ id: docSnap.id, ...data });
        });
        setRooms(list);
      },
      () => {}
    );

    return () => {
      unsubEvents();
      unsubEnquiries();
      unsubRooms();
    };
  }, [isCloudAuthed]);

  const metrics = useMemo(() => {
    const pageViews = events.filter((e) => e.eventType === 'page_view').length;
    const contactClicks = events.filter(
      (e) => e.eventType === 'whatsapp_click' || e.eventType === 'call_click'
    ).length;
    const newEnquiries = enquiries.filter((e) => e.status === 'new').length;
    const occupiedRooms = rooms.filter((r) => r.status === 'Occupied').length;
    const totalRooms = rooms.length > 0 ? rooms.length : 40;

    const routeCounts = new Map<string, number>();
    const viewportCounts = { mobile: 0, tablet: 0, desktop: 0 };

    for (const evt of events) {
      viewportCounts[evt.viewportClass] = (viewportCounts[evt.viewportClass] || 0) + 1;
      if (evt.eventType === 'page_view') {
        routeCounts.set(evt.path, (routeCounts.get(evt.path) || 0) + 1);
      }
    }

    const topRoutes = Array.from(routeCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      pageViews,
      contactClicks,
      newEnquiries,
      occupiedRooms,
      totalRooms,
      topRoutes,
      viewportCounts,
    };
  }, [events, enquiries, rooms]);

  const filteredEnquiries = useMemo(() => {
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          item.fullName.toLowerCase().includes(q) ||
          item.mobileNumber.toLowerCase().includes(q) ||
          item.reference.toLowerCase().includes(q) ||
          item.summary.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enquiries, statusFilter, searchQuery]);

  const handleUpdateEnquiry = async (
    enq: EnquiryRecord,
    nextStatus: EnquiryRecord['status'],
    nextNotes: string
  ) => {
    if (!isCloudAuthed) return;
    setSavingEnquiryId(enq.id);
    try {
      // Strictly update only 'status' & 'staffNotes' per firestore.rules
      await updateDoc(doc(db, 'enquiries', enq.id), {
        status: nextStatus,
        staffNotes: nextNotes.slice(0, 500),
      });
      setNotice(`Enquiry ${enq.reference} updated (${nextStatus}).`);
    } finally {
      setSavingEnquiryId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI CARDS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#202D29]/12 p-4">
          <div className="flex items-center justify-between text-xs text-[#6F7D70]">
            <span>Tracked Page Views</span>
            <Activity className="w-4 h-4 text-[#8C7046]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 tabular-nums">
            {metrics.pageViews}
          </p>
          <p className="text-[11px] text-[#6F7D70] mt-1 tabular-nums">
            {events.length} total live events
          </p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4">
          <div className="flex items-center justify-between text-xs text-[#6F7D70]">
            <span>Guest Enquiries</span>
            <Inbox className="w-4 h-4 text-[#8C7046]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 tabular-nums">
            {enquiries.length}
          </p>
          <p className="text-[11px] text-amber-800 mt-1 tabular-nums">
            {metrics.newEnquiries} awaiting follow-up
          </p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4">
          <div className="flex items-center justify-between text-xs text-[#6F7D70]">
            <span>WhatsApp &amp; Call Leads</span>
            <MessageSquare className="w-4 h-4 text-[#8C7046]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 tabular-nums">
            {metrics.contactClicks}
          </p>
          <p className="text-[11px] text-[#6F7D70] mt-1">Direct reception taps</p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4">
          <div className="flex items-center justify-between text-xs text-[#6F7D70]">
            <span>Rooms Occupied</span>
            <BedDouble className="w-4 h-4 text-[#8C7046]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl text-[#202D29] mt-1 tabular-nums">
            {metrics.occupiedRooms} / {metrics.totalRooms}
          </p>
          <p className="text-[11px] text-[#6F7D70] mt-1">Live PMS occupancy</p>
        </div>
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4" />
            <span>{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice('')}
            className="text-emerald-800 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TRAFFIC, DEVICE BREAKDOWN & SERVER HEALTH */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white border border-[#202D29]/12 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
            <h3 className="font-display text-lg text-[#202D29]">
              Top Visited Pages &amp; Visitor Devices
            </h3>
            <span className="text-[11px] text-[#6F7D70]">
              {isCloudAuthed ? 'Live Firestore Feed' : 'Sign in with Google for live feed'}
            </span>
          </div>

          {!isCloudAuthed ? (
            <p className="text-xs text-[#525852] py-4">
              Visitor traffic and guest enquiry logs require Cloud Database authentication. Use
              the &ldquo;Connect Cloud Sync (Google Sign-In)&rdquo; button above to stream live
              monitoring records.
            </p>
          ) : metrics.topRoutes.length === 0 ? (
            <p className="text-xs text-[#6F7D70] py-4">
              No page views recorded yet. Public visitor traffic automatically populates here.
            </p>
          ) : (
            <div className="space-y-3">
              {metrics.topRoutes.map(([routePath, count]) => {
                const pct = Math.max(
                  8,
                  Math.round((count / Math.max(1, metrics.pageViews)) * 100)
                );
                return (
                  <div key={routePath} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono text-[#202D29]">{routePath}</span>
                      <span className="text-[#525852] tabular-nums">{count} views</span>
                    </div>
                    <div className="h-2 bg-[#F2EEE5] overflow-hidden">
                      <div
                        className="h-full bg-[#202D29]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-3 border-t border-[#202D29]/10 grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="text-[#6F7D70]">Mobile</p>
                  <p className="font-display text-lg text-[#202D29]">
                    {metrics.viewportCounts.mobile}
                  </p>
                </div>
                <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="text-[#6F7D70]">Tablet</p>
                  <p className="font-display text-lg text-[#202D29]">
                    {metrics.viewportCounts.tablet}
                  </p>
                </div>
                <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                  <p className="text-[#6F7D70]">Desktop</p>
                  <p className="font-display text-lg text-[#202D29]">
                    {metrics.viewportCounts.desktop}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
            <h3 className="font-display text-lg text-[#202D29] inline-flex items-center gap-2">
              <Server className="w-4 h-4 text-[#8C7046]" />
              <span>Website Health</span>
            </h3>
            <button
              type="button"
              onClick={() => void fetchServerHealth()}
              disabled={healthLoading || !serverToken}
              aria-label="Refresh system health"
              className="w-8 h-8 border border-[#202D29]/15 inline-flex items-center justify-center text-[#202D29] hover:border-[#A88A5C] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <dl className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-[#6F7D70]">Cloud CMS Stream</dt>
              <dd className="font-medium text-[#202D29]">
                {cloudConnected ? 'Connected' : 'Local Mode'}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#6F7D70]">Server API Runtime</dt>
              <dd className="font-medium text-[#202D29] tabular-nums">
                {health ? `Healthy (${health.nodeVersion})` : serverToken ? 'Checking...' : 'Static/Token Only'}
              </dd>
            </div>
            {health && (
              <>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6F7D70]">Process Uptime</dt>
                  <dd className="font-medium text-[#202D29] tabular-nums">
                    {Math.floor(health.uptimeSeconds / 60)}m {health.uptimeSeconds % 60}s
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6F7D70]">Memory RSS</dt>
                  <dd className="font-medium text-[#202D29] tabular-nums">
                    {health.memoryRssMb} MB
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6F7D70]">Email Notifications</dt>
                  <dd className="font-medium text-[#202D29]">
                    {health.smtpConfigured
                      ? 'SMTP Active'
                      : health.resendConfigured
                        ? 'Resend Active'
                        : 'WhatsApp Direct'}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="text-[#6F7D70]">Google Maps API Key</dt>
                  <dd className="font-medium text-[#202D29]">
                    {health.googleMapsConfigured ? 'Configured' : 'Interactive Embed Fallback'}
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>
      </div>

      {/* GUEST ENQUIRIES INBOX */}
      <section className="bg-white border border-[#202D29]/12 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
          <div>
            <h3 className="font-display text-xl text-[#202D29]">
              Guest Enquiries Inbox ({filteredEnquiries.length})
            </h3>
            <p className="text-xs text-[#6F7D70]">
              Track room, dining, banquet, and general contact enquiries submitted from the website.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | EnquiryRecord['status'])
              }
              className="h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/15 text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="contacted">Contacted</option>
              <option value="converted">Converted to PMS</option>
              <option value="archived">Archived</option>
            </select>

            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search guest, phone, ref..."
                className="w-full h-10 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/15 text-xs"
              />
            </div>
          </div>
        </div>

        {filteredEnquiries.length === 0 ? (
          <p className="text-xs text-[#6F7D70] py-6 text-center">
            {isCloudAuthed
              ? 'No matching guest enquiries found yet.'
              : 'Connect Cloud Sync (Google Sign-In) above to inspect incoming guest enquiries.'}
          </p>
        ) : (
          <div className="space-y-3">
            {filteredEnquiries.map((enq) => {
              const currentNote =
                draftNotes[enq.id] !== undefined ? draftNotes[enq.id] : enq.staffNotes;
              const whatsappHref = buildQuickWhatsAppUrl(
                `Regarding your ${enq.enquiryType} (${enq.reference}), our reception desk at Hotel Shri Ram International is happy to assist you.`
              );

              return (
                <div
                  key={enq.id}
                  className="p-4 border border-[#202D29]/12 bg-[#FCFAF6] space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="font-mono text-xs font-semibold text-[#202D29]">
                          {enq.reference}
                        </span>
                        <span className="text-xs font-medium text-[#8C7046]">
                          {enq.enquiryType}
                        </span>
                        <span className="text-[11px] text-[#6F7D70] tabular-nums">
                          {new Date(enq.createdAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="font-display text-lg text-[#202D29] mt-1">
                        {enq.fullName}{' '}
                        <span className="font-sans text-xs text-[#525852] tabular-nums">
                          · {enq.mobileNumber}
                          {enq.email ? ` · ${enq.email}` : ''}
                        </span>
                      </p>
                    </div>

                    <select
                      aria-label={`Status for ${enq.reference}`}
                      value={enq.status}
                      disabled={savingEnquiryId === enq.id}
                      onChange={(e) =>
                        void handleUpdateEnquiry(
                          enq,
                          e.target.value as EnquiryRecord['status'],
                          currentNote
                        )
                      }
                      className="h-9 px-2.5 bg-white border border-[#202D29]/20 text-xs font-medium"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="converted">Converted</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <p className="text-xs sm:text-sm text-[#242724] leading-relaxed">
                    {enq.summary}
                  </p>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[#202D29]/10">
                    <input
                      type="text"
                      value={currentNote}
                      onChange={(e) =>
                        setDraftNotes((prev) => ({ ...prev, [enq.id]: e.target.value }))
                      }
                      placeholder="Add reception follow-up note..."
                      className="flex-1 h-9 px-3 bg-white border border-[#202D29]/15 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={savingEnquiryId === enq.id}
                        onClick={() =>
                          void handleUpdateEnquiry(enq, enq.status, currentNote)
                        }
                        className="min-h-[36px] px-3 py-1.5 bg-[#202D29] text-[#FCFAF6] text-xs font-medium cursor-pointer"
                      >
                        Save Note
                      </button>
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-3 py-1.5 border border-[#202D29]/20 bg-white text-xs font-medium text-[#202D29] inline-flex items-center gap-1 hover:border-[#A88A5C]"
                      >
                        <span>WhatsApp</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          await handleUpdateEnquiry(enq, 'converted', currentNote);
                          onConvertEnquiryToPms(enq);
                        }}
                        className="min-h-[36px] px-3 py-1.5 bg-[#A88A5C] text-[#FCFAF6] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#94774A] cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>Convert to PMS</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

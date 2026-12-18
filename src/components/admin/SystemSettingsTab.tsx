import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDriveDownload,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useSiteContent } from '../../context/SiteContentContext';
import { runDatabaseFoundationMigration } from '../../services/dbMigration';
import type { RolePermissions } from '../../utils/rbac';
import type { StaffRole } from '../../types/admin';

interface SystemSettingsTabProps {
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  serverToken: string | null;
  permissions: RolePermissions;
}

interface ServerDiagnostics {
  ok?: boolean;
  configured?: boolean;
  hasEnvPasscode?: boolean;
  vercelRuntime?: boolean;
  smtpConfigured?: boolean;
  firebaseProjectId?: string;
}

export function SystemSettingsTab({
  isCloudAuthed,
  actorEmail,
  actorRole,
  serverToken,
  permissions,
}: SystemSettingsTabProps) {
  const {
    settings,
    publishedBlocks,
    draftBlocks,
    draftSectionKeys,
    revisions,
    allGalleryAssets,
    events,
    isOnline,
    cloudConnected,
    lastSyncAt,
    isPreviewMode,
    canPreviewDrafts,
    setPreviewMode,
    publishAllDrafts,
  } = useSiteContent();

  const [serverHealth, setServerHealth] = useState<ServerDiagnostics | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadDiagnostics = async () => {
    setHealthLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/health', {
        method: 'GET',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
          ...(serverToken ? { Authorization: `Bearer ${serverToken}` } : {}),
        },
      });
      if (res.ok) {
        const data = (await res.json()) as ServerDiagnostics;
        setServerHealth(data);
      } else {
        setServerHealth(null);
      }
    } catch {
      setServerHealth(null);
    } finally {
      setHealthLoading(false);
    }
  };

  useEffect(() => {
    void loadDiagnostics();
  }, [serverToken]);

  const handleExportSnapshot = () => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      exportedBy: actorEmail,
      hotel: settings.name,
      settings,
      publishedBlocks,
      draftBlocks,
      galleryAssetsCount: allGalleryAssets.length,
      eventsCount: events.length,
      revisionsCount: revisions.length,
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sri-cms-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported full published + draft CMS JSON snapshot.');
  };

  const handleRunSchemaBackfill = async () => {
    if (!isCloudAuthed || migrating) return;
    setMigrating(true);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await runDatabaseFoundationMigration({
        defaultRoomTariff: settings.defaultRoomTariff || 2200,
        actorEmail,
      });
      const summaryParts = Object.entries(res.byCollection).map(([col, count]) => `${col} (${count})`);
      setNotice(
        res.createdCount > 0
          ? `Non-destructive backfill completed: ${res.createdCount} record(s) across ${summaryParts.join(', ')}.`
          : 'Database collections already match the canonical schema. Zero overwrites made.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backfill check failed.');
    } finally {
      setMigrating(false);
    }
  };

  const handlePublishAll = async () => {
    if (!canPreviewDrafts || draftSectionKeys.length === 0 || publishing) return;
    setPublishing(true);
    setNotice('');
    setErrorMsg('');
    try {
      const res = await publishAllDrafts('Published pending drafts from System Settings');
      setNotice(`Published ${res.count} pending CMS draft section(s) to the live website.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish pending drafts.');
    } finally {
      setPublishing(false);
    }
  };

  if (!permissions.canManageSystem) {
    return (
      <div className="bg-white border border-red-200 p-6 text-xs text-red-900">
        System Settings are restricted to the Owner / Super Admin role.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* System Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div className="bg-white border border-[#202D29]/12 p-4 space-y-1">
          <p className="text-[#6F7D70] flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#8C7046]" />
            <span>Firestore Sync State</span>
          </p>
          <p className="font-display text-lg text-[#202D29]">
            {!isOnline ? 'Browser Offline' : cloudConnected ? 'Live Connected' : 'Standby'}
          </p>
          <p className="text-[11px] text-[#6F7D70] tabular-nums">
            {lastSyncAt ? `Last packet: ${new Date(lastSyncAt).toLocaleTimeString()}` : 'Waiting for packet'}
          </p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4 space-y-1">
          <p className="text-[#6F7D70] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#8C7046]" />
            <span>Cloud Authentication</span>
          </p>
          <p className="font-display text-lg text-[#202D29]">
            {isCloudAuthed ? 'Firebase Verified' : 'Server Session Only'}
          </p>
          <p className="text-[11px] text-[#6F7D70] truncate">{actorEmail}</p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4 space-y-1">
          <p className="text-[#6F7D70] flex items-center gap-1.5">
            <Server className="w-3.5 h-3.5 text-[#8C7046]" />
            <span>CMS Content &amp; Drafts</span>
          </p>
          <p className="font-display text-lg text-[#202D29] tabular-nums">
            {Object.keys(publishedBlocks).length} Blocks · {draftSectionKeys.length} Drafts
          </p>
          <p className="text-[11px] text-[#6F7D70] tabular-nums">
            {revisions.length} historical revisions logged
          </p>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-4 space-y-1">
          <p className="text-[#6F7D70] flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-[#8C7046]" />
            <span>Media &amp; Events Index</span>
          </p>
          <p className="font-display text-lg text-[#202D29] tabular-nums">
            {allGalleryAssets.length} Media · {events.length} Events
          </p>
          <p className="text-[11px] text-[#6F7D70] tabular-nums">
            {settings.totalRooms} Canonical Rooms Configured
          </p>
        </div>
      </div>

      {/* Main System Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
        <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
            <div>
              <h2 className="font-display text-lg text-[#202D29]">
                Database Backups &amp; Schema Maintenance
              </h2>
              <p className="text-[11px] text-[#6F7D70]">
                Export full website configuration or run non-destructive schema backfill checks.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleExportSnapshot}
              className="w-full min-h-[42px] px-4 border border-[#202D29]/20 bg-[#FCFAF6] hover:border-[#A88A5C] text-[#202D29] font-medium flex items-center justify-between cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Download className="w-4 h-4 text-[#8C7046]" />
                <span>Download Full CMS &amp; Settings Snapshot (.json)</span>
              </span>
              <span className="text-[11px] text-[#6F7D70]">Read-only export</span>
            </button>

            <button
              type="button"
              disabled={!isCloudAuthed || migrating}
              onClick={() => void handleRunSchemaBackfill()}
              className="w-full min-h-[42px] px-4 bg-[#202D29] text-[#FCFAF6] hover:bg-[#2F413B] font-medium flex items-center justify-between disabled:opacity-50 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <HardDriveDownload className="w-4 h-4 text-[#D6BE96]" />
                <span>
                  {migrating
                    ? 'Running Non-Destructive Schema Sync...'
                    : 'Run Safe Non-Destructive Database Backfill'}
                </span>
              </span>
              <span className="text-[11px] text-[#D6BE96]">
                {isCloudAuthed ? 'Ready' : 'Requires Google Cloud Auth'}
              </span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#202D29]/10">
            <div>
              <h2 className="font-display text-lg text-[#202D29]">
                Draft Preview &amp; Environment Diagnostics
              </h2>
              <p className="text-[11px] text-[#6F7D70]">
                Inspect unpublished CMS changes or verify live server configuration.
              </p>
            </div>
            <button
              type="button"
              disabled={healthLoading}
              onClick={() => void loadDiagnostics()}
              className="min-h-[34px] px-3 border border-[#202D29]/20 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium text-[#202D29]">Website Draft Preview Mode</p>
                <p className="text-[11px] text-[#6F7D70]">
                  {isPreviewMode
                    ? 'Currently rendering unpublished CMS drafts in this browser session.'
                    : 'Currently rendering strictly published website content.'}
                </p>
              </div>
              <button
                type="button"
                disabled={!canPreviewDrafts}
                onClick={() => setPreviewMode(!isPreviewMode)}
                className="min-h-[36px] px-3 border border-[#202D29]/20 bg-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isPreviewMode ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[#8C7046]" />
                    <span>Exit Preview</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#8C7046]" />
                    <span>Enable Draft Preview</span>
                  </>
                )}
              </button>
            </div>

            {draftSectionKeys.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-amber-950 font-medium">
                  {draftSectionKeys.length} unpublished draft section(s) waiting:
                  {' '}
                  {draftSectionKeys.join(', ')}
                </span>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => void handlePublishAll()}
                  className="min-h-[34px] px-3 bg-[#202D29] text-[#FCFAF6] font-medium cursor-pointer"
                >
                  {publishing ? 'Publishing...' : 'Publish All Pending Drafts'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <span className="text-[#6F7D70] block">Server Session Config</span>
                <span className="font-medium text-[#202D29]">
                  {serverHealth?.configured ? 'Active' : 'Local / Unchecked'}
                </span>
              </div>
              <div className="p-2.5 bg-[#FCFAF6] border border-[#202D29]/10">
                <span className="text-[#6F7D70] block">SMTP Email Alerting</span>
                <span className="font-medium text-[#202D29]">
                  {serverHealth?.smtpConfigured ? 'Configured' : 'Optional / Unset'}
                </span>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-2">
              <Link
                to="/admin/cms/settings"
                className="min-h-[38px] px-3.5 border border-[#202D29]/20 inline-flex items-center gap-1.5 text-[#202D29] hover:border-[#A88A5C]"
              >
                <span>Open Global Hotel Settings</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/admin/audit"
                className="min-h-[38px] px-3.5 border border-[#202D29]/20 inline-flex items-center gap-1.5 text-[#202D29] hover:border-[#A88A5C]"
              >
                <span>Inspect Audit Trail</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

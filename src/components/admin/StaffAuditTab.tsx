import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  History,
  KeyRound,
  Plus,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { recordAuditLog } from '../../services/auditService';
import { validateStaffAccountInput } from '../../services/dbValidation';
import {
  getRolePermissions,
  VALID_STAFF_ROLES,
  type RolePermissions,
} from '../../utils/rbac';
import type {
  AuditLogRecord,
  StaffAccountRecord,
  StaffRole,
} from '../../types/admin';

interface StaffAuditTabProps {
  isCloudAuthed: boolean;
  actorEmail: string;
  actorRole: StaffRole;
  permissions: RolePermissions;
  mode?: 'staff' | 'audit';
}

interface AdminUidDoc {
  uid: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  active: boolean;
}

const ROLE_OPTIONS: { value: StaffRole; label: string }[] = [
  { value: 'manager', label: 'Manager (Operations + CMS + Reports)' },
  { value: 'reception', label: 'Reception (PMS + Enquiries)' },
  { value: 'housekeeping', label: 'Housekeeping (Room Cleaning & Inspection)' },
  { value: 'editor', label: 'Editor (Website CMS + Media + Events)' },
  { value: 'owner', label: 'Owner (Full Governance & Staff RBAC)' },
];

function toIso(raw: unknown): string {
  if (!raw) return new Date().toISOString();
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw) {
    return (raw as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function StaffAuditTab({
  isCloudAuthed,
  actorEmail,
  actorRole,
  permissions,
  mode,
}: StaffAuditTabProps) {
  const [subTab, setSubTab] = useState<'staff' | 'audit'>(
    mode || (permissions.canManageStaff ? 'staff' : 'audit')
  );

  useEffect(() => {
    if (mode) {
      setSubTab(mode);
    }
  }, [mode]);

  // Staff records & active UID role links
  const [staffAccounts, setStaffAccounts] = useState<StaffAccountRecord[]>([]);
  const [adminUids, setAdminUids] = useState<AdminUidDoc[]>([]);

  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('reception');
  const [staffUid, setStaffUid] = useState('');
  const [staffNotes, setStaffNotes] = useState('');

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!isCloudAuthed) return;

    const unsubs: (() => void)[] = [];

    if (permissions.canManageStaff) {
      unsubs.push(
        onSnapshot(query(collection(db, 'staff_accounts'), limit(60)), (snap) => {
          const list: StaffAccountRecord[] = [];
          snap.forEach((d) => {
            list.push({ id: d.id, ...(d.data() as Omit<StaffAccountRecord, 'id'>) });
          });
          list.sort((a, b) => a.email.localeCompare(b.email));
          setStaffAccounts(list);
        })
      );

      unsubs.push(
        onSnapshot(query(collection(db, 'admins'), limit(60)), (snap) => {
          const list: AdminUidDoc[] = [];
          snap.forEach((d) => {
            list.push({ uid: d.id, ...(d.data() as Omit<AdminUidDoc, 'uid'>) });
          });
          setAdminUids(list);
        })
      );
    }

    if (permissions.canViewAuditLogs) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(200)),
          (snap) => {
            const list: AuditLogRecord[] = [];
            snap.forEach((d) => {
              const raw = d.data() as Record<string, unknown>;
              list.push({
                id: d.id,
                actorEmail: String(raw.actorEmail || ''),
                actorRole: (raw.actorRole as AuditLogRecord['actorRole']) || 'system',
                action: String(raw.action || ''),
                entityType: (raw.entityType as AuditLogRecord['entityType']) || 'settings',
                entityId: String(raw.entityId || ''),
                reference: raw.reference ? String(raw.reference) : undefined,
                oldSummary: raw.oldSummary ? String(raw.oldSummary) : undefined,
                newSummary: raw.newSummary ? String(raw.newSummary) : undefined,
                source: String(raw.source || 'admin_console'),
                createdAt: toIso(raw.createdAt),
              });
            });
            setAuditLogs(list);
          }
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [isCloudAuthed, permissions.canManageStaff, permissions.canViewAuditLogs]);

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || saving) return;
    setErrorMsg('');
    setNotice('');

    const cleanEmail = staffEmail.trim().toLowerCase();
    const cleanName = staffName.trim();
    const cleanUid = staffUid.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Enter a valid Google Workspace or Gmail address.');
      return;
    }
    if (cleanName.length < 2) {
      setErrorMsg('Staff display name must be at least 2 characters.');
      return;
    }

    setSaving(true);
    try {
      const accountId = `staff-${cleanEmail.replace(/[^a-z0-9]/g, '-').slice(0, 64)}`;
      const validatedAccount = validateStaffAccountInput(
        {
          id: accountId,
          email: cleanEmail,
          displayName: cleanName,
          role: staffRole,
          active: true,
          notes: staffNotes.trim(),
        },
        auth.currentUser.uid
      );
      await setDoc(doc(db, 'staff_accounts', accountId), validatedAccount);

      if (cleanUid) {
        if (!/^[a-zA-Z0-9_-]{10,128}$/.test(cleanUid)) {
          setErrorMsg('Firebase UID format looks invalid. Directory entry saved without UID binding.');
        } else if (cleanUid === auth.currentUser.uid && actorRole === 'owner' && staffRole !== 'owner') {
          setErrorMsg('Owner cannot self-demote via UID link. Directory entry saved without UID change.');
        } else {
          await setDoc(doc(db, 'admins', cleanUid), {
            uid: cleanUid,
            email: cleanEmail,
            displayName: cleanName.slice(0, 120),
            role: staffRole,
            active: true,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
      }

      await recordAuditLog({
        action: 'staff_role_assigned',
        entityType: 'staff',
        entityId: cleanUid || accountId,
        reference: cleanEmail,
        newSummary: `Role: ${staffRole}${cleanUid ? ` · UID linked` : ''}`,
        actorEmail,
        actorRole,
      });

      setStaffEmail('');
      setStaffName('');
      setStaffUid('');
      setStaffNotes('');
      setNotice(`Saved staff profile for ${cleanEmail} (${staffRole}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save staff account.');
    } finally {
      setSaving(false);
    }
  };

  const toggleAdminActive = async (adminRow: AdminUidDoc) => {
    if (!auth.currentUser || adminRow.uid === auth.currentUser.uid) return;
    await setDoc(doc(db, 'admins', adminRow.uid), {
      ...adminRow,
      active: !adminRow.active,
      updatedBy: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      action: adminRow.active ? 'staff_access_revoked' : 'staff_access_restored',
      entityType: 'staff',
      entityId: adminRow.uid,
      reference: adminRow.email,
      newSummary: `Active: ${!adminRow.active} (${adminRow.role})`,
      actorEmail,
      actorRole,
    });
  };

  const handleDeleteStaff = async (id: string) => {
    await deleteDoc(doc(db, 'staff_accounts', id));
    setConfirmDeleteId(null);
    await recordAuditLog({
      action: 'staff_directory_deleted',
      entityType: 'staff',
      entityId: id,
      actorEmail,
      actorRole,
    });
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (entityFilter !== 'all' && log.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        log.actorEmail.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        (log.reference || '').toLowerCase().includes(q) ||
        (log.newSummary || '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, entityFilter]);

  return (
    <div className="space-y-5">
      {!mode && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[#202D29]/12 pb-3">
          {permissions.canManageStaff && (
            <button
              type="button"
              onClick={() => setSubTab('staff')}
              className={`min-h-[40px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'staff'
                  ? 'bg-[#202D29] text-[#FCFAF6]'
                  : 'bg-white border border-[#202D29]/15 text-[#202D29]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Staff Roles &amp; Permissions</span>
            </button>
          )}

          {permissions.canViewAuditLogs && (
            <button
              type="button"
              onClick={() => setSubTab('audit')}
              className={`min-h-[40px] px-4 py-2 text-xs font-medium inline-flex items-center gap-2 cursor-pointer ${
                subTab === 'audit'
                  ? 'bg-[#202D29] text-[#FCFAF6]'
                  : 'bg-white border border-[#202D29]/15 text-[#202D29]'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Immutable Audit Trail ({auditLogs.length})</span>
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-800">{errorMsg}</div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {subTab === 'staff' && permissions.canManageStaff && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Add / Update Staff Form */}
          <form
            onSubmit={(e) => void handleAddStaff(e)}
            className="lg:col-span-5 bg-white border border-[#202D29]/12 p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center gap-2 pb-2 border-b border-[#202D29]/10">
              <Shield className="w-4 h-4 text-[#8C7046]" />
              <h2 className="font-display text-lg text-[#202D29]">Assign Staff Access</h2>
            </div>

            <p className="text-[11px] text-[#525852] leading-relaxed">
              Firestore rules grant database access per verified Google Firebase UID. When a new
              staff member signs in at <code>/admin</code>, their screen displays their Firebase
              UID — paste it here to activate their role immediately.
            </p>

            <div>
              <label className="block font-medium text-[#242724] mb-1">Staff Google Email *</label>
              <input
                type="email"
                required
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="reception@hotelshriram.com"
                className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="e.g. Rajesh Verma"
                className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">Role &amp; Access Level</label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as StaffRole)}
                className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">
                Firebase User UID (Optional until first login)
              </label>
              <div className="relative">
                <KeyRound className="w-3.5 h-3.5 text-[#6F7D70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffUid}
                  onChange={(e) => setStaffUid(e.target.value)}
                  placeholder="Paste UID shown on staff sign-in prompt"
                  className="w-full h-10 pl-8 pr-3 bg-[#FCFAF6] border border-[#202D29]/20 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#242724] mb-1">Notes</label>
              <input
                type="text"
                value={staffNotes}
                onChange={(e) => setStaffNotes(e.target.value)}
                placeholder="Shift or department"
                className="w-full h-10 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[42px] bg-[#202D29] text-[#FCFAF6] text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Staff Role'}</span>
            </button>
          </form>

          {/* Directory & Active Cloud Role Bindings */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <h2 className="font-display text-lg text-[#202D29] pb-2 border-b border-[#202D29]/10">
                Active Cloud UID Authorizations ({adminUids.length})
              </h2>
              {adminUids.length === 0 ? (
                <p className="text-xs text-[#6F7D70]">
                  Primary owner account is always active. Additional staff UIDs appear here once
                  linked.
                </p>
              ) : (
                <div className="divide-y divide-[#202D29]/10 text-xs">
                  {adminUids.map((row) => (
                    <div key={row.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#202D29]">
                          {row.displayName || row.email}
                        </p>
                        <p className="text-[11px] text-[#6F7D70] font-mono">
                          {row.email} · UID: {row.uid}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 border border-[#A88A5C]/40 bg-[#F2EEE5] text-[11px] uppercase">
                          {row.role}
                        </span>
                        <button
                          type="button"
                          disabled={row.uid === auth.currentUser?.uid}
                          onClick={() => void toggleAdminActive(row)}
                          className={`px-2.5 py-1 border text-[11px] cursor-pointer disabled:opacity-50 ${
                            row.active
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                              : 'border-red-300 bg-red-50 text-red-800'
                          }`}
                        >
                          {row.active ? 'Active' : 'Revoked'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <h2 className="font-display text-lg text-[#202D29] pb-2 border-b border-[#202D29]/10">
                Staff Directory ({staffAccounts.length})
              </h2>
              {staffAccounts.length === 0 ? (
                <p className="text-xs text-[#6F7D70]">No secondary staff entries added yet.</p>
              ) : (
                <div className="divide-y divide-[#202D29]/10 text-xs">
                  {staffAccounts.map((st) => (
                    <div key={st.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-[#202D29]">{st.displayName}</p>
                        <p className="text-[11px] text-[#6F7D70]">
                          {st.email} · Role: {st.role}
                          {st.notes ? ` · ${st.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setStaffEmail(st.email);
                            setStaffName(st.displayName);
                            setStaffRole(st.role);
                            setStaffNotes(st.notes || '');
                          }}
                          className="px-2.5 py-1 border border-[#202D29]/20 text-[11px] cursor-pointer"
                        >
                          Edit / Link UID
                        </button>
                        {confirmDeleteId === st.id ? (
                          <button
                            type="button"
                            onClick={() => void handleDeleteStaff(st.id)}
                            className="px-2.5 py-1 bg-red-700 text-white text-[11px] cursor-pointer"
                          >
                            Confirm
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(st.id)}
                            aria-label={`Remove ${st.email}`}
                            className="p-1.5 text-[#6F7D70] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#202D29]/12 p-5 space-y-3">
              <h2 className="font-display text-lg text-[#202D29] pb-2 border-b border-[#202D29]/10">
                Enforced 5-Role Permission Matrix
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                {VALID_STAFF_ROLES.map((r) => {
                  const p = getRolePermissions(r);
                  return (
                    <div key={r} className="p-3 bg-[#FCFAF6] border border-[#202D29]/10 space-y-1">
                      <p className="font-semibold text-[#202D29]">
                        {p.roleLabel} <span className="font-mono text-[#8C7046]">({r})</span>
                      </p>
                      <p className="text-[#525852]">
                        Tabs: {p.allowedTabs.join(', ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'audit' && permissions.canViewAuditLogs && (
        <div className="bg-white border border-[#202D29]/12 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#202D29]/10">
            <h2 className="font-display text-lg text-[#202D29]">Immutable Activity Audit Logs</h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search actor, action, ref..."
                className="h-9 px-3 bg-[#FCFAF6] border border-[#202D29]/20"
              />
              <select
                value={entityFilter}
                onChange={(e) => setEntityFilter(e.target.value)}
                className="h-9 px-2.5 bg-[#FCFAF6] border border-[#202D29]/20"
              >
                <option value="all">All Modules</option>
                <option value="booking">PMS Bookings</option>
                <option value="room">Rooms &amp; Housekeeping</option>
                <option value="enquiry">Enquiries</option>
                <option value="cms">Website CMS</option>
                <option value="media">Media Library</option>
                <option value="event">Events</option>
                <option value="staff">Staff &amp; RBAC</option>
                <option value="settings">Hotel Settings</option>
                <option value="database">Database &amp; System</option>
              </select>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <p className="text-xs text-[#6F7D70] py-6 text-center">
              No audit events recorded for the current filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#202D29]/15 text-[#6F7D70]">
                    <th className="py-2 pr-3 font-medium">Timestamp</th>
                    <th className="py-2 pr-3 font-medium">Actor</th>
                    <th className="py-2 pr-3 font-medium">Module &amp; Action</th>
                    <th className="py-2 pr-3 font-medium">Change Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#202D29]/8">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FCFAF6]">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6F7D70] whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="text-[#202D29] font-medium">{log.actorEmail}</p>
                        <p className="text-[11px] text-[#8C7046] uppercase">{log.actorRole}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-mono text-[#202D29]">{log.action}</p>
                        <p className="text-[11px] text-[#6F7D70]">
                          {log.entityType}
                          {log.reference ? ` · ${log.reference}` : ''}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-[#525852] max-w-md">
                        {log.oldSummary && (
                          <span className="line-through text-[#6F7D70] mr-2">
                            {log.oldSummary}
                          </span>
                        )}
                        <span>{log.newSummary || log.entityId}</span>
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
  );
}

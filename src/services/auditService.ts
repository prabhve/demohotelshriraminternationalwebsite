import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { AuditLogRecord, StaffRole } from '../types/admin';

export interface WriteAuditLogInput {
  action: string;
  entityType: AuditLogRecord['entityType'];
  entityId: string;
  reference?: string;
  oldSummary?: string;
  newSummary?: string;
  source?: string;
  actorEmail?: string;
  actorRole?: StaffRole | 'system';
}

export async function recordAuditLog(input: WriteAuditLogInput): Promise<void> {
  const user = auth.currentUser;
  const actorEmail = (
    input.actorEmail ||
    user?.email ||
    'admin-session'
  )
    .trim()
    .slice(0, 180);

  if (!user) {
    // Only authenticated Firebase staff can write to Firestore audit_logs per security rules.
    return;
  }

  const logId = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      actorEmail,
      actorUid: user.uid,
      actorRole: input.actorRole || 'owner',
      action: input.action.slice(0, 80),
      entityType: input.entityType,
      entityId: (input.entityId || 'unknown').slice(0, 128),
      ...(input.reference ? { reference: input.reference.slice(0, 64) } : {}),
      ...(input.oldSummary ? { oldSummary: input.oldSummary.slice(0, 500) } : {}),
      ...(input.newSummary ? { newSummary: input.newSummary.slice(0, 500) } : {}),
      source: (input.source || 'admin_console').slice(0, 80),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit write failures should not crash critical guest check-in/out after transaction completes.
  }
}

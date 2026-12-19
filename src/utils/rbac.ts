import type { StaffRole } from '../types/admin';

export type AdminTabKey =
  | 'overview'
  | 'cms'
  | 'media'
  | 'events'
  | 'enquiries'
  | 'pms'
  | 'staff'
  | 'audit'
  | 'system';

export type ProtectedModuleAction =
  | 'overview'
  | 'enquiries'
  | 'bookings'
  | 'rooms'
  | 'room_status'
  | 'housekeeping'
  | 'payments'
  | 'financials'
  | 'events'
  | 'cms'
  | 'media'
  | 'settings'
  | 'staff'
  | 'audit'
  | 'system'
  | 'delete';

export interface RolePermissions {
  roleLabel: string;
  allowedTabs: AdminTabKey[];
  canManageCms: boolean;
  canPublishCms: boolean;
  canManageSettings: boolean;
  canManageEvents: boolean;
  canManageMedia: boolean;
  canManageEnquiries: boolean;
  canManageBookings: boolean;
  canViewRooms: boolean;
  canManageRoomStatus: boolean;
  canManageHousekeeping: boolean;
  isHousekeepingOnly: boolean;
  canRunReconciliationDryRun: boolean;
  canApplyInventoryFix: boolean;
  canOverrideInventoryRestriction: boolean;
  canReleaseEarlyCheckoutNights: boolean;
  canRetainEarlyCheckoutNights: boolean;
  canManagePayments: boolean;
  canViewFinancials: boolean;
  canExportCsv: boolean;
  canManageStaff: boolean;
  canViewAuditLogs: boolean;
  canManageSystem: boolean;
  canDeleteRecords: boolean;
}

export const VALID_STAFF_ROLES: StaffRole[] = [
  'owner',
  'manager',
  'reception',
  'housekeeping',
  'editor',
];

const ROLE_CONFIGS: Record<StaffRole, RolePermissions> = {
  owner: {
    roleLabel: 'Owner / Super Admin',
    allowedTabs: ['overview', 'cms', 'media', 'events', 'enquiries', 'pms', 'staff', 'audit', 'system'],
    canManageCms: true,
    canPublishCms: true,
    canManageSettings: true,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: true,
    canManageBookings: true,
    canViewRooms: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canRunReconciliationDryRun: true,
    canApplyInventoryFix: true,
    canOverrideInventoryRestriction: true,
    canReleaseEarlyCheckoutNights: true,
    canRetainEarlyCheckoutNights: true,
    canManagePayments: true,
    canViewFinancials: true,
    canExportCsv: true,
    canManageStaff: true,
    canViewAuditLogs: true,
    canManageSystem: true,
    canDeleteRecords: true,
  },
  manager: {
    roleLabel: 'Manager',
    allowedTabs: ['overview', 'cms', 'media', 'events', 'enquiries', 'pms', 'audit'],
    canManageCms: true,
    canPublishCms: true,
    canManageSettings: false,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: true,
    canManageBookings: true,
    canViewRooms: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canRunReconciliationDryRun: true,
    canApplyInventoryFix: true,
    canOverrideInventoryRestriction: true,
    canReleaseEarlyCheckoutNights: true,
    canRetainEarlyCheckoutNights: true,
    canManagePayments: true,
    canViewFinancials: true,
    canExportCsv: true,
    canManageStaff: false,
    canViewAuditLogs: true,
    canManageSystem: false,
    canDeleteRecords: false,
  },
  reception: {
    roleLabel: 'Reception Staff',
    allowedTabs: ['overview', 'enquiries', 'pms'],
    canManageCms: false,
    canPublishCms: false,
    canManageSettings: false,
    canManageEvents: false,
    canManageMedia: false,
    canManageEnquiries: true,
    canManageBookings: true,
    canViewRooms: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canRunReconciliationDryRun: false,
    canApplyInventoryFix: false,
    canOverrideInventoryRestriction: false,
    canReleaseEarlyCheckoutNights: true,
    canRetainEarlyCheckoutNights: true,
    canManagePayments: true,
    canViewFinancials: false,
    canExportCsv: true,
    canManageStaff: false,
    canViewAuditLogs: false,
    canManageSystem: false,
    canDeleteRecords: false,
  },
  housekeeping: {
    roleLabel: 'Housekeeping Staff',
    allowedTabs: ['overview', 'pms'],
    canManageCms: false,
    canPublishCms: false,
    canManageSettings: false,
    canManageEvents: false,
    canManageMedia: false,
    canManageEnquiries: false,
    canManageBookings: false,
    canViewRooms: true,
    canManageRoomStatus: false,
    canManageHousekeeping: true,
    isHousekeepingOnly: true,
    canRunReconciliationDryRun: false,
    canApplyInventoryFix: false,
    canOverrideInventoryRestriction: false,
    canReleaseEarlyCheckoutNights: false,
    canRetainEarlyCheckoutNights: false,
    canManagePayments: false,
    canViewFinancials: false,
    canExportCsv: false,
    canManageStaff: false,
    canViewAuditLogs: false,
    canManageSystem: false,
    canDeleteRecords: false,
  },
  editor: {
    roleLabel: 'Content Editor',
    allowedTabs: ['overview', 'cms', 'media', 'events'],
    canManageCms: true,
    canPublishCms: true,
    canManageSettings: false,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: false,
    canManageBookings: false,
    canViewRooms: false,
    canManageRoomStatus: false,
    canManageHousekeeping: false,
    isHousekeepingOnly: false,
    canRunReconciliationDryRun: false,
    canApplyInventoryFix: false,
    canOverrideInventoryRestriction: false,
    canReleaseEarlyCheckoutNights: false,
    canRetainEarlyCheckoutNights: false,
    canManagePayments: false,
    canViewFinancials: false,
    canExportCsv: false,
    canManageStaff: false,
    canViewAuditLogs: false,
    canManageSystem: false,
    canDeleteRecords: false,
  },
};

const LEAST_PRIVILEGED_DENIED: RolePermissions = {
  roleLabel: 'Unauthorized',
  allowedTabs: [],
  canManageCms: false,
  canPublishCms: false,
  canManageSettings: false,
  canManageEvents: false,
  canManageMedia: false,
  canManageEnquiries: false,
  canManageBookings: false,
  canViewRooms: false,
  canManageRoomStatus: false,
  canManageHousekeeping: false,
  isHousekeepingOnly: false,
  canRunReconciliationDryRun: false,
  canApplyInventoryFix: false,
  canOverrideInventoryRestriction: false,
  canReleaseEarlyCheckoutNights: false,
  canRetainEarlyCheckoutNights: false,
  canManagePayments: false,
  canViewFinancials: false,
  canExportCsv: false,
  canManageStaff: false,
  canViewAuditLogs: false,
  canManageSystem: false,
  canDeleteRecords: false,
};

export function isValidStaffRole(role: unknown): role is StaffRole {
  return typeof role === 'string' && VALID_STAFF_ROLES.includes(role as StaffRole);
}

export function getRolePermissions(role: StaffRole | null | undefined): RolePermissions {
  if (!role || !isValidStaffRole(role)) return LEAST_PRIVILEGED_DENIED;
  return ROLE_CONFIGS[role];
}

export function hasModulePermission(
  role: StaffRole | null | undefined,
  action: ProtectedModuleAction
): boolean {
  const perms = getRolePermissions(role);
  switch (action) {
    case 'overview':
      return perms.allowedTabs.includes('overview');
    case 'enquiries':
      return perms.canManageEnquiries;
    case 'bookings':
      return perms.canManageBookings;
    case 'rooms':
      return perms.canViewRooms;
    case 'room_status':
      return perms.canManageRoomStatus;
    case 'housekeeping':
      return perms.canManageHousekeeping;
    case 'payments':
      return perms.canManagePayments;
    case 'financials':
      return perms.canViewFinancials;
    case 'events':
      return perms.canManageEvents;
    case 'cms':
      return perms.canManageCms;
    case 'media':
      return perms.canManageMedia;
    case 'settings':
      return perms.canManageSettings;
    case 'staff':
      return perms.canManageStaff;
    case 'audit':
      return perms.canViewAuditLogs;
    case 'system':
      return perms.canManageSystem;
    case 'delete':
      return perms.canDeleteRecords;
    default:
      return false;
  }
}

import type { StaffRole } from '../types/admin';

export type AdminTabKey =
  | 'overview'
  | 'enquiries'
  | 'pms'
  | 'events'
  | 'cms'
  | 'media'
  | 'staff_audit';

export interface RolePermissions {
  roleLabel: string;
  allowedTabs: AdminTabKey[];
  canManageCms: boolean;
  canPublishCms: boolean;
  canManageEvents: boolean;
  canManageMedia: boolean;
  canManageEnquiries: boolean;
  canManageBookings: boolean;
  canManageRoomStatus: boolean;
  canManageHousekeeping: boolean;
  isHousekeepingOnly: boolean;
  canViewFinancials: boolean;
  canExportCsv: boolean;
  canManageStaff: boolean;
  canViewAuditLogs: boolean;
  canDeleteRecords: boolean;
}

const ROLE_CONFIGS: Record<StaffRole, RolePermissions> = {
  owner: {
    roleLabel: 'Owner (Full Access)',
    allowedTabs: ['overview', 'enquiries', 'pms', 'events', 'cms', 'media', 'staff_audit'],
    canManageCms: true,
    canPublishCms: true,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: true,
    canManageBookings: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canViewFinancials: true,
    canExportCsv: true,
    canManageStaff: true,
    canViewAuditLogs: true,
    canDeleteRecords: true,
  },
  manager: {
    roleLabel: 'Manager',
    allowedTabs: ['overview', 'enquiries', 'pms', 'events', 'cms', 'media', 'staff_audit'],
    canManageCms: true,
    canPublishCms: true,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: true,
    canManageBookings: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canViewFinancials: true,
    canExportCsv: true,
    canManageStaff: false,
    canViewAuditLogs: true,
    canDeleteRecords: false,
  },
  reception: {
    roleLabel: 'Front Desk / Reception',
    allowedTabs: ['overview', 'enquiries', 'pms'],
    canManageCms: false,
    canPublishCms: false,
    canManageEvents: false,
    canManageMedia: false,
    canManageEnquiries: true,
    canManageBookings: true,
    canManageRoomStatus: true,
    canManageHousekeeping: true,
    isHousekeepingOnly: false,
    canViewFinancials: true,
    canExportCsv: true,
    canManageStaff: false,
    canViewAuditLogs: false,
    canDeleteRecords: false,
  },
  housekeeping: {
    roleLabel: 'Housekeeping',
    allowedTabs: ['overview', 'pms'],
    canManageCms: false,
    canPublishCms: false,
    canManageEvents: false,
    canManageMedia: false,
    canManageEnquiries: false,
    canManageBookings: false,
    canManageRoomStatus: false,
    canManageHousekeeping: true,
    isHousekeepingOnly: true,
    canViewFinancials: false,
    canExportCsv: false,
    canManageStaff: false,
    canViewAuditLogs: false,
    canDeleteRecords: false,
  },
  editor: {
    roleLabel: 'CMS & Media Editor',
    allowedTabs: ['overview', 'events', 'cms', 'media'],
    canManageCms: true,
    canPublishCms: true,
    canManageEvents: true,
    canManageMedia: true,
    canManageEnquiries: false,
    canManageBookings: false,
    canManageRoomStatus: false,
    canManageHousekeeping: false,
    isHousekeepingOnly: false,
    canViewFinancials: false,
    canExportCsv: false,
    canManageStaff: false,
    canViewAuditLogs: false,
    canDeleteRecords: false,
  },
};

export function getRolePermissions(role: StaffRole | null): RolePermissions {
  if (!role) return ROLE_CONFIGS.owner;
  return ROLE_CONFIGS[role] || ROLE_CONFIGS.reception;
}

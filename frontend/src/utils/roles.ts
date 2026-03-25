import { Role } from '../types';

/** Navigation items with role-based visibility */
export interface NavItem {
  label: string;
  path: string;
  roles: Role[] | 'all';
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard',       path: '/dashboard',      roles: 'all' },
  { label: 'Medicines',       path: '/medicines',      roles: 'all' },
  { label: 'Custody Status',  path: '/custody-status', roles: 'all' },
  { label: 'Create Medicine', path: '/medicines/new',   roles: [Role.MANUFACTURER] },
  { label: 'Transfer',        path: '/transfer',       roles: [Role.MANUFACTURER, Role.LOGISTICS] },
  { label: 'Receive',         path: '/receive',        roles: [Role.PHARMACY] },
  { label: 'Deliver',         path: '/deliver',        roles: [Role.PHARMACY] },
  { label: 'Dispense',        path: '/dispense',       roles: [Role.PHARMACY] },
  { label: 'Telemetry',       path: '/telemetry',      roles: [Role.MANUFACTURER, Role.LOGISTICS] },
  { label: 'Recall',          path: '/recall',         roles: [Role.REGULATOR, Role.MANUFACTURER] },
  { label: 'Gateways',         path: '/gateways',       roles: [Role.MANUFACTURER, Role.LOGISTICS, Role.REGULATOR] },
];

/** Check if a role can see a nav item */
export function canAccess(item: NavItem, role: Role): boolean {
  if (item.roles === 'all') return true;
  return item.roles.includes(role);
}

/** Filter nav items by role */
export function getNavItemsForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => canAccess(item, role));
}

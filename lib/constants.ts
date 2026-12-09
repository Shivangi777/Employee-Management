import type { Category, EmpStatus, LeaveStatus } from './types';

export const LOGIN_DOMAIN = process.env.NEXT_PUBLIC_LOGIN_EMAIL_DOMAIN || 'staff.gteams.ai';
export const IDLE_MINUTES = 30;

export const CATEGORY_LABEL: Record<Category, string> = { staff: 'Staff', ai_intern: 'AI Intern' };
export const CATEGORY_PLURAL: Record<Category, string> = { staff: 'Staff', ai_intern: 'AI Interns' };

export const STATUS_META: Record<EmpStatus, { label: string; cls: string; dot: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15', dot: 'bg-emerald-500' },
  on_leave: { label: 'On hold', cls: 'bg-amber-50 text-amber-700 ring-amber-600/15', dot: 'bg-amber-500' },
  former: { label: 'Former', cls: 'bg-slate-100 text-slate-600 ring-slate-500/15', dot: 'bg-slate-400' },
};

export const LEAVE_STATUS_META: Record<LeaveStatus, { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  approved: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-600/20' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
};

export const CLAIM_KINDS: { value: string; label: string }[] = [
  { value: 'subscription', label: 'Subscription' },
  { value: 'software', label: 'Software / tools' },
  { value: 'training', label: 'Training / course' },
  { value: 'travel', label: 'Travel' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'other', label: 'Other' },
];
export const BILLING_CYCLES: { value: string; label: string }[] = [
  { value: 'one_time', label: 'One-time' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];
export const CURRENCIES = ['NPR', 'USD', 'INR', 'EUR', 'GBP'];

export const RELATIONS =['Mother', 'Father', 'Sister', 'Brother', 'Spouse', 'Cousin', 'Uncle', 'Aunt', 'Elder father', 'Thulomamu', 'Friend', 'Other'];

export const AVATAR_COLORS = ['#1593b8', '#0f3a5f', '#7c5cff', '#14b8a6', '#f59e0b', '#ec4899', '#64748b', '#f97316', '#16a34a', '#db2777', '#0ea5e9', '#a855f7'];

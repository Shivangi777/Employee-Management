export type Category = 'staff' | 'ai_intern';
export type EmpStatus = 'active' | 'on_leave' | 'former';
export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type Role = 'admin' | 'employee';

export interface Employee {
  id: string;
  employee_code: string | null;
  full_name: string;
  category: Category;
  status: EmpStatus;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  guardian_phone: string | null;
  guardian_relation: string | null;
  date_of_birth: string | null;
  address: string | null;
  pan_number: string | null;
  citizenship_number: string | null;
  cit_number: string | null;
  bank_name: string | null;
  account_number: string | null;
  account_holder_name: string | null;
  salary_ctc: number | null;
  start_date_ad: string | null;
  start_date_bs: string | null;
  end_date: string | null;
  client_company: string | null;
  reporting_manager: string | null;
  manager_contact: string | null;
  working_hours: string | null;
  working_days: string | null;
  work_location: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface History {
  id: string;
  employee_id: string;
  category: Category;
  title: string | null;
  start_date: string | null;
  start_date_bs: string | null;
  end_date: string | null;
  salary: number | null;
  note: string | null;
}

export interface PortalUser {
  id: string;
  username: string;
  display_name: string;
  role: Role;
  employee_id: string | null;
  active: boolean;
  created_at: string;
}

export interface LeaveType {
  id: string;
  name: string;
  color: string;
  annual_allowance: number | null;
  paid: boolean;
  active: boolean;
  position: number;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  half_day: boolean;
  days: number;
  reason: string;
  status: LeaveStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface Holiday { id: string; date: string; name: string }
export interface Notice { id: string; title: string; body: string; pinned: boolean; created_by: string | null; created_at: string }
export interface Notification { id: string; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string }
export interface AuditRow { id: number; actor_name: string | null; action: string; entity: string; entity_id: string | null; summary: string; fields: string[] | null; created_at: string }

export interface Attendance {
  id: string;
  employee_id: string;
  work_date: string;            // YYYY-MM-DD in Asia/Kathmandu
  check_in: string;             // timestamptz
  check_out: string | null;     // null = still checked in
  note: string | null;
}

export interface AttendanceBreak {
  id: string;
  attendance_id: string;
  employee_id: string;
  break_start: string;
  break_end: string | null;   // null = currently on break
  note: string | null;
}

export interface WeeklyReport {
  id: string;
  employee_id: string;
  week_start: string;           // the Monday, YYYY-MM-DD
  body: string;
  file_path: string | null;
  file_name: string | null;
  file_type: string | null;
  file_size: number | null;
  submitted_at: string;
  updated_at: string;
}

export type ClaimKind = 'subscription' | 'software' | 'training' | 'travel' | 'equipment' | 'other';
export type BillingCycle = 'one_time' | 'monthly' | 'quarterly' | 'yearly';
export interface BillingClaim {
  id: string;
  employee_id: string;
  title: string;
  vendor: string | null;
  kind: ClaimKind;
  amount: number;
  currency: string;
  billing_cycle: BillingCycle;
  purchased_on: string;
  note: string | null;
  file_path: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  status: 'submitted' | 'reviewed';
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
}

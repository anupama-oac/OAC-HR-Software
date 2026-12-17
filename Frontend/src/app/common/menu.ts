import { Menu } from "./models/menu.model";
import { environment } from '../../environments/environment';

export const verticalMenuItems = [
  // Dashboard
  new Menu(1, 'Dashboard', '/login', null, 'dashboard', null, false, 0),
  new Menu(52, 'LeedsWebapp', null, environment.leedsWebappUrl, 'open_in_new', null, false, 0),

  // Core HR
  new Menu(3, 'Employee', '', null, 'person', null, true, 0),
  new Menu(38, 'Directory', '/login/users', null, 'auto_stories', null, false, 3),
  new Menu(19, 'Confirmation', '/login/users/confirmation', null, 'task_alt', null, false, 3),
  new Menu(4, 'Team', '/login/team', null, 'groups', null, false, 0),

  // Leave Management
  new Menu(8, 'Leave', '', null, 'date_range', null, true, 0),
  new Menu(37, 'View', '/login/leave', null, 'edit_calendar', null, false, 8),
  new Menu(9, 'Calendar', '/login/leave/leave-calendar', null, 'event_available', null, false, 8),
  new Menu(12, 'Balance', '/login/leave/leave-balance', null, 'data_usage', null, false, 8),

  // Payroll
  new Menu(13, 'Payroll', '', null, 'price_check', null, true, 0),
  new Menu(14, 'Process Payslip', '/login/payroll/process-payslip', null, 'add_circle', null, false, 13),
  new Menu(15, 'Salary Statement', '/login/payroll/payslip', null, 'visibility', null, false, 13),
  new Menu(16, 'Payslip', '/login/payroll/payslip', null, 'receipt', null, false, 13),
  new Menu(17, 'YTD Reports', '/login/payroll/ytd', null, 'visibility', null, false, 13),
  new Menu(25, 'Advance Salary', '/login/payroll/advance-salary', null, 'money_off', null, false, 13),
  new Menu(33, 'Month End', '/login/payroll/month-end', null, 'event', null, false, 13),

  // Finance & Expenses
  new Menu(26, 'Expense', '', null, 'payments', null, true, 0),
  new Menu(27, 'Add', '/login/payments/expenses', null, 'add_circle', null, false, 26),
  new Menu(28, 'View', '/login/payments/viewexpenses', null, 'visibility', null, false, 26),
  new Menu(50, 'Petty Cash', '/login/petty-cash', null, 'account_balance_wallet', null, false, 26),

  // Reports
  new Menu(21, 'Reports', '', null, 'assessment', null, true, 0),
  new Menu(35, 'Leave Report', '/login/leave/leave-report', null, 'event_busy', null, false, 21),
  new Menu(51, 'Comp-Off Report', '/login/holiday/compoff-report', null, 'assignment', null, false, 21),
  new Menu(36, 'Leave Report Calendar', '/login/leave/leave-report-calendar', null, 'calendar_month', null, false, 21),
  new Menu(24, 'Expense', '', null, 'price_change', null, true, 21),
  new Menu(31, 'View', '/login/payments/expensereport', null, 'visibility', null, false, 24),
  new Menu(32, 'Excel', '/login/payments/expensereport/excellog', null, 'layers', null, false, 24),
  new Menu(34, 'YTD', '/login/payroll/ytd', null, 'price_change', null, false, 21),

  // System
  new Menu(39, 'Backup', '/login/backup', null, 'dashboard', null, false, 0),
  new Menu(40, 'KPI', '/login/kpi', null, 'dashboard', null, false, 0),
];

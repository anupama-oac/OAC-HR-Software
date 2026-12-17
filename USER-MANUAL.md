# OAC HR Software User Manual

**Audience:** Employees, managers, HR administrators, and system administrators  
**Product:** Onboard Aero Consultant HR Software

This guide describes the features and validation rules visible in the application. Some options depend on the signed-in user's assigned role, designation, configured leave types, balances, and company setup. Menu visibility and available actions may therefore differ between accounts. Treat any policy values configured by HR as authoritative for your company.

## Contents

1. [Getting started](#1-getting-started)
2. [Employee guide](#2-employee-guide)
3. [Manager and administrator guide](#3-manager-and-administrator-guide)
4. [Business rules and validations](#4-business-rules-and-validations)
5. [Troubleshooting and support](#5-troubleshooting-and-support)

## 1. Getting started

### Sign in

1. Open the HR application address supplied by your organization.
2. Enter your account credentials and sign in.
3. Use the navigation menu to open a feature. On smaller screens the menu is vertical and may be collapsed; use the menu button to open it.
4. Use the profile/user menu to access account-related actions and sign out.

The application requires authentication for its working pages. If you cannot sign in, use the organization's account recovery or contact HR/IT; an administrator may need to activate or correct your account.

### Navigation at a glance

Depending on permissions, the menu can include Dashboard, Employee/Directory, Team, Leave, Payroll, Expense, Reports, Assets, Holidays, Company, Announcements, and other tools. Selecting a menu item opens its list, form, report, or detail screen. Use the page's search, filters, pagination, and action buttons where available.

## 2. Employee guide

### Dashboard and company information

The dashboard may show announcements, holidays, birthdays, joining dates, leave requests, and other role-dependent summaries. Select an announcement to read it. A dismissible header announcement can be dismissed; dismissal affects the announcement display for that user. Use the calendar and hierarchy shortcuts when shown.

### Maintain your profile

Open **Profile** to review the personal and employment information available to your account. Depending on enabled sections, profile information can include personal details, position, qualifications, documents, statutory information, nominee, account information, projects, and assets. Keep information accurate and contact HR if a field is read-only or requires an administrator update. Avoid uploading documents to an unrelated section.

### Apply for leave

1. Open **Leave → View** and choose **Add** (or the equivalent add/request action).
2. Choose an available leave type. Leave types may be limited to particular employees.
3. Select the start and end dates. The date picker permits a start date up to seven days ahead and an end date up to two days beyond that start-date limit; the end date cannot precede the start date.
4. For each date, select Morning (Session 1), Afternoon (Session 2), both for a full day, or neither to exclude that date. The displayed total is based on the selected sessions.
5. Enter a clear explanation in Notes. Notes are required.
6. For Sick Leave, attach the required medical certificate, then submit. Supported formats are PDF, JPEG, JPG, and PNG.
7. Check **Leave → View**, **Balance**, or **Calendar** for the request and its status.

Employees submit requests under their own account; the employee identity is preselected. A request normally begins as **Requested** and is routed for review. The screen supports editing a request where available. Follow the current status and contact the reviewer/HR if action is needed.

Employees identified as being on probation are restricted to **LOP** (Loss of Pay) leave in the request form. Leave types and available balances depend on the employee's configuration. Non-sick leave requests longer than three consecutive days are blocked by the form. Sick leave requires a medical certificate for every application.

### Review leave information

- **View:** Review your requests and statuses.
- **Balance:** Review leave types and available/taken balance where configured.
- **Calendar:** See leave and calendar entries available to your account.
- **Reports:** If visible, use leave reports to inspect permitted summaries.

If a request is returned or rejected, read the reviewer note (when provided), correct the request if allowed, and contact HR if the balance or leave type appears incorrect.

### Submit an expense

1. Open **Expense → Add**.
2. Complete the required expense and payment fields shown, including the employee, expense/invoice reference, currency, amount, payment mode, and purpose as applicable.
3. Select the appropriate expense type if shown (Company Expense or Personal Expense).
4. Attach receipts/supporting documents and give each attachment a useful label. Supported files are PDF, JPEG/JPG, PNG, and TXT; the interface indicates a 10 MB maximum per file.
5. Review the details and submit. Open **Expense → View** to follow status or edit while permitted.

Available payment modes include bank transfer, cash, card, and (when a balance exists) petty cash. A petty-cash amount cannot exceed the displayed employee petty-cash balance; submission deducts the allocation according to the workflow. Expenses that have entered an approved state are locked from ordinary editing. Returned/reverted items may need correction and resubmission.

### Payroll and payslips

Where enabled, open **Payroll → Payslip** or **Salary Statement** to view published payslip records; Payroll information is confidential. If a period or payslip is missing, ask payroll/HR whether it has been processed and published. Advance Salary options and logs may be restricted by role and company process.

### Team, announcements, and other tools

If your account has access, **Team** and the hierarchy view show team information. **Announcements** lists company notices. Assets, petty cash, KPI, and other pages appear only when granted by the organization; use the relevant page's instructions and contact the responsible team for access or corrections.

## 3. Manager and administrator guide

Administrator actions may be available to HR Admin, Super Admin, HR & Administration Manager, or other roles configured for the organization. Managers may have team-scoped access. Being able to open a screen does not necessarily mean every action is authorized for every role; use the actions shown for your account.

### Employee directory and records

Open **Employee → Directory** to search, view, add, or edit employee records as permitted. Employee creation validates a name (at least 3 characters), email, official email, and international-style phone number; account password entry has a 4-character minimum in the form. Employee profile image uploads accept JPEG/JPG/PNG. Review employment, role/designation, status, team, salary, statutory information, documents, nominee, qualifications, and assigned assets in the employee detail areas.

During employee onboarding, select **Include this employee in LeedsWebapp** to request an account in the connected LeedsWebapp database. New accounts there remain inactive and pending approval for a LeedsWebapp administrator. If sync fails, the AeroHR employee is still created; edit the employee and select the option again to retry. Sync only works after the database credentials and shared Docker network are configured; see [LEEDSWEBAPP-SYNC.md](LEEDSWEBAPP-SYNC.md).

Use the dedicated actions where available to manage confirmation, promotion, separation, payroll, and employee assets. Confirm changes against source records before saving; payroll and statutory changes can affect downstream reports. Inactivate or separate an employee only through the organization's approved process.

### Leave administration

- Review requests in **Leave → View**. Open a request to inspect dates, selected sessions, notes, attachments, and status.
- Approve or reject requests using the review actions. Add a clear reviewer note, especially when rejecting or returning a request.
- HR/admin users can create a request for an employee; the form selects an employee and marks the request as admin-approved according to its current workflow.
- Use **Leave Types** to create/manage types and their applicable employees, and the grant-leave function to grant leave to selected employees.
- Use employee leave-balance tools to review or adjust allotted/taken balances. Enter nonnegative adjustments and verify resulting balances before saving.
- Maintain holidays and compensatory-off records through **Holiday**. Use leave and comp-off reports/calendar to review recorded activity.

Leave type names, entitlements, applicability, and balances are configuration/data driven. The UI's probation restriction, three-day non-sick limit, date window, and sick-certificate rule apply in the request form. Do not assume that a configured entitlement equals legal or contractual policy; verify the organization's policy before changing it.

### Payroll administration

Use employee salary/payroll screens to maintain salary components and payroll records. Salary component amounts are validated as nonnegative; required components must be completed. Use **Process Payslip** to process the intended payroll period, review results, and publish according to the payroll team's controls. **Month End** supports period-end payroll workflow and logs; payslip and YTD screens support review. Advance Salary supports creating and reviewing advance records and logs, with closure actions where available.

Payroll amounts and statutory calculations are sensitive and may rely on configured data or backend rules. Reconcile inputs and outputs with approved payroll records before publishing or communicating results.

### Expense, invoice, and payment administration

- Review employee expenses from **Expense → View** and the expense reports. Inspect purpose, category, currency, amount, payment mode, and receipt files.
- Expenses use a staged workflow with finance and/or operations review, return/rejection, transfer/payment, and completion statuses, depending on configuration. The screen may show statuses such as Generated, Pending Finance Approval, Pending Operations Approval, Finance/Operations Approved or Rejected, Reverted to Employee, Amount Transferred, and Payment Completed.
- Use approval actions only after checking the supporting documentation. Returned expenses should include a useful reason. Approved expenses are locked from normal edits.
- Petty Cash tools support viewing/managing employee allocations and transactions as provided by the screen. Check the employee balance and amount before approval or allocation.
- The **Payments** area includes proforma invoice/approval records, invoice details, approval reports, spreadsheet logs, and bank receipt/slip actions where enabled. Follow the approval chain displayed for the record and attach the required payment evidence.

### Company setup and communications

- **Company:** Maintain company records and details using the add/view/edit actions available.
- **Holiday:** Add public/company holidays with a name, type, and date. Review dates carefully to avoid duplicate or incorrect calendar entries.
- **Announcements:** Publish an information, success, warning, or urgent announcement. Message is required and must be 3–1,000 characters. Optional attachment formats are PDF, PNG, JPG/JPEG, or WEBP up to 15 MB. Set whether users can dismiss it and check the published item.
- **KPI:** Create KPI records with a KPI selection, nonnegative points, and at least one selected designation. Review the target designations and points before saving.
- **Bulk Mail:** Use event/birthday mail tools only with the intended recipient list and approved templates/settings.

### Assets, backup, and reports

Use **Assets** to manage asset records and employee assignments/returns. Asset name is required; item quantity must be at least one. Confirm the correct employee and return status when assigning or recording returned equipment.

Backup screens expose backup and backup-log functions to authorized users. Follow the organization's data-retention and recovery procedures; verify the intended backup/restore record before an operation. Reports include leave, comp-off, expense, payment approval, payroll YTD, and export/log screens depending on access. Select the intended employee, dates, year, or period before exporting, and handle exported personal/payroll/financial data as confidential.

### Roles and access

The **Role** area may allow authorized administrators to maintain role definitions. Assign the minimum role needed for a user's duties and confirm the resulting menu/actions with the account. Some screens are protected by sign-in while finer visibility/actions are role-dependent. Contact the system administrator if access is unexpectedly missing or excessive.

## 4. Business rules and validations

| Area | Rule visible in the application |
|---|---|
| Authentication | Working application routes require a signed-in account. |
| Leave identity | Employee requests default to the signed-in employee; admin request forms can select an employee. |
| Leave date range | Start date is limited to seven days ahead; end date must be on/after start and is limited to two days beyond the maximum start date. |
| Leave duration | Selected morning/afternoon sessions determine duration; a date with neither session is excluded. Non-sick leave is blocked beyond three consecutive days. |
| Sick leave | Medical certificate required; PDF/JPEG/JPG/PNG formats accepted by the request form. |
| Probation | Employees identified as probationary are offered LOP leave only. |
| Leave applicability | Types can be restricted to selected employees; available balance and grant values are data/configuration driven. |
| Expense petty cash | Petty Cash is offered when an employee has a positive balance; entered amount cannot exceed that balance. |
| Expense files | PDF, JPEG/JPG, PNG, or TXT; UI states a 10 MB per-file limit. |
| Expense editing | Approved-state expenses are locked from ordinary editing. |
| Employee form | Name at least 3 characters; valid email and official email; phone pattern supports optional `+` and 1–15 digits; password minimum 4 characters. |
| Employee photo | JPEG/JPG/PNG. |
| Salary amounts | Required salary components must be supplied; numeric salary values cannot be negative. |
| Holiday | Name at least 2 characters; type and date required. |
| Announcement | Message length 3–1,000 characters; attachment PDF/PNG/JPG/JPEG/WEBP, maximum 15 MB. |
| KPI | KPI and designation selection required; points cannot be negative. |
| Asset | Asset name required; item count at least 1. |

The table captures frontend rules visible in this codebase. Backend validation or organization policy may impose additional requirements. If a submission is rejected by the server, follow the displayed error and ask the relevant administrator if it conflicts with this guide.

## 5. Troubleshooting and support

| Problem | What to do |
|---|---|
| Menu item is missing | Ask HR/system administration to confirm your role and access. |
| Leave type is unavailable | Check probation status, employee applicability, and leave-type setup with HR. |
| Leave submit is disabled | Check required fields, date range, selected sessions, the three-day non-sick limit, and the sick certificate. |
| Expense submit is disabled | Complete required fields and documents; ensure the petty-cash amount is within the displayed balance. |
| Attachment fails | Confirm file format and size, then retry. For persistent problems contact IT with the time and page name. |
| Payslip or report is missing | Ask payroll/HR to confirm that the period has been processed and released to your role. |
| Data appears incorrect | Do not create a duplicate record to compensate; contact the responsible HR, finance, payroll, or system administrator with the employee/record reference. |

When contacting support, include the screen name, approximate time, record/reference number if available, and the exact error message. Do not send passwords or unnecessary personal, medical, payroll, or bank details in a support message.

---

**Document maintenance:** Review this manual whenever application workflows, role permissions, or company policy settings change. Application behavior can vary by deployment and configuration.

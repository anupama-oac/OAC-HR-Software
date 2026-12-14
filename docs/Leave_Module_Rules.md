# Leave Module Rules

This note records the leave rules currently implemented in the application. It is a code-behavior reference; HR policy changes should be checked against the implementation before being treated as system behavior.

## Leave types and eligibility

- The service seeds Casual Leave, Sick Leave, LOP, Comp Off, and Maternity Leave.
- Leave types can be limited to selected employee IDs. An empty or unset employee list means the type is available to everyone; the backend enforces this when creating or editing a request.
- Probation employees are restricted to LOP in the application UI.
- Sick leave is identified by a leave type name containing “sick” (case-insensitive). A medical certificate URL is required on create and update. The UI accepts PDF, JPEG, JPG, and PNG uploads.

## Applying for leave

- A request needs an employee, leave type, start date, end date, and at least one leave-date/session entry. The UI also requires a reason.
- A full day (both sessions) counts as 1 day; either single session counts as 0.5 day. Days are grouped by calendar year for balance handling.
- The UI limits standard leave requests to 3 calendar days, with exemptions for Sick Leave and Maternity Leave. The UI also applies its own date-selection window; this is a frontend constraint.
- New standard requests are saved as `Requested`.
- For non-LOP requests, the available balance in each affected year must cover the request plus other `Requested` days of the same type. Editing excludes the request being edited from the pending total.
- LOP does not require an available balance. The backend blocks an LOP application only when the employee has positive balances in both Casual Leave and Comp Off; if either is exhausted, this specific check allows LOP.

## Late application penalty

- The system compares the current application date to the leave start date.
- A non-LOP request applied for at least 3 days after its start date receives an LOP penalty equal to the requested duration. If the leave end date is Friday, the threshold is 4 days instead.
- The penalty is stored as `penaltyLOP` and annotated in the request notes. LOP requests are exempt.
- Approval can also apply LOP manually; the approval flow records the request duration as LOP in that case.
- A reviewer can waive a pending penalty. A separate approved-penalty action removes the penalty amount from the employee’s LOP taken-leave count and resets the request penalty.

## Review and status

- HR/Super Admin can approve or reject any request. A reporting manager can act on assigned direct reports. Other users are denied by the backend.
- Standard employee requests begin as `Requested`; emergency/admin-created records can enter an approved status directly.
- The module uses `Approved`, `AdminApproved`, `Unapproved`, `Rejected`, `Requested`, and `Locked` statuses. A late-penalty approval may be recorded as `Unapproved` while leave/LOP balances are processed.
- Rejection of an already-approved/admin-approved or penalized leave reverses the applicable leave deductions and LOP penalty entries.
- Locked records are excluded from the regular employee leave list and are available through the locked-leaves view.

## Balances, grants, and Comp Off

- Balances are tracked per employee, leave type, and calendar year: `noOfDays` is entitlement, `takenLeaves` is used leave, and `leaveBalance` is available leave.
- Granting leave through the selected-employee grant flow adds one day each to Casual Leave and Sick Leave for the current year. Existing records are recalculated from entitlement minus taken leave.
- Allocating Comp Off for a holiday adds one Comp Off day to each selected employee for the holiday’s year. Updating the allocation adjusts records for selected and deselected employees.
- Leave days crossing a year boundary are split between the relevant yearly balance records when approved.

## Notifications and records

- Leave submission/update notifications are sent to the relevant reporting manager, HR/Super Admin users, and team leads, excluding the acting user where identified.
- Approval/rejection actions notify the employee; email and in-app notification behavior depends on the configured recipients and service availability.
- The module also provides leave balances, activity, reports, and calendar/holiday views. Those views display recorded data and do not change the rules above.

## Main implementation references

- Backend: `Backend/leave-service/controllers/leave.controller.js`, `userLeave.controller.js`, `leaveType.controller.js`, and `holiday.controller.js`.
- Frontend: `Frontend/src/app/pages/leave/apply-leave/`, `open-leave/`, `leave-types/`, and `leave-balance/`.
- Service calls: `Frontend/src/app/services/new-leave.service.ts`.

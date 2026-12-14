/* eslint-disable @typescript-eslint/no-explicit-any */
import { CommonModule, DatePipe } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import { forkJoin, map, of, Subscription, switchMap, throwError } from 'rxjs';
import { Holidays } from '../../../common/interfaces/leaves/holidays';
import { User } from '../../../common/interfaces/users/user';
import { HolidayService } from '@services/holiday.service';
import { NewLeaveService } from '@services/new-leave.service';
import { UsersService } from '@services/users.service';
import { LeaveBalanceDetailsComponent } from '../../leave/leave-balance/leave-balance-details/leave-balance-details.component';

interface CompOffReportRow {
  employee: User;
  allottedDays: number;
  availedDays: number;
  balanceDays: number;
  holidays: Holidays[];
}

interface ReportHoliday extends Holidays {
  allocatedEmployeeCount: number;
}

@Component({
  selector: 'app-comp-off-report',
  standalone: true,
  imports: [
    CommonModule,
    DatePipe,
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    RouterModule
  ],
  templateUrl: './comp-off-report.component.html',
  styleUrl: './comp-off-report.component.scss'
})
export class CompOffReportComponent implements OnInit, OnDestroy {
  private readonly usersService = inject(UsersService);
  private readonly leaveService = inject(NewLeaveService);
  private readonly holidayService = inject(HolidayService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  public selectedYear = new Date().getFullYear();
  public availableYears = Array.from({ length: 6 }, (_, index) => new Date().getFullYear() - index);
  public searchText = '';
  public showOnlyWithCompOff = true;
  public showHolidays = false;
  public isLoading = true;
  public isAuthorized = false;
  public errorMessage = '';
  public employees: User[] = [];
  public rows: CompOffReportRow[] = [];
  public holidays: ReportHoliday[] = [];

  private userId = 0;
  private compOffLeaveTypeId = 0;
  private profileSub?: Subscription;
  private employeesSub?: Subscription;
  private reportSub?: Subscription;
  private detailsSub?: Subscription;

  ngOnInit(): void {
    const token = localStorage.getItem('token');
    if (!token) {
      this.isLoading = false;
      this.errorMessage = 'Unable to identify your account.';
      return;
    }

    try {
      const currentUser = JSON.parse(token);
      this.userId = Number(currentUser.id);
      if (!this.userId) {
        this.isLoading = false;
        this.errorMessage = 'Unable to identify your account.';
        return;
      }

      this.loadEmployeeScope(currentUser);
    } catch (error) {
      console.error('Failed to read the signed-in user for Comp-Off report:', error);
      this.isLoading = false;
      this.errorMessage = 'Unable to identify your account.';
    }
  }

  ngOnDestroy(): void {
    this.profileSub?.unsubscribe();
    this.employeesSub?.unsubscribe();
    this.reportSub?.unsubscribe();
    this.detailsSub?.unsubscribe();
  }

  private loadEmployeeScope(tokenUser: any): void {
    this.profileSub = this.usersService.getUserById(this.userId).subscribe({
      next: (profile) => {
        const isHrAdmin = this.isHrAdmin(profile, tokenUser);
        const employeesRequest = isHrAdmin
          ? this.usersService.getConfirmedEmployees()
          : this.usersService.getUserByRm(this.userId);

        this.employeesSub = employeesRequest.subscribe({
          next: (response: any) => {
            const employees = Array.isArray(response) ? response : (response?.items || []);
            this.employees = employees.filter((employee: User) =>
              !employee.separated && employee.status !== false
            );
            this.isAuthorized = isHrAdmin || this.employees.length > 0;

            if (!this.isAuthorized) {
              this.isLoading = false;
              this.errorMessage = 'This report is available to HR admins and reporting managers.';
              return;
            }

            this.loadReport();
          },
          error: (error) => {
            console.error('Failed to load employees for Comp-Off report:', error);
            this.isLoading = false;
            this.errorMessage = 'Could not load employees for this report.';
          }
        });
      },
      error: (error) => {
        console.error('Failed to verify Comp-Off report access:', error);
        this.isLoading = false;
        this.errorMessage = 'Could not verify access to this report.';
      }
    });
  }

  private isHrAdmin(profile: User, tokenUser: any): boolean {
    const roleName = profile.role?.roleName || tokenUser.roleName || '';
    const designation = profile.userPosition?.designation?.designationName ||
      tokenUser.designationName || '';
    const accessLabels = [roleName, designation].map(value => value.toLowerCase().trim());

    return accessLabels.some(value =>
      value === 'hr admin' ||
      value === 'super admin' ||
      value === 'hr & admin assistant' ||
      value.includes('hr & administration manager') ||
      value.includes('hr & admin manager')
    );
  }

  public onYearChange(year: number): void {
    this.selectedYear = Number(year);
    this.loadReport();
  }

  public refresh(): void {
    this.loadReport();
  }

  public get filteredRows(): CompOffReportRow[] {
    const query = this.searchText.trim().toLowerCase();
    return this.rows.filter(row => {
      const matchesSearch = !query || [
        row.employee.name,
        row.employee.empNo,
        row.employee.email,
        row.employee.userPosition?.officialMailId
      ].some(value => String(value || '').toLowerCase().includes(query));
      const hasCompOff = row.allottedDays > 0 || row.holidays.length > 0;
      return matchesSearch && (!this.showOnlyWithCompOff || hasCompOff);
    });
  }

  public openEmployeeDetails(row: CompOffReportRow): void {
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    this.detailsSub?.unsubscribe();
    this.detailsSub = forkJoin(
      monthNames.map((_, monthIndex) =>
        this.leaveService.getLeaveBalanceDetails(
          row.employee.id,
          this.compOffLeaveTypeId,
          this.selectedYear,
          monthIndex + 1
        )
      )
    ).subscribe({
      next: (monthResponses) => {
        const monthlyRequests = monthResponses.map((requests: any[], monthIndex) => ({
          monthIndex,
          monthName: monthNames[monthIndex],
          requests: (requests || []).map(request => ({
            ...request,
            startDate: this.formatDate(request.startDate),
            endDate: this.formatDate(request.endDate),
            duration: request.noOfDays,
            reason: request.notes,
            submittedAt: request.createdAt
          }))
        }));

        this.dialog.open(LeaveBalanceDetailsComponent, {
          width: 'min(1400px, 96vw)',
          maxWidth: '96vw',
          data: {
            leaveType: 'Comp Off',
            year: this.selectedYear,
            accent: '#7c3aed',
            employee: row.employee,
            holidays: row.holidays,
            summary: {
              noOfDays: row.allottedDays,
              takenLeaves: row.availedDays,
              leaveBalance: row.balanceDays
            },
            monthlyRequests
          }
        });
      },
      error: (error) => {
        console.error('Failed to load employee Comp-Off details:', error);
        this.snackBar.open('Failed to load employee Comp-Off details.', 'Close', { duration: 3000 });
      }
    });
  }

  private loadReport(): void {
    if (!this.isAuthorized) return;

    this.isLoading = true;
    this.errorMessage = '';
    this.reportSub?.unsubscribe();
    this.reportSub = this.leaveService.getLeaveType().pipe(
      switchMap((response: any) => {
        const leaveTypes = Array.isArray(response?.items)
          ? response.items
          : (Array.isArray(response) ? response : []);
        const compOffType = leaveTypes.find((type: any) =>
          String(type.leaveTypeName).toLowerCase() === 'comp off'
        );

        if (!compOffType) {
          return throwError(() => new Error('Comp Off leave type was not found.'));
        }

        this.compOffLeaveTypeId = compOffType.id;
        return this.holidayService.getHolidayByYear(this.selectedYear).pipe(
          switchMap((holidayResponse: any) => {
            const yearHolidays: Holidays[] = Array.isArray(holidayResponse) ? holidayResponse : [];
            const allocatedHolidays = yearHolidays.filter(holiday =>
              holiday.comboAdded && (holiday.comboAddedFor || 0) > 0
            );
            const allocationRequests = allocatedHolidays.length
              ? forkJoin(allocatedHolidays.map(holiday => this.holidayService.getCompoOff(holiday.id)))
              : of([]);
            const leaveCountRequests = this.employees.length
              ? forkJoin(this.employees.map(employee =>
                  this.leaveService.getLeaveCounts(employee.id, compOffType.id, this.selectedYear)
                ))
              : of([]);

            return forkJoin({
              allocations: allocationRequests,
              leaveCounts: leaveCountRequests
            }).pipe(
              map(({ allocations, leaveCounts }) => {
                const employeeIdsByHoliday = new Map<number, number[]>();
                allocatedHolidays.forEach((holiday, index) => {
                  employeeIdsByHoliday.set(
                    holiday.id,
                    (allocations[index] as any)?.userId?.map(Number) || []
                  );
                });

                const reportHolidays = yearHolidays.map(holiday => ({
                  ...holiday,
                  allocatedEmployeeCount: employeeIdsByHoliday.get(holiday.id)?.length || 0
                }));

                const rows = this.employees.map((employee, index) => {
                  const userLeaves = (leaveCounts[index] as any)?.userLeaves;
                  const employeeHolidays = allocatedHolidays.filter(holiday =>
                    (employeeIdsByHoliday.get(holiday.id) || []).includes(Number(employee.id))
                  );
                  return {
                    employee,
                    allottedDays: Number(userLeaves?.noOfDays) || 0,
                    availedDays: Number(userLeaves?.takenLeaves) || 0,
                    balanceDays: Number(userLeaves?.leaveBalance) || 0,
                    holidays: employeeHolidays
                  };
                });

                return { rows, holidays: reportHolidays };
              })
            );
          })
        );
      })
    ).subscribe({
      next: ({ rows, holidays }) => {
        this.rows = rows;
        this.holidays = holidays;
        this.isLoading = false;
      },
      error: (error) => {
        console.error('Failed to load Comp-Off report:', error);
        this.rows = [];
        this.holidays = [];
        this.isLoading = false;
        this.errorMessage = 'Failed to load the Comp-Off report.';
        this.snackBar.open(this.errorMessage, 'Close', { duration: 3000 });
      }
    });
  }

  private formatDate(value: string | Date): string {
    if (!value) return 'N/A';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? 'N/A'
      : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
}

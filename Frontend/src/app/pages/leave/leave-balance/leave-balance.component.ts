/* eslint-disable @typescript-eslint/no-explicit-any */

import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { FlexLayoutModule } from '@ngbracket/ngx-layout';
import { DragulaModule } from 'ng2-dragula';
import { forkJoin, map, of, Subscription, switchMap } from 'rxjs';
import { LeaveType } from '../../../common/interfaces/leaves/leaveType';
import { UsersService } from '@services/users.service';
import { MatSelectModule } from '@angular/material/select';
import { FormsModule } from '@angular/forms';
import { NewLeaveService } from '@services/new-leave.service';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { LeaveBalanceDetailsComponent } from './leave-balance-details/leave-balance-details.component';
import { HolidayService } from '@services/holiday.service';


@Component({
  selector: 'app-leave-balance',
  standalone: true,
  imports: [
    FlexLayoutModule,
    MatCardModule,
    MatIconModule,
    DragulaModule,
    CommonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatSelectModule,
    FormsModule,
    MatDialogModule,
    MatSnackBarModule
],
  templateUrl: './leave-balance.component.html',
  styleUrl: './leave-balance.component.scss'
})
export class LeaveBalanceComponent implements OnInit, OnDestroy {

  selectedView: string = 'list';
  // public icons = ["home", "person", "alarm", "work", "mail", "favorite"];
  // public colors = ["primary", "accent", "warn", "pending"];
  userId: number;

  public leaveCounts: any[] = [];
  public hasLeaveCounts: boolean = false;
  leaveService = inject(NewLeaveService)
  public errorMessage: string | null = null;

  selectedYear: number = new Date().getFullYear(); // Default to current year
  availableYears: number[] = [];
  private readonly dialog = inject(MatDialog);
  private readonly snackbar = inject(MatSnackBar);
  private readonly holidayService = inject(HolidayService);

  leaveCountsSubscription: Subscription;
  currentYear: number;
  ngOnInit() {
    const token: any = localStorage.getItem('token');
    const user = JSON.parse(token);
    this.userId = user.id;
    this.getUser()
    this.getLeaveType()
    this.initializeYears()

    this.currentYear = new Date().getFullYear();
  }

  initializeYears(): void {
    const currentYear = new Date().getFullYear();
    this.availableYears = Array.from({ length: 5 }, (_, i) => currentYear - i);
  }

  filterLeaves(): void {
    this.leaveCounts = [];
    this.getLeaveType()
  }

  isPermanentUser: boolean = false;
  private readonly userService = inject(UsersService);
  getUser(){
    this.userService.getUserById(this.userId).subscribe(res => {
      this.isPermanentUser = !res.isTemporary
    })
  }

  ltSub!: Subscription;
  leaveTypes: LeaveType[] = [];
  getLeaveType(){
    this.ltSub = this.leaveService.getLeaveType().subscribe(leaveType => {
      const types: LeaveType[] = (leaveType && Array.isArray(leaveType.items)) ? leaveType.items : (Array.isArray(leaveType) ? leaveType : []);
      this.leaveTypes = types.filter(type =>
        !type.applicableEmployeeIds?.length ||
        type.applicableEmployeeIds.includes(Number(this.userId))
      );
      this.fetchLeaveCounts()
    });
  }

  fetchLeaveCounts(): void {
    this.leaveTypes.forEach((leaveType) => {
      this.leaveCountsSubscription = this.leaveService.getLeaveCounts(this.userId, leaveType.id, this.selectedYear).subscribe({
        next: (response) => {
          this.leaveCounts.push({
            ...response,
            leaveType: leaveType.leaveTypeName,
            leaveTypeId: leaveType.id
          });
        },
        error: (error) => {
          console.error('Error fetching leave counts:', error);
          // this.errorFlag = true;
          this.errorMessage = 'Failed to fetch leave records';
        },
      });
    });
  }

  getLeaveIcon(leaveType: string): string {
    switch (leaveType) {
      case 'LOP':
        return 'event_busy';
      case 'Casual Leave':
        return 'beach_access';
      case 'Sick Leave':
        return 'medical_services';
      case 'Comp Off':
        return 'event_available';
      default:
        return 'calendar_month';
    }
  }

  getUsagePercentage(leaveType: any): number {
    const allotted = Number(leaveType?.userLeaves?.noOfDays);
    const taken = Number(leaveType?.userLeaves?.takenLeaves);

    if (!Number.isFinite(allotted) || allotted <= 0 || !Number.isFinite(taken)) {
      return 0;
    }

    return Math.min(100, Math.max(0, Math.round((taken / allotted) * 100)));
  }

  getLeaveAccent(leaveType: string): string {
    switch (leaveType) {
      case 'Casual Leave':
        return '#0284c7';
      case 'Sick Leave':
        return '#e11d48';
      case 'Comp Off':
        return '#7c3aed';
      case 'LOP':
        return '#d97706';
      default:
        return '#059669';
    }
  }

  openLeaveDetails(leaveType: any): void {
    const leaveTypeId = Number(leaveType?.leaveTypeId);
    if (!leaveTypeId) {
      this.snackbar.open('Unable to identify this leave type.', 'Close', { duration: 3000 });
      return;
    }

    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];

    forkJoin({
      employee: this.userService.getUserById(this.userId),
      holidays: leaveType.leaveType === 'Comp Off'
        ? this.holidayService.getHolidayByYear(this.selectedYear).pipe(
            switchMap((holidays) => {
              const allottedHolidays = holidays.filter(
                (holiday) => holiday.comboAdded && (holiday.comboAddedFor || 0) > 0
              );
              if (!allottedHolidays.length) return of([]);

              return forkJoin(
                allottedHolidays.map((holiday) => this.holidayService.getCompoOff(holiday.id))
              ).pipe(
                map((allocations) => allottedHolidays.filter((_, index) =>
                  allocations[index]?.userId?.some((employeeId) =>
                    Number(employeeId) === Number(this.userId)
                  )
                ))
              );
            })
          )
        : of([]),
      monthResponses: forkJoin(
        monthNames.map((_, monthIndex) =>
          this.leaveService.getLeaveBalanceDetails(
            this.userId,
            leaveTypeId,
            this.selectedYear,
            monthIndex + 1
          )
        )
      )
    }).subscribe({
      next: ({ employee, holidays, monthResponses }) => {
        const monthlyRequests = monthResponses.map((requests: any[], monthIndex) => ({
          monthIndex,
          monthName: monthNames[monthIndex],
          requests: (requests || []).map((request) => ({
            ...request,
            startDate: this.formatReportDate(request.startDate),
            endDate: this.formatReportDate(request.endDate),
            duration: request.noOfDays,
            reason: request.notes,
            submittedAt: request.createdAt
          }))
        }));

        this.dialog.open(LeaveBalanceDetailsComponent, {
          width: 'min(1400px, 96vw)',
          maxWidth: '96vw',
          data: {
            leaveType: leaveType.leaveType,
            year: this.selectedYear,
            accent: this.getLeaveAccent(leaveType.leaveType),
            employee,
            holidays: holidays || [],
            summary: leaveType.userLeaves || {},
            monthlyLOPCount: leaveType.monthlyLOPCount || 0,
            monthlyRequests
          }
        });
      },
      error: (error) => {
        console.error('Error fetching leave balance details:', error);
        this.snackbar.open('Failed to load the detailed leave report.', 'Close', {
          duration: 3000
        });
      }
    });
  }

  private formatReportDate(dateString: string | Date): string {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return Number.isNaN(date.getTime())
      ? 'N/A'
      : date.toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });
  }

  ngOnDestroy() {
    if (this.leaveCountsSubscription) {
      this.leaveCountsSubscription.unsubscribe();
    }
    this.ltSub?.unsubscribe();
  }

}

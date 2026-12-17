import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { FlexLayoutModule } from '@ngbracket/ngx-layout';
import { NewLeaveService } from '@services/new-leave.service';
import { Settings, SettingsService } from '@services/settings.service';
import { CalendarView, CalendarEvent, CalendarModule } from 'angular-calendar';
import { isSameMonth, isSameDay, startOfDay } from 'date-fns';
import { Subject, Subscription } from 'rxjs';
const colors: any = {
  requested: {
    primary: '#d97706',
    secondary: '#fef3c7'
  },
  approved: {
    primary: '#059669',
    secondary: '#d1fae5'
  }
};
@Component({
  selector: 'app-leave-calendar',
  standalone: true,
  imports: [    FlexLayoutModule, MatCardModule, MatButtonModule, MatIconModule, CalendarModule, CommonModule],
  templateUrl: './leave-calendar.component.html',
  styleUrl: './leave-calendar.component.scss'
})
export class LeaveCalendarComponent {
  view: CalendarView | "month" | "week" | "day" = 'month';
  viewDate: Date = new Date();
  activeDayIsOpen: boolean = true;
  events: CalendarEvent[] = [];


  refresh: Subject<any> = new Subject();

  public settings: Settings;
  private readonly leaveService = inject(NewLeaveService)
  private readonly settingsService=inject(SettingsService)
  private readonly dialog=inject(MatDialog)
  private readonly snackBar=inject(MatSnackBar)
  ngOnInit() {
    this.getLeaves()
    this.settings = this.settingsService.settings;
  }

  getLeaveSub : Subscription
  leaves:any[]=[]
  totalItemsCount = 0;

  getLeaves() {
    this.getLeaveSub = this.leaveService.getLeaves().subscribe(
      (res) => {
        if (res) {
          console.log(res);
          
          this.leaves = res.filter((leave: any) => {
            const status = String(leave.status || '').trim().toLowerCase();
            return ['requested', 'pending', 'approved', 'adminapproved', 'penalty'].includes(status);
          });
          this.events = this.mapLeavesToCalendarEvents(this.leaves);
        }
      },
      () => this.snackBar.open('Failed to load leave data', '', { duration: 3000 })
    );
  }

  dayClicked({ date, events }: { date: Date, events: CalendarEvent[] }): void {
    if (isSameMonth(date, this.viewDate)) {
      if ((isSameDay(this.viewDate, date) && this.activeDayIsOpen === true) || events.length === 0) {
        this.activeDayIsOpen = false;
      } else {
        this.activeDayIsOpen = true;
        this.viewDate = date;
      }
    }
  }

  mapLeavesToCalendarEvents(leaves: any[]): CalendarEvent[] {
    return leaves.map(leave => {
      const status = String(leave.status || '').trim().toLowerCase();
      const approved = status === 'approved' || status === 'adminapproved';
      const employeeName = leave.user?.name || 'Employee';
      const leaveType = leave.leaveType?.leaveTypeName || 'Leave';
      const statusLabel = approved ? 'Approved' : 'Requested';
      const reason = String(leave.notes || '').trim();

      return {
        id: leave.id,
        title: `${employeeName} · ${leaveType} · ${statusLabel}${reason ? ` · ${reason}` : ''}`,
        start: startOfDay(new Date(leave.startDate)),
        end: startOfDay(new Date(leave.endDate)),
        color: approved ? colors.approved : colors.requested,
        meta: { status: statusLabel, employeeName, leaveType, reason }
      };
    });
  }




  openScheduleDialog(event: any) {

  }

  ngOnDestroy(): void{
    this.getLeaveSub?.unsubscribe();
  }

}

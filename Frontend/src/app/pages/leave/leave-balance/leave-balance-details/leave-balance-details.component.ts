import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-leave-balance-details',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, DatePipe],
  templateUrl: './leave-balance-details.component.html',
  styleUrl: './leave-balance-details.component.scss'
})
export class LeaveBalanceDetailsComponent {
  readonly dialogRef = inject(MatDialogRef<LeaveBalanceDetailsComponent>);
  readonly data = inject(MAT_DIALOG_DATA);
  detailsExpanded = false;

  close(): void {
    this.dialogRef.close();
  }

  toggleDetails(): void {
    this.detailsExpanded = !this.detailsExpanded;
  }

  getStatusClass(status: string): string {
    switch (String(status || '').toLowerCase()) {
      case 'approved':
        return 'status-approved';
      case 'pending':
        return 'status-pending';
      case 'rejected':
        return 'status-rejected';
      default:
        return 'status-default';
    }
  }

  hasLeaveRequests(): boolean {
    return (this.data.monthlyRequests || []).some(
      (month: { requests?: any[] }) => (month.requests || []).length > 0
    );
  }
}

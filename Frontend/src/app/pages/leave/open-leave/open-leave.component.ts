import { MatButtonModule } from '@angular/material/button';
import { Component, inject, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { NewLeaveService } from '@services/new-leave.service';
import { Subscription } from 'rxjs';
import { Leave } from '../../../common/interfaces/leaves/leave';
import { SafePipe } from "../../../common/pipes/safe.pipe";
import { CommonModule } from '@angular/common';
import { UserLeave } from '../../../common/interfaces/leaves/userLeave';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { NoteDialogComponent } from '../note-dialog/note-dialog.component';
import { RoleService } from '@services/role.service';
import { UsersService } from '@services/users.service';
import { Role } from '../../../common/interfaces/users/role';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

@Component({
  selector: 'app-open-leave',
  standalone: true,
  imports: [MatIconModule, SafePipe, CommonModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './open-leave.component.html',
  styleUrl: './open-leave.component.scss',
  encapsulation: ViewEncapsulation.None
})
export class OpenLeaveComponent implements OnInit, OnDestroy{

  private readonly route = inject(ActivatedRoute);
  userId: number;
  ngOnInit(): void {
    const token: any = localStorage.getItem('token')
    const user = JSON.parse(token)

    const roleId = user.role
    this.getRoleById(roleId, user.id)

    const id = this.route.snapshot.params['id'];
    this.getLeaveById(id, user.id)
    this.userId = user.id;
  }

  private readonly roleService = inject(RoleService);
  private readonly userService = inject(UsersService);
  private roleSub!: Subscription;
  private userSub?: Subscription;
  roleName: string;
  employeeStat: boolean = false;
  getRoleById(id: number, userId: number){
    const token: any = localStorage.getItem('token');
    if (token) {
      try {
        const u = JSON.parse(token);
        const d = (u.designationName || '').toLowerCase().trim();
        if (
          u.isSuperAdmin ||
          d.includes('hr & administration manager') ||
          d.includes('hr & admin manager') ||
          d.includes('super admin') ||
          d.includes('hr admin') ||
          d === 'hr & admin assistant'
        ) {
          this.employeeStat = true;
          return;
        }
      } catch (e) {}
    }

    this.userSub = this.userService.getUserById(userId).subscribe({
      next: (user: any) => {
        const desig = (user?.userPosition?.designation?.designationName || '').toLowerCase().trim();
        if (
          desig.includes('hr & administration manager') ||
          desig.includes('hr & admin manager') ||
          desig.includes('super admin') ||
          desig.includes('hr admin') ||
          desig === 'hr & admin assistant'
        ) {
          this.employeeStat = true;
        }
      }
    });
  }

  private leaveService = inject(NewLeaveService);
  leaveSub!: Subscription;
  isLoading: boolean = false;
  documentUrl?: string;
  documentLoading: boolean = false;
  private documentSub?: Subscription;
  leave :Leave
  getLeaveById(id: number, loginId: number){
    this.isLoading = true;
    this.leaveSub = this.leaveService.getLeaveById(id).subscribe((res) => {
      this.leave = res; 
      this.isLoading = false;
      const u: any = this.leave?.user;
      const rmId =
        u?.userpersonal?.[0]?.reportingMangerId ??
        u?.userpersonal?.reportingMangerId ??
        u?.userPersonal?.reportingMangerId;
      if (rmId && Number(rmId) === Number(loginId)) {
        this.employeeStat = true;
      }
      if (this.leave.fileUrl) {
        this.loadMedicalDocument(id);
      }
      this.getUserLeaves(this.leave.userId)
    });
  }

  loadMedicalDocument(leaveId: number): void {
    this.documentLoading = true;
    this.documentSub = this.leaveService.getLeaveDocumentUrl(leaveId).subscribe({
      next: ({ url }) => {
        this.documentUrl = url;
        this.documentLoading = false;
      },
      error: () => {
        this.documentLoading = false;
        this.snackbar.open('Unable to load the medical document.', 'Close', { duration: 3000 });
      }
    });
  }

  ulSub!: Subscription;
  userLeaves: UserLeave[] = [];
  getUserLeaves(id: number){
    this.isLoading = true;
    this.ulSub = this.leaveService.getUserLeaveByUser(id).subscribe((response: any) => {
      this.isLoading = false;
      this.userLeaves = response;
    });
  }

  getLeaveStatusClass(status?: string): string {
    const normalizedStatus = (status || '').toLowerCase().replace(/\s+/g, '');
    if (normalizedStatus === 'approved' || normalizedStatus === 'adminapproved') return 'status-approved';
    if (normalizedStatus === 'rejected') return 'status-rejected';
    if (normalizedStatus === 'locked') return 'status-locked';
    if (normalizedStatus === 'unapproved') return 'status-unapproved';
    return normalizedStatus === 'pending' ? 'status-pending' : 'status-requested';
  }

  getLeaveTypeIcon(typeName?: string): string {
    switch ((typeName || '').trim().toLowerCase()) {
      case 'sick leave': return 'medical_services';
      case 'lop': return 'trending_down';
      case 'comp off': return 'event_repeat';
      case 'maternity leave': return 'child_friendly';
      default: return 'beach_access';
    }
  }

  getLeaveTypeClass(typeName?: string): string {
    switch ((typeName || '').trim().toLowerCase()) {
      case 'sick leave': return 'balance-sick';
      case 'lop': return 'balance-lop';
      case 'comp off': return 'balance-compoff';
      default: return 'balance-casual';
    }
  }

  private readonly snackbar = inject(MatSnackBar);
  private leaveBalSub!: Subscription;
    openDialog(action: string, leaveId: number): void {
  if (action === 'reject') {
    this.openNoteDialog(action, leaveId);
  } else if (action === 'approve' || action === 'approve-lop') {
    this.leaveBalSub = this.leaveService.getLeaveBalance(leaveId).subscribe(
      (res: any) => {
        if (res.leaveType === 'LOP' || res.isSufficient) {
          this.openNoteDialog(action, leaveId);
        } else {
          this.snackbar.open('Insufficient leave balance. Cannot approve.', 'Close', { duration: 3000 });
        }
      },
      () => {
        this.snackbar.open('Error checking leave balance.', 'Close', { duration: 3000 });
      }
    );
  }
}

private openNoteDialog(action: string, leaveId: number): void {
  // Determine the dynamic heading for the dialog
  let dialogHeading = 'Note';
  if (action === 'approve') dialogHeading = 'Approve Note';
  else if (action === 'approve-lop') dialogHeading = 'Approve with LOP';
  else if (action === 'reject') dialogHeading = 'Reject Note';

  const dialogRef = this.dialog.open(NoteDialogComponent, {
    width: '440px',
    maxWidth: 'calc(100vw - 32px)',
    data: {
      action,
      leaveId,
      heading: dialogHeading,
    },
  });

  this.dialogSub = dialogRef.afterClosed().subscribe(note => {
    if (note !== false) {
      // Logic to handle the three different paths
      if (action === 'approve') {
        this.approveLeave(leaveId, note);
      } else if (action === 'approve-lop') {
        this.processApproveWithLOP(leaveId, note);
      } else {
        this.rejectLeave(leaveId, note);
      }
    } else {
      this.isLoading = false;
    }
  });
}

private processApproveWithLOP(leaveId: number, note: string): void {
  this.isLoading = true;
  const payload = {
    adminNotes: note,
    applyLOP: true
  };
  
  this.leaveService.updateLeaveStatus(leaveId, payload).subscribe(
    () => {
      this.isLoading = false;
      this.snackbar.open('Leave approved with Penalty (LOP)', 'Close', { duration: 3000 });
      this.getLeaveById(leaveId, this.userId);
    },
    () => {
      this.isLoading = false;
      this.snackbar.open('Error processing request', 'Close', { duration: 3000 });
    }
  );
}

  openDialogOLD(action: string, leaveId: number): void {
    if (action === 'reject') {
      this.openNoteDialog(action, leaveId);
    } else if (action === 'approve') {
      this.leaveBalSub = this.leaveService.getLeaveBalance(leaveId).subscribe(
        (res: any) => {
          if (res.leaveType === 'LOP' || res.isSufficient) {
            this.openNoteDialog(action, leaveId);
          } else {
            // Show error for insufficient balance (non-LOP)
            this.snackbar.open('Insufficient leave balance. Cannot approve.', 'Close', { duration: 3000 });
          }
        },
        () => {
          this.snackbar.open('Error checking leave balance.', 'Close', { duration: 3000 });
        }
      );
    }
  }

  private readonly dialog = inject(MatDialog);
  private dialogSub!: Subscription;
  private openNoteDialogOLD(action: string, leaveId: number): void {
    const dialogRef = this.dialog.open(NoteDialogComponent, {
      width: '440px',
      maxWidth: 'calc(100vw - 32px)',
      data: {
        action,
        leaveId,
        heading: action === 'approve' ? 'Approve Note' : 'Reject Note',
      },
    });

    this.dialogSub = dialogRef.afterClosed().subscribe(note => {
      this.isLoading = true;
      
      if (note !== false) {
        action === 'approve' ? this.approveLeave(leaveId, note) : this.rejectLeave(leaveId, note);
      }else{
        this.isLoading = false
      }
    });
  }

  approveSub!: Subscription;
  approveLeave(leaveId: any, note: string) {
    const approvalData = { leaveId: leaveId, adminNotes: note };
    this.approveSub = this.leaveService.updateApproveLeaveStatus(approvalData).subscribe(
      (res: any) => {
        this.isLoading = false;
        this.snackbar.open(res?.message || 'Leave approved successfully', '', { duration: 3000 });
        this.getLeaveById(leaveId, this.userId);
      },
      (error) => {
        this.snackbar.open('Failed to approve leave', '', { duration: 3000 });
      }
    );
  }

  rejectSub!: Subscription;
  rejectLeave(leaveId: any, note: string) {
    const rejectionData = { leaveId: leaveId, adminNotes: note };
    this.rejectSub = this.leaveService.updateRejectLeaveStatus(rejectionData).subscribe(
      (res) => {
        this.isLoading = false;
        this.snackbar.open('Leave rejected successfully', '', { duration: 3000 });
        this.getLeaveById(leaveId, this.userId);
      },
      (error) => {
        this.snackbar.open('Failed to approve leave', '', { duration: 3000 });
      }
    );
  }

  ngOnDestroy(): void {
    this.leaveSub?.unsubscribe();
    this.documentSub?.unsubscribe();
    this.ulSub?.unsubscribe();
    this.roleSub?.unsubscribe();
    this.userSub?.unsubscribe();
    this.leaveBalSub?.unsubscribe();
    this.approveSub?.unsubscribe();
    this.rejectSub?.unsubscribe();
  }

}

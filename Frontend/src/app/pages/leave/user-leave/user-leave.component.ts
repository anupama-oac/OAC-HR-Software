import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { AbstractControl, FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subscription } from 'rxjs';
import { LeaveType } from '../../../common/interfaces/leaves/leaveType';
import { UserLeave } from '../../../common/interfaces/leaves/userLeave';
import { NewLeaveService } from '@services/new-leave.service';

interface UserLeaveDialogData {
  id: number;
  name: string;
}

@Component({
  selector: 'app-user-leave',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, MatIconModule],
  templateUrl: './user-leave.component.html',
  styleUrl: './user-leave.component.scss'
})
export class UserLeaveComponent implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly leaveService = inject(NewLeaveService);
  private readonly snackBar = inject(MatSnackBar);
  readonly dialogRef = inject(MatDialogRef<UserLeaveComponent>);
  readonly data = inject<UserLeaveDialogData>(MAT_DIALOG_DATA);
  readonly currentYear = new Date().getFullYear();

  readonly mainForm = this.fb.group({
    forms: this.fb.array([])
  });

  leaveTypes: LeaveType[] = [];
  isLoading = true;
  isSaving = false;
  loadError = '';

  private leaveTypeSub?: Subscription;
  private recordSubs = new Subscription();
  private submitSub?: Subscription;
  private pendingRecordLoads = 0;

  new(initialValue?: LeaveType, userLeave?: UserLeave): FormGroup {
    const leaveTypeName = initialValue?.leaveTypeName || userLeave?.leaveType?.leaveTypeName || '';
    const isLop = leaveTypeName.toUpperCase() === 'LOP';
    const allottedDays = Number(userLeave?.noOfDays) || 0;
    const takenDays = Number(userLeave?.takenLeaves) || 0;

    return this.fb.group({
      userId: [this.data.id],
      leaveTypeId: [initialValue?.id ?? userLeave?.leaveTypeId ?? ''],
      typeName: [leaveTypeName],
      initialNoOfDays: [allottedDays],
      noOfDays: [isLop ? 'NA' : allottedDays],
      takenLeaves: [isLop ? 'NA' : takenDays],
      leaveBalance: [isLop ? 'NA' : Number(userLeave?.leaveBalance ?? allottedDays - takenDays)],
      addDays: [0, [Validators.min(0)]],
      reduceDays: [0, [Validators.min(0)]]
    });
  }

  addNew(leaveType?: LeaveType, userLeave?: UserLeave): void {
    this.newData().push(this.new(leaveType, userLeave));
  }

  newData(): FormArray {
    return this.mainForm.get('forms') as FormArray;
  }

  get hasChanges(): boolean {
    return this.newData().controls.some(row =>
      row.get('typeName')?.value?.toUpperCase() !== 'LOP' &&
      (Number(row.get('addDays')?.value) > 0 || Number(row.get('reduceDays')?.value) > 0)
    );
  }

  get hasInvalidReductions(): boolean {
    return this.newData().controls.some(row => this.isReductionExcessive(row as FormGroup));
  }

  get hasConflictingAdjustments(): boolean {
    return this.newData().controls.some(row =>
      Number(row.get('addDays')?.value) > 0 && Number(row.get('reduceDays')?.value) > 0
    );
  }

  ngOnInit(): void {
    this.getLeaveTypes();
  }

  getLeaveTypes(): void {
    this.isLoading = true;
    this.loadError = '';
    this.leaveTypeSub = this.leaveService.getLeaveType().subscribe({
      next: (res: any) => {
        const leaveTypes: LeaveType[] = (res && Array.isArray(res.items))
          ? res.items
          : (Array.isArray(res) ? res : []);
        this.leaveTypes = leaveTypes.filter(leaveType =>
          !leaveType.applicableEmployeeIds?.length ||
          leaveType.applicableEmployeeIds.includes(Number(this.data.id))
        );

        this.pendingRecordLoads = this.leaveTypes.length;
        if (!this.pendingRecordLoads) {
          this.isLoading = false;
          return;
        }

        this.leaveTypes.forEach(leaveType => this.getUserLeave(leaveType));
      },
      error: (error: any) => {
        this.isLoading = false;
        this.loadError = error.error?.message || error.message || 'Unable to load leave types.';
        this.snackBar.open(this.loadError, 'Close', { duration: 4000 });
      }
    });
  }

  private getUserLeave(leaveType: LeaveType): void {
    const subscription = this.leaveService.getUserLeave(this.data.id, leaveType.id).subscribe({
      next: (userLeave: UserLeave) => this.addNew(leaveType, userLeave),
      error: (error: any) => {
        if (error.status === 404) {
          this.addNew(leaveType);
        } else {
          this.loadError = `Unable to load ${leaveType.leaveTypeName} balance.`;
          this.snackBar.open(this.loadError, 'Close', { duration: 4000 });
        }
        this.finishRecordLoad();
      },
      complete: () => this.finishRecordLoad()
    });
    this.recordSubs.add(subscription);
  }

  private finishRecordLoad(): void {
    this.pendingRecordLoads -= 1;
    this.isLoading = this.pendingRecordLoads > 0;
  }

  updateAllotted(index: number): void {
    const row = this.newData().at(index) as FormGroup;
    if (row.get('typeName')?.value?.toUpperCase() === 'LOP') return;

    const initialDays = Number(row.get('initialNoOfDays')?.value) || 0;
    const addDays = Math.max(Number(row.get('addDays')?.value) || 0, 0);
    const reduceDays = Math.max(Number(row.get('reduceDays')?.value) || 0, 0);
    const takenDays = Number(row.get('takenLeaves')?.value) || 0;
    const allottedDays = initialDays + addDays - reduceDays;

    row.patchValue({
      noOfDays: allottedDays,
      leaveBalance: allottedDays - takenDays
    }, { emitEvent: false });
  }

  maxReducibleDays(row: AbstractControl): number {
    const allottedDays = Number(row.get('initialNoOfDays')?.value) || 0;
    const takenDays = Number(row.get('takenLeaves')?.value) || 0;
    return Math.max(allottedDays - takenDays, 0);
  }

  isReductionExcessive(row: AbstractControl): boolean {
    return Number(row.get('reduceDays')?.value) > this.maxReducibleDays(row);
  }

  hasConflictingAdjustment(row: AbstractControl): boolean {
    return Number(row.get('addDays')?.value) > 0 && Number(row.get('reduceDays')?.value) > 0;
  }

  onCancelClick(): void {
    this.dialogRef.close();
  }

  onSubmit(): void {
    if (
      this.mainForm.invalid ||
      !this.hasChanges ||
      this.hasInvalidReductions ||
      this.hasConflictingAdjustments ||
      this.isSaving
    ) return;

    const updates = this.newData().controls
      .filter(row =>
        row.get('typeName')?.value?.toUpperCase() !== 'LOP' &&
        (Number(row.get('addDays')?.value) > 0 || Number(row.get('reduceDays')?.value) > 0)
      )
      .map(row => ({
        userId: Number(row.get('userId')?.value),
        leaveTypeId: Number(row.get('leaveTypeId')?.value),
        noOfDays: Number(row.get('noOfDays')?.value),
        takenLeaves: Number(row.get('takenLeaves')?.value) || 0,
        leaveBalance: Number(row.get('leaveBalance')?.value)
      }));

    if (!updates.length) return;
    console.log(updates);
    
    this.isSaving = true;
    this.submitSub = this.leaveService.updateUserLeave(updates).subscribe({
      next: () => {
        this.isSaving = false;
        this.snackBar.open(`Leave updated successfully for ${this.data.name}.`, 'Close', { duration: 3000 });
        this.dialogRef.close(true);
      },
      error: (error: any) => {
        this.isSaving = false;
        const message = error.error?.message || error.error || error.message || 'Unable to update leave balance.';
        this.snackBar.open(String(message), 'Close', { duration: 4000 });
      }
    });
  }

  ngOnDestroy(): void {
    this.leaveTypeSub?.unsubscribe();
    this.recordSubs.unsubscribe();
    this.submitSub?.unsubscribe();
  }
}

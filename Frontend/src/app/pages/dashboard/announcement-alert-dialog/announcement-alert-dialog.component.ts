import { CommonModule, DatePipe } from '@angular/common';
import { Component, Inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { Announcement } from '../../../common/interfaces/announcement';

export interface AnnouncementAlertDialogData {
  announcements: Announcement[];
}

@Component({
  selector: 'app-announcement-alert-dialog',
  standalone: true,
  imports: [CommonModule, DatePipe, MatButtonModule, MatDialogModule, MatIconModule],
  templateUrl: './announcement-alert-dialog.component.html',
  styleUrl: './announcement-alert-dialog.component.scss'
})
export class AnnouncementAlertDialogComponent {
  constructor(
    public dialogRef: MatDialogRef<AnnouncementAlertDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AnnouncementAlertDialogData
  ) {}

  close(): void {
    this.dialogRef.close();
  }
}

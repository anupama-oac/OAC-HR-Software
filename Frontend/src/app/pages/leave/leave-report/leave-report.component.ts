import { CommonModule } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import * as ExcelJS from 'exceljs';
import saveAs from 'file-saver';
import { firstValueFrom } from 'rxjs';
import { NewLeaveService } from '@services/new-leave.service';

type ReportMode = 'single' | 'range';

interface LeaveReportRow {
  employeeName: string;
  date: string;
  leaveType: string;
  session1: boolean;
  session2: boolean;
  duration: number;
  status: string;
  notes?: string;
}

@Component({
  selector: 'app-leave-report',
  standalone: true,
  imports: [CommonModule, FormsModule, MatPaginatorModule],
  templateUrl: './leave-report.component.html',
  styleUrl: './leave-report.component.scss'
})
export class LeaveReportComponent implements OnInit {
  private readonly leaveService = inject(NewLeaveService);
  private readonly snackBar = inject(MatSnackBar);

  public reportMode: ReportMode = 'single';
  public selectedDate = '';
  public fromDate = '';
  public toDate = '';
  public searchText = '';
  public dateReport: LeaveReportRow[] = [];
  public currentPage = 1;
  public pageSize = 10;
  public totalItems = 0;
  public isExporting = false;

  private reportRequestId = 0;

  public ngOnInit(): void {
    this.getReport();
  }

  public get isDateRangeInvalid(): boolean {
    return Boolean(this.fromDate && this.toDate && this.fromDate > this.toDate);
  }

  public get hasReportPeriod(): boolean {
    return this.reportMode === 'single'
      ? Boolean(this.selectedDate)
      : Boolean(this.fromDate && this.toDate && !this.isDateRangeInvalid);
  }

  public onModeChange(): void {
    this.currentPage = 1;
    this.getReport();
  }

  public onDateChange(value: string): void {
    this.selectedDate = value;
    this.currentPage = 1;
    this.getReport();
  }

  public onFromDateChange(value: string): void {
    this.fromDate = value;
    this.currentPage = 1;
    this.getReport();
  }

  public onToDateChange(value: string): void {
    this.toDate = value;
    this.currentPage = 1;
    this.getReport();
  }

  public onSearch(event: Event): void {
    this.searchText = (event.target as HTMLInputElement).value.trim();
    this.currentPage = 1;
    this.getReport();
  }

  public clearDates(): void {
    this.selectedDate = '';
    this.fromDate = '';
    this.toDate = '';
    this.currentPage = 1;
    this.getReport();
  }

  public onPageChanged(event: PageEvent): void {
    this.currentPage = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.getReport();
  }

  public async exportReport(): Promise<void> {
    if (this.isDateRangeInvalid) return;

    this.isExporting = true;
    try {
      const response = await firstValueFrom(this.getReportRequest(1, this.totalItems, true));
      const rows: LeaveReportRow[] = Array.isArray(response.result) ? response.result : [];
      if (rows.length === 0) {
        this.snackBar.open('No leave records to export', 'Close', { duration: 3000 });
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Leave Report');
      worksheet.columns = [
        { header: 'Employee', key: 'employeeName', width: 28 },
        { header: 'Date', key: 'date', width: 16 },
        { header: 'Leave Type', key: 'leaveType', width: 22 },
        { header: 'Sessions', key: 'sessions', width: 16 },
        { header: 'Duration (Days)', key: 'duration', width: 18 },
        { header: 'Status', key: 'status', width: 18 },
        { header: 'Reason', key: 'notes', width: 40 }
      ];
      rows.forEach((leave) => {
        worksheet.addRow({
          employeeName: leave.employeeName,
          date: leave.date,
          leaveType: leave.leaveType,
          sessions: leave.session1 && leave.session2
            ? 'Full Day'
            : (leave.session1 ? 'Morning' : 'Afternoon'),
          duration: leave.duration,
          status: leave.status,
          notes: leave.notes || '-'
        });
      });
      worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF315D8C' }
      };
      worksheet.autoFilter = 'A1:G1';
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      saveAs(blob, this.getExportFilename());
    } catch (error) {
      console.error('Error exporting leave report:', error);
      this.snackBar.open('Failed to export leave report', 'Close', { duration: 3000 });
    } finally {
      this.isExporting = false;
    }
  }

  private getReport(): void {
    const requestId = ++this.reportRequestId;

    if (this.isDateRangeInvalid) {
      this.dateReport = [];
      this.totalItems = 0;
      return;
    }

    this.getReportRequest(this.currentPage, this.pageSize).subscribe({
      next: (response) => {
        if (requestId !== this.reportRequestId) return;
        this.dateReport = response.result || [];
        this.totalItems = response.total || 0;
      },
      error: (error) => {
        if (requestId !== this.reportRequestId) return;
        console.error('Error fetching date-based leave report:', error);
        this.dateReport = [];
        this.totalItems = 0;
        this.snackBar.open('Failed to load leave report', 'Close', { duration: 3000 });
      }
    });
  }

  private getReportRequest(page: number, pageSize: number, exportAll = false) {
    const isRange = this.reportMode === 'range';
    return this.leaveService.getReport(
      new Date().getFullYear(),
      page,
      pageSize,
      this.searchText,
      isRange || !this.selectedDate ? undefined : this.selectedDate,
      isRange && this.fromDate && this.toDate ? this.fromDate : undefined,
      isRange && this.fromDate && this.toDate ? this.toDate : undefined,
      true,
      exportAll
    );
  }

  private getExportFilename(): string {
    let period = 'All_Dates';
    if (this.reportMode === 'single' && this.selectedDate) {
      period = this.selectedDate;
    } else if (this.reportMode === 'range' && this.fromDate && this.toDate) {
      period = `${this.fromDate}_to_${this.toDate}`;
    }
    return `Leave_Report_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}

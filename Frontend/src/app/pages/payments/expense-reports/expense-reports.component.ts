import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterModule } from '@angular/router';
import * as ExcelJS from 'exceljs';
import saveAs from 'file-saver';
import { Subscription } from 'rxjs';
import { Expense } from '../../../common/interfaces/payments/expense';
import { User } from '../../../common/interfaces/users/user';
import { ExpensesService } from '@services/expenses.service';
import { UsersService } from '@services/users.service';

@Component({
  selector: 'app-expense-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, MatPaginatorModule, RouterModule],
  templateUrl: './expense-reports.component.html',
  styleUrl: './expense-reports.component.scss'
})
export class ExpenseReportsComponent implements OnInit, OnDestroy {
  private readonly expenseService = inject(ExpensesService);
  private readonly userService = inject(UsersService);
  private readonly snackBar = inject(MatSnackBar);

  public expenseNumber = '';
  public addedBy: number | null = null;
  public status = '';
  public startDate = '';
  public endDate = '';
  public users: User[] = [];
  public expenses: Expense[] = [];
  public visibleExpenses: Expense[] = [];
  public currentPage = 1;
  public pageSize = 10;
  public totalItems = 0;
  public isExporting = false;

  private usersSub?: Subscription;
  private reportSub?: Subscription;
  private reportRequestId = 0;

  public ngOnInit(): void {
    this.loadUsers();
    this.loadReport();
  }

  public ngOnDestroy(): void {
    this.usersSub?.unsubscribe();
    this.reportSub?.unsubscribe();
  }

  public get isDateRangeInvalid(): boolean {
    return Boolean(this.startDate && this.endDate && this.startDate > this.endDate);
  }

  public onExpenseNumberChange(event: Event): void {
    this.expenseNumber = (event.target as HTMLInputElement).value.trim();
    this.applyFilters();
  }

  public onAddedByChange(userId: number | null): void {
    this.addedBy = userId;
    this.applyFilters();
  }

  public onStatusChange(event: Event): void {
    this.status = (event.target as HTMLSelectElement).value;
    this.applyFilters();
  }

  public onDateChange(type: 'start' | 'end', date: string): void {
    if (type === 'start') {
      this.startDate = date;
    } else {
      this.endDate = date;
    }
    this.applyFilters();
  }

  public clearDates(): void {
    this.startDate = '';
    this.endDate = '';
    this.applyFilters();
  }

  public onPageChanged(event: PageEvent): void {
    this.currentPage = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.updateVisibleExpenses();
  }

  public formatStatus(status: string): string {
    if (!status) return 'Pending';
    if (status === 'PaymentCompleted') return 'Payment Completed';
    if (status === 'FM Approved' || status === 'Amount Transferred') return 'Amount Transferred';
    if (status === 'FM Rejected' || status === 'Reverted to Employee') return 'Reverted to Employee';
    if (status === 'OM Approved') return 'Operations Approved (Transferred)';
    if (status === 'OM Rejected') return 'Operations Reverted';
    if (status === 'Pending FM Approval' || status === 'Pending Finance Approval') return 'Pending Finance Approval';
    if (status === 'Pending OM Approval' || status === 'Pending Operations Approval') return 'Pending Operations Approval';
    return status;
  }

  public getStatusClass(status: string): string {
    if (!status) return 'status-default';
    const normalizedStatus = status.toLowerCase();
    if (normalizedStatus.includes('transferred') || normalizedStatus.includes('verified') || normalizedStatus.includes('approved')) {
      return 'status-verified';
    }
    if (normalizedStatus.includes('revert') || normalizedStatus.includes('rejected')) return 'status-rejected';
    if (normalizedStatus.includes('completed')) return 'status-completed';
    if (normalizedStatus.includes('generated') || normalizedStatus.includes('pending')) return 'status-generated';
    return 'status-default';
  }

  public getExpenseDate(expense: Expense): string | Date | null {
    return expense.expenseDate || expense.createdAt || null;
  }

  public async exportReport(): Promise<void> {
    if (this.isDateRangeInvalid) return;
    if (this.expenses.length === 0) {
      this.snackBar.open('No expense records to export', 'Close', { duration: 3000 });
      return;
    }

    this.isExporting = true;
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Expense Report');
      worksheet.columns = [
        { header: 'Expense Number', key: 'expenseNumber', width: 20 },
        { header: 'Employee', key: 'employee', width: 28 },
        { header: 'Approved By', key: 'approvedBy', width: 28 },
        { header: 'Expense Type', key: 'expenseType', width: 20 },
        { header: 'Date', key: 'date', width: 16 },
        { header: 'Amount', key: 'amount', width: 16 },
        { header: 'Currency', key: 'currency', width: 14 },
        { header: 'Payment Mode', key: 'paymentMode', width: 20 },
        { header: 'Status', key: 'status', width: 32 },
        { header: 'Description', key: 'description', width: 40 }
      ];

      this.expenses.forEach(expense => {
        worksheet.addRow({
          expenseNumber: expense.expenseNumber || '-',
          employee: expense.user?.name || '-',
          approvedBy: expense.approvedBy?.name || '-',
          expenseType: expense.expenseType || '-',
          date: this.getExpenseDate(expense) || '-',
          amount: expense.amount,
          currency: expense.currency || '-',
          paymentMode: expense.paymentMode || '-',
          status: this.formatStatus(expense.status),
          description: expense.description || expense.notes || '-'
        });
      });

      worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF315D8C' }
      };
      worksheet.autoFilter = 'A1:J1';
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      saveAs(blob, this.getExportFilename());
    } catch (error) {
      console.error('Error exporting expense report:', error);
      this.snackBar.open('Failed to export expense report', 'Close', { duration: 3000 });
    } finally {
      this.isExporting = false;
    }
  }

  private loadUsers(): void {
    this.usersSub?.unsubscribe();
    this.usersSub = this.userService.getActiveEmployees().subscribe({
      next: users => {
        this.users = users;
      },
      error: error => {
        console.error('Error loading expense report employees:', error);
        this.snackBar.open('Failed to load employees for the report filter', 'Close', { duration: 3000 });
      }
    });
  }

  private applyFilters(): void {
    this.currentPage = 1;
    this.loadReport();
  }

  private loadReport(): void {
    const requestId = ++this.reportRequestId;
    this.reportSub?.unsubscribe();

    if (this.isDateRangeInvalid) {
      this.expenses = [];
      this.totalItems = 0;
      this.visibleExpenses = [];
      return;
    }

    this.reportSub = this.expenseService.getExpenseReports({
      exNo: this.expenseNumber,
      user: this.addedBy,
      status: this.status || null,
      startDate: this.startDate || null,
      endDate: this.endDate || null
    }).subscribe({
      next: expenses => {
        if (requestId !== this.reportRequestId) return;
        this.expenses = Array.isArray(expenses) ? expenses : [];
        this.totalItems = this.expenses.length;
        this.updateVisibleExpenses();
      },
      error: error => {
        if (requestId !== this.reportRequestId) return;
        console.error('Error loading expense report:', error);
        this.expenses = [];
        this.totalItems = 0;
        this.visibleExpenses = [];
        this.snackBar.open('Failed to load expense report', 'Close', { duration: 3000 });
      }
    });
  }

  private updateVisibleExpenses(): void {
    const startIndex = (this.currentPage - 1) * this.pageSize;
    this.visibleExpenses = this.expenses.slice(startIndex, startIndex + this.pageSize);
  }

  private getExportFilename(): string {
    const period = this.startDate && this.endDate
      ? `${this.startDate}_to_${this.endDate}`
      : 'All_Dates';
    return `Expense_Report_${period}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}

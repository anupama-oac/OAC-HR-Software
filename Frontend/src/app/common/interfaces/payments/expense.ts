import { User } from "../users/user"
import { ExpenseStatus } from "./expense-status"
export interface Expense {
    id: number
    piNo: string
    expenseNumber : string
    url: string
    bankSlip : string
    status: string
    count: number
    notes:  string
    description?: string
    expenseType?: string | null
    expenseDate?: string | Date
    createdAt?: string | Date
    currency: string,
    amount: number

    userId: number
    createdById?: number | null
    approvedById?: number | null
    paymentMode: string

    user: User
    approvedBy?: User | null
    manager: User
    ma: User

    expenseStatuses: ExpenseStatus[];
}

export interface Holidays {
    id: number;
    name : string
    type : string
    comments : string
    date  : Date
    comboAdded : boolean
    comboAddedFor?: number
}

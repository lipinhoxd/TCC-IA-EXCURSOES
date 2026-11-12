export interface ExcursionFields {
  name: string;
  description: string;
  imageUrl: string | null;
  eventLocation: string | null;
  boardingPoint: string | null;
  startDate: string | null;
  endDate: string | null;
  departureLocal: string | null;
  capacity: number;
  fullPriceCents: number;
  allowsInstallments: boolean;
  secondInstallmentDueDate: string | null;
}
export interface AdminExcursion extends ExcursionFields {
  id: string;
  status: string;
  timezone: string | null;
  updatedAt: number;
  commercialEditable: boolean;
}
export interface ExcursionSummary { id: string; name: string; status: string }
export interface ExcursionResult { excursion?: AdminExcursion; excursions?: ExcursionSummary[]; message?: string }
export type ExcursionRequest = (path: string, method?: string, body?: Record<string, unknown>) => Promise<ExcursionResult>;

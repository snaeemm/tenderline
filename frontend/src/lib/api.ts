export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Severity = "critical" | "warning" | "info";
export type DocStatus = "queued" | "processing" | "done" | "failed";

export interface DocSummary {
  id: string; role: "tender" | "bid"; filename: string; status: DocStatus; error: string | null;
  source: string | null; model: string | null; latency_ms: number | null; issue_count: number; supplier: string | null;
}
export interface Tender { id: string; name: string; is_demo: number; created_at: string; documents: DocSummary[] }
export interface TenderListItem { id: string; name: string; is_demo: number; created_at: string; document_count: number }

export interface Evidence { page: number | null; excerpt: string | null; citation: string; match_score: number | null }
export interface Field {
  name: string; label: string; raw_value: string | null; value: unknown; status: string; evidence: Evidence;
  flags: string[]; note: string | null; reviewer_value: unknown; corrected: boolean; approved: boolean;
  reviewed_by: string | null; reviewed_at: string | null; effective: unknown;
}
export interface Issue { code: string; severity: Severity; message: string; field: string | null; page: number | null }
export interface Amount { declared: string | null; calculated: string | null; reviewer_corrected: string | null; effective: string | null }
export interface Extraction {
  document: string; page_count: number; source: string; model: string | null; prompt_version: string;
  latency_ms: number | null; fields: Record<string, Field>; amounts: Record<string, Amount>; issues: Issue[];
}
export interface DocDetail extends DocSummary { tender_id: string; extraction: Extraction | null }

export interface Cell {
  document_id: string; field: string; value: string | null; raw_value?: string | null; status: string;
  citation?: string; page?: number | null; excerpt?: string | null; flags?: string[]; corrected?: boolean;
  approved?: boolean; issue_codes?: string[]; declared?: string | null; reviewer_corrected?: string | null; mismatch?: boolean;
}
export interface Row { group: string; field: string; label: string; cells: Cell[]; derived?: boolean }
export interface Column {
  document_id: string; filename: string; source: string; model: string | null; supplier: string;
  assessment: { status: string; label: string; scope_gaps: string[]; price_questions: string[]; other_questions: string[]; has_embedded_instructions: boolean };
  effective_total: string | null; calculated_total: string | null; open_issues: number;
}
export interface Matrix {
  requirements: { bus_count: number; emergency_response_hours: number; min_workmanship_warranty_months: number; vat_rate_percent: string; source: string };
  columns: Column[]; rows: Row[]; lowest_same_scope_document_id: string | null;
}
export interface QueueItem {
  document_id: string; supplier: string; code: string; severity: Severity; message: string;
  field: string | null; page: number | null; resolved: boolean;
}
export interface AuditEntry {
  id: number; document_id: string | null; filename: string | null; field: string | null; action: string;
  old_value: string | null; new_value: string | null; reason: string | null; reviewer: string; at: string;
}
export interface Clarification { document_id: string; supplier: string; body: string }
export interface Brief {
  tender_id: string; summary_md: string; clarifications: Clarification[]; source: string;
  generated_at: string; updated_at: string; unsupported_numbers?: string[];
}
export interface Health { status: string; llm_provider: string; model: string; llm_available: boolean }
export interface AskAnswer {
  answer: string; citations: { document_id: string; filename: string; page: number; excerpt: string; verified: boolean }[];
  source: string; latency_ms: number;
}

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(0, `Cannot reach the API at ${API}. Is the backend running?`);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail);
    } catch { /* not json */ }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get("content-type") ?? "";
  return (ct.includes("json") ? res.json() : res.text()) as Promise<T>;
}

export const aed = (v: string | null | undefined) =>
  v == null ? "—" : Number(v).toLocaleString("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const MONEY_FIELDS = new Set(["base_price_aed", "vat_amount_aed", "total_price_aed", "calc_vat", "calc_total"]);

export function formatValue(field: string, v: string | null | undefined): string {
  if (v == null) return "—";
  if (MONEY_FIELDS.has(field)) return aed(v);
  if (field === "vat_rate_percent") return `${Number(v)}%`;
  return v;
}

export const SOURCE_LABEL: Record<string, string> = {
  llm: "Local model", precomputed: "Precomputed demo result", none: "Manual review (no extraction)",
  mock: "Mock", fallback_json: "Local model (JSON fallback)",
};

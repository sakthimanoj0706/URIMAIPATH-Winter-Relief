export interface HouseholdCreateInput {
  district: string;
  household_size: number;
  preferred_language: string;
  winter_support_needs: string;
  confirmed: boolean;
}

export interface HouseholdRecord {
  id: string;
  district: string;
  household_size: number;
  preferred_language: string;
  winter_support_needs: string;
  confirmed: boolean;
  created_at: string;
}

export interface HouseholdEnvelope {
  data: HouseholdRecord;
}

export type ExtractionField =
  | 'district'
  | 'household_size'
  | 'preferred_language'
  | 'winter_support_needs';

/**
 * Server-verified extraction draft. Every non-null value is backed by an exact
 * evidence excerpt from the original description; it is never saved until the
 * volunteer confirms and submits the household form.
 */
export interface ExtractionData {
  district: string | null;
  household_size: number | null;
  preferred_language: string | null;
  winter_support_needs: string | null;
  field_evidence: Partial<Record<ExtractionField, string>>;
  missing_fields: ExtractionField[];
  requires_confirmation: true;
}

export interface ExtractionEnvelope {
  data: ExtractionData;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
  type: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

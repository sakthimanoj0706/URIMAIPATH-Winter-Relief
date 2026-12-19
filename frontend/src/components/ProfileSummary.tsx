import { MetadataList, MetadataListItem, Text } from '@astryxdesign/core';
import type { HouseholdDraft } from '../lib/householdValidation';
import { EMPTY_VALUE, FIELD_LABELS } from '../lib/labels';

interface ProfileSummaryProps {
  draft: HouseholdDraft;
}

/**
 * Read-only presentation of the intake draft, shared by the Review and Save
 * screens so both show exactly the same derived values.
 */
export function ProfileSummary({ draft }: ProfileSummaryProps) {
  return (
    <MetadataList orientation="vertical" label={{ position: 'top' }}>
      <MetadataListItem label={FIELD_LABELS.district}>
        {draft.district.trim() || EMPTY_VALUE}
      </MetadataListItem>
      <MetadataListItem label={FIELD_LABELS.household_size}>
        {draft.household_size ?? EMPTY_VALUE}
      </MetadataListItem>
      <MetadataListItem label={FIELD_LABELS.preferred_language}>
        {draft.preferred_language.trim() || EMPTY_VALUE}
      </MetadataListItem>
      <MetadataListItem label={FIELD_LABELS.winter_support_needs}>
        <Text wordBreak="break-word">
          {draft.winter_support_needs.trim() || EMPTY_VALUE}
        </Text>
      </MetadataListItem>
    </MetadataList>
  );
}

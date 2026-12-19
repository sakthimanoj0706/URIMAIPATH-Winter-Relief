import type { RefObject } from 'react';
import {
  Banner,
  Card,
  CheckboxInput,
  FormLayout,
  Heading,
  Text,
  VStack,
} from '@astryxdesign/core';
import { ProfileSummary } from '../components/ProfileSummary';
import type { HouseholdDraft, IntakeField } from '../lib/householdValidation';
import { CONFIRMATION_LABEL, EMPTY_VALUE, FIELD_LABELS } from '../lib/labels';
import type { SaveFailure } from '../lib/saveFailure';

interface SaveStepProps {
  draft: HouseholdDraft;
  confirmed: boolean;
  onConfirmedChange: (checked: boolean) => void;
  confirmationError?: string;
  saveFailure: SaveFailure | null;
  isSaving: boolean;
  checkboxRef: RefObject<HTMLInputElement | null>;
}

export function SaveStep({
  draft,
  confirmed,
  onConfirmedChange,
  confirmationError,
  saveFailure,
  isSaving,
  checkboxRef,
}: SaveStepProps) {
  return (
    <VStack gap={5}>
      <VStack gap={1}>
        <Heading level={2}>விவரங்களை உறுதிப்படுத்திச் சேமிக்கவும்</Heading>
        <Text type="supporting" color="secondary">
          கீழே உள்ள விவரங்கள் சரியானவை என்பதை உறுதிப்படுத்தி, வீட்டுப் பதிவைச்
          சேமிக்கவும். உறுதிப்படுத்திய பிறகே பதிவு சேவையகத்தில் சேமிக்கப்படும்.
        </Text>
      </VStack>

      {saveFailure && (
        <Banner
          status="error"
          role="alert"
          title="பதிவைச் சேமிக்க முடியவில்லை"
          description={saveFailure.message}
          collapsible={false}
        >
          {saveFailure.details.length > 0 && (
            <VStack gap={1}>
              {saveFailure.details.map((detail, index) => (
                <Text key={`${detail.field}-${index}`} type="supporting">
                  {FIELD_LABELS[detail.field as IntakeField] ?? detail.field}:{' '}
                  {detail.message || EMPTY_VALUE}
                </Text>
              ))}
            </VStack>
          )}
        </Banner>
      )}

      <Card variant="muted">
        <ProfileSummary draft={draft} />
      </Card>

      <FormLayout defaultOptionality="required">
        <CheckboxInput
          ref={checkboxRef}
          label={CONFIRMATION_LABEL}
          isRequired
          value={confirmed}
          onChange={onConfirmedChange}
          isDisabled={isSaving}
          description="இந்தப் பதிவு உங்கள் உறுதிப்படுத்தலுக்குப் பிறகே சேவையகத்தில் சேமிக்கப்படும்."
          status={
            confirmationError
              ? { type: 'error', message: confirmationError }
              : undefined
          }
        />
      </FormLayout>
    </VStack>
  );
}

import type { RefObject } from 'react';
import {
  Banner,
  Button,
  Card,
  Collapsible,
  FormLayout,
  Heading,
  MetadataList,
  MetadataListItem,
  NumberInput,
  Text,
  TextArea,
  TextInput,
  VStack,
} from '@astryxdesign/core';
import type { ExtractionData, ExtractionField } from '../types/household';
import type { FieldErrors, HouseholdDraft, IntakeField } from '../lib/householdValidation';
import { FIELD_LABELS, EXTRACTION_COPY } from '../lib/labels';
import { HOUSEHOLD_LIMITS } from '../lib/householdValidation';

export interface IntakeFieldRefs {
  district: RefObject<HTMLInputElement | null>;
  household_size: RefObject<HTMLInputElement | null>;
  preferred_language: RefObject<HTMLInputElement | null>;
  winter_support_needs: RefObject<HTMLTextAreaElement | null>;
}

interface IntakeStepProps {
  draft: HouseholdDraft;
  errors: FieldErrors;
  fieldRefs: IntakeFieldRefs;
  onFieldChange: <K extends IntakeField>(field: K, value: HouseholdDraft[K]) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  onExtract: () => void;
  isExtracting: boolean;
  extraction: ExtractionData | null;
  extractionError: string | null;
  missingFields: ExtractionField[];
  evidence: Array<{ field: ExtractionField; evidence: string }>;
}

export function IntakeStep({
  draft,
  errors,
  fieldRefs,
  onFieldChange,
  description,
  onDescriptionChange,
  onExtract,
  isExtracting,
  extraction,
  extractionError,
  missingFields,
  evidence,
}: IntakeStepProps) {
  const sizeLimits = HOUSEHOLD_LIMITS.household_size;
  const hasMissingFields = missingFields.length > 0;
  const missingLabels = missingFields.map((field) => FIELD_LABELS[field]).join(', ');

  function fieldDescription(field: IntakeField, base: string): string {
    if (!missingFields.includes(field)) return base;
    return `${base} ${EXTRACTION_COPY.missingFieldNote}`;
  }

  return (
    <VStack gap={5}>
      <VStack gap={1}>
        <Heading level={2}>வீட்டு விவரங்களைப் பதிவு செய்யவும்</Heading>
        <Text type="supporting" color="secondary">
          உதவி பெற வேண்டிய குடும்பத்தின் அடிப்படை விவரங்களை உள்ளிடவும். அனைத்துப் புலங்களும்
          கட்டாயமானவை.
        </Text>
      </VStack>

      <Card variant="muted">
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={3}>{EXTRACTION_COPY.sectionHeading}</Heading>
            <Text type="supporting" color="secondary">
              {EXTRACTION_COPY.descriptionHelp}
            </Text>
          </VStack>

          <TextArea
            label={EXTRACTION_COPY.descriptionLabel}
            value={description}
            onChange={onDescriptionChange}
            rows={5}
            maxLength={EXTRACTION_COPY.descriptionMaxLength}
            placeholder={EXTRACTION_COPY.descriptionPlaceholder}
            description={
              description.trim().length === 0
                ? EXTRACTION_COPY.descriptionEmptyHint
                : undefined
            }
            isDisabled={isExtracting}
          />

          <Button
            label={
              isExtracting ? EXTRACTION_COPY.extractingLabel : EXTRACTION_COPY.extractButton
            }
            variant="secondary"
            isLoading={isExtracting}
            isDisabled={isExtracting || description.trim().length === 0}
            onClick={onExtract}
          />

          {extractionError && (
            <Banner
              status="error"
              role="alert"
              title={EXTRACTION_COPY.errorTitle}
              description={`${extractionError} ${EXTRACTION_COPY.errorManualHint}`}
              collapsible={false}
            />
          )}

          {extraction && (
            <Banner
              status="success"
              role="status"
              title={EXTRACTION_COPY.successTitle}
              description={EXTRACTION_COPY.successDescription}
              collapsible={false}
            />
          )}

          {extraction && hasMissingFields && (
            <Banner
              status="warning"
              role="status"
              title={EXTRACTION_COPY.missingTitle}
              description={`${EXTRACTION_COPY.missingDescriptionPrefix}${missingLabels}`}
              collapsible={false}
            />
          )}

          {extraction && evidence.length > 0 && (
            <Collapsible
              defaultIsOpen={false}
              trigger={
                <Text type="body" weight="semibold">
                  {EXTRACTION_COPY.evidenceTrigger}
                </Text>
              }
            >
              <VStack gap={2}>
                <Text type="supporting" color="secondary">
                  {EXTRACTION_COPY.evidenceHelp}
                </Text>
                <MetadataList orientation="vertical" label={{ position: 'top' }}>
                  {evidence.map(({ field, evidence: excerpt }) => (
                    <MetadataListItem key={field} label={FIELD_LABELS[field]}>
                      <Text type="code" wordBreak="break-word">
                        {excerpt}
                      </Text>
                    </MetadataListItem>
                  ))}
                </MetadataList>
              </VStack>
            </Collapsible>
          )}
        </VStack>
      </Card>

      <FormLayout defaultOptionality="required">
        <TextInput
          label={FIELD_LABELS.district}
          ref={fieldRefs.district}
          isRequired
          value={draft.district}
          onChange={(value) => onFieldChange('district', value)}
          placeholder="உதாரணம்: மதுரை"
          description={fieldDescription(
            'district',
            'மாவட்டம் அல்லது இருப்பிடம் (100 எழுத்துகளுக்குள்)',
          )}
          autoComplete="address-level1"
          status={
            errors.district ? { type: 'error', message: errors.district } : undefined
          }
        />

        <NumberInput
          label={FIELD_LABELS.household_size}
          ref={fieldRefs.household_size}
          isRequired
          value={draft.household_size}
          onChange={(value) => onFieldChange('household_size', value)}
          isIntegerOnly
          hasNumberSteppers
          placeholder="உதாரணம்: 4"
          description={fieldDescription(
            'household_size',
            `${sizeLimits.min} முதல் ${sizeLimits.max} வரையிலான முழு எண்`,
          )}
          status={
            errors.household_size
              ? { type: 'error', message: errors.household_size }
              : undefined
          }
        />

        <TextInput
          label={FIELD_LABELS.preferred_language}
          ref={fieldRefs.preferred_language}
          isRequired
          value={draft.preferred_language}
          onChange={(value) => onFieldChange('preferred_language', value)}
          placeholder="உதாரணம்: தமிழ்"
          description={fieldDescription(
            'preferred_language',
            'தொடர்புக்கு விரும்பும் மொழி (50 எழுத்துகளுக்குள்)',
          )}
          autoComplete="language"
          status={
            errors.preferred_language
              ? { type: 'error', message: errors.preferred_language }
              : undefined
          }
        />

        <TextArea
          label={FIELD_LABELS.winter_support_needs}
          ref={fieldRefs.winter_support_needs}
          isRequired
          value={draft.winter_support_needs}
          onChange={(value) => onFieldChange('winter_support_needs', value)}
          rows={5}
          maxLength={HOUSEHOLD_LIMITS.winter_support_needs.maxLength}
          placeholder="உதாரணம்: கம்பளிகள், சூடான ஆடைகள், உணவுப் பொருட்கள்"
          description={fieldDescription(
            'winter_support_needs',
            'குடும்பத்திற்குத் தேவையான குளிர்கால உதவிகளை விரிவாக எழுதவும் (1000 எழுத்துகளுக்குள்)',
          )}
          status={
            errors.winter_support_needs
              ? { type: 'error', message: errors.winter_support_needs }
              : undefined
          }
        />
      </FormLayout>
    </VStack>
  );
}

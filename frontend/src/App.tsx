import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppShell,
  Button,
  HStack,
  Heading,
  Layout,
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
  Step,
  Stepper,
  Text,
  VStack,
} from '@astryxdesign/core';
import { ApiError, householdApi } from './api/households';
import { applyExtractionToDraft, missingFieldsForDraft, evidenceEntries } from './lib/extraction';
import {
  EMPTY_DRAFT,
  INTAKE_FIELD_ORDER,
  VALIDATION_MESSAGES,
  buildCreateInput,
  hasFieldErrors,
  validateIntake,
  type FieldErrors,
  type HouseholdDraft,
  type IntakeField,
} from './lib/householdValidation';
import { EXTRACTION_COPY, STEP_LABELS } from './lib/labels';
import { toSaveFailure, type SaveFailure } from './lib/saveFailure';
import { IntakeStep, type IntakeFieldRefs } from './screens/IntakeStep';
import { RecordStep } from './screens/RecordStep';
import { ReviewStep } from './screens/ReviewStep';
import { SaveStep } from './screens/SaveStep';
import type { ExtractionData } from './types/household';

const STEP_INTAKE = 0;
const STEP_REVIEW = 1;
const STEP_SAVE = 2;
const STEP_RECORD = 3;

type StepIndex = typeof STEP_INTAKE | typeof STEP_REVIEW | typeof STEP_SAVE | typeof STEP_RECORD;

export function App() {
  const [step, setStep] = useState<StepIndex>(STEP_INTAKE);
  const [draft, setDraft] = useState<HouseholdDraft>(EMPTY_DRAFT);
  const [attemptedIntake, setAttemptedIntake] = useState(false);
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({});

  const [confirmed, setConfirmed] = useState(false);
  const [attemptedConfirm, setAttemptedConfirm] = useState(false);
  const [serverConfirmError, setServerConfirmError] = useState<string | undefined>();

  const [isSaving, setIsSaving] = useState(false);
  const [saveFailure, setSaveFailure] = useState<SaveFailure | null>(null);
  const [savedHouseholdId, setSavedHouseholdId] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [extraction, setExtraction] = useState<ExtractionData | null>(null);
  const [extractionError, setExtractionError] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const extractInFlightRef = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const districtRef = useRef<HTMLInputElement>(null);
  const householdSizeRef = useRef<HTMLInputElement>(null);
  const preferredLanguageRef = useRef<HTMLInputElement>(null);
  const winterNeedsRef = useRef<HTMLTextAreaElement>(null);
  const checkboxRef = useRef<HTMLInputElement>(null);

  const fieldRefs: IntakeFieldRefs = {
    district: districtRef,
    household_size: householdSizeRef,
    preferred_language: preferredLanguageRef,
    winter_support_needs: winterNeedsRef,
  };

  const clientErrors = useMemo(() => validateIntake(draft), [draft]);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [step]);

  const missingFields = useMemo(
    () => missingFieldsForDraft(extraction, draft),
    [extraction, draft],
  );

  const evidence = useMemo(() => evidenceEntries(extraction), [extraction]);

  const visibleErrors = useMemo<FieldErrors>(() => {
    const errors: FieldErrors = {};
    for (const field of INTAKE_FIELD_ORDER) {
      const message =
        serverFieldErrors[field] ?? (attemptedIntake ? clientErrors[field] : undefined);
      if (message) errors[field] = message;
    }
    return errors;
  }, [attemptedIntake, clientErrors, serverFieldErrors]);

  const confirmationError =
    serverConfirmError ??
    (attemptedConfirm && !confirmed ? VALIDATION_MESSAGES.confirmationRequired : undefined);

  function focusFirstInvalid(errors: FieldErrors) {
    for (const field of INTAKE_FIELD_ORDER) {
      if (errors[field]) {
        fieldRefs[field].current?.focus();
        return;
      }
    }
  }

  function handleFieldChange<K extends IntakeField>(field: K, value: HouseholdDraft[K]) {
    setDraft((previous) => ({ ...previous, [field]: value }));

    setServerFieldErrors((previous) => {
      if (previous[field] === undefined) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });

    if (saveFailure) setSaveFailure(null);
  }

  function handleIntakeContinue() {
    setAttemptedIntake(true);

    const blockingErrors: FieldErrors = { ...serverFieldErrors, ...clientErrors };
    if (hasFieldErrors(blockingErrors)) {
      focusFirstInvalid(blockingErrors);
      return;
    }

    setStep(STEP_REVIEW);
  }

  function handleDescriptionChange(value: string) {
    setDescription(value);
    if (extractionError) setExtractionError(null);
  }

  async function handleExtract() {
    if (extractInFlightRef.current) return;
    const trimmed = description.trim();
    if (!trimmed) return;

    extractInFlightRef.current = true;
    setIsExtracting(true);
    setExtractionError(null);

    try {
      const result = await householdApi.extractHousehold(trimmed);
      setExtraction(result);
      setDraft((previous) => applyExtractionToDraft(previous, result));
      setServerFieldErrors((previous) => {
        const next = { ...previous };
        for (const field of INTAKE_FIELD_ORDER) {
          if (result[field] !== null) delete next[field];
        }
        return next;
      });
      if (saveFailure) setSaveFailure(null);
    } catch (error) {
      setExtraction(null);
      setExtractionError(
        error instanceof ApiError
          ? error.message
          : EXTRACTION_COPY.unexpectedErrorMessage,
      );
    } finally {
      extractInFlightRef.current = false;
      setIsExtracting(false);
    }
  }

  function handleGoToSave() {
    setStep(STEP_SAVE);
  }

  function handleBackToReview() {
    if (isSaving) return;
    setStep(STEP_REVIEW);
  }

  function handleStepClick(index: number) {
    if (step === STEP_RECORD || isSaving) return;
    if (index >= step) return;
    if (index !== STEP_INTAKE && index !== STEP_REVIEW) return;
    setStep(index);
  }

  function handleConfirmedChange(checked: boolean) {
    setConfirmed(checked);
    setServerConfirmError(undefined);
    if (saveFailure) setSaveFailure(null);
  }

  async function handleSave() {
    // Ref guard blocks duplicate submissions even before React re-renders.
    if (inFlightRef.current) return;

    setAttemptedConfirm(true);

    const blockingErrors = validateIntake(draft);
    if (hasFieldErrors(blockingErrors)) {
      setAttemptedIntake(true);
      setStep(STEP_INTAKE);
      focusFirstInvalid(blockingErrors);
      return;
    }

    if (!confirmed) {
      checkboxRef.current?.focus();
      return;
    }

    inFlightRef.current = true;
    setIsSaving(true);
    setSaveFailure(null);
    setServerFieldErrors({});
    setServerConfirmError(undefined);

    try {
      const record = await householdApi.createHousehold(buildCreateInput(draft, confirmed));
      setSavedHouseholdId(record.id);
      setStep(STEP_RECORD);
    } catch (error) {
      const failure = toSaveFailure(error);
      setSaveFailure(failure);
      setServerFieldErrors(failure.fieldErrors);
      setServerConfirmError(failure.confirmedError);
      if (failure.confirmedError) {
        checkboxRef.current?.focus();
      }
    } finally {
      inFlightRef.current = false;
      setIsSaving(false);
    }
  }

  function handleStartNew() {
    setDraft(EMPTY_DRAFT);
    setStep(STEP_INTAKE);
    setAttemptedIntake(false);
    setServerFieldErrors({});
    setConfirmed(false);
    setAttemptedConfirm(false);
    setServerConfirmError(undefined);
    setSaveFailure(null);
    setSavedHouseholdId(null);
    setIsSaving(false);
    inFlightRef.current = false;
    setDescription('');
    setIsExtracting(false);
    setExtraction(null);
    setExtractionError(null);
    extractInFlightRef.current = false;
  }

  function renderFooter() {
    switch (step) {
      case STEP_INTAKE:
        return (
          <HStack gap={3} wrap="wrap" hAlign="end" width="100%">
            <Button
              label="சரிபார்த்து தொடரவும்"
              variant="primary"
              onClick={handleIntakeContinue}
            />
          </HStack>
        );

      case STEP_REVIEW:
        return (
          <HStack gap={3} wrap="wrap" hAlign="end" width="100%">
            <Button
              label="விவரங்களைத் திருத்து"
              variant="secondary"
              onClick={() => setStep(STEP_INTAKE)}
            />
            <Button
              label="உறுதிப்படுத்தச் செல்லவும்"
              variant="primary"
              onClick={handleGoToSave}
            />
          </HStack>
        );

      case STEP_SAVE:
        return (
          <HStack gap={3} wrap="wrap" hAlign="end" width="100%">
            <Button
              label="பின்செல்"
              variant="secondary"
              isDisabled={isSaving}
              onClick={handleBackToReview}
            />
            <Button
              label="வீட்டுப் பதிவைச் சேமி"
              variant="primary"
              isLoading={isSaving}
              onClick={handleSave}
            />
          </HStack>
        );

      case STEP_RECORD:
        return (
          <HStack gap={3} wrap="wrap" hAlign="end" width="100%">
            <Button
              label="புதிய பதிவைத் தொடங்கு"
              variant="secondary"
              onClick={handleStartNew}
            />
          </HStack>
        );
    }
  }

  return (
    <AppShell height="fill" contentPadding={0}>
      <Layout
        height="fill"
        contentWidth={720}
        padding={5}
        defaultHasDividers
        header={
          <LayoutHeader hasDivider={false}>
            <VStack gap={4}>
              <VStack gap={1}>
                <Text type="label" color="accent">
                  URIMAIPATH · Winter Relief
                </Text>
                <Heading level={1}>குளிர்கால வீட்டு உதவி பதிவு</Heading>
                <Text type="supporting">
                  வீட்டுத் தகவல்களைப் பதிவு செய்து, சரிபார்த்து, பாதுகாப்பாகச் சேமிக்கவும்.
                </Text>
              </VStack>

              <Stepper
                activeStep={step}
                orientation="horizontal"
                onStepClick={handleStepClick}
                label="பதிவு செய்யும் படிகள்"
                density="balanced"
                indicatorPosition="on-track"
              >
                {STEP_LABELS.map((label, index) => (
                  <Step
                    key={label}
                    step={index}
                    label={label}
                    isDisabled={
                      isSaving ||
                      index > step ||
                      (step === STEP_RECORD && index !== STEP_RECORD)
                    }
                  />
                ))}
              </Stepper>
            </VStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent ref={contentRef} tabIndex={0}>
            {step === STEP_INTAKE && (
              <IntakeStep
                draft={draft}
                errors={visibleErrors}
                fieldRefs={fieldRefs}
                onFieldChange={handleFieldChange}
                description={description}
                onDescriptionChange={handleDescriptionChange}
                onExtract={handleExtract}
                isExtracting={isExtracting}
                extraction={extraction}
                extractionError={extractionError}
                missingFields={missingFields}
                evidence={evidence}
              />
            )}

            {step === STEP_REVIEW && <ReviewStep draft={draft} />}

            {step === STEP_SAVE && (
              <SaveStep
                draft={draft}
                confirmed={confirmed}
                onConfirmedChange={handleConfirmedChange}
                confirmationError={confirmationError}
                saveFailure={saveFailure}
                isSaving={isSaving}
                checkboxRef={checkboxRef}
              />
            )}

            {step === STEP_RECORD && savedHouseholdId !== null && (
              <RecordStep householdId={savedHouseholdId} />
            )}
          </LayoutContent>
        }
        footer={<LayoutFooter>{renderFooter()}</LayoutFooter>}
      />
    </AppShell>
  );
}

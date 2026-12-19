import { Card, Heading, Text, VStack } from '@astryxdesign/core';
import { ProfileSummary } from '../components/ProfileSummary';
import type { HouseholdDraft } from '../lib/householdValidation';

interface ReviewStepProps {
  draft: HouseholdDraft;
}

export function ReviewStep({ draft }: ReviewStepProps) {
  return (
    <VStack gap={5}>
      <VStack gap={1}>
        <Heading level={2}>விவரங்களைச் சரிபார்க்கவும்</Heading>
        <Text type="supporting" color="secondary">
          சேமிப்பதற்கு முன் உள்ளிட்ட விவரங்களைச் சரிபார்க்கவும். ஏதேனும் தவறு இருந்தால்
          “விவரங்களைத் திருத்து” என்பதைத் தேர்ந்தெடுத்து மாற்றலாம்.
        </Text>
      </VStack>

      <Card variant="muted">
        <ProfileSummary draft={draft} />
      </Card>

      <Text type="supporting" color="secondary">
        இன்னும் எதுவும் சேமிக்கப்படவில்லை. அடுத்த படியில் விவரங்களை உறுதிப்படுத்தி
        சேமிக்கலாம்.
      </Text>
    </VStack>
  );
}

import { useEffect, useState } from 'react';
import {
  Banner,
  Button,
  Card,
  Heading,
  MetadataList,
  MetadataListItem,
  Spinner,
  Text,
  VStack,
} from '@astryxdesign/core';
import { ApiError, householdApi } from '../api/households';
import { formatDateTime } from '../lib/format';
import { EMPTY_VALUE } from '../lib/labels';
import type { HouseholdRecord } from '../types/household';

interface RecordStepProps {
  householdId: string;
}

type RecordState =
  | { status: 'loading' }
  | { status: 'success'; record: HouseholdRecord }
  | { status: 'error'; message: string };

const RECORD_LOAD_ERROR_MESSAGE =
  'பதிவைச் சேவையகத்திலிருந்து ஏற்ற முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.';

function describeLoadError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return RECORD_LOAD_ERROR_MESSAGE;
}

/**
 * Saved Household Record screen. Fetches the record from GET
 * /api/v1/households/{id} so the displayed data is what the service stored,
 * not just the local draft.
 */
export function RecordStep({ householdId }: RecordStepProps) {
  const [state, setState] = useState<RecordState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    householdApi
      .getHousehold(householdId)
      .then((record) => {
        if (!cancelled) setState({ status: 'success', record });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: describeLoadError(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [householdId, reloadToken]);

  return (
    <VStack gap={5}>
      <VStack gap={1}>
        <Heading level={2}>சேமிக்கப்பட்ட வீட்டுப் பதிவு</Heading>
        <Text type="supporting" color="secondary">
          சேவையகத்தில் சேமிக்கப்பட்ட பதிவு கீழே காட்டப்படுகிறது.
        </Text>
      </VStack>

      {state.status === 'loading' && (
        <VStack gap={3} hAlign="center" padding={6}>
          <Spinner size="lg" label="பதிவு ஏற்றப்படுகிறது…" />
        </VStack>
      )}

      {state.status === 'error' && (
        <Banner
          status="error"
          role="alert"
          title="பதிவைப் பார்க்க முடியவில்லை"
          description={state.message}
          collapsible={false}
          endContent={
            <Button
              label="மீண்டும் முயற்சி"
              variant="secondary"
              size="sm"
              onClick={() => setReloadToken((token) => token + 1)}
            />
          }
        />
      )}

      {state.status === 'success' && (
        <>
          <Banner
            status="success"
            role="status"
            title="வீட்டுப் பதிவு வெற்றிகரமாகச் சேமிக்கப்பட்டது"
            description={`பதிவு அடையாள எண் (ID): ${state.record.id}`}
            collapsible={false}
          />

          <Card>
            <MetadataList orientation="vertical" label={{ position: 'top' }}>
              <MetadataListItem label="பதிவு அடையாள எண்">
                <Text type="code" wordBreak="break-word">
                  {state.record.id}
                </Text>
              </MetadataListItem>
              <MetadataListItem label="மாவட்டம்">
                {state.record.district || EMPTY_VALUE}
              </MetadataListItem>
              <MetadataListItem label="குடும்ப உறுப்பினர்கள் எண்ணிக்கை">
                {state.record.household_size}
              </MetadataListItem>
              <MetadataListItem label="விருப்பமான மொழி">
                {state.record.preferred_language || EMPTY_VALUE}
              </MetadataListItem>
              <MetadataListItem label="குளிர்கால உதவி தேவைகள்">
                <Text wordBreak="break-word">
                  {state.record.winter_support_needs || EMPTY_VALUE}
                </Text>
              </MetadataListItem>
              <MetadataListItem label="உறுதிப்படுத்தப்பட்டது">
                {state.record.confirmed ? 'ஆம்' : 'இல்லை'}
              </MetadataListItem>
              <MetadataListItem label="சேமிக்கப்பட்ட நேரம்">
                <time dateTime={state.record.created_at}>
                  {formatDateTime(state.record.created_at)}
                </time>
              </MetadataListItem>
            </MetadataList>
          </Card>
        </>
      )}
    </VStack>
  );
}

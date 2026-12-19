import type { IntakeField } from './householdValidation';

export const FIELD_LABELS: Record<IntakeField, string> = {
  district: 'மாவட்டம்',
  household_size: 'குடும்ப உறுப்பினர்கள் எண்ணிக்கை',
  preferred_language: 'விருப்பமான மொழி',
  winter_support_needs: 'குளிர்கால உதவி தேவைகள்',
};

export const CONFIRMATION_LABEL =
  'மேலே உள்ள விவரங்கள் சரியானவை என்பதை உறுதிப்படுத்துகிறேன்';

export const STEP_LABELS = [
  'வீட்டு விவரங்கள்',
  'சரிபார்ப்பு',
  'உறுதிப்படுத்திச் சேமி',
  'சேமிக்கப்பட்ட பதிவு',
] as const;

export const EMPTY_VALUE = '—';

export const EXTRACTION_COPY = {
  sectionHeading: 'விவரத்திலிருந்து புலங்களை நிரப்பவும்',
  descriptionLabel: 'வீட்டு விவரத்தை எழுதவும் (தமிழ் / தமிழிஷ் / English)',
  descriptionHelp:
    'உங்கள் கதையை இயல்பாக எழுதவும். AI உதவியாளர் வரைவை மட்டுமே உருவாக்கும்; நீங்கள் புலங்களைச் சரிபார்த்து உறுதிப்படுத்திய பிறகே சேமிக்கப்படும்.',
  descriptionPlaceholder:
    'உதாரணம்: மதுரையில் வசிக்கும் 4 பேர் கொண்ட குடும்பத்திற்கு கம்பளிகள் தேவை. தமிழ் மொழியில் தொடர்பு கொள்ளவும்.',
  descriptionEmptyHint:
    'விவரத்தை எழுதிய பிறகு “விவரங்களைப் பிரிக்கவும்” என்பதைத் தேர்ந்தெடுக்கவும். இது தானாகச் சேமிக்காது.',
  extractButton: 'விவரங்களைப் பிரிக்கவும்',
  extractingLabel: 'விவரங்கள் பிரிக்கப்படுகின்றன…',
  successTitle: 'வரைவு புலங்கள் தயார்',
  successDescription:
    'AI உதவியுடன் பிரித்தெடுக்கப்பட்ட வரைவு இது. ஒவ்வொரு புலத்தையும் சரிபார்த்து, தேவையெனில் திருத்தி, பின் தனியாக உறுதிப்படுத்திச் சேமிக்கவும்.',
  missingTitle: 'விடுபட்ட தகவல்கள்',
  missingDescriptionPrefix:
    'AI இவற்றைப் பிரித்தெடுக்கவில்லை; கைமுறையாக நிரப்பவும்: ',
  missingFieldNote: 'AI பிரித்தெடுக்கவில்லை — கைமுறையாக உள்ளிடவும்.',
  evidenceTrigger: 'AI ஆதாரச் சான்றுகளைக் காட்டு',
  evidenceHeading: 'ஆதாரச் சான்றுகள்',
  evidenceHelp:
    'ஒவ்வொரு மதிப்பும் அசல் விவரத்திலிருந்து எடுக்கப்பட்ட சரியான பகுதியாகச் சரிபார்க்கப்பட்டது.',
  errorTitle: 'விவரங்களைப் பிரிக்க முடியவில்லை',
  errorManualHint:
    'கீழே உள்ள புலங்களில் விவரங்களைக் கைமுறையாக உள்ளிட்டுத் தொடரலாம்.',
  unexpectedErrorMessage:
    'விவரங்களைப் பிரிக்க முடியவில்லை. கைமுறையாக விவரங்களை உள்ளிடவும்.',
  descriptionMaxLength: 2000,
} as const;

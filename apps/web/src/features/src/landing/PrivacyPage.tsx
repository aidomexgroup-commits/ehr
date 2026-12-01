import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function PrivacyPage() {
  return <LegalPageLayout document={getLegalDocument('privacy')} />;
}

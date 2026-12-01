import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function AdvertiserPolicyPage() {
  return <LegalPageLayout document={getLegalDocument('advertiser')} />;
}

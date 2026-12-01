import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function CookiePolicyPage() {
  return <LegalPageLayout document={getLegalDocument('cookies')} />;
}

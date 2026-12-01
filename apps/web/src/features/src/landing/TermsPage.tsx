import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function TermsPage() {
  return <LegalPageLayout document={getLegalDocument('terms')} />;
}

import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function AcceptableUsePage() {
  return <LegalPageLayout document={getLegalDocument('acceptable-use')} />;
}

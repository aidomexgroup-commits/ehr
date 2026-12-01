import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function ComplaintsPage() {
  return <LegalPageLayout document={getLegalDocument('complaints')} />;
}

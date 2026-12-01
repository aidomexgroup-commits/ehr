import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function LegalNoticesPage() {
  return <LegalPageLayout document={getLegalDocument('notices')} />;
}

import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

export function SeekerGuidelinesPage() {
  return <LegalPageLayout document={getLegalDocument('seeker')} />;
}

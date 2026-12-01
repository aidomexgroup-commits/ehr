import { LegalPageLayout } from '@/components/LegalPageLayout';
import { getLegalDocument } from '@/lib/legal';

/**
 * The Safety page keeps its existing public route and now serves the approved
 * Housing Seeker Guidelines content, so links in the footer and listing pages
 * continue to work.
 */
export function SafetyPage() {
  return <LegalPageLayout document={getLegalDocument('seeker')} />;
}

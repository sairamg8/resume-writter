import { ATS_PROFESSIONAL, applicationSection } from '@/constants/atsProfessional';
import { defaultSettings } from '@/utils/defaultData';
import { standardizeSectionsForAts } from '@/utils/atsChecker';

/** A temporary download from any design. Keep the original photo, paper, content and preferences in the editor. */
export function applicationCopy(r) {
  const preset = { templatePreset: ATS_PROFESSIONAL };
  const settings = { ...defaultSettings('classic', preset), ...preset, keepJobTogether: true };
  if (r.settings?.pageSize) settings.pageSize = r.settings.pageSize;
  return {
    ...r, template: 'classic', settings,
    personal: { ...r.personal, photo: null },
    sections: standardizeSectionsForAts((r.sections || []).map(applicationSection)),
  };
}

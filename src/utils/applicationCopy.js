import { ATS_PROFESSIONAL } from '@/constants/templatePresets';
import { defaultSettings } from '@/utils/defaultData';
import { applicationSections } from '@/utils/templateSwitch';
import { standardizeSectionsForAts } from '@/utils/atsChecker';

/** A temporary download from any design. Keep the original photo, paper, content and preferences in the editor. */
export function applicationCopy(r) {
  const preset = { templatePreset: ATS_PROFESSIONAL };
  const settings = { ...defaultSettings('classic', preset), ...preset };
  if (r.settings?.pageSize) settings.pageSize = r.settings.pageSize;
  return {
    ...r, template: 'classic', settings,
    personal: { ...r.personal, photo: null },
    sections: standardizeSectionsForAts(applicationSections(r.sections)),
  };
}

export const ATS_PROFESSIONAL = 'ats-professional';

// The same layout for a new section, a design switch, a reset and a temporary download.
// Keep Show dates, Show location, hidden fields and hidden entries intact.
export function applicationSection(section) {
  const settings = { ...section.settings, columns: 1 };
  if (['experience', 'education', 'volunteering', 'custom'].includes(section.type)) settings.titleStyle = 'stacked';
  if (section.type === 'experience') Object.assign(settings, { titleOrder: 'role', groupRoles: false });
  if (section.type === 'skills') Object.assign(settings, { skillsStyle: 'inline', separator: 'colon' });
  return { ...section, settings };
}

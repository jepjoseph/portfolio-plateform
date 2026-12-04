export function adaptPublicSnapshot(snapshot) {
  if (snapshot?.schemaVersion !== 1 || !Array.isArray(snapshot.sections)) return null;
  const keys = ["profile", "summary", "projects", "experience", "education", "skills", "certifications", "training", "resume"];
  const sectionVisibility = Object.fromEntries(keys.map(key => [key, (key !== "resume" || Array.isArray(snapshot.resumeRecords)) && snapshot.sections.some(s => s.sectionKey === key && s.isVisible === true)]));
  const list = (key, field) => sectionVisibility[key] && Array.isArray(snapshot[field]) ? snapshot[field] : [];
  const profile = sectionVisibility.profile ? snapshot.selectedProfile || {} : {};
  const text = value => typeof value === "string" ? value : "";

  const profileContacts = category =>
    Array.isArray(profile[category])
      ? profile[category].map(item => ({
          id: text(item.id),
          type: text(item.type),
          value: text(item.value),
        })).filter(item => item.value)
      : [];

  const profileTitles = Array.isArray(profile.professionalTitles)
    ? profile.professionalTitles.map(item => ({
        id: text(item.id),
        name: text(item.name),
      })).filter(item => item.name)
    : text(profile.professionalTitle)
      ? [{ name: profile.professionalTitle }]
      : [];
  return {
    portfolioName: text(snapshot.title),
    purpose: snapshot.purpose, professionalField: snapshot.professionalField, style: snapshot.style,
    sectionVisibility,
    previewResumeRecords: list("resume", "resumeRecords"),
    sectionOrder: [...new Set(snapshot.sections.filter(s => s.isVisible === true && keys.includes(s.sectionKey) && sectionVisibility[s.sectionKey]).sort((a,b) => a.sortOrder - b.sortOrder).map(s => s.sectionKey))],
    selectedProfile: {
      locations: Array.isArray(profile.locations)
        ? profile.locations.map(location => ({
            id: text(location.id),
            type: text(location.type),
            value: text(location.value),
          }))
        : [],
      selectedName: Object.hasOwn(profile, "selectedName")
        ? text(profile.selectedName)
        : text(profile.displayName) ||
          [text(profile.firstName), text(profile.lastName)]
            .filter(Boolean).join(" "),
      professionalTitles: profileTitles,
      emails: profileContacts("emails"),
      phones: profileContacts("phones"),
      websites: profileContacts("websites"),
      socialLinks: profileContacts("socialLinks") },
    heroSettings: sectionVisibility.profile ? {...snapshot.heroSettings, portfolioStyle: snapshot.style} : {},
    about: sectionVisibility.summary ? {text: text(snapshot.about?.text)} : {},
    projects: list("projects", "projects"), experiences: list("experience", "experiences"), education: list("education", "education"), skills: list("skills", "skills"), certifications: list("certifications", "certifications"), trainings: list("training", "trainings"),
  };
}

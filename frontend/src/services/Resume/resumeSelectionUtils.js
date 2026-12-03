import { getProfileSelectionOptions } from "../Portfolio/profileSelectionUtils";

export const EMPTY_SELECTED_RESUME_HEADER = {
  name: "",
  professionalTitle: "",
  email: "",
  phone: "",
  location: "",
  linkedin: "",
  website: "",
  picture: null,
};

function getSelectedOption(profile, category, optionId) {
  if (!profile || !optionId) {
    return null;
  }

  const options = getProfileSelectionOptions(profile, category);

  return options.find((option) => option.id === optionId) || null;
}

function getProfileItem(profile, category, itemId) {
  if (!profile || !itemId || !Array.isArray(profile[category])) {
    return null;
  }

  return profile[category].find((item) => item.id === itemId) || null;
}

function getPictureUrl(picture) {
  return picture?.imageUrl || picture?.fileUrl || picture?.url || "";
}

/*
 * =========================================
 * Build Selected Resume Header
 * =========================================
 *
 * The resume stores only selection IDs.
 * This function resolves those IDs against
 * the reusable profile whenever the resume
 * is previewed, exported, shared, or displayed.
 */

export function getResumeLocationSettings(profile, selections = {}) {
  const source = getProfileItem(profile, "locations", selections.locationId);
  if (!source) return { address: "", city: "", state: "", showAddress: false, showCity: false, showState: false };
  const saved = selections.locationVisibility;
  if (saved?.sourceItemId === selections.locationId) return saved;
  const parts = String(source.value || "").split(",").map(v => v.trim()).filter(Boolean);
  const structured = parts.length === 3;
  return { sourceItemId: selections.locationId, address: structured ? parts[0] : String(source.value || ""), city: structured ? parts[1] : "", state: structured ? parts[2] : "", showAddress: false, showCity: structured, showState: structured };
}

export function formatResumeLocation(settings) {
  return [["address", "showAddress"], ["city", "showCity"], ["state", "showState"]]
    .filter(([, flag]) => settings[flag] === true)
    .map(([field]) => typeof settings[field] === "string" ? settings[field].trim().slice(0, 200) : "")
    .filter(Boolean).join(", ");
}

export function buildSelectedResumeHeader(profile, headerSelections = {}) {
  const selectedHeader = {
    ...EMPTY_SELECTED_RESUME_HEADER,
  };

  if (!profile) {
    return selectedHeader;
  }

  /*
   * =========================================
   * Name Format
   * =========================================
   */

  const selectedName = getSelectedOption(
    profile,
    "name",
    headerSelections.nameOptionId,
  );

  selectedHeader.name = selectedName?.displayValue || "";

  /*
   * =========================================
   * Professional Title
   * =========================================
   */

  const selectedProfessionalTitle = getProfileItem(
    profile,
    "professionalTitles",
    headerSelections.professionalTitleId,
  );

  selectedHeader.professionalTitle =
    selectedProfessionalTitle?.name?.trim() || "";

  /*
   * =========================================
   * Contact Information
   * =========================================
   */

  const selectedEmail = getProfileItem(
    profile,
    "emails",
    headerSelections.emailId,
  );

  const selectedPhone = getProfileItem(
    profile,
    "phones",
    headerSelections.phoneId,
  );

  const selectedLinkedIn = getProfileItem(
    profile,
    "socialLinks",
    headerSelections.linkedinId,
  );

  const selectedWebsite = getProfileItem(
    profile,
    "websites",
    headerSelections.websiteId,
  );

  selectedHeader.email = selectedEmail?.value?.trim() || "";
  selectedHeader.phone = selectedPhone?.value?.trim() || "";
  selectedHeader.location = formatResumeLocation(getResumeLocationSettings(profile, headerSelections));

  selectedHeader.linkedin =
    selectedLinkedIn?.type === "linkedin"
      ? selectedLinkedIn.value?.trim() || ""
      : "";

  selectedHeader.website = selectedWebsite?.value?.trim() || "";

  /*
   * =========================================
   * Optional Picture
   * =========================================
   */

  const selectedPicture = getProfileItem(
    profile,
    "profilePictures",
    headerSelections.pictureId,
  );

  const pictureUrl = getPictureUrl(selectedPicture);

  if (selectedPicture && pictureUrl) {
    selectedHeader.picture = {
      id: selectedPicture.id,
      imageUrl: pictureUrl,
      fileName: selectedPicture.fileName || "",
      fileType: selectedPicture.fileType || "",
      fileSize: selectedPicture.fileSize || 0,
      description: selectedPicture.description?.trim() || "",
    };
  }

  return selectedHeader;
}

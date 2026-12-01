import { API_BASE_URL } from "../../../services/apiClient.js";
import { useOptionalProfileData } from "../../../context/ProfileDataContext.jsx";

import PortfolioView from "../PortfolioView/PortfolioView.jsx";
import { adaptPublicSnapshot } from "../../../services/Portfolio/portfolioSnapshotAdapter.js";
export default function PortfolioSnapshotPreview({ snapshot, routeKey = "", portfolioId, previewFingerprint }) {
  const portfolio = adaptPublicSnapshot(snapshot);
  const profile = useOptionalProfileData()?.profile;

  // stage17HydratePreviewPictures
  // Only authenticated Server Preview may use owner Profile data.
  // The server snapshot determines which pictures are authorized.
  if (portfolio && portfolioId && previewFingerprint && !routeKey) {
    const approvedPictures =
      snapshot?.selectedProfile?.profilePictures || [];

    const ownerPictures =
      profile?.profilePictures || [];

    const allowedUsages = new Set([
      "profile",
      "headshot",
      "avatar",
      "header-background",
      "portfolio-background",
      "logo",
      "icon",
    ]);

    const pictures = approvedPictures.flatMap(approved => {
      const usage = approved.pictureUsage || approved.type;

      if (!allowedUsages.has(usage)) return [];

      const picture = ownerPictures.find(item =>
        item.id === approved.id &&
        item.status === "active"
      );

      if (!picture) return [];

      const imageUrl =
        picture.imageUrl ||
        picture.fileUrl ||
        picture.url ||
        "";

      if (!imageUrl) return [];

      return [{
        id: approved.id,
        type: usage,
        pictureUsage: usage,
        imageUrl,
        description: picture.description || "",
        useDefaultAvatar: approved.useDefaultAvatar === true,
      }];
    });

    portfolio.selectedProfile = {
      ...portfolio.selectedProfile,
      profilePictures: pictures,
    };
  }
  if (portfolio && routeKey && !portfolioId) {
    const allowedUsages = new Set([
      "profile", "headshot", "avatar",
      "header-background", "portfolio-background",
      "logo", "icon",
    ]);

    const pictures = (
      snapshot?.selectedProfile?.profilePictures ?? []
    ).filter(picture =>
      picture.id &&
      allowedUsages.has(picture.pictureUsage)
    ).map(picture => ({
      ...picture,
      type: picture.pictureUsage,
      imageUrl:
        `${API_BASE_URL}/public/portfolio-assets/profile-picture/` +
        `${encodeURIComponent(picture.pictureUsage)}/` +
        `${encodeURIComponent(picture.id)}?` +
        new URLSearchParams({ routeKey }),
    }));

    portfolio.selectedProfile = {
      ...portfolio.selectedProfile,
      profilePictures: pictures,
    };
  }

  if (!portfolio) return <p role="alert">No supported Portfolio snapshot is available.</p>;
  return <PortfolioView portfolio={portfolio} snapshotMode projectRoute={routeKey} previewPortfolioId={portfolioId} previewFingerprint={previewFingerprint} />;
}

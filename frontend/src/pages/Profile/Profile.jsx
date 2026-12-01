import { useMemo, useRef, useState } from "react";

import ProfileDetails from "./components/ProfileDetails/ProfileDetails.jsx";
import ProfileForm from "./components/ProfileForm/ProfileForm.jsx";

import { useProfileData } from "../../context/ProfileDataContext.jsx";

import {
  getProfileDisplaySummary,
  getProfileStatistics,
} from "../../services/Profile/profileUtils.js";

import ProfileDashboard from "./components/ProfileDashboard/ProfileDashboard.jsx";
import ProfilePageHeader from "./components/ProfilePageHeader/ProfilePageHeader.jsx";

import "./Profile.css";

function Profile() {
  const {
    profile,

    isLoading,
    loadStatus,
    saveStatus,
    operation,
    error,

    refreshProfile,
    updateProfile,
    updateProfileVisibility,

    clearError,
    resetSaveStatus,
  } = useProfileData();

  const [isEditing, setIsEditing] = useState(false);
  const [pendingVisibility, setPendingVisibility] = useState(null);

  const profileFormRef = useRef(null);
  /*
   * =========================================
   * Derived Information
   * =========================================
   */

  const statistics = useMemo(() => getProfileStatistics(profile), [profile]);

  const profileSummary = useMemo(
    () => getProfileDisplaySummary(profile),
    [profile],
  );

  const isSaving = saveStatus === "saving";

  const isWorking = isLoading || isSaving;

  const hasSavedVisibility =
    typeof profile?.visibility?.isPublic === "boolean";

  const savedVisibility = profile?.visibility?.isPublic === true;

  const selectedVisibility =
    pendingVisibility ?? savedVisibility;

  const visibilityChanged =
    hasSavedVisibility &&
    selectedVisibility !== savedVisibility;

  const handleSaveVisibility = async () => {
    if (
      isWorking ||
      isEditing ||
      !visibilityChanged
    ) {
      return;
    }

    const confirmed = window.confirm(
      selectedVisibility
        ? "Make your Profile public? Selected information may become eligible for publication."
        : "Make your Profile private? Existing Profile-dependent publications may be affected."
    );

    if (!confirmed) {
      return;
    }

    try {
      await updateProfileVisibility({
        isPublic: selectedVisibility,
      });

      setPendingVisibility(null);
    } catch (visibilityError) {
      console.error(
        "Unable to update Profile visibility:",
        visibilityError
      );
    }
  };

  /*
   * =========================================
   * Editing
   * =========================================
   */

  const handleEdit = () => {
    setIsEditing(true);
    clearError();
    resetSaveStatus();
  };

  const handleCancel = async () => {
    await profileFormRef.current?.cleanupPendingProfilePictures();

    setIsEditing(false);
    clearError();
    resetSaveStatus();
  };

  /*
   * =========================================
   * Save
   * =========================================
   */

  const handleSave = async (updatedProfile) => {
    try {
      await updateProfile(updatedProfile);

      profileFormRef.current?.markPendingProfilePicturesCommitted();

      setIsEditing(false);
    } catch (saveError) {
      /*
       * ProfileDataContext already normalizes
       * and exposes this error.
       *
       * Keep the form open so the user does not
       * lose the submitted information.
       *
       * Rethrow so ProfileForm knows the save failed
       * and does not mark pending uploads as committed.
       */

      console.error("Unable to save Profile:", saveError);

      throw saveError;
    }
  };

  /*
   * =========================================
   * Refresh
   * =========================================
   */

  const handleRefresh = () => {
    refreshProfile({
      showLoading: true,
    }).catch(() => {
      /*
       * ProfileDataContext already stores the
       * normalized loading error.
       */
    });
  };

  return (
    <main className="profile-page">
      <ProfilePageHeader
        fullName={profileSummary.fullName}
        isEditing={isEditing}
        isLoading={isWorking}
        onEdit={handleEdit}
        onCancelEditing={handleCancel}
        onRefresh={handleRefresh}
      />

      <ProfileDashboard statistics={statistics} isLoading={isLoading} />

      {profile && hasSavedVisibility && loadStatus !== "error" && (
        <section
          className="profile-visibility-panel"
          aria-labelledby="profile-visibility-heading"
        >
          <header className="profile-visibility-header">
            <div>
              <h3 id="profile-visibility-heading">
                Profile Visibility
              </h3>

              <p>
                Manage the visibility of your reusable Profile information.
              </p>
            </div>

            <span
              className="profile-visibility-status"
              data-public={savedVisibility}
            >
              {savedVisibility ? "Public" : "Private"}
            </span>
          </header>

          <fieldset
            className="profile-visibility-options"
            disabled={isWorking || isEditing}
          >
            <legend>Choose Profile visibility</legend>

            <label className="profile-visibility-option">
              <input
                type="radio"
                name="profile-visibility"
                checked={!selectedVisibility}
                onChange={() => setPendingVisibility(false)}
              />

              <span>
                <strong>Private</strong>
                <small>
                  Restrict general access to your Profile.
                </small>
              </span>
            </label>

            <label className="profile-visibility-option">
              <input
                type="radio"
                name="profile-visibility"
                checked={selectedVisibility}
                onChange={() => setPendingVisibility(true)}
              />

              <span>
                <strong>Public</strong>
                <small>
                  Allow Profile information to be eligible
                  for authorized publication.
                </small>
              </span>
            </label>
          </fieldset>

          <footer className="profile-visibility-footer">
            <p aria-live="polite">
              {isEditing
                ? "Finish editing your Profile first."
                : visibilityChanged
                  ? "You have unsaved visibility changes."
                  : "Your visibility settings are saved."}
            </p>

            <div className="profile-visibility-actions">
              <button
                type="button"
                disabled={isWorking || isEditing || !visibilityChanged}
                onClick={() => setPendingVisibility(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="profile-visibility-save"
                disabled={isWorking || isEditing || !visibilityChanged}
                onClick={handleSaveVisibility}
              >
                Save Visibility
              </button>
            </div>
          </footer>
        </section>
      )}

      {/* =====================================
          Load Error
          ===================================== */}

      {!isLoading && loadStatus === "error" && (
        <section
          className="profile-page-message profile-page-message--error"
          role="alert"
        >
          <div>
            <strong>Profile could not be loaded</strong>

            <p>
              {error?.message ||
                "The saved Profile information could not be retrieved."}
            </p>
          </div>

          <button type="button" onClick={handleRefresh}>
            Try Again
          </button>
        </section>
      )}

      {/* =====================================
          Operation Error
          ===================================== */}

      {error && loadStatus !== "error" && (
        <section
          className="profile-page-message profile-page-message--error"
          role="alert"
        >
          <div>
            <strong>Unable to complete the Profile operation</strong>

            <p>{error.message}</p>

            {error.errors?.length > 0 && (
              <ul>
                {error.errors.slice(0, 5).map((validationError, index) => (
                  <li key={`${validationError.field || "profile"}-${index}`}>
                    {validationError.message}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button type="button" onClick={clearError}>
            Dismiss
          </button>
        </section>
      )}

      {/* =====================================
          Saving Status
          ===================================== */}

      {saveStatus === "saving" && (
        <section
          className="profile-page-message profile-page-message--saving"
          role="status"
          aria-live="polite"
        >
          <span className="profile-page-message-loader" aria-hidden="true" />

          <div>
            <strong>Saving Profile</strong>

            <p>
              Your reusable personal and professional information is being
              updated.
            </p>
          </div>
        </section>
      )}

      {/* =====================================
          Save Success
          ===================================== */}

      {saveStatus === "success" && (
        <section
          className="profile-page-message profile-page-message--success"
          role="status"
        >
          <div>
            <strong>Profile changes saved</strong>

            <p>Your Profile is ready for use in résumés and portfolios.</p>

            {operation?.type && (
              <small>Completed operation: {operation.type}</small>
            )}
          </div>

          <button type="button" onClick={resetSaveStatus}>
            Dismiss
          </button>
        </section>
      )}

      {/* =====================================
          Initial Loading
          ===================================== */}

      {isLoading && !profile && (
        <section
          className="profile-page-loading"
          role="status"
          aria-live="polite"
        >
          <span aria-hidden="true" />

          <div>
            <strong>Loading Profile</strong>

            <p>Retrieving your reusable Profile information.</p>
          </div>
        </section>
      )}

      {/* =====================================
          Profile Content
          ===================================== */}

      {profile && (
        <div className="profile-page-content">
          {isEditing ? (
            <ProfileForm
              ref={profileFormRef}
              profile={profile}
              isSaving={isSaving}
              fieldErrors={error?.fieldErrors || {}}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          ) : (
            <ProfileDetails
              profile={profile}
              onEdit={handleEdit}
              showEmptyFields
            />
          )}
        </div>
      )}
    </main>
  );
}

export default Profile;

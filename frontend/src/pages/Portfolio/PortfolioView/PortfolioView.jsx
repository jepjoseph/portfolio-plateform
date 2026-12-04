import PublicProjectDetails from "../PortfolioPublic/PublicProjectDetails.jsx";
import { API_BASE_URL } from "../../../services/apiClient.js";
import PortfolioVideoPlayer from "./PortfolioVideoPlayer.jsx";
import { Fragment, useEffect, useMemo, useState } from "react";

import {
  getProjectCategoryLabel,
  getProjectLifecycleStatusLabel,
  getProjectOwnershipLabel,
} from "../../../config/projectConfig.js";

import { resolveProjectAssetUrl } from "../../../services/Project/projectAssetResolver.js";

import { revokeProjectAssetUrl } from "../../../services/Project/projectAssetStorage.js";

import {
  getProjectDateRange,
  getProjectFeaturedMedia,
} from "../../../services/Project/projectUtils.js";

import PortfolioHero from "../components/PortfolioHero/PortfolioHero";
import PortfolioResumeAssets from "./PortfolioResumeAssets.jsx";
import PortfolioNavigation from "../components/PortfolioNavigation/PortfolioNavigation";

import PortfolioProjectDetails from "./PortfolioProjectDetails.jsx";
import "./PortfolioView.css";
// Stage 20D structural styles are appended to PortfolioView.css.
import "./portfolio-themes/index.css";

/*
 * =========================================
 * Primitive Helpers
 * =========================================
 */

function getExternalUrl(value) {
  const normalizedValue = String(value || "").trim();

  if (!normalizedValue) {
    return "";
  }

  if (
    normalizedValue.startsWith("http://") ||
    normalizedValue.startsWith("https://")
  ) {
    return normalizedValue;
  }

  return `https://${normalizedValue}`;
}

function getReadableUrl(value) {
  return String(value || "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

function getPhoneLink(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}

function getImageUrl(picture) {
  return picture?.imageUrl || picture?.fileUrl || picture?.url || "";
}

function getNestedValue(source, path) {
  return String(path || "")
    .split(".")
    .reduce((currentValue, fieldName) => {
      if (
        currentValue === null ||
        currentValue === undefined ||
        typeof currentValue !== "object"
      ) {
        return undefined;
      }

      return currentValue[fieldName];
    }, source);
}

function getItemText(item, fields = []) {
  if (typeof item === "string") {
    return item.trim();
  }

  for (const field of fields) {
    const value = field.includes(".")
      ? getNestedValue(item, field)
      : item?.[field];

    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return "";
}

/*
 * =========================================
 * Portfolio View
 * =========================================
 */

// Shared purpose layout for all Portfolio presentation modes.
function resolvePurposeLayout(portfolio) {
  const layouts = { professional: "professional-v1", student: "student-v1", researcher: "researcher-v1", creative: "creative-v1", developer_engineer: "developer-tabs-v1", entrepreneur: "entrepreneur-v1", educator: "educator-v1", freelancer: "freelancer-v1" };
  return Object.hasOwn(layouts, portfolio?.purpose) ? layouts[portfolio.purpose] : "classic";
}

function PortfolioSectionTabs({ sections, active, onSelect }) {
  return <nav className="portfolio-purpose-tabs" aria-label="Portfolio sections">
    {sections.map(({key, label}) => <button key={key} type="button"
      aria-pressed={active === key} onClick={() => onSelect(key)}>{label}</button>)}
  </nav>;
}

function PortfolioView({ portfolio, mode = "public", snapshotMode = false, projectRoute = "", previewPortfolioId, previewFingerprint }) {
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [selectedSection, setSelectedSection] = useState("");
  if (!portfolio) {
    return null;
  }

  const {
    selectedProfile = {},
    about = {},
    summary = "",
    experiences = [],
    education = [],
    skills = [],
    projects = [],
    certifications = [],
    trainings = [],
    featuredResume = null,
    sectionVisibility = {},
  } = portfolio;

  const previewAssets = snapshotMode && !projectRoute && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(previewPortfolioId || "") && /^[a-f0-9]{64}$/.test(previewFingerprint || "");
  const assetUrl = (project, kind, asset, download = false) => `${API_BASE_URL}/portfolios/${previewPortfolioId}/preview-assets/${project.projectKey}/${kind}/${asset.assetId}?${new URLSearchParams({previewFingerprint,...(download ? {download:"1"} : {})})}`;
  const selectedProject =
    (mode === "preview" || previewAssets) && sectionVisibility.projects !== false
      ? projects.find(project => (previewAssets ? project.projectKey : project.id) === selectedProjectId)
      : null;

  function openProject(projectId) {
    setSelectedProjectId(projectId);
  }

  function closeProject() {
    setSelectedProjectId(null);
    requestAnimationFrame(() => {
      const buttons = document.querySelectorAll(
        "[data-portfolio-project-button]"
      );
      const button = Array.from(buttons).find(
        item => item.dataset.portfolioProjectButton === selectedProjectId
      );
      button?.focus();
    });
  }

  const aboutText =
    typeof about === "string" ? about : about?.text || summary || "";

  const {
    selectedName = "",
    professionalTitles = [],
    emails = [],
    phones = [],
    websites = [],
    locations = [],
    socialLinks = [],
    profilePictures = [],
  } = selectedProfile;

  const selectedProfilePicture =
    profilePictures.find((picture) =>
      ["profile", "headshot", "avatar"].includes(picture.type),
    ) || null;

  const selectedHeaderBackground =
    profilePictures.find((picture) => picture.type === "header-background") ||
    null;

  const selectedPortfolioBackground =
    profilePictures.find(
      (picture) => picture.type === "portfolio-background",
    ) || null;

  const profilePictureUrl = getImageUrl(selectedProfilePicture);

  const headerBackgroundUrl = getImageUrl(selectedHeaderBackground);

  const portfolioBackgroundUrl = getImageUrl(selectedPortfolioBackground);

  const isSectionVisible = (sectionName) =>
    sectionVisibility[sectionName] !== false;

  const hasContactInformation =
    emails.length > 0 ||
    phones.length > 0 ||
    websites.length > 0 ||
    locations.length > 0 ||
    socialLinks.length > 0;

  const resumeRecords = snapshotMode ? ((previewAssets || projectRoute) ? portfolio.previewResumeRecords : null) : mode === "preview" ? portfolio.privateResumeRecords : null;
  const contentSections = {
    summary: isSectionVisible("summary") && aboutText && (
          <section id="about" className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Professional Story</span>

              <h2>About</h2>
            </header>

            <p className="portfolio-view-summary">{aboutText}</p>
          </section>
),
    experience: isSectionVisible("experience") && experiences.length > 0 && (
          <PortfolioListSection
            id="experience"
            eyebrow="Career History"
            title="Professional Experience"
            items={experiences}
            type="experience"
          />
),
    skills: isSectionVisible("skills") && skills.length > 0 && (
          <section id="skills" className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Capabilities</span>

              <h2>Skills</h2>
            </header>

            <div className="portfolio-view-skills">
              {skills.map((skill, index) => {
                const skillName = getItemText(skill, [
                  "name",
                  "value",
                  "label",
                  "title",
                ]);

                if (!skillName) {
                  return null;
                }

                return (
                  <span key={skill?.id || `${skillName}-${index}`}>
                    {skillName}
                  </span>
                );
              })}
            </div>
          </section>
),
    projects: isSectionVisible("projects") && projects.length > 0 && (
          <section id="projects" className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Selected Work</span>

              <h2>Projects</h2>

              <p>
                Professional case studies demonstrating technical capability,
                problem solving, implementation, and measurable results.
              </p>
            </header>

            <div
              className="portfolio-view-projects"
              role="list"
              aria-label="Portfolio Projects"
            >
              {projects.map((project, index) => (
                <PortfolioProjectEntry
                  key={project?.id || `project-${index}`}
                  project={project}
                  onOpenProject={previewAssets || (!snapshotMode && mode === "preview") ? openProject : undefined}
                  previewPortfolioId={previewAssets ? previewPortfolioId : undefined}
                  previewFingerprint={previewFingerprint}
                  snapshotMode={snapshotMode}
                  projectRoute={projectRoute}
                />
              ))}
            </div>
          </section>
),
    education: isSectionVisible("education") && education.length > 0 && (
          <PortfolioListSection
            id="education"
            eyebrow="Academic Background"
            title="Education"
            items={education}
            type="education"
          />
),
    certifications: isSectionVisible("certifications") && certifications.length > 0 && (
          <PortfolioListSection
            id="certifications"
            eyebrow="Professional Development"
            title="Certifications"
            items={certifications}
            type="certification"
          />
),
    training: (mode === "preview" || snapshotMode) &&
          isSectionVisible("training") &&
          trainings.length > 0 && (
            <PortfolioListSection
              id="training"
              eyebrow="Continuous Learning"
              title="Training and Professional Development"
              items={trainings}
              type="training"
            />
),
    expertise: isSectionVisible("profile") && professionalTitles.length > 1 && (
          <section className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Professional Identity</span>

              <h2>Areas of Expertise</h2>
            </header>

            <div className="portfolio-view-title-cards">
              {professionalTitles.map((professionalTitle, index) => (
                <article
                  key={
                    professionalTitle.id || `${professionalTitle.name}-${index}`
                  }
                  className="portfolio-view-title-card"
                >
                  <div aria-hidden="true">✦</div>

                  <span>
                    {index === 0 ? "Primary Title" : "Professional Title"}
                  </span>

                  <h3>{professionalTitle.name}</h3>
                </article>
              ))}
            </div>
          </section>
),
    resume: Array.isArray(resumeRecords) ? (
      isSectionVisible("resume") && resumeRecords.length > 0 && (
        <section id="resume" className="portfolio-view-section">
          <header className="portfolio-view-section-header"><span>Career Documents</span><h2>Resumes</h2></header>
          {resumeRecords.map(record => <PortfolioResumeAssets key={`${record.id}:${record.details.documentId}`} record={record} publicRoute={snapshotMode && !previewAssets ? projectRoute : ""} />)}
        </section>
      )
    ) : isSectionVisible("resume") && featuredResume && (
          <section id="resume" className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Career Document</span>

              <h2>Featured Résumé</h2>
            </header>

            <article className="portfolio-view-resume-card">
              <div className="portfolio-view-resume-icon" aria-hidden="true">
                CV
              </div>

              <div className="portfolio-view-resume-content">
                <span>{featuredResume.template || "Professional"} résumé</span>

                <h3>{featuredResume.resumeName || "Professional Résumé"}</h3>

                {featuredResume.targetRole && (
                  <p>{featuredResume.targetRole}</p>
                )}
              </div>

              {featuredResume.isSharedOnline && featuredResume.publicSlug && (
                <a
                  href={`/resumes/${featuredResume.publicSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  View Résumé
                  <span aria-hidden="true">↗</span>
                </a>
              )}
            </article>

            {!featuredResume.isSharedOnline && (
              <p className="portfolio-view-resume-private">
                This résumé is displayed on the portfolio, but its public résumé
                page is not enabled.
              </p>
            )}
          </section>
),
    contact: isSectionVisible("profile") && hasContactInformation && (
          <section id="contact" className="portfolio-view-section">
            <header className="portfolio-view-section-header">
              <span>Get in Touch</span>

              <h2>Contact Information</h2>
            </header>

            <div className="portfolio-view-contact-grid">
              {emails.map((email) => (
                <article key={email.id} className="portfolio-view-contact-card">
                  <div className="portfolio-view-contact-icon">@</div>

                  <div>
                    <span>{email.type || "Professional"} email</span>

                    <a href={`mailto:${email.value}`}>{email.value}</a>

                    {email.description && <p>{email.description}</p>}
                  </div>
                </article>
              ))}

              {phones.map((phone) => (
                <article key={phone.id} className="portfolio-view-contact-card">
                  <div className="portfolio-view-contact-icon">☎</div>

                  <div>
                    <span>{phone.type || "Professional"} phone</span>

                    <a href={`tel:${getPhoneLink(phone.value)}`}>
                      {phone.value}
                    </a>

                    {phone.description && <p>{phone.description}</p>}
                  </div>
                </article>
              ))}

              {websites.map((website) => (
                <article
                  key={website.id}
                  className="portfolio-view-contact-card"
                >
                  <div className="portfolio-view-contact-icon">↗</div>

                  <div>
                    <span>{website.type || "Professional"} website</span>

                    <a
                      href={getExternalUrl(website.value)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {getReadableUrl(website.value)}
                    </a>

                    {website.description && <p>{website.description}</p>}
                  </div>
                </article>
              ))}

              {locations.map((location) => (
                <article
                  key={location.id}
                  className="portfolio-view-contact-card"
                >
                  <div className="portfolio-view-contact-icon">⌖</div>

                  <div>
                    <span>{location.type || "Professional"} location</span>

                    <strong>{location.value}</strong>

                    {location.description && <p>{location.description}</p>}
                  </div>
                </article>
              ))}
            </div>

            {socialLinks.length > 0 && (
              <div className="portfolio-view-social-links">
                {socialLinks.map((socialLink) => (
                  <a
                    key={socialLink.id}
                    href={getExternalUrl(socialLink.value)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`portfolio-view-social-link portfolio-view-social-link--${socialLink.type}`}
                  >
                    <span aria-hidden="true">
                      {getSocialIcon(socialLink.type)}
                    </span>

                    <div>
                      <strong>{socialLink.type}</strong>

                      <small>{getReadableUrl(socialLink.value)}</small>
                    </div>

                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            )}
          </section>
),
  };
  const defaultOrder = ["summary", "experience", "skills", "projects", "education", "certifications", "training", "resume"];
  const requestedOrder = Array.isArray(portfolio.sectionOrder) ? portfolio.sectionOrder : defaultOrder;
  const orderedKeys = [...new Set([...requestedOrder.filter(key => defaultOrder.includes(key)), ...defaultOrder])];
  if (snapshotMode) {
    // Only approved snapshot sections may be rendered.
    for (let i = orderedKeys.length - 1; i >= 0; i--) {
      if (!requestedOrder.includes(orderedKeys[i])) orderedKeys.splice(i, 1);
    }
  }
  orderedKeys.push("expertise", "contact");
  const visibleKeys = orderedKeys.filter(key => Boolean(contentSections[key]));
  const linkMetadata = {"summary": {"id": "about", "label": "About"}, "experience": {"id": "experience", "label": "Experience"}, "skills": {"id": "skills", "label": "Skills"}, "projects": {"id": "projects", "label": "Projects"}, "education": {"id": "education", "label": "Education"}, "certifications": {"id": "certifications", "label": "Certifications"}, "training": {"id": "training", "label": "Training"}, "resume": {"id": "resume", "label": "Resume"}, "contact": {"id": "contact", "label": "Contact"}};
  const renderedLinks = visibleKeys.filter(key => linkMetadata[key]).map(key => linkMetadata[key]);
  const purposeLayout = resolvePurposeLayout(portfolio);
  const tabbed = purposeLayout === "developer-tabs-v1";
  const tabs = visibleKeys.map(key => ({key, label: linkMetadata[key]?.label || "Expertise"}));
  const activeSection = visibleKeys.includes(selectedSection) ? selectedSection : visibleKeys[0];
  function handleSectionLink(event) {
    if (!tabbed || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const href = event.target.closest?.("a[href]")?.getAttribute("href");
    const key = visibleKeys.find(value => linkMetadata[value] && href === `#${linkMetadata[value].id}`);
    if (!key) return;
    event.preventDefault();
    setSelectedSection(key);
    requestAnimationFrame(() => document.getElementById(linkMetadata[key].id)?.scrollIntoView({block:"start"}));
  }

  const showHero = !snapshotMode || isSectionVisible("profile");
  const hero = showHero && <PortfolioHero
        portfolio={portfolio}
        selectedProfile={selectedProfile}
        selectedProfilePicture={selectedProfilePicture}
        profilePictureUrl={profilePictureUrl}
        headerBackgroundUrl={headerBackgroundUrl}
      />;
  const mainContent = (
    <main className="portfolio-view-main">
        {visibleKeys.map(key => tabbed ? <div key={key} hidden={key !== activeSection}>{contentSections[key]}</div> : <Fragment key={key}>{contentSections[key]}</Fragment>)}
      </main>
  );

  return (
    <div className="portfolio-shared-viewport">
    <div
      id="top"
      data-purpose-layout={purposeLayout}
      onClick={handleSectionLink}
      data-portfolio-theme={
        portfolio.purpose && portfolio.professionalField
          ? "enabled"
          : undefined
      }
      data-purpose={portfolio.purpose}
      data-field={portfolio.professionalField}
      data-style={
        portfolio.style ||
        portfolio.heroSettings?.portfolioStyle ||
        "professional"
      }
      className={`portfolio-view ${
        portfolioBackgroundUrl ? "portfolio-view--has-background" : ""
      }`}
      style={
        portfolioBackgroundUrl
          ? {
              "--portfolio-background-image": `url("${portfolioBackgroundUrl}")`,
            }
          : undefined
      }
    >
      {selectedProject ? (
        previewAssets ? <PublicProjectDetails project={selectedProject} assetUrl={assetUrl} onBack={closeProject} /> : <PortfolioProjectDetails
          project={selectedProject}
          onBack={closeProject}
        />
      ) : (
      <>
      {!tabbed && <PortfolioNavigation
        portfolio={portfolio}
        selectedName={selectedName}
        mode={mode}
        renderedLinks={renderedLinks}
      />}

      {purposeLayout === "researcher-v1" ? (
        <div className="portfolio-research-layout">
          {showHero && <aside className="portfolio-research-sidebar">{hero}</aside>}
          {mainContent}
        </div>
      ) : (
        <>
          {hero}
          {tabbed && tabs.length > 0 && <PortfolioSectionTabs sections={tabs} active={activeSection} onSelect={setSelectedSection} />}
          {mainContent}
        </>
      )}

      <footer className="portfolio-view-footer">
        <p>
          © {new Date().getFullYear()} {selectedName || "Portfolio Owner"}
        </p>

        <a href="#top">Back to top ↑</a>
      </footer>
      </>
      )}
    </div>
    </div>
  );
}

/*
 * =========================================
 * Portfolio Project Entry
 * =========================================
 */

function PortfolioProjectEntry({ project, onOpenProject, snapshotMode, projectRoute, previewPortfolioId, previewFingerprint }) {
  const featuredMedia = useMemo(
    () => snapshotMode ? (Array.isArray(project.publicMedia) ? project.publicMedia.find(asset => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(asset?.assetId || "") && ["image", "video"].includes(asset.type)) : null) : getProjectFeaturedMedia(project),
    [project, snapshotMode],
  );

  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    let isActive = true;
    let createdUrl = "";

    setMediaUrl("");
    setMediaError(false);

    if (snapshotMode) {
      if (featuredMedia && (projectRoute || previewPortfolioId) && /^[a-f0-9]{64}$/.test(project.projectKey || "")) {
        setMediaUrl(previewPortfolioId ? `${API_BASE_URL}/portfolios/${previewPortfolioId}/preview-assets/${project.projectKey}/media/${featuredMedia.assetId}?${new URLSearchParams({previewFingerprint})}` : `${API_BASE_URL}/public/portfolio-assets/${project.projectKey}/media/${featuredMedia.assetId}?${new URLSearchParams({routeKey: projectRoute})}`);
      }
      return undefined;
    }
    if (!featuredMedia) {
      return undefined;
    }

    resolveProjectAssetUrl({
      projectId: project?.id,
      asset: featuredMedia,
      kind: "media",
    })
      .then((url) => {
        if (!url) {
          if (isActive) {
            setMediaError(true);
          }
          return;
        }

        if (isActive) {
          createdUrl = url;
          setMediaUrl(url);
        } else {
          revokeProjectAssetUrl(url);
        }
      })
      .catch((error) => {
        if (isActive) {
          console.error("Failed to load Portfolio featured media:", error);
          setMediaError(true);
        }
      });

    return () => {
      isActive = false;

      if (createdUrl) {
        revokeProjectAssetUrl(createdUrl);
      }
    };
  }, [
    snapshotMode,
    projectRoute,
    previewPortfolioId,
    previewFingerprint,
    project?.projectKey,
    featuredMedia?.assetId,
    project?.id,
    featuredMedia?.id,
    featuredMedia?.storageKey,
    featuredMedia?.storageProvider,
    featuredMedia?.backendAssetId,
    featuredMedia?.externalUrl,
  ]);

  const title = project?.title || "Untitled Project";

  const organizationName =
    project?.organization?.name || project?.organization?.clientName || "";

  const summary =
    project?.presentation?.shortSummary ||
    project?.solution?.overview ||
    (project?.displaySettings?.sections.overview !== false ? project?.problem?.statement : "") ||
    "";

  const liveUrl =
    project?.links?.liveUrl ||
    project?.links?.caseStudyUrl ||
    project?.links?.repositoryUrl ||
    "";

  const technologies = Array.isArray(project?.technologies)
    ? project.technologies.filter((technology) => technology?.name).slice(0, 6)
    : [];

  const skillCount = Array.isArray(project?.skillRelationships)
    ? project.skillRelationships.length
    : 0;

  const isVideo =
    featuredMedia?.type === "video" ||
    featuredMedia?.mimeType?.startsWith("video/");

  return (
    <article className="portfolio-view-project" role="listitem">
      <div className="portfolio-view-project-media">
        {mediaUrl && !mediaError && isVideo && (
          <PortfolioVideoPlayer
            src={mediaUrl}
            controls
            muted
            playsInline
            preload="metadata"
            onError={() => setMediaError(true)}
            aria-label={`Video preview for ${title}`}
          />
        )}

        {mediaUrl && !mediaError && !isVideo && (
          <img
            src={mediaUrl}
            alt={
              featuredMedia?.altText ||
              featuredMedia?.caption ||
              featuredMedia?.name ||
              `${title} preview`
            }
            onError={() => setMediaError(true)}
          />
        )}

        {(!mediaUrl || mediaError) && (
          <div className="portfolio-view-project-placeholder">
            <small>Project</small>

            <strong>{title.slice(0, 1).toUpperCase()}</strong>
          </div>
        )}

        {project?.presentation?.isFeatured && (
          <span className="portfolio-view-project-featured">Featured</span>
        )}
      </div>

      <div className="portfolio-view-project-content">
        <div className="portfolio-view-project-labels">
          <span>{getProjectCategoryLabel(project?.category)}</span>

          <span>
            {getProjectLifecycleStatusLabel(project?.lifecycleStatus)}
          </span>
        </div>

        <header>
          <h3>{title}</h3>

          <p>
            {project?.displaySettings?.sections.contributions !== false && (project?.role || "Role not specified")}

            {organizationName && ` · ${organizationName}`}
          </p>
        </header>

        {summary && <p className="portfolio-view-project-summary">{summary}</p>}

        <div className="portfolio-view-project-details">
          {project?.dates && (
            <span>
              <small>Timeline</small>

              <strong>{getProjectDateRange(project)}</strong>
            </span>
          )}

          {project?.displaySettings?.sections.contributions !== false && <span>
            <small>Ownership</small>
            <strong>{getProjectOwnershipLabel(project?.ownership)}</strong>
          </span>}

          {skillCount > 0 && (
            <span>
              <small>Related Skills</small>

              <strong>{skillCount}</strong>
            </span>
          )}
        </div>

        {technologies.length > 0 && (
          <div
            className="portfolio-view-project-technologies"
            aria-label="Project technologies"
          >
            {technologies.map((technology) => (
              <span key={technology.id || technology.name}>
                {technology.name}
              </span>
            ))}
          </div>
        )}

        {snapshotMode ? (previewPortfolioId && onOpenProject && /^[a-f0-9]{64}$/.test(project.projectKey || "") ? <button type="button" className="portfolio-view-project-link" data-portfolio-project-button={project.projectKey} onClick={() => onOpenProject(project.projectKey)}>View Project →</button> : projectRoute && /^[a-f0-9]{64}$/.test(project.projectKey || "") ? <a className="portfolio-view-project-link" href={`/${projectRoute}/projects/${project.projectKey}`}>View Project →</a> : null) : onOpenProject && project?.id ? (
          <button
            type="button"
            className="portfolio-view-project-link"
            data-portfolio-project-button={project.id}
            onClick={() => onOpenProject(project.id)}
          >
            View Project
            <span aria-hidden="true"> →</span>
          </button>
        ) : liveUrl && (
          <a
            className="portfolio-view-project-link"
            href={getExternalUrl(liveUrl)}
            target="_blank"
            rel="noopener noreferrer"
          >
            View Project
            <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </article>
  );
}

/*
 * =========================================
 * Generic Portfolio List
 * =========================================
 */

function PortfolioListSection({ id, eyebrow, title, items, type }) {
  return (
    <section id={id} className="portfolio-view-section">
      <header className="portfolio-view-section-header">
        <span>{eyebrow}</span>

        <h2>{title}</h2>
      </header>

      <div className="portfolio-view-entry-list">
        {items.map((item, index) => (
          <PortfolioEntry
            key={item?.id || `${type}-${index}`}
            item={item}
            type={type}
          />
        ))}
      </div>
    </section>
  );
}

/*
 * =========================================
 * Generic Portfolio Entry
 * =========================================
 */

function PortfolioEntry({ item, type }) {
  const configuration = {
    experience: {
      title: getItemText(item, [
        "position.title",
        "jobTitle",
        "position",
        "title",
        "role",
      ]),

      subtitle: getItemText(item, [
        "organization.name",
        "company",
        "organization",
        "employer",
      ]),
    },

    education: {
      title: getItemText(item, [
        "credential.name",
        "degree",
        "program",
        "title",
      ]),

      subtitle: getItemText(item, [
        "institution.name",
        "institution",
        "school",
        "organization",
      ]),
    },

    training: {
      title: getItemText(item, ["title", "name"]),
      subtitle: getItemText(item, ["provider.name"]),
    },

    certification: {
      title: getItemText(item, ["name", "title"]),

      subtitle: getItemText(item, [
        "issuingOrganization.name",
        "issuingOrganization",
        "organization",
      ]),
    },
  }[type] || {
    title: "",
    subtitle: "",
  };

  const description = getItemText(item, [
    "description",
    "overview",
    "summary",
    "responsibilities",
  ]);

  const location = getItemText(item, ["location.displayValue", "location"]) || [item?.location?.city, item?.location?.stateRegion, item?.location?.country].filter(v => typeof v === "string" && v).join(", ");

  const startDate = getItemText(item, [
    "dates.startDate",
    "startDate",
    "issueDate",
  ]);

  const isCurrent =
    item?.dates?.isCurrent === true ||
    item?.isCurrent === true ||
    item?.current === true;

  const endDate = isCurrent
    ? "Present"
    : getItemText(item, ["dates.endDate", "endDate", "expirationDate"]);

  const url = getItemText(item, [
    "url",
    "projectUrl",
    "credentialUrl",
    "website",
  ]);

  return (
    <article className="portfolio-view-entry">
      <header>
        <div>
          <h3>{configuration.title || "Professional Information"}</h3>

          {configuration.subtitle && <p>{configuration.subtitle}</p>}
        </div>

        {(startDate || endDate) && (
          <span>{[startDate, endDate].filter(Boolean).join(" – ")}</span>
        )}
      </header>

      {location && <small>{location}</small>}

      {description && <p>{description}</p>}
      {!item?.visibility && type === "experience" && <p>{[item?.position?.employmentType, item?.position?.workArrangement].filter(v => typeof v === "string" && v).join(" · ")}</p>}
      {!item?.visibility && type === "education" && <p>{[item?.credential?.fieldOfStudy, item?.credential?.minor].filter(v => typeof v === "string" && v).join(" · ")}</p>}
      {!item?.visibility && type === "education" && typeof item?.academic?.gpa === "number" && <p>GPA: {item.academic.gpa}{typeof item.academic.maximumGpa === "number" ? ` / ${item.academic.maximumGpa}` : ""}</p>}
      {!item?.visibility && (type === "experience" || type === "education") && [
        ["Responsibilities", item?.responsibilities, "showResponsibilities"], ["Achievements", item?.achievements, "showAchievements"],
        ["Skills", item?.skills || item?.skillRelationships, "showSkills"], ["Technologies", item?.technologies, "showTechnologies"],
        ["Honors", item?.academic?.honors, "showHonors"], ["Coursework", item?.coursework, "showCoursework"], ["Activities", item?.activities, "showActivities"],
      ].map(([label, values, flag]) => {
        if (item?.visibility?.[flag] === false || !Array.isArray(values)) return null;
        const rows = values.map(v => typeof v === "string" ? v : [v?.text || v?.name || v?.nameSnapshot, v?.description, v?.metric].filter(t => typeof t === "string" && t).join(" — ")).filter(Boolean);
        return rows.length ? <div key={label}><h4>{label}</h4><ul>{rows.map((v,i) => <li key={i}>{v}</li>)}</ul></div> : null;
      })}

      {url && (
        <a href={getExternalUrl(url)} target="_blank" rel="noopener noreferrer">
          View details
          <span aria-hidden="true">↗</span>
        </a>
      )}
    </article>
  );
}

/*
 * =========================================
 * Social Icons
 * =========================================
 */

function getSocialIcon(type) {
  const icons = {
    linkedin: "in",
    github: "GH",
    youtube: "YT",
    facebook: "f",
    instagram: "IG",
    x: "X",
  };

  return icons[type] || "↗";
}

export default PortfolioView;

import { initializationProgress } from "../../application/initialization/progress.mjs";
import { useEffect, useMemo, useState, useRef } from "react";

import { useProfileData } from "../../context/ProfileDataContext.jsx";
import { useExperienceData } from "../../context/ExperienceDataContext.jsx";
import { useEducationData } from "../../context/EducationDataContext.jsx";
import { useTrainingData } from "../../context/TrainingDataContext.jsx";
import { useSkillData } from "../../context/SkillDataContext.jsx";
import { useCertificationData } from "../../context/CertificationDataContext.jsx";
import { useProjectData } from "../../context/ProjectDataContext.jsx";
import { useResumeServerData } from "../../context/ResumeServerDataContext.jsx";
import { usePortfolioData } from "../../context/PortfolioDataContext.jsx";
import { useInitialization } from "../../application/initialization/ApplicationInitializer.jsx";
import { summarizePublications, verifyPublications } from "../../application/initialization/publicationStats.mjs";

import { portfolioBackendService as api } from "../../services/Portfolio/portfolioBackendService.js";

import WelcomeCard from "./components/WelcomeCard/WelcomeCard";
import Statistics from "./components/Statistics/Statistics";
import ProfileCompletion from "./components/ProfileCompletion/ProfileCompletion";
import QuickActions from "./components/QuickActions/QuickActions";
import PublicPortfolioCard from "./components/PublicPortfolioCard/PublicPortfolioCard";
import RecentActivity from "./components/RecentActivity/RecentActivity";

import "./Dashboard.css";

/*
 * =========================================
 * Primitive Helpers
 * =========================================
 */

function getText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getArray(value) {
  return Array.isArray(value) ? value : [];
}

function getTimestamp(value) {
  const timestamp = new Date(value || "").getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getRecordTimestamp(record) {
  return record?.updatedAt || record?.createdAt || "";
}

function isRecordArchived(record) {
  return record?.recordStatus === "archived" || record?.status === "archived";
}

function getSelectedRecordIds(values) {
  return [
    ...new Set(
      getArray(values)
        .map((value) =>
          typeof value === "string" ? getText(value) : getText(value?.id),
        )
        .filter(Boolean),
    ),
  ];
}

function createInitials(firstName, lastName) {
  const firstInitial = getText(firstName).slice(0, 1);

  const lastInitial = getText(lastName).slice(0, 1);

  return `${firstInitial}${lastInitial}`.toUpperCase() || "JP";
}

/*
 * =========================================
 * Activity Creation
 * =========================================
 */

function createRecordActivities(records, { type, label, path, icon, getName }) {
  return getArray(records)
    .filter((record) => getRecordTimestamp(record))
    .map((record, index) => {
      const name = getText(getName?.(record)) || `${label} record`;

      const archived = isRecordArchived(record);

      const createdTimestamp = getTimestamp(record?.createdAt);

      const updatedTimestamp = getTimestamp(record?.updatedAt);

      const wasCreated =
        createdTimestamp > 0 &&
        Math.abs(updatedTimestamp - createdTimestamp) < 2000;

      return {
        id: `${type}-${record?.id || index}`,

        type,

        icon,

        path,

        title: archived
          ? `${label} archived`
          : wasCreated
            ? `${label} added`
            : `${label} updated`,

        description: archived
          ? `${name} was moved to the archive.`
          : wasCreated
            ? `${name} was added to your professional records.`
            : `${name} was recently updated.`,

        timestamp: getRecordTimestamp(record),
      };
    });
}

/*
 * =========================================
 * Dashboard
 * =========================================
 */

function Dashboard() {
  const {
    profile,
    activeCollections,
    statistics: profileStatistics,
    isLoading: isProfileLoading,
  loadStatus: profileLoadStatus, refreshProfile, } = useProfileData();

  const {
    experiences,
    activeExperiences,
    isLoading: areExperiencesLoading,
  loadStatus: experienceLoadStatus, refreshExperiences, } = useExperienceData();

  const {
    educationRecords,
    activeEducationRecords,
    isLoading: isEducationLoading,
  loadStatus: educationLoadStatus, refreshEducation, } = useEducationData();

  const {
    trainingRecords,
    activeTrainingRecords,
    isLoading: isTrainingLoading,
  loadStatus: trainingLoadStatus, refreshTraining, } = useTrainingData();

  const { skills, activeSkills, isLoading: areSkillsLoading, loadStatus: skillLoadStatus, refreshSkills, } = useSkillData();

  const {
    certifications,
    activeCertifications,
    isLoading: areCertificationsLoading,
  loadStatus: certificationLoadStatus, refreshCertifications, } = useCertificationData();

  const { projects, isLoading: areProjectsLoading, loadStatus: projectLoadStatus, refreshProjects, } = useProjectData();

  const { resumes: savedResumes, loading: resumeLoading, error: resumeError, refresh } = useResumeServerData();
  const { portfolios, isLoading: portfolioLoading, error: portfolioError, refreshPortfolios } = usePortfolioData();
  const initialization = useInitialization();
  const [publicationRetry, setPublicationRetry] = useState(0);
  const [publicationState, setPublicationState] = useState({records:null, error:null});
  useEffect(() => {
    if (!resumeLoading) void refresh().catch(() => {});
    if (!portfolioLoading) void refreshPortfolios().catch(() => {});
  }, []);

  /*
   * =========================================
   * Profile Identity
   * =========================================
   */

  const firstName = getText(profile?.firstName);

  const middleName = getText(profile?.middleName);

  const lastName = getText(profile?.lastName);

  const fullName = [firstName, middleName, lastName].filter(Boolean).join(" ");

  const initials = createInitials(firstName, lastName);

  const primaryProfessionalTitle =
    activeCollections?.professionalTitles?.find((title) => title.isPrimary) ||
    activeCollections?.professionalTitles?.[0] ||
    null;

  const primaryLocation =
    activeCollections?.locations?.find((location) => location.isPrimary) ||
    activeCollections?.locations?.[0] ||
    null;

  const profilePicture =
    activeCollections?.profilePictures?.find((picture) => picture.isPrimary) ||
    activeCollections?.profilePictures?.find((picture) =>
      ["profile", "headshot", "avatar"].includes(picture.type),
    ) ||
    activeCollections?.profilePictures?.[0] ||
    null;

  const profileImageUrl =
    profilePicture?.imageUrl ||
    profilePicture?.fileUrl ||
    profilePicture?.externalUrl ||
    profilePicture?.url ||
    "";

  /*
   * =========================================
   * Active Project Collection
   * =========================================
   */

  const activeProjects = useMemo(
    () =>
      getArray(projects).filter(
        (project) => project.recordStatus !== "archived",
      ),
    [projects],
  );

  /*
   * =========================================
   * Portfolio Information
   * =========================================
   */

  const publicationCache = useRef(null);
  useEffect(() => {
    let active = true;
    const cached = publicationCache.current;
    const retry = cached?.portfolios === portfolios && cached?.retry !== publicationRetry && !portfolioLoading && !portfolioError;
    const previous = retry ? cached.entries : [];
    if (!retry) setPublicationState({records:null,error:null,failedIds:[],checking:true});
    else setPublicationState(old => ({...old,checking:true}));
    if (!portfolioLoading && !portfolioError) {
      verifyPublications(portfolios, api, previous, () => active).then(entries => {
        if (!active || !entries) return;
        publicationCache.current = {portfolios,retry:publicationRetry,entries};
        setPublicationState({records:entries.filter(x=>x.state === "online").map(x=>x.record),failedIds:entries.filter(x=>x.state === "failed").map(x=>x.id),error:null,checking:false});
      }).catch(error => { if (active) setPublicationState({records:null,error,failedIds:[],checking:false}); });
    } else publicationCache.current = null;
    return () => { active = false; };
  }, [portfolios, portfolioLoading, portfolioError, publicationRetry]);
  const failedPublicationCount = publicationState.failedIds?.length ?? 0;
  const publicationSummary = useMemo(() => {
    try { return publicationState.records === null ? null : summarizePublications(publicationState.records); }
    catch { return null; }
  }, [publicationState]);
  const publishedPortfolio = publicationState.records?.[0] ?? null;
  const isPortfolioPublished = Boolean(publishedPortfolio);
  const isPortfolioLoading = portfolioLoading || (!portfolioError && !publicationState.error && publicationState.records === null);
  const sharedResumes = publicationSummary?.sharedIds ?? [];
  const portfolioResumes = publicationSummary?.featuredIds ?? [];
  const selectedProjectIds = publicationSummary?.projectIds ?? [];

  /*
   * =========================================
   * Combined Loading State
   * =========================================
   */

  const isDashboardLoading =
    isProfileLoading ||
    areExperiencesLoading ||
    isEducationLoading ||
    isTrainingLoading ||
    areSkillsLoading ||
    areCertificationsLoading ||
    areProjectsLoading || resumeLoading || isPortfolioLoading || Object.keys(initialization?.modules ?? {}).length < 9 || Object.values(initialization?.modules ?? {}).some(state => state === "pending" || state === "loading");

  /*
   * =========================================
   * Completion Requirements
   * =========================================
   */

  const completionRequirements = useMemo(
    () => [
      {
        id: "identity",
        label: "Professional identity",
        description: "Add your full name and at least one professional title.",
        href: "/profile",
        completed: Boolean(
          firstName &&
          lastName &&
          activeCollections?.professionalTitles?.length,
        ),
      },
      {
        id: "contact",
        label: "Contact information",
        description: "Add an email address or professional phone number.",
        href: "/profile",
        completed: Boolean(
          activeCollections?.emails?.length ||
          activeCollections?.phones?.length,
        ),
      },
      {
        id: "picture",
        label: "Professional picture",
        description: "Add a professional profile or headshot image.",
        href: "/profile",
        completed: Boolean(activeCollections?.profilePictures?.length),
      },
      {
        id: "experience",
        label: "Professional experience",
        description: "Add at least one active Experience record.",
        href: "/experience",
        completed: activeExperiences.length > 0,
      },
      {
        id: "education",
        label: "Education history",
        description: "Add at least one Education record.",
        href: "/education",
        completed: activeEducationRecords.length > 0,
      },
      {
        id: "skills",
        label: "Professional skills",
        description: "Add skills that demonstrate your capabilities.",
        href: "/skills",
        completed: activeSkills.length >= 3,
      },
      {
        id: "project",
        label: "Portfolio project",
        description: "Add at least one professional Project case study.",
        href: "/projects",
        completed: activeProjects.length > 0,
      },
      {
        id: "resume",
        label: "Professional résumé",
        description: "Create at least one saved résumé.",
        href: "/resumes",
        completed: savedResumes.length > 0,
      },
      {
        id: "portfolio",
        label: "Published portfolio",
        description: "Publish a shareable professional portfolio.",
        href: "/portfolio",
        completed: Boolean(isPortfolioPublished && publishedPortfolio),
      },
    ],
    [
      firstName,
      lastName,
      activeCollections,
      activeExperiences.length,
      activeEducationRecords.length,
      activeSkills.length,
      activeProjects.length,
      savedResumes.length,
      isPortfolioPublished,
      publishedPortfolio,
    ],
  );

  const profileRequirements = completionRequirements.filter(requirement => ["identity", "contact", "picture"].includes(requirement.id));

  const completedItems = profileRequirements.filter(
    (requirement) => requirement.completed,
  );

  const remainingItems = profileRequirements.filter(
    (requirement) => !requirement.completed,
  );

  const completionPercentage =
    profileRequirements.length > 0
      ? Math.round(
          (completedItems.length / profileRequirements.length) * 100,
        )
      : 0;

  /*
   * =========================================
   * Statistics
   * =========================================
   */

  const dashboardStatistics = useMemo(
    () => [
      {
        id: "profile",
        label: "Profile",
        value: `${completionPercentage}%`,
        icon: "◎",
        description: `${profileStatistics?.activeItems || 0} active profile items`,
        status: completionPercentage === 100 ? "Ready" : "In Progress",
        href: "/profile",
        tone: completionPercentage === 100 ? "success" : "information",
        isLoading: isProfileLoading,
      },
      {
        id: "experience",
        label: "Experience",
        value: activeExperiences.length,
        icon: "◷",
        description: "Professional roles and work history",
        href: "/experience",
        tone: "information",
        isLoading: areExperiencesLoading,
      },
      {
        id: "education",
        label: "Education",
        value: activeEducationRecords.length,
        icon: "◇",
        description: "Degrees, programs, and academic records",
        href: "/education",
        isLoading: isEducationLoading,
      },
      {
        id: "training",
        label: "Training",
        value: activeTrainingRecords.length,
        icon: "△",
        description: "Courses and professional development",
        href: "/training",
        tone: "warning",
        isLoading: isTrainingLoading,
      },
      {
        id: "skills",
        label: "Skills",
        value: activeSkills.length,
        icon: "✦",
        description: "Technical and professional capabilities",
        href: "/skills",
        tone: "success",
        isLoading: areSkillsLoading,
      },
      {
        id: "certifications",
        label: "Certifications",
        value: activeCertifications.length,
        icon: "◆",
        description: "Professional credentials and evidence",
        href: "/certifications",
        tone: "resume",
        isLoading: areCertificationsLoading,
      },
      {
        id: "projects",
        label: "Projects",
        value: activeProjects.length,
        icon: "◈",
        description: "Professional portfolio case studies",
        href: "/projects",
        status: publicationSummary ? `${selectedProjectIds.length} Published` : "",
        isLoading: areProjectsLoading,
      },
      {
        id: "resumes",
        label: "Résumés",
        value: resumeError ? "Unavailable" : savedResumes.length,
        icon: "CV",
        description: publicationSummary ? (failedPublicationCount ? `At least ${sharedResumes.length} shared online; some publications could not be verified` : `${sharedResumes.length} shared online`) : "Sharing status unavailable",
        href: "/resumes",
        status: publicationSummary ? `${failedPublicationCount ? "At least " : ""}${portfolioResumes.length} Featured` : "",
        tone: "resume",
      },
    ],
    [
      publicationSummary, resumeError, failedPublicationCount,
      completionPercentage,
      profileStatistics,
      activeExperiences.length,
      activeEducationRecords.length,
      activeTrainingRecords.length,
      activeSkills.length,
      activeCertifications.length,
      activeProjects.length,
      selectedProjectIds.length,
      savedResumes.length,
      sharedResumes.length,
      portfolioResumes.length,
      isProfileLoading,
      areExperiencesLoading,
      isEducationLoading,
      isTrainingLoading,
      areSkillsLoading,
      areCertificationsLoading,
      areProjectsLoading,
    ],
  );

  /*
   * =========================================
   * Quick Actions
   * =========================================
   */

  const quickActions = [
    {
      id: "profile",
      label: "Update Profile",
      description: "Manage identity, contact details, and pictures.",
      icon: "◎",
      path: "/profile",
      tone: "information",
    },
    {
      id: "experience",
      label: "Manage Experience",
      description: "Add and update professional work records.",
      icon: "◷",
      path: "/experience",
    },
    {
      id: "skills",
      label: "Manage Skills",
      description: "Organize technical and professional capabilities.",
      icon: "✦",
      path: "/skills",
      tone: "success",
    },
    {
      id: "projects",
      label: "Manage Projects",
      description: "Build professional case studies and evidence.",
      icon: "◈",
      path: "/projects",
      badge: "Portfolio",
    },
    {
      id: "certifications",
      label: "Add Credentials",
      description: "Manage certifications and supporting documents.",
      icon: "◆",
      path: "/certifications",
      tone: "warning",
    },
    {
      id: "resumes",
      label: "Build Résumé",
      description: "Create and manage targeted résumés.",
      icon: "CV",
      path: "/resumes",
      badge: "Career",
      tone: "resume",
    },
    {
      id: "portfolio",
      label: "Edit Portfolio",
      description: "Select professional records and publish your work.",
      icon: "▣",
      path: "/portfolio",
      badge: isPortfolioPublished ? "Published" : "Draft",
    },
    {
      id: "training",
      label: "Manage Training",
      description: "Track courses and professional development.",
      icon: "△",
      path: "/training",
      tone: "information",
    },
  ];

  /*
   * =========================================
   * Recent Activity
   * =========================================
   */

  const recentActivities = useMemo(() => {
    const activities = [
      ...createRecordActivities(experiences, {
        type: "experience",
        label: "Experience",
        path: "/experience",
        icon: "◷",
        getName: (experience) =>
          experience?.position?.title ||
          experience?.jobTitle ||
          experience?.title,
      }),

      ...createRecordActivities(educationRecords, {
        type: "education",
        label: "Education",
        path: "/education",
        icon: "◇",
        getName: (education) =>
          education?.credential?.name || education?.degree || education?.title,
      }),

      ...createRecordActivities(trainingRecords, {
        type: "training",
        label: "Training",
        path: "/training",
        icon: "△",
        getName: (training) => training?.title,
      }),

      ...createRecordActivities(skills, {
        type: "skill",
        label: "Skill",
        path: "/skills",
        icon: "✦",
        getName: (skill) => skill?.name,
      }),

      ...createRecordActivities(certifications, {
        type: "certification",
        label: "Certification",
        path: "/certifications",
        icon: "◆",
        getName: (certification) => certification?.name,
      }),

      ...createRecordActivities(projects, {
        type: "project",
        label: "Project",
        path: "/projects",
        icon: "◈",
        getName: (project) => project?.title,
      }),

      ...createRecordActivities(portfolios, {type:"portfolio", label:"Portfolio", path:"/portfolio", icon:"P", getName: record => record.title}),
      ...createRecordActivities(savedResumes, {
        type: "resume",
        label: "Résumé",
        path: "/resumes",
        icon: "CV",
        getName: (resume) => resume?.title,
      }),
    ];

    if (profile?.updatedAt || profile?.createdAt) {
      activities.push({
        id: "profile-main",
        type: "profile",
        icon: "◎",
        path: "/profile",
        title: "Profile updated",
        description: "Your professional identity information was updated.",
        timestamp: profile.updatedAt || profile.createdAt,
      });
    }

    if (publishedPortfolio?.publishedAt) {
      activities.push({
        id: "portfolio-published",
        type: "portfolio",
        icon: "▣",
        path: "/portfolio",
        title: "Portfolio published",
        description: "Your public professional portfolio was published.",
        timestamp: publishedPortfolio.updatedAt,
      });
    }

    return activities.sort(
      (firstActivity, secondActivity) =>
        getTimestamp(secondActivity.timestamp) -
        getTimestamp(firstActivity.timestamp),
    );
  }, [
    experiences,
    educationRecords,
    trainingRecords,
    skills,
    certifications,
    projects,
    savedResumes, portfolios,
    profile,
    publishedPortfolio,
  ]);

  /*
   * =========================================
   * Render
   * =========================================
   */

  const states = initialization?.modules ?? {};
  const providerStates = {profile:profileLoadStatus, experience:experienceLoadStatus, education:educationLoadStatus, training:trainingLoadStatus, skill:skillLoadStatus, certification:certificationLoadStatus, project:projectLoadStatus, resume:resumeError ? "error" : resumeLoading ? "loading" : "success", portfolio:portfolioError ? "error" : portfolioLoading ? "loading" : "success"};
  const failures = Object.keys(providerStates).filter(id => providerStates[id] === "error" || ["error","blocked"].includes(states[id]));
  const retryModule = id => { const callbacks={profile:refreshProfile,experience:refreshExperiences,education:refreshEducation,training:refreshTraining,skill:refreshSkills,certification:refreshCertifications,project:refreshProjects,resume:refresh,portfolio:refreshPortfolios}; return Promise.resolve().then(()=>["error","blocked"].includes(states[id]) ? initialization.retry(id) : callbacks[id]()).catch(()=>{}); };
  const publicationFailed = Boolean(failedPublicationCount || publicationState.error || (publicationState.records !== null && !publicationSummary));
  const initialPending = Object.keys(states).length < 9 || Object.values(states).some(state => state === "pending" || state === "loading");
  const unavailable = id => failures.includes(id);
  const pending = id => !unavailable(id) && (states[id] !== "ready" || ["idle","loading"].includes(providerStates[id]));
  const ids = {skills:"skill",certifications:"certification",projects:"project",resumes:"resume",portfolios:"portfolio"};
  const safeStatistics = [...dashboardStatistics, {id:"portfolios",label:"Portfolios",value:portfolios.length,description:publicationSummary ? (failedPublicationCount ? `${publicationState.records.length} verified online; ${failedPublicationCount} could not be verified` : `${publicationState.records.length} published`) : "Publication status unavailable",href:"/portfolio",icon:"P"}].map(item=>{
    const id=ids[item.id] ?? item.id;
    const failed=unavailable(id);
    const loading=pending(id);
    return {...item,value:failed ? "Unavailable" : item.value,isLoading:!failed && (loading || item.isLoading),status:failed ? "Retry required" : loading ? "" : item.status,description:failed ? "Server records could not be verified" : item.description};
  });
  if (initialPending && !failures.length) {
    const progress = initializationProgress(states);
    return <section className="dashboard-page" role="status" aria-live="polite"><h2>Loading professional records...</h2><progress value={progress.ready} max={progress.total} aria-label="Module initialization"/><p>{progress.ready} of {progress.total} modules ready</p></section>;
  }
  return (
    <section className="dashboard-page">
      {(failures.length > 0 || publicationFailed) && <section role="alert"><h2>Some records are unavailable</h2>{failures.map(id=><p key={id}>{id} <button type="button" disabled={initialPending || providerStates[id] === "loading"} onClick={()=>void retryModule(id)}>Retry {id}</button></p>)}{publicationFailed && <button type="button" disabled={publicationState.checking || portfolioLoading || !!portfolioError} onClick={()=>setPublicationRetry(n=>n+1)}>Retry publication statistics</button>}</section>}
      <WelcomeCard
        firstName={firstName}
        fullName={fullName}
        initials={initials}
        professionalTitle={primaryProfessionalTitle?.name || ""}
        location={primaryLocation?.value || ""}
        profileImageUrl={profileImageUrl}
        isProfileComplete={completionPercentage === 100}
      />

      <Statistics
        statistics={safeStatistics}
        isLoading={false}
      />

      <div className="dashboard-grid">
        {unavailable("profile") ? <p>Profile completion unavailable until Profile records are verified.</p> : <ProfileCompletion
          percentage={completionPercentage}
          completedItems={completedItems}
          remainingItems={remainingItems}
          isLoading={pending("profile")}
        />}

        <QuickActions actions={quickActions} />

        {unavailable("portfolio") || (publicationFailed && !publishedPortfolio) ? <p>Publication status unavailable.</p> : <PublicPortfolioCard
          routeKey={publishedPortfolio?.primaryRoute}
          portfolioName={publishedPortfolio?.title}
          isLive={Boolean(isPortfolioPublished && publishedPortfolio)}
          updatedAt={publishedPortfolio?.publishedAt}
          projectCount={
            selectedProjectIds.length
          }
          resumeCount={portfolioResumes.length}
          isLoading={isPortfolioLoading}
        />}

        <RecentActivity
          activities={recentActivities}
          isLoading={isDashboardLoading}
          maximumItems={8}
        />
      </div>
    </section>
  );
}

export default Dashboard;

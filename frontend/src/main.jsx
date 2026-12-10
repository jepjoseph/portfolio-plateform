import { StrictMode, useMemo, useEffect } from "react";
import { moduleSync, bindModuleSync } from "./services/moduleSync.mjs";
import { readSession } from "./services/readSession.mjs";

import { createRoot } from "react-dom/client";

import { BrowserRouter } from "react-router-dom";

import App from "./App";
import { ResumeServerDataProvider, useResumeServerData } from "./context/ResumeServerDataContext.jsx";
import { PortfolioDataProvider, usePortfolioData } from "./context/PortfolioDataContext.jsx";

import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { ApplicationInitializer } from "./application/initialization/ApplicationInitializer.jsx";

import { ProfileDataProvider, useProfileData } from "./context/ProfileDataContext.jsx";

import { PortfolioDraftProvider } from "./context/PortfolioDraftContext.jsx";

import { ResumeDataProvider } from "./context/ResumeDataContext.jsx";

import { ExperienceDataProvider, useExperienceData } from "./context/ExperienceDataContext.jsx";

import { SkillDataProvider, useSkillData } from "./context/SkillDataContext.jsx";

import { EducationDataProvider, useEducationData } from "./context/EducationDataContext.jsx";

import { TrainingDataProvider, useTrainingData } from "./context/TrainingDataContext.jsx";

import { CertificationDataProvider, useCertificationData } from "./context/CertificationDataContext.jsx";

import { ProjectDataProvider, useProjectData } from "./context/ProjectDataContext.jsx";

import "./styles/global.css";

import { sessionScope } from "./application/initialization/core.mjs";
function ModuleBridge({ children }) {
  const { refreshProfile } = useProfileData();
  const { refreshSkills } = useSkillData();
  const { refreshExperiences } = useExperienceData();
  const { refreshEducation } = useEducationData();
  const { refreshTraining } = useTrainingData();
  const { refreshCertifications } = useCertificationData();
  const { refreshProjects } = useProjectData();
  const { refresh } = useResumeServerData();
  const { refreshPortfolios } = usePortfolioData();
  const modules = useMemo(() => [
    { id: "profile", priority: 0, initialize: () => refreshProfile() },
    { id: "skill", priority: 0, initialize: () => refreshSkills() },
    { id: "experience", priority: 1, initialize: () => refreshExperiences() },
    { id: "education", priority: 1, initialize: () => refreshEducation() },
    { id: "training", priority: 1, initialize: () => refreshTraining() },
    { id: "certification", priority: 1, initialize: () => refreshCertifications() },
    { id: "project", priority: 1, initialize: () => refreshProjects() },
    { id: "resume", priority: 1, initialize: ({signal}) => refresh({signal}) },
    { id: "portfolio", priority: 1, initialize: () => refreshPortfolios() },
  ], [refresh, refreshPortfolios, refreshProfile, refreshSkills, refreshExperiences, refreshEducation, refreshTraining, refreshCertifications, refreshProjects]);
  useEffect(() => {
    const token = readSession.token();
    if (!token) return;
    return bindModuleSync(moduleSync, modules, () => readSession.token() === token);
  }, [modules]);
  return <ApplicationInitializer modules={modules}>{children}</ApplicationInitializer>;
}
function ScopedProviders({ scope, ownerId }) {
  return (
    <ProfileDataProvider scope={scope}>
      <SkillDataProvider scope={scope}>
        <PortfolioDraftProvider ownerId={ownerId}>
          <ResumeDataProvider ownerId={ownerId}>
            <ExperienceDataProvider scope={scope}>
              <EducationDataProvider scope={scope}>
                <TrainingDataProvider scope={scope}>
                  <CertificationDataProvider scope={scope}>
                    <ProjectDataProvider scope={scope}>
                        <ResumeServerDataProvider><PortfolioDataProvider scope={scope}><ModuleBridge><App /></ModuleBridge></PortfolioDataProvider></ResumeServerDataProvider>
                    </ProjectDataProvider>
                  </CertificationDataProvider>
                </TrainingDataProvider>
              </EducationDataProvider>
            </ExperienceDataProvider>
          </ResumeDataProvider>
        </PortfolioDraftProvider>
      </SkillDataProvider>
    </ProfileDataProvider>
  );
}
function SessionBoundary() {
  const auth = useAuth();
  const scope = sessionScope(auth);
  return <ScopedProviders key={scope ?? "guest"} scope={scope} ownerId={scope ? auth.user.id : null} />;
}
createRoot(document.getElementById("root")).render(
  <StrictMode><BrowserRouter><AuthProvider><SessionBoundary /></AuthProvider></BrowserRouter></StrictMode>,
);

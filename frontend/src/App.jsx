import { lazy, Suspense, useMemo } from "react";

import { Navigate, useRoutes } from "react-router-dom";

import PublicLayout from "./layouts/PublicLayout/PublicLayout";
import AuthLayout from "./layouts/AuthLayout/AuthLayout";
import DashboardLayout from "./layouts/DashboardLayout/DashboardLayout";

import GuestRoute from "./routes/GuestRoute";
import ProtectedRoute from "./routes/ProtectedRoute";

import Home from "./pages/Public/Home/Home";



import { useSkillData } from "./context/SkillDataContext.jsx";

import { useExperienceData } from "./context/ExperienceDataContext.jsx";

import { useEducationData } from "./context/EducationDataContext.jsx";

import { useTrainingData } from "./context/TrainingDataContext.jsx";

import { useCertificationData } from "./context/CertificationDataContext.jsx";

const About = lazy(() => import("./pages/Public/About/About"));
const HowItWorks = lazy(() => import("./pages/Public/HowItWorks/HowItWorks"));
const Opportunities = lazy(() => import("./pages/Public/Opportunities/Opportunities"));
const Support = lazy(() => import("./pages/Public/Support/Support"));
const Contact = lazy(() => import("./pages/Public/Contact/Contact"));
const Privacy = lazy(() => import("./pages/Public/Privacy/Privacy"));
const Terms = lazy(() => import("./pages/Public/Terms/Terms"));
const NotFound = lazy(() => import("./pages/Public/NotFound/NotFound"));
const Login = lazy(() => import("./pages/Auth/Login/Login"));
const LoginVerify = lazy(() => import("./pages/Auth/LoginVerify/LoginVerify"));
const Register = lazy(() => import("./pages/Auth/Register/Register"));
const RegisterVerify = lazy(() => import("./pages/Auth/RegisterVerify/RegisterVerify"));
const PasswordRecovery = lazy(() => import("./pages/Auth/PasswordRecovery/PasswordRecovery"));
const SetPassword = lazy(() => import("./pages/Auth/SetPassword/SetPassword"));
const Dashboard = lazy(() => import("./pages/Dashboard/Dashboard"));
const Portfolio = lazy(() => import("./pages/Portfolio/Portfolio"));
const PortfolioAdvancedEditor = lazy(() => import("./pages/Portfolio/PortfolioManager/PortfolioAdvancedEditor.jsx"));
const PortfolioManager = lazy(() => import("./pages/Portfolio/PortfolioManager/PortfolioManager"));
const PortfolioPreview = lazy(() => import("./pages/Portfolio/PortfolioPreview/PortfolioPreview"));
const PublicPortfolio = lazy(() => import("./pages/Portfolio/PortfolioPublic/PortfolioPublic"));
const PortfolioPublicRoute = lazy(() => import("./pages/Portfolio/PortfolioPublic/PortfolioPublicRoute.jsx"));
const Projects = lazy(() => import("./pages/Projects/Projects"));
const Experience = lazy(() => import("./pages/Experience/Experience"));
const Education = lazy(() => import("./pages/Education/Education"));
const Training = lazy(() => import("./pages/Training/Training"));
const Skills = lazy(() => import("./pages/skills/Skills"));
const Resumes = lazy(() => import("./pages/Resumes/Resumes"));
const ResumeManager = lazy(() => import("./pages/Resumes/ResumeManager.jsx"));
const ResumeEditor = lazy(() => import("./pages/Resumes/ResumeManager.jsx").then(m => ({default:m.ResumeEditor})));
const Profile = lazy(() => import("./pages/Profile/Profile"));
const Certifications = lazy(() => import("./pages/Certifications/Certifications"));
const Settings = lazy(() => import("./pages/Settings/Settings"));

/*
 * =========================================
 * Projects Route Integration
 * =========================================
 */

function ProjectsRoute() {
  const { skills, isLoading: areSkillsLoading } = useSkillData();

  const { experiences, isLoading: areExperiencesLoading } = useExperienceData();

  const { educationRecords, isLoading: isEducationLoading } =
    useEducationData();

  const { trainingRecords, isLoading: isTrainingLoading } = useTrainingData();

  const { certifications, isLoading: areCertificationsLoading } =
    useCertificationData();

  const relationshipCollections = useMemo(
    () => ({
      skills: Array.isArray(skills) ? skills : [],

      experiences: Array.isArray(experiences) ? experiences : [],

      educationRecords: Array.isArray(educationRecords) ? educationRecords : [],

      trainingRecords: Array.isArray(trainingRecords) ? trainingRecords : [],

      certifications: Array.isArray(certifications) ? certifications : [],

      isLoading:
        areSkillsLoading ||
        areExperiencesLoading ||
        isEducationLoading ||
        isTrainingLoading ||
        areCertificationsLoading,
    }),
    [
      skills,
      experiences,
      educationRecords,
      trainingRecords,
      certifications,
      areSkillsLoading,
      areExperiencesLoading,
      isEducationLoading,
      isTrainingLoading,
      areCertificationsLoading,
    ],
  );

  return <Projects relationshipCollections={relationshipCollections} />;
}

/*
 * =========================================
 * Application
 * =========================================
 */

function App() {
  const routes = useRoutes([
    /*
     * =====================================
     * Public Home
     * =====================================
     */

    {
      path: "/",
      element: <PublicLayout />,

      children: [
        {
          index: true,
          element: <Home />,
        },

        {
          path: "about",
          element: <About />,
        },

        {
          path: "how-it-works",
          element: <HowItWorks />,
        },

        {
          path: "opportunities",
          element: <Opportunities />,
        },

        {
          path: "support",
          element: <Support />,
        },

        {
          path: "contact",
          element: <Contact />,
        },

        {
          path: "privacy",
          element: <Privacy />,
        },

        {
          path: "terms",
          element: <Terms />,
        },

        {
          path: "*",
          element: <NotFound />,
        },
      ],
    },

    /*
     * =====================================
     * Authentication Routes
     * =====================================
     */

    {
      path: "auth/forgot-password",
      element: <AuthLayout />,
      children: [{ index: true, element: <PasswordRecovery /> }],
    },
    {
      element: <GuestRoute />,

      children: [
        {
          path: "auth",

          element: <AuthLayout />,

          children: [
            {
              index: true,

              element: <Navigate to="/auth/login" replace />,
            },

            {
              path: "login",
              element: <Login />,
            },

            {
              path: "login/verify",
              element: <LoginVerify />,
            },

            {
              path: "register",
              element: <Register />,
            },

            {
              path: "register/verify",
              element: <RegisterVerify />,
            },

            {
              path: "set-password",
              element: <SetPassword />,
            },
          ],
        },
      ],
    },

    /*
     * =====================================
     * Protected Application
     * =====================================
     */

    {
      element: <ProtectedRoute />,

      children: [
        {
          element: <DashboardLayout />,

          children: [
            {
              path: "dashboard",
              element: <Dashboard />,
            },

            {
              path: "portfolio",
              element: <PortfolioManager />,
            },

            {
              path: "portfolio/manage",
              element: <Navigate to="/portfolio" replace />,
            },
            { path: "portfolio/manage/:portfolioId/edit", element: <PortfolioAdvancedEditor /> },
            { path: "portfolio/manage/create", element: <PortfolioAdvancedEditor /> },
            { path: "portfolio/manage/:portfolioId/preview", element: <PortfolioAdvancedEditor previewOnly /> },
            { path: "portfolio/legacy", element: <Portfolio /> },

            {
              path: "projects",
              element: <ProjectsRoute />,
            },

            {
              path: "experience",
              element: <Experience />,
            },

            {
              path: "education",
              element: <Education />,
            },

            {
              path: "training",
              element: <Training />,
            },

            {
              path: "skills",
              element: <Skills />,
            },

            {
              path: "resumes",
              element: <ResumeManager />,
            },
            {
              path: "resumes/manage/create", element: <ResumeEditor /> }, { path: "resumes/manage/:resumeId/edit", element: <ResumeEditor /> }, { path: "resumes/legacy",
              element: <Resumes />,
            },

            {
              path: "profile",
              element: <Profile />,
            },

            {
              path: "certifications",
              element: <Certifications />,
            },

            {
              path: "settings",
              element: <Settings />,
            },
          ],
        },

        /*
         * Preview contains private draft
         * information and must be protected,
         * but does not use DashboardLayout.
         */

        {
          path: "portfolio/preview",
          element: <PortfolioPreview />,
        },
      ],
    },

    /*
     * =====================================
     * Public Portfolio
     * =====================================
     */

    {
      path: "/portfolio/:username/:portfolioSlug",

      element: <PublicPortfolio />,
    },

    {
      path: "/g/:portfolioSlug",
      element: <PortfolioPublicRoute provider="g" />,
    },

    {
      path: "/y/:portfolioSlug",
      element: <PortfolioPublicRoute provider="y" />,
    },

    {
      path: "/i/:portfolioSlug",
      element: <PortfolioPublicRoute provider="i" />,
    },

    {
      path: "/o/:portfolioSlug",
      element: <PortfolioPublicRoute provider="o" />,
    },

    { path: "/g/:portfolioSlug/projects/:projectKey", element: <PortfolioPublicRoute provider="g" /> },
    { path: "/y/:portfolioSlug/projects/:projectKey", element: <PortfolioPublicRoute provider="y" /> },
    { path: "/i/:portfolioSlug/projects/:projectKey", element: <PortfolioPublicRoute provider="i" /> },
    { path: "/o/:portfolioSlug/projects/:projectKey", element: <PortfolioPublicRoute provider="o" /> },
    { path: "/:portfolioSlug/projects/:projectKey", element: <PortfolioPublicRoute /> },
    {
      path: "/:portfolioSlug",
      element: <PortfolioPublicRoute />,
    },
  ]);

  return (
    <Suspense fallback={<div role="status" aria-live="polite" style={{ padding: "2rem", textAlign: "center" }}>Loading page...</div>}>
      {routes}
    </Suspense>
  );
}

export default App;

import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import ConnectPage from "./pages/micro-site/ConnectPage";
import CybersecurityPage from "./pages/micro-site/CybersecurityPage";
import DigitalCorePage from "./pages/micro-site/DigitalCorePage";
import FinancePage from "./pages/micro-site/FinancePage";
import IndustryEnterprisePage from "./pages/micro-site/IndustryEnterprisePage";
import LearnPage from "./pages/micro-site/LearnPage";
import MicroSitePage from "./pages/micro-site";
import SongPage from "./pages/micro-site/SongPage";
import SupplyChainEngineeringPage from "./pages/micro-site/SupplyChainEngineeringPage";
import WhyReinventionPage from "./pages/micro-site/WhyReinventionPage";
import { ROUTE_PATHS } from "./router/routes";

const App: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={ROUTE_PATHS.MICROSITE} replace />} />
      <Route path={ROUTE_PATHS.MICROSITE} element={<MicroSitePage />} />
      <Route path={ROUTE_PATHS.EXPLORE_DIGITAL_CORE} element={<DigitalCorePage />} />
      <Route path={ROUTE_PATHS.EXPLORE_CYBERSECURITY} element={<CybersecurityPage />} />
      <Route path={ROUTE_PATHS.EXPLORE_FINANCE} element={<FinancePage />} />
      <Route
        path={ROUTE_PATHS.EXPLORE_INDUSTRY_ENTERPRISE}
        element={<IndustryEnterprisePage />}
      />
      <Route path={ROUTE_PATHS.EXPLORE_SUPPLY_CHAIN} element={<SupplyChainEngineeringPage />} />
      <Route path={ROUTE_PATHS.EXPLORE_SONG} element={<SongPage />} />
      <Route path={ROUTE_PATHS.WHY_REINVENTION_AI} element={<WhyReinventionPage />} />
      <Route path={ROUTE_PATHS.LEARN} element={<LearnPage />} />
      <Route path={ROUTE_PATHS.CONNECT} element={<ConnectPage />} />
      <Route path="*" element={<Navigate to={ROUTE_PATHS.MICROSITE} replace />} />
    </Routes>
  );
};

export default App;

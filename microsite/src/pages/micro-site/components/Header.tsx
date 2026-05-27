import React from "react";
import { Link, useLocation } from "react-router-dom";
import { img } from "../../../utils/assets";
import { useTheme } from "../../../contexts/ThemeProvider";
import { ROUTE_PATHS } from "../../../router/routes";

interface HeaderProps {
  isScrolled?: boolean;
  className?: string;
}

const Header: React.FC<HeaderProps> = ({ isScrolled = false, className }) => {
  const { mode } = useTheme();
  const location = useLocation();
  const [showExploreDropdown, setShowExploreDropdown] = React.useState(false);

  const isHome = location.pathname === ROUTE_PATHS.MICROSITE;
  const isExplore = location.pathname.startsWith("/explore");
  const isWhyReinvention =
    location.pathname === ROUTE_PATHS.WHY_REINVENTION_AI;

  const exploreOptions = [
    { label: "Digital Core", path: ROUTE_PATHS.EXPLORE_DIGITAL_CORE },
    { label: "Cybersecurity", path: ROUTE_PATHS.EXPLORE_CYBERSECURITY },
    { label: "Finance", path: ROUTE_PATHS.EXPLORE_FINANCE },
    { label: "Industry & Enterprise", path: ROUTE_PATHS.EXPLORE_INDUSTRY_ENTERPRISE },
    { label: "Supply Chain & Engineering", path: ROUTE_PATHS.EXPLORE_SUPPLY_CHAIN },
    { label: "Song", path: ROUTE_PATHS.EXPLORE_SONG },
  ];

  return (
    <header className={["microsite-header", isScrolled ? "scrolled" : "", className].filter(Boolean).join(" ")}>
      <div className="container microsite-header-inner py-4">
        <Link to={ROUTE_PATHS.MICROSITE} className="microsite-brand-link flex items-center gap-2">
          <img
            src={mode === "dark" ? img("re-ai-full-logo-dark.svg") : img("re-ai-full-logo.svg")}
            alt="REINVENTION.AI"
            className="h-5 w-auto"
          />
        </Link>
        <nav className="microsite-nav flex items-center gap-8" aria-label="Primary">
          <Link
            to={ROUTE_PATHS.MICROSITE}
            className={isHome ? "active" : ""}
          >
            Home
          </Link>

          {/* Explore Dropdown */}
          <div
            className="microsite-explore-dropdown relative group inline-flex items-center"
            onMouseEnter={() => setShowExploreDropdown(true)}
            onMouseLeave={() => setShowExploreDropdown(false)}
          >
            <a
              href="#explore"
              className={isExplore ? "active flex items-center gap-1" : "flex items-center gap-1"}
              onClick={(e) => e.preventDefault()}
            >
              Explore
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                style={{ flexShrink: 0 }}
              >
                <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>

            {/* Dropdown Menu */}
            {showExploreDropdown && (
              <div className="microsite-explore-dropdown-menu absolute left-0 top-full pt-2 w-56 z-50">
                <div className="bg-white dark:bg-gray-900 rounded" style={{ boxShadow: "0 4px 16px rgba(0,0,0,0.10)" }}>
                  {exploreOptions.map((option) => (
                    <Link
                      key={option.path}
                      to={option.path}
                      className="microsite-explore-dropdown-item block px-4 py-2 text-sm text-gray-700 dark:text-gray-300 first:rounded-t last:rounded-b"
                    >
                      {option.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <Link to={ROUTE_PATHS.WHY_REINVENTION_AI} className={isWhyReinvention ? "active" : ""}>
            Why Reinvention.ai
          </Link>
          <Link to={ROUTE_PATHS.LEARN} className={location.pathname === ROUTE_PATHS.LEARN ? "active" : ""}>
            Learn
          </Link>
        </nav>
        <div className="microsite-header-cta">
          <Link
            to={ROUTE_PATHS.CONNECT}
            className="microsite-connect-btn rounded-sm border border-[#46AFB8] text-black font-medium hover:bg-primary hover:text-white transition-colors"
          >
            Let's Connect
          </Link>
        </div>
      </div>
    </header>
  );
};

export default Header;

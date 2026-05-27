import React from "react";
import Header from "./components/Header";
import Footer from "./components/Footer";
import IntroBlock from "./components/IntroBlock";
import { learnBackgroundImageSrc } from "./explorePageData.shared";
import "./microSite.css";

type TutorialLevel = "Intro" | "Practitioner" | "Advanced";

interface Tutorial {
  id: number;
  title: string;
  category: string;
  level: TutorialLevel;
  duration: string;
  author: string;
  views: string;
  published: string;
  thumbnail: string;
}

const TUTORIALS: Tutorial[] = [
  { id: 1, title: "What is Reinvention.AI? A 6-minute primer", category: "FOUNDATIONS", level: "Intro", duration: "6:12", author: "Platform Team", views: "12.4K views", published: "2d ago", thumbnail: "https://images.unsplash.com/photo-1531297484001-80022131f5a1?w=600&q=80" },
  { id: 2, title: "The four Co-* modes: Think, Create, Execute, Improve", category: "FOUNDATIONS", level: "Practitioner", duration: "11:48", author: "Industry Lead", views: "4.2K views", published: "1mo ago", thumbnail: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=600&q=80" },
  { id: 3, title: "Why multi-model matters for enterprise", category: "FOUNDATIONS", level: "Advanced", duration: "9:07", author: "Platform Team", views: "2.9K views", published: "1w ago", thumbnail: "https://images.unsplash.com/photo-1486325212027-8081e485255e?w=600&q=80" },
  { id: 4, title: "Building agentic workflows end-to-end", category: "AGENTIC AI", level: "Practitioner", duration: "14:22", author: "Engineering Guild", views: "8.6K views", published: "5d ago", thumbnail: "https://images.unsplash.com/photo-1620712943543-bcc4688e7485?w=600&q=80" },
  { id: 5, title: "Model routing in practice", category: "AGENTIC AI", level: "Advanced", duration: "8:55", author: "ML Architecture", views: "3.8K views", published: "3w ago", thumbnail: "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&q=80" },
  { id: 6, title: "Canvas: your first project walkthrough", category: "FOUNDATIONS", level: "Intro", duration: "5:30", author: "Customer Success", views: "15.2K views", published: "4d ago", thumbnail: "https://images.unsplash.com/photo-1537432376769-00f5c2f4c8d2?w=600&q=80" },
  { id: 7, title: "Governance frameworks for AI deployments", category: "GOVERNANCE, TRUST & SECURITY", level: "Advanced", duration: "17:10", author: "Risk Office", views: "1.7K views", published: "2w ago", thumbnail: "https://images.unsplash.com/photo-1607799279861-4dd421887fb3?w=600&q=80" },
  { id: 8, title: "Industry use cases: Financial services", category: "INDUSTRY DEEP-DIVES", level: "Practitioner", duration: "12:44", author: "Industry Lead", views: "5.1K views", published: "6d ago", thumbnail: "https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?w=600&q=80" },
  { id: 9, title: "Live demo: Co-Execute in action", category: "HANDS-ON DEMOS", level: "Intro", duration: "7:18", author: "Demo Team", views: "9.4K views", published: "8d ago", thumbnail: "https://images.unsplash.com/photo-1542744094-24638eff58bb?w=600&q=80" },
  { id: 10, title: "Engineering & APIs: integration guide", category: "ENGINEERING & APIS", level: "Advanced", duration: "21:05", author: "Developer Relations", views: "2.1K views", published: "3d ago", thumbnail: "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&q=80" },
  { id: 11, title: "AI operating model for enterprise teams", category: "TALENT & OPERATING MODEL", level: "Practitioner", duration: "13:50", author: "Transformation Office", views: "3.6K views", published: "2mo ago", thumbnail: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600&q=80" },
  { id: 12, title: "Leadership strategy for AI transformation", category: "LEADERSHIP & STRATEGY", level: "Advanced", duration: "10:33", author: "Executive Forum", views: "1.9K views", published: "9d ago", thumbnail: "https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=600&q=80" },
];

const CATEGORIES = [
  "All",
  "Foundation",
  "Agentic AI",
  "Governance, Trust & Security",
  "Industry Deep-Dives",
  "Hands-on Demos",
  "Leadership & Strategy",
  "Engineering & APIs",
  "Talent & Operating Model",
];

const LEVELS: TutorialLevel[] = ["Intro", "Practitioner", "Advanced"];

const LearnPage: React.FC = () => {
  const [isHeaderScrolled, setIsHeaderScrolled] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [selectedCategories, setSelectedCategories] = React.useState<string[]>(["All"]);
  const [selectedLevels, setSelectedLevels] = React.useState<TutorialLevel[]>([]);
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");
  const [categoryOpen, setCategoryOpen] = React.useState(true);
  const [levelOpen, setLevelOpen] = React.useState(false);

  const activeFilterCount =
    (selectedCategories.includes("All") ? 0 : selectedCategories.length) +
    selectedLevels.length;

  const toggleCategory = (cat: string) => {
    if (cat === "All") {
      setSelectedCategories(["All"]);
      return;
    }
    setSelectedCategories((prev) => {
      const without = prev.filter((c) => c !== "All");
      return without.includes(cat)
        ? without.filter((c) => c !== cat) || ["All"]
        : [...without, cat];
    });
  };

  const toggleLevel = (level: TutorialLevel) => {
    setSelectedLevels((prev) =>
      prev.includes(level) ? prev.filter((l) => l !== level) : [...prev, level]
    );
  };

  const clearAll = () => {
    setSelectedCategories(["All"]);
    setSelectedLevels([]);
    setSearch("");
  };

  const filtered = TUTORIALS.filter((t) => {
    const matchesSearch =
      search.trim() === "" ||
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      t.category.toLowerCase().includes(search.toLowerCase());
    const matchesCategory =
      selectedCategories.includes("All") ||
      selectedCategories.some((c) => t.category.toLowerCase().includes(c.toLowerCase()));
    const matchesLevel =
      selectedLevels.length === 0 || selectedLevels.includes(t.level);
    return matchesSearch && matchesCategory && matchesLevel;
  });

  const handlePageScroll = (event: React.UIEvent<HTMLDivElement>) => {
    setIsHeaderScrolled(event.currentTarget.scrollTop > 0);
  };

  const learnBackgroundStyle: React.CSSProperties = {
    backgroundImage: `url(${learnBackgroundImageSrc})`,
    backgroundSize: "cover",
    backgroundRepeat: "no-repeat",
  };

  return (
    <div
      className="microsite-page min-h-screen bg-white dark:bg-gray-900 overflow-y-auto h-screen"
      onScroll={handlePageScroll}
    >
      <Header isScrolled={isHeaderScrolled} />
      <div className="digital-core-all-sections-bg" style={learnBackgroundStyle}>
        <main className="learn-page-main">
          <section className="learn-hero" aria-label="Learn page hero">
            {/* <div className="learn-hero-dots learn-hero-dots--left" aria-hidden="true" />
            <div className="learn-hero-dots learn-hero-dots--right" aria-hidden="true" />
            <div className="learn-hero-bg-glow" aria-hidden="true" /> */}
            <div className="learn-hero-inner">
              <IntroBlock
                align="center"
                title="Learn Reinvention.AI with hands-on tutorials"
                description={<>Build your skills through written guides and video lessons &mdash; from quick tasks to complex enterprise workflows and best practices.</>}
              />
            </div>
          </section>
        </main>
        <section className="learn-browser-section" aria-label="Tutorial browser">
        <aside className="learn-filter-sidebar" aria-label="Filters">
          <div className="learn-filter-header">
            <span className="learn-filter-title">Filter</span>
            {activeFilterCount > 0 && (
              <span className="learn-filter-count">{String(activeFilterCount).padStart(2, "0")}</span>
            )}
            {activeFilterCount > 0 && (
              <button type="button" className="learn-filter-clear" onClick={clearAll}>
                Clear all
              </button>
            )}
          </div>
          <hr className="learn-filter-divider" />

          {/* Category */}
          <div className="learn-filter-group">
            <button
              type="button"
              className="learn-filter-group-toggle"
              onClick={() => setCategoryOpen((v) => !v)}
              aria-expanded={categoryOpen}
            >
              <span className="learn-filter-group-label">
                CATEGORY
                {!selectedCategories.includes("All") && selectedCategories.length > 0 && (
                  <span className="learn-filter-group-badge">
                    {String(selectedCategories.length).padStart(2, "0")}
                  </span>
                )}
              </span>
              <span className="learn-filter-chevron" aria-hidden="true">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  className={categoryOpen ? "is-open" : ""}
                >
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {categoryOpen && (
              <ul className="learn-filter-options" role="list">
                {CATEGORIES.map((cat) => {
                  const checked =
                    cat === "All"
                      ? selectedCategories.includes("All")
                      : selectedCategories.includes(cat);
                  return (
                    <li key={cat}>
                      <label className="learn-filter-option">
                        <input
                          type="checkbox"
                          className="learn-filter-checkbox"
                          checked={checked}
                          onChange={() => toggleCategory(cat)}
                        />
                        <span>{cat}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <hr className="learn-filter-divider" />

          {/* Level */}
          <div className="learn-filter-group">
            <button
              type="button"
              className="learn-filter-group-toggle"
              onClick={() => setLevelOpen((v) => !v)}
              aria-expanded={levelOpen}
            >
              <span className="learn-filter-group-label">
                LEVEL
                {selectedLevels.length > 0 && (
                  <span className="learn-filter-group-badge">
                    {String(selectedLevels.length).padStart(2, "0")}
                  </span>
                )}
              </span>
              <span className="learn-filter-chevron" aria-hidden="true">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  className={levelOpen ? "is-open" : ""}
                >
                  <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
            </button>
            {levelOpen && (
              <ul className="learn-filter-options" role="list">
                {LEVELS.map((level) => (
                  <li key={level}>
                    <label className="learn-filter-option">
                      <input
                        type="checkbox"
                        className="learn-filter-checkbox"
                        checked={selectedLevels.includes(level)}
                        onChange={() => toggleLevel(level)}
                      />
                      <span>{level}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>

        <div className="learn-tutorial-panel">
          {/* Search + view toggle */}
          <div className="learn-panel-toolbar">
            <div className="learn-search-wrap">
              <svg className="learn-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="7" stroke="#9ca3af" strokeWidth="2" />
                <path d="M16.5 16.5L21 21" stroke="#9ca3af" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                className="learn-search-input"
                placeholder="Search Tutorials"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search tutorials"
              />
            </div>
            <div className="learn-view-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={`learn-view-btn${viewMode === "grid" ? " is-active" : ""}`}
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3" y="3" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.8" />
                  <rect x="14" y="3" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.8" />
                  <rect x="3" y="14" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.8" />
                  <rect x="14" y="14" width="7" height="7" rx="1.4" stroke="currentColor" strokeWidth="1.8" />
                </svg>
                Grid
              </button>
              <button
                type="button"
                className={`learn-view-btn${viewMode === "list" ? " is-active" : ""}`}
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="5" cy="6" r="1.4" fill="currentColor" />
                  <circle cx="5" cy="12" r="1.4" fill="currentColor" />
                  <circle cx="5" cy="18" r="1.4" fill="currentColor" />
                  <path d="M9 6h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M9 12h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <path d="M9 18h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                List
              </button>
            </div>
          </div>

          <p className="learn-result-count">{filtered.length} TUTORIALS</p>

          {/* Cards */}
          <div className={`learn-cards-grid${viewMode === "list" ? " is-list" : ""}`}>
            {filtered.map((t) => (
              <article key={t.id} className="learn-card">
                <div className="learn-card-thumb">
                  <img src={t.thumbnail} alt={t.title} loading="lazy" className="learn-card-img" />
                  {viewMode === "grid" && (
                    <>
                      <span className={`learn-card-badge learn-card-badge--${t.level.toLowerCase()}`}>{t.level}</span>
                      <span className="learn-card-duration">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
                          <path d="M12 7v5l3 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        {t.duration}
                      </span>
                    </>
                  )}
                </div>

                <div className="learn-card-body">
                  <h3 className="learn-card-title">{t.title}</h3>
                  {viewMode === "list" ? (
                    <div className="learn-card-list-meta">
                      <span className={`learn-card-badge learn-card-badge--${t.level.toLowerCase()}`}>{t.level}</span>
                      <span>{t.author}</span>
                      <span aria-hidden="true">&#8226;</span>
                      <span>{t.views}</span>
                      <span aria-hidden="true">&#8226;</span>
                      <span>{t.published}</span>
                    </div>
                  ) : (
                    <p className="learn-card-category">{t.category}</p>
                  )}
                </div>

                {viewMode === "list" && (
                  <div className="learn-card-side-meta" aria-label="Tutorial details">
                    <p className="learn-card-category">{t.category}</p>
                    <p className="learn-card-list-duration">{t.duration}</p>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
        </section>
      </div>

      <Footer />
    </div>
  );
};

export default LearnPage;

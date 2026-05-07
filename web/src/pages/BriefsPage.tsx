import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useListProjects } from '../api/session-api';
import TransparentSection from '../components/TransparentSection';
import { ROUTE_PATHS } from '../router/routes';

interface ProjectItem {
  id: string;
  title: string;
  description?: string;
}

// Shown when Canvas backend is unreachable locally (no VPN) so the UMP brief
// flow can still be tested end-to-end.
const DEV_MOCK_PROJECTS: ProjectItem[] = [
  { id: 'spring-2025', title: 'Spring 2025 Campaign', description: 'Global brand refresh' },
  { id: 'emea-q3', title: 'EMEA Q3 Launch', description: 'Product launch across EMEA' },
  { id: 'test-proj', title: 'Test Project', description: 'Local dev testing' },
];

export default function BriefsPage() {
  const navigate = useNavigate();
  const listProjects = useListProjects();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [inReview, setInReview] = useState<Set<string>>(new Set());

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const result = await listProjects();
        const mapped = result.all.map((p) => ({
          id: p.project_id,
          title: p.project_name ?? p.project_id,
          description: p.project_description ?? '',
        }));
        setProjects(mapped.length > 0 ? mapped : DEV_MOCK_PROJECTS);
      } catch {
        setProjects(DEV_MOCK_PROJECTS);
      } finally {
        setLoading(false);
      }
    };
    void fetchProjects();
  }, [listProjects]);

  // Read localStorage for brief review status (written by UmpBriefEditPage on submit)
  useEffect(() => {
    const ids = new Set<string>();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('ump:brief:') && localStorage.getItem(key) === 'InReview') {
        ids.add(key.replace('ump:brief:', ''));
      }
    }
    setInReview(ids);
  }, []);

  return (
    <TransparentSection className="px-8 py-8 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <span className="text-2xl">✦</span>
          <h1 className="text-2xl font-semibold text-[#1b203c]">Briefs</h1>
        </div>
        <p className="text-[14px] text-[#75787a] ml-9">
          Select a project to create an AI-drafted campaign brief.
        </p>
      </div>

      {loading && <div className="text-[14px] text-[#75787a]">Loading projects…</div>}

      {!loading && projects.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {projects.map((project) => (
            <button
              key={project.id}
              type="button"
              onClick={() =>
                navigate(`${ROUTE_PATHS.HOME}/projects/${project.id}/brief/new`)
              }
              className="text-left bg-white border border-[#e1e6ea] rounded-2xl px-5 py-4 hover:border-[rgba(89,192,183,0.5)] hover:shadow-sm transition group"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[rgba(89,192,183,0.12)] text-base">
                    ✦
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-medium text-[#1b203c] truncate">
                        {project.title}
                      </span>
                      {inReview.has(project.id) && (
                        <span className="shrink-0 px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full text-[11px] font-medium">
                          In Review
                        </span>
                      )}
                    </div>
                    {project.description && (
                      <div className="text-[12px] text-[#75787a] line-clamp-1 mt-0.5">
                        {project.description}
                      </div>
                    )}
                  </div>
                </div>
                <span className="shrink-0 text-[#59c0b7] text-[12px] font-medium opacity-0 group-hover:opacity-100 transition mt-0.5 whitespace-nowrap">
                  {inReview.has(project.id) ? 'View Brief →' : 'Create Brief →'}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </TransparentSection>
  );
}

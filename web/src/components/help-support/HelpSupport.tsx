import React from 'react';

const HELP_MATERIAL_FILES = import.meta.glob('/public/help&support/*', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

type HelpMaterialRow = {
  fileName: string;
  title: string;
  href: string;
  typeLabel: string;
  publishedOn: string;
};

const formatPublishedOn = (value: Date) => {
  const day = String(value.getDate()).padStart(2, '0');
  const month = value.toLocaleString('en-US', { month: 'short' });
  const year = String(value.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
};

const HELP_MATERIAL_ROWS: HelpMaterialRow[] = Object.entries(HELP_MATERIAL_FILES)
  .map(([path, href]) => {
    const fileName = path.split('/').pop() ?? '';
    const extension = fileName.includes('.')
      ? fileName.split('.').pop()?.toLowerCase() ?? ''
      : '';
    const title = fileName.replace(/\.[^.]+$/, '');
    const typeLabel = extension === 'pdf' ? 'PDF' : extension === 'mp4' ? 'Video' : 'File';

    return {
      fileName,
      title,
      href,
      typeLabel,
      publishedOn: formatPublishedOn(new Date()),
    };
  })
  .sort((a, b) => a.fileName.localeCompare(b.fileName));

type InfoCardProps = {
  title: string;
  children: React.ReactNode;
};

const InfoCard: React.FC<InfoCardProps> = ({ title, children }) => {
  return (
    <section className="rounded-[var(--radius-xl)] border border-[var(--color-border-default)] bg-[var(--color-bg-default)] p-[var(--spacing-xl)] shadow-[var(--shadow-card)]">
      <h2 className="text-[20px] leading-[28px] font-medium text-[var(--color-primary)]">
        {title}
      </h2>
      <div className="mt-[var(--spacing-sm)] text-[var(--font-size-body-sm)] leading-[24px] text-[var(--color-text-secondary)]">
        {children}
      </div>
    </section>
  );
};

const HelpSupport: React.FC = () => {
  return (
    <section className="h-full min-h-0 w-full overflow-hidden rounded-[var(--radius-2xl)] border border-[var(--color-border-light)] bg-[var(--color-bg-panel)]">
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1">
          <aside className="w-[14rem] border-r border-[var(--color-accent-gold-dark)] bg-[var(--color-bg-white)]">
            <button
              type="button"
              className="w-full bg-[var(--color-primary)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-left text-[var(--font-size-body-lg)] font-medium leading-[var(--font-line-height-body-lg)] text-[var(--color-text-inverse)]"
            >
              Home
            </button>
          </aside>

          <main className="flex-1 overflow-y-auto px-[var(--spacing-32)] py-[var(--spacing-24)]">
            <h1 className="text-[var(--font-size-h1)] font-medium leading-[40px] text-[var(--color-primary)]">
              Welcome to Reinvention AI
            </h1>

            <div className="mt-[var(--spacing-24)] grid grid-cols-1 gap-[var(--spacing-20)] xl:grid-cols-2">
              <InfoCard title="Best Practices">
                <ul className="list-disc space-y-[var(--spacing-8)] pl-[var(--spacing-20)]">
                  <li>
                    Use Google Chrome for a better viewing experience.
                  </li>
                  <li>
                    Refresh your browser if page assets do not load as expected.
                  </li>
                </ul>
              </InfoCard>
              <InfoCard title="Latest News">
                <p>Share latest release notes, feature announcements, and updates here.</p>
              </InfoCard>
            </div>

            <section className="mt-[var(--spacing-24)] rounded-[var(--radius-xl)] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] p-[var(--spacing-xl)] shadow-[var(--shadow-card)]">
              <h2 className="text-[20px] leading-[28px] font-medium text-[var(--color-primary)]">
                Blog Space
              </h2>
              <div className="mt-[var(--spacing-md)] space-y-[var(--spacing-sm)] text-[var(--font-size-body-sm)] leading-[24px] text-[var(--color-text-secondary)]">
                <p>
                  Reinvention.AI is an AI-model agnostic enterprise execution platform designed to connect strategy to execution.
                </p>
                <p>
                  Use this blog area to publish thought leadership, implementation updates, and guidance for teams.
                </p>
                <p>
                  Add long-form content, link references, and internal announcements as needed.
                </p>
              </div>
            </section>

            <section className="mt-[var(--spacing-24)] rounded-[var(--radius-xl)] border border-[var(--color-border-default)] bg-[var(--color-bg-white)] p-[var(--spacing-xl)] shadow-[var(--shadow-card)]">
              <h2 className="text-[20px] leading-[28px] font-medium text-[var(--color-primary)]">
                Reinvention.AI User Guide
              </h2>

              <div className="mt-[var(--spacing-md)] overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--color-border-default)]">
                <table className="min-w-full border-collapse text-left">
                  <thead className="bg-[var(--color-accent-gold-light)]">
                    <tr>
                      <th className="w-[9rem] border-b border-r border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)] font-medium text-[var(--color-text-primary)]">
                        Type
                      </th>
                      <th className="border-b border-r border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)] font-medium text-[var(--color-text-primary)]">
                        Title
                      </th>
                      <th className="w-[10rem] border-b border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)] font-medium text-[var(--color-text-primary)]">
                        Published On
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {HELP_MATERIAL_ROWS.length === 0 ? (
                      <tr>
                        <td
                          colSpan={3}
                          className="px-[var(--spacing-md)] py-[var(--spacing-md)] text-[var(--font-size-body-sm)] text-[var(--color-text-secondary)]"
                        >
                          No help materials available.
                        </td>
                      </tr>
                    ) : (
                      HELP_MATERIAL_ROWS.map((row) => (
                        <tr key={row.fileName} className="bg-[var(--color-bg-default)]">
                          <td className="border-b border-r border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)] text-[var(--color-text-secondary)]">
                            {row.typeLabel}
                          </td>
                          <td className="border-b border-r border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)]">
                            <a
                              className="text-[var(--color-primary)] underline decoration-[var(--color-primary)] underline-offset-2"
                              href={row.href}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {row.title}
                            </a>
                          </td>
                          <td className="border-b border-[var(--color-border-default)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-[var(--font-size-body-sm)] text-[var(--color-text-secondary)]">
                            {row.publishedOn}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
        </div>

        <footer className="bg-[var(--color-primary)] px-[var(--spacing-md)] py-[var(--spacing-sm)] text-center text-[var(--font-size-body-sm)] leading-[var(--font-line-height-body-lg)] text-[var(--color-text-inverse)]">
          Copyright 2026 Accenture. All rights reserved. Accenture Confidential. For internal use only.
        </footer>
      </div>
    </section>
  );
};

export default HelpSupport;

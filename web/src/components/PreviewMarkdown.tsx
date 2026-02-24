import 'github-markdown-css/github-markdown.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import remarkGfm from 'remark-gfm';

import { useGetAgentPreviewInMarkdown } from '../api/session-api';
import { useStepProgress } from '../contexts/StepProgressContext';
import '../styles/PreviewMarkdown.scss';

// interface PreviewStepInMarkdownProps {
//   stepUuid: string;
// }

interface Heading {
  id: string;
  text: string;
  level: number;
}

const dummyMarkdown = `# Sample Markdown Content

This is a sample markdown content to demonstrate the preview component.
## 1.1 Section 1
- Item 1
- Item 2
- Item 3    
## 1.2 Section 2
\`\`\`javascript
function greet(name) {
  return 'Hello, ' + name + '!';
}
\`\`\`


# Generate PPT API

Generate a PowerPoint presentation from a conversation.

## Endpoint

\`\`\`
POST /generate-ppt
\`\`\`

## Description
This endpoint generates a PowerPoint (.pptx) file based on the conversation history of a specific chat session within a project.

## Request Parameters

- **project_id** (UUID, required): The unique identifier of the project.
- **chat_id** (UUID, required): The unique identifier of the chat session.
- **Authorization** (header, required): Bearer token for authentication.

## Response

- **200 OK**: Returns a JSON object describing the generated PPT file (see \`GeneratePPTResponse\` model).
- **400 Bad Request**: If validation fails (e.g., invalid project or chat ID).
- **500 Internal Server Error**: If PPT generation fails due to a server error.

## Request Example

\`\`\`http
POST /generate-ppt?project_id=<project-uuid>&chat_id=<chat-uuid>
Authorization: Bearer <token>
\`\`\`

## Response Example

\`\`\`json
{
  "ppt_url": "https://yourdomain.com/path/to/generated.pptx",
  "message": "PPT generated successfully"
}
\`\`\`

`;

// const PreviewMarkdown: React.FC<PreviewStepInMarkdownProps> = ({ stepUuid }) => {
const PreviewMarkdown: React.FC = () => {
  const [apiMarkdown, _setApiMarkdown] = useState<string | null>(dummyMarkdown);
  //   const [apiMarkdown, setApiMarkdown] = useState<string | null>(
  //     '# Application Inventory Overview\n\n**Total Applications:** 19 | **Total Annual Cost:** $11.4M | **Average Cost per App:** $599K\n\n| App ID | Application Name | Domain | Annual Cost (USD) |\n|--------|-----------------|--------|-------------------|\n| APP-001 | Case Mgmt Service | Customer Service | $315,514 |\n| APP-002 | Change Control Service | Engineering | $130,707 |\n| APP-003 | DevOps Service | Integration & Platform | $829,201 |\n| APP-004 | Knowledge Base Service | Customer Service | $620,555 |\n| APP-005 | AP/Invoice Service | Finance | $415,544 |\n| APP-006 | Contact Center Service | Customer Service | $779,963 |\n| APP-007 | iPaaS Service | Integration & Platform | $899,245 |\n| APP-008 | Plant Scheduling Service | Manufacturing | $280,078 |\n| APP-009 | ITSM Service | IT Ops | $81,701 |\n| APP-010 | Tax Service | Finance | $1,006,116 |\n\n*Note: Showing top 10 of 19 applications. Remaining apps (APP-011 through APP-019) total $5.0M in additional annual costs.*\n\n## Key Insights\n\n- **Highest Cost Application:** PAM Service (APP-012) at $3.1M annually in Security domain\n- **Cost Distribution:** Integration & Platform ($1.7M), Customer Service ($1.7M), Finance ($1.4M), Manufacturing ($615K)\n- **Domain Spread:** Applications span 7 domains with Customer Service and Engineering having multiple instances\n\n## Recommendations\n\n1. **Cost Optimization:** Review PAM Service ($3.1M) and Tax Service ($1.0M) for potential rationalization or renegotiation\n2. **Portfolio Consolidation:** Multiple Change Control and DevOps services suggest consolidation opportunities\n3. **Lifecycle Management:** Address 4 "Aging" and 1 "End-of-Life" applications to reduce technical debt'
  //   );
  const [error, setError] = useState<string | null>(null);
  const [isFetchingPreview, setIsFetchingPreview] = useState(false);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const contentRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>('');

  const getAgentPreviewInMarkdown = useGetAgentPreviewInMarkdown();
  const { currentStepId } = useStepProgress();

  useEffect(() => {
    // console.log('PreviewMarkdown mounted with currentStepId :', currentStepId);
    if (!currentStepId) return;
    const fetchData = async () => {
      try {
        setIsFetchingPreview(true);
        setError(null);
        const markdown = await getAgentPreviewInMarkdown(currentStepId);
        // console.log('markdown >>>>', markdown);
        _setApiMarkdown(markdown);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load markdown');
      } finally {
        setIsFetchingPreview(false);
      }
    };
    fetchData();
  }, [currentStepId, getAgentPreviewInMarkdown]);

  const collectHeadings = useCallback(() => {
    if (!contentRef.current) return;
    const elements =
      contentRef.current.querySelectorAll<HTMLHeadingElement>('h1[id], h2[id], h3[id]');
    const newHeadings: Heading[] = [];
    elements.forEach((elem) => {
      newHeadings.push({
        id: elem.id,
        text: elem.textContent || '',
        level: Number(elem.tagName.substring(1)),
      });
    });
    setHeadings(newHeadings);
  }, []);

  useEffect(() => {
    collectHeadings();
  }, [apiMarkdown, collectHeadings]);

  // ✅ Scroll spy now listens to right section only
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;

    const handleScroll = () => {
      const scrollPosition = container.scrollTop + 100;
      const containerHeight = container.scrollHeight;
      const visibleHeight = container.clientHeight;
      const isNearBottom = container.scrollTop + visibleHeight >= containerHeight - 20;

      let currentId = '';

      for (const heading of headings) {
        const elem = document.getElementById(heading.id);
        if (elem && elem.offsetTop <= scrollPosition) {
          currentId = heading.id;
        }
      }

      if (isNearBottom && headings.length > 0) {
        currentId = headings[headings.length - 1].id;
      }

      if (currentId !== activeId) {
        setActiveId(currentId);
      }
    };

    container.addEventListener('scroll', handleScroll);
    return () => container.removeEventListener('scroll', handleScroll);
  }, [headings, activeId]);

  const scrollToHeading = (id: string) => {
    const container = contentRef.current;
    const elem = document.getElementById(id);
    if (container && elem) {
      container.scrollTo({
        top: elem.offsetTop - 20,
        behavior: 'smooth',
      });
    }
  };

  if (isFetchingPreview) {
    return (
      <div className="md-preview-loading">
        <span>Loading markdown...</span>
      </div>
    );
  }
  if (error) {
    return (
      <div className="md-preview-error">
        <h4>Markdown failed</h4>
        <p>{error}</p>
        <small>Select another step or try again later.</small>
      </div>
    );
  }
  if (!currentStepId || !apiMarkdown) {
    return (
      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-10">
        <div className="font-graphik font-normal text-[14px] flex items-center gap-2 rounded-lg border border-[#D9A43945] bg-[#FFFBF2] px-4 py-8 text-[#1D163D] w-full justify-center">
          <span className="text-xl leading-none" aria-hidden>
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g clipPath="url(#clip0_3401_10797)">
                <path
                  d="M9 6.00006L9 9.00006M9 12.0001L8.9925 12.0001M15.75 12.044L15.75 5.95614C15.75 5.69916 15.75 5.57067 15.7121 5.45607C15.6786 5.35469 15.6239 5.26163 15.5515 5.18311C15.4697 5.09436 15.3574 5.03196 15.1328 4.90715L9.58277 1.82382C9.37007 1.70565 9.26372 1.64657 9.15109 1.62341C9.05141 1.6029 8.9486 1.6029 8.84891 1.62341C8.73629 1.64657 8.62993 1.70565 8.41723 1.82382L2.86723 4.90715C2.64259 5.03196 2.53027 5.09436 2.44848 5.18311C2.37612 5.26163 2.32136 5.35469 2.28786 5.45607C2.25 5.57067 2.25 5.69916 2.25 5.95614L2.25 12.044C2.25 12.301 2.25 12.4294 2.28786 12.544C2.32136 12.6454 2.37612 12.7385 2.44848 12.817C2.53027 12.9058 2.64259 12.9682 2.86723 13.093L8.41723 16.1763C8.62993 16.2945 8.73628 16.3535 8.84891 16.3767C8.9486 16.3972 9.05141 16.3972 9.15109 16.3767C9.26372 16.3535 9.37007 16.2945 9.58277 16.1763L15.1328 13.093C15.3574 12.9682 15.4697 12.9058 15.5515 12.817C15.6239 12.7385 15.6786 12.6454 15.7121 12.544C15.75 12.4294 15.75 12.301 15.75 12.044Z"
                  stroke="#D9A439"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
              <defs>
                <clipPath id="clip0_3401_10797">
                  <rect
                    width="18"
                    height="18"
                    fill="white"
                    transform="translate(18 18) rotate(-180)"
                  />
                </clipPath>
              </defs>
            </svg>
          </span>
          <span className="text-base">No content has been generated yet</span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-hidden px-4">
      <div className="grid grid-cols-12 gap-4 h-full">
        {/* Sidebar */}
        <aside className="col-span-3 border-r border-gray-100 pr-4 h-full min-h-0 flex flex-col">
          <div className="md-toc-title">Table of Contents</div>

          <nav className="flex-1 min-h-0 overflow-y-auto">
            <ul className="md-preview-toc-list">
              {headings.map(({ id, text, level }) => (
                <li
                  key={id}
                  className="md-preview-toc-item"
                  style={{ marginLeft: (level - 1) * 16 }}
                >
                  <button
                    onClick={() => scrollToHeading(id)}
                    className={
                      'flex items-center justify-between w-full py-1 text-left md-preview-toc-btn' +
                      (id === activeId ? ' active' : '')
                    }
                  >
                    <span className="truncate">{text}</span>
                    {id === activeId && (
                      <span className="md-preview-toc-arrow">
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 16 16"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            d="M2.6665 7.9601H13.3332M13.3332 7.9601L9.33317 3.98047M13.3332 7.9601L9.33317 11.9397"
                            stroke="#74777A"
                            strokeWidth="1.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Main Content (Scrollable) */}
        <main
          ref={contentRef}
          className="col-span-9 pl-4 overflow-y-auto h-full md-preview-markdown markdown-body"
        >
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize, rehypeSlug]}>
            {apiMarkdown}
          </ReactMarkdown>
        </main>
      </div>
    </div>
  );
};

export default PreviewMarkdown;

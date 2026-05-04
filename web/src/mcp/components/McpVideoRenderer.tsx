import React from "react";

const toYouTubeEmbedUrl = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    let videoId: string | null = null;

    if (parsed.hostname.includes("youtu.be")) {
      videoId = parsed.pathname.replace("/", "").trim();
    } else if (
      parsed.hostname.includes("youtube.com") ||
      parsed.hostname.includes("www.youtube.com") ||
      parsed.hostname.includes("m.youtube.com")
    ) {
      videoId = parsed.searchParams.get("v");
      if (!videoId && parsed.pathname.startsWith("/shorts/")) {
        videoId = parsed.pathname.replace("/shorts/", "").split("/")[0] || null;
      }
      if (!videoId && parsed.pathname.startsWith("/embed/")) {
        videoId = parsed.pathname.replace("/embed/", "").split("/")[0] || null;
      }
    }

    if (!videoId) {
      return null;
    }

    return `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`;
  } catch {
    return null;
  }
};

export interface VideoItem {
  heading?: string;
  url: string;
}

export interface McpVideoRendererProps {
  title?: string;
  videos: VideoItem[];
}

/**
 * Renders a list of videos (each with an optional heading) from a
 * `videoRenderer` MCP UI payload.
 *
 * Payload shape:
 * ```json
 * {
 *   "responseType": "ui",
 *   "uiKind": "videoRenderer",
 *   "title": "Angular Framework Learning",
 *   "data": {
 *     "videos": [
 *       { "heading": "Introduction to Angular", "url": "https://..." },
 *       { "heading": "Angular Components Deep Dive", "url": "https://..." }
 *     ]
 *   }
 * }
 * ```
 */
export function renderMcpVideoRenderer(
  title: string | undefined,
  videos: VideoItem[],
): React.ReactElement {
  return <McpVideoRenderer title={title} videos={videos} />;
}

export const McpVideoRenderer: React.FC<McpVideoRendererProps> = ({
  title,
  videos,
}) => {
  if (!videos || videos.length === 0) {
    return (
      <div className="mcp-video-renderer mcp-video-renderer--empty">
        No videos available.
      </div>
    );
  }

  return (
    <div className="mcp-video-renderer">
      {title && (
        <h2 className="mcp-video-renderer__title text-base font-semibold mb-3">
          {title}
        </h2>
      )}
      <ul className="mcp-video-renderer__list flex flex-col gap-4 list-none p-0 m-0">
        {videos.map((video, index) => {
          const embedUrl = toYouTubeEmbedUrl(video.url);
          return (
            <li key={`${video.url}-${index}`} className="mcp-video-renderer__item">
              {video.heading && (
                <p className="mcp-video-renderer__heading text-sm font-medium mb-1">
                  {video.heading}
                </p>
              )}
              {embedUrl ? (
                <iframe
                  title={video.heading ?? `YouTube Video ${index + 1}`}
                  src={embedUrl}
                  className="mcp-video-renderer__iframe w-full rounded-md bg-black aspect-video border-0"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <>
                  {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                  <video
                    src={video.url}
                    controls
                    playsInline
                    preload="metadata"
                    className="mcp-video-renderer__video w-full rounded-md bg-black"
                    aria-label={video.heading ?? `Video ${index + 1}`}
                  />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

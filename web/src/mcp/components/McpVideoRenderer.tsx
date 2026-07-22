import React from "react";

export type RenderableVideoSource =
  | { kind: "youtube"; embedUrl: string }
  | { kind: "file" };

const VIDEO_FILE_EXTENSIONS = [
  ".mp4",
  ".webm",
  ".ogg",
  ".mov",
  ".avi",
  ".mkv",
  ".flv",
  ".wmv",
];

// Matches common YouTube URL variants with or without protocol/www.
const YOUTUBE_URL_REGEX =
  /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
]);

const normalizeHostname = (hostname: string): string =>
  hostname.toLowerCase().replace(/\.+$/, "");

const isAllowedYouTubeHost = (hostname: string): boolean =>
  ALLOWED_YOUTUBE_HOSTS.has(normalizeHostname(hostname));

const normalizeUrl = (url: string): string => {
  if (/^https?:\/\//i.test(url)) return url;
  if (/^www\./i.test(url)) return `https://${url}`;
  return url;
};

export const extractYouTubeUrl = (text: string): string | null => {
  const match = text.match(YOUTUBE_URL_REGEX);
  if (!match || !match[0]) return null;

  const candidate = normalizeUrl(match[0]);
  return /^https?:\/\//i.test(candidate) ? candidate : null;
};

export const toYouTubeEmbedUrl = (url: string): string | null => {
  const regexUrl = extractYouTubeUrl(url);
  if (regexUrl) {
    const match = regexUrl.match(YOUTUBE_URL_REGEX);
    const videoId = match?.[1] ?? null;
    if (videoId) {
      return `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`;
    }
  }

  try {
    const parsed = new URL(normalizeUrl(url));
    const hostname = normalizeHostname(parsed.hostname);
    let videoId: string | null = null;

    if (hostname === "youtu.be") {
      videoId = parsed.pathname.replace("/", "").trim();
    } else if (isAllowedYouTubeHost(hostname)) {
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

/** Returns true only for http/https URLs, blocking javascript:, data:, and other schemes. */
const isSafeHttpUrl = (url: string): boolean => /^https?:\/\//i.test(url);

export const getRenderableVideoSource = (
  url: string,
): RenderableVideoSource | null => {
  const embedUrl = toYouTubeEmbedUrl(url);
  if (embedUrl) {
    return { kind: "youtube", embedUrl };
  }

  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.toLowerCase();
    if (
      VIDEO_FILE_EXTENSIONS.some((extension) => pathname.endsWith(extension))
    ) {
      return { kind: "file" };
    }
  } catch {
    return null;
  }

  return null;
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
          const source = getRenderableVideoSource(video.url);
          return (
            <li
              key={`${video.url}-${index}`}
              className="mcp-video-renderer__item"
            >
              {video.heading && (
                <p className="mcp-video-renderer__heading text-sm font-medium mb-1">
                  {video.heading}
                </p>
              )}
              {source?.kind === "youtube" ? (
                <iframe
                  title={video.heading ?? `YouTube Video ${index + 1}`}
                  src={isSafeHttpUrl(source.embedUrl) ? source.embedUrl : ""}
                  className="mcp-video-renderer__iframe w-full rounded-md bg-black aspect-video border-0"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : source?.kind === "file" ? (
                <video
                  src={isSafeHttpUrl(video.url) ? video.url : ""}
                  controls
                  playsInline
                  preload="metadata"
                  className="mcp-video-renderer__video w-full rounded-md bg-black"
                  aria-label={video.heading ?? `Video ${index + 1}`}
                />
              ) : (
                <a
                  href={video.url}
                  className="markdown-a"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {video.heading ?? video.url}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

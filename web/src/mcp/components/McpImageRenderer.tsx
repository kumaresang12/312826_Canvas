import React from "react";

export interface ImageItem {
  heading?: string;
  url: string;
  alt?: string;
}

export interface McpImageRendererProps {
  title?: string;
  images: ImageItem[];
}

/** Returns true only for http/https URLs, blocking javascript:, data:, and other schemes. */
const isSafeHttpUrl = (url: string): boolean => /^https?:\/\//i.test(url);

export const McpImageRenderer: React.FC<McpImageRendererProps> = ({
  title,
  images,
}) => {
  if (!images || images.length === 0) {
    return (
      <div className="mcp-image-renderer mcp-image-renderer--empty">
        No images available.
      </div>
    );
  }

  return (
    <div className="mcp-image-renderer">
      {title && (
        <h2 className="mcp-image-renderer__title text-base font-semibold mb-3">
          {title}
        </h2>
      )}
      <ul className="mcp-image-renderer__list flex flex-col gap-4 list-none p-0 m-0">
        {images.map((image, index) => (
          <li key={`${image.url}-${index}`} className="mcp-image-renderer__item">
            {image.heading && (
              <p className="mcp-image-renderer__heading text-sm font-medium mb-1">
                {image.heading}
              </p>
            )}
            <img
              src={isSafeHttpUrl(image.url) ? image.url : undefined}
              alt={image.alt ?? image.heading ?? `Image ${index + 1}`}
              className="mcp-image-renderer__img w-full rounded-md object-contain"
            />
          </li>
        ))}
      </ul>
    </div>
  );
};

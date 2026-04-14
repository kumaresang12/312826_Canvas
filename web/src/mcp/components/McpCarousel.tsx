import React, { useCallback, useEffect, useState } from 'react';

import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '../../components/ui/carousel';

/** Nested group inside a slide (e.g. "Value Levers", "Processes") */
export interface CarouselChildGroup {
  category: string;
  items: string[];
}

/** A single slide representing one selected value driver */
export interface CarouselSlide {
  label: string;
  children?: CarouselChildGroup[];
}

export interface McpCarouselProps {
  /** Heading above the carousel */
  label?: string;
  name?: string;
  /** Slides to render (one per selected value driver) */
  slides: CarouselSlide[];
}

/**
 * McpCarousel – uses the shadcn Carousel (embla-carousel under the hood)
 * to display value levers & processes for selected value drivers.
 * Each selected checkbox produces its own carousel card / slide.
 */
export const McpCarousel: React.FC<McpCarouselProps> = ({
  label = '',
  name,
  slides,
}) => {
  const fieldLabel = label || name || '';
  const [current, setCurrent] = useState(0);
  const [api, setApi] = useState<CarouselApi>();

  const onSelect = useCallback(() => {
    if (!api) return;
    setCurrent(api.selectedScrollSnap());
  }, [api]);

  useEffect(() => {
    if (!api) return;
    onSelect();
    api.on('select', onSelect);
    return () => { api.off('select', onSelect); };
  }, [api, onSelect]);

  if (slides.length === 0) return null;

  return (
    <div className="mcp-carousel" aria-label={fieldLabel || 'Value drivers carousel'}>
      {fieldLabel && (
        <div className="mcp-carousel__heading">
          {fieldLabel}
          {slides.length > 1 && (
            <span className="mcp-carousel__counter">
              {current + 1} / {slides.length}
            </span>
          )}
        </div>
      )}

      <Carousel
        opts={{ align: 'start', loop: false }}
        setApi={setApi}
        className="mcp-carousel__wrapper"
      >
        <CarouselContent className="mcp-carousel__track">
          {slides.map((slide) => (
            <CarouselItem key={slide.label} className="mcp-carousel__slide">
              <div className="mcp-carousel__card">
                <div className="mcp-carousel__card-title">{slide.label}</div>

                {slide.children && slide.children.length > 0 && (
                  <div className="mcp-carousel__card-body">
                    {slide.children.map((group) => (
                      <div key={group.category} className="mcp-carousel__group">
                        <div className="mcp-carousel__group-title">{group.category}</div>
                        <ul className="mcp-carousel__group-items">
                          {group.items.map((item) => (
                            <li key={item} className="mcp-carousel__group-item">
                              {item}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CarouselItem>
          ))}
        </CarouselContent>

        {slides.length > 1 && (
          <>
            <CarouselPrevious className="mcp-carousel__prev" />
            <CarouselNext className="mcp-carousel__next" />
          </>
        )}
      </Carousel>

      {/* Dot indicators */}
      {slides.length > 1 && (
        <div className="mcp-carousel__dots">
          {slides.map((slide, idx) => (
            <button
              key={slide.label}
              type="button"
              className={`mcp-carousel__dot${idx === current ? ' mcp-carousel__dot--active' : ''}`}
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => api?.scrollTo(idx)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

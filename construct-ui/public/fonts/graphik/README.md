# Graphik Font Files

Place your Graphik font files in this directory.

## Required Files

- `Graphik-Regular-Web.woff2` (weight: 400)
- `Graphik-Medium-Web.woff2` (weight: 500)
- `Graphik-Semibold-Web.woff2` (weight: 600)
- `Graphik-Bold-Web.woff2` (weight: 700)

## Fallback Formats

If `.woff2` files are not available, `.woff` files are also supported as
fallback.

## Font Loading

Font faces are automatically loaded via `src/styles/fonts.scss` when font files
are present in this directory.

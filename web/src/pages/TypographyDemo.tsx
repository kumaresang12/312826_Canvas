import { Typography } from '@reinvention-ai/canvas-core';

export const TypographyDemo = () => {
  return (
    <div className="p-8 space-y-4">
      <Typography as="h1" variant="h1">
        Heading 1 - The quick brown fox jumps over the lazy dog
      </Typography>
      <Typography as="h2" variant="h2">
        Heading 2 - The quick brown fox jumps over the lazy dog
      </Typography>
      <Typography as="h3" variant="h3">
        Heading 3 - The quick brown fox jumps over the lazy dog
      </Typography>
      <Typography as="h4" variant="h4">
        Heading 4 - The quick brown fox jumps over the lazy dog
      </Typography>
      <Typography as="h5" variant="subheading">
        Subheading - The quick brown fox jumps over the lazy dog
      </Typography>
      <Typography variant="body-lg">
        Body Large - The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet,
        consectetur adipiscing elit.{' '}
      </Typography>
      <Typography variant="body-md">
        Body Medium - The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet,
        consectetur adipiscing elit.
      </Typography>
      <Typography variant="body-sm">
        Body Small - The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet,
        consectetur adipiscing elit.
      </Typography>
      <Typography variant="caption">
        Caption - The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet,
        consectetur adipiscing elit.
      </Typography>
      <Typography variant="helper">
        Helper Text - The quick brown fox jumps over the lazy dog. Lorem ipsum dolor sit amet,
        consectetur adipiscing elit.
      </Typography>
    </div>
  );
};

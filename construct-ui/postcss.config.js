// Strip @tailwind base/components/utilities from frozen web/ SCSS files before
// the Vite pipeline sees them. Tailwind v4 is handled by @tailwindcss/vite (in
// vite.config.ts), not here — so this file only needs the strip plugin.
const stripTailwindV3 = {
  postcssPlugin: 'strip-tailwind-v3-directives',
  AtRule: {
    tailwind(rule) {
      rule.remove();
    },
  },
};

export default { plugins: [stripTailwindV3] };

/// <reference types="vite/client" />

// CSS module declarations for side-effect imports
declare module "*.css" {
  const content: Record<string, string>;
  export default content;
}

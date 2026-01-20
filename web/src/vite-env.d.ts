/// <reference types="vite/client" />

declare module 'tailwindcss' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tailwindcss: any;
  export default tailwindcss;
}

declare module 'autoprefixer' {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const autoprefixer: any;
  export default autoprefixer;
}

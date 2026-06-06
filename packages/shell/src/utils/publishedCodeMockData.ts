import {
  buildPublishedCodeTree,
  normalizePublishedCodePath,
  type PublishedCodeFileContentResponse,
  type PublishedCodeTreeFileRecord,
} from './publishedCodeExplorer';

type GitLabTreeResponseItem = {
  name: string;
  path: string;
  type: 'tree' | 'blob';
  language: string | null;
};

type GitLabContentResponse = {
  file_name: string;
  file_path: string;
  encoding: 'text';
  content: string;
  language: string | null;
};

const MOCK_ROOT_FALLBACK = 'source-code/mock-journey';

const makeRootPath = (folderPath: string): string =>
  normalizePublishedCodePath(folderPath).replace(/\/+$/, '') || MOCK_ROOT_FALLBACK;

const rawMockTreeResponse = (folderPath: string): GitLabTreeResponseItem[] => {
  const rootPath = makeRootPath(folderPath);
  const appRoot = `${rootPath}/custom-app`;

  return [
    {
      name: 'custom-app',
      path: appRoot,
      type: 'tree',
      language: null,
    },
    {
      name: 'public',
      path: `${appRoot}/public`,
      type: 'tree',
      language: null,
    },
    {
      name: 'favicon.ico',
      path: `${appRoot}/public/favicon.ico`,
      type: 'blob',
      language: null,
    },
    {
      name: 'README.md',
      path: `${appRoot}/README.md`,
      type: 'blob',
      language: 'markdown',
    },
    {
      name: 'package.json',
      path: `${appRoot}/package.json`,
      type: 'blob',
      language: 'json',
    },
    {
      name: 'tsconfig.json',
      path: `${appRoot}/tsconfig.json`,
      type: 'blob',
      language: 'json',
    },
    {
      name: 'src',
      path: `${appRoot}/src`,
      type: 'tree',
      language: null,
    },
    {
      name: 'App.tsx',
      path: `${appRoot}/src/App.tsx`,
      type: 'blob',
      language: 'typescript',
    },
    {
      name: 'index.tsx',
      path: `${appRoot}/src/index.tsx`,
      type: 'blob',
      language: 'typescript',
    },
    {
      name: 'index.css',
      path: `${appRoot}/src/index.css`,
      type: 'blob',
      language: 'css',
    },
    {
      name: 'App.css',
      path: `${appRoot}/src/App.css`,
      type: 'blob',
      language: 'css',
    },
    {
      name: 'components',
      path: `${appRoot}/src/components`,
      type: 'tree',
      language: null,
    },
    {
      name: 'GeneratedCodeExplorer.tsx',
      path: `${appRoot}/src/components/GeneratedCodeExplorer.tsx`,
      type: 'blob',
      language: 'typescript',
    },
    {
      name: 'services',
      path: `${appRoot}/src/services`,
      type: 'tree',
      language: null,
    },
    {
      name: 'published-code-api.ts',
      path: `${appRoot}/src/services/published-code-api.ts`,
      type: 'blob',
      language: 'typescript',
    },
    {
      name: 'docs',
      path: `${appRoot}/docs`,
      type: 'tree',
      language: null,
    },
    {
      name: 'published-code-flow.md',
      path: `${appRoot}/docs/published-code-flow.md`,
      type: 'blob',
      language: 'markdown',
    },
  ];
};

const rawMockContentResponse = (folderPath: string): Record<string, GitLabContentResponse> => {
  const rootPath = makeRootPath(folderPath);
  const appRoot = `${rootPath}/custom-app`;

  return {
    [`${appRoot}/README.md`]: {
      file_name: 'README.md',
      file_path: `/${appRoot}/README.md`,
      encoding: 'text',
      content: `# Getting Started with Create React App

This project was bootstrapped with [Create React App](https://github.com/facebook/create-react-app).

## Available Scripts

In the project directory, you can run:

### \`npm start\`

Runs the app in the development mode.\\
Open [http://localhost:3000](http://localhost:3000) to view it in the browser.

The page will reload if you make edits.\\
You will also see any lint errors in the console.

### \`npm test\`

Launches the test runner in the interactive watch mode.\\
See the section about [running tests](https://facebook.github.io/create-react-app/docs/running-tests) for more information.

### \`npm run build\`

Builds the app for production to the \`build\` folder.\\
It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\\
Your app is ready to be deployed!

See the section about [deployment](https://facebook.github.io/create-react-app/docs/deployment) for more information.

### \`npm run eject\`

**Note: this is a one-way operation. Once you \`eject\`, you can’t go back!**

If you aren’t satisfied with the build tool and configuration choices, you can \`eject\` at any time. This command will remove the single build dependency from your project.

Instead, it will copy all the configuration files and the transitive dependencies (webpack, Babel, ESLint, etc) right into your project so you have full control over them. At this point you’re on your own.

You don’t have to ever use \`eject\`. The curated feature set is suitable for small and middle deployments, and you shouldn’t feel obligated to use this feature. However we understand that this tool wouldn’t be useful if you couldn’t customize it when you are ready for it.

## Learn More

You can learn more in the [Create React App documentation](https://facebook.github.io/create-react-app/docs/getting-started).

To learn React, check out the [React documentation](https://reactjs.org/).
`,
      language: 'markdown',
    },
    [`${appRoot}/package.json`]: {
      file_name: 'package.json',
      file_path: `/${appRoot}/package.json`,
      encoding: 'text',
      content: `{
  "name": "custom-app",
  "private": true,
  "version": "0.1.0",
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build",
    "test": "react-scripts test"
  }
}
`,
      language: 'json',
    },
    [`${appRoot}/tsconfig.json`]: {
      file_name: 'tsconfig.json',
      file_path: `/${appRoot}/tsconfig.json`,
      encoding: 'text',
      content: `{
  "compilerOptions": {
    "target": "es5",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "allowSyntheticDefaultImports": true,
    "strict": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": true,
    "module": "esnext",
    "moduleResolution": "node",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx"
  },
  "include": ["src"]
}
`,
      language: 'json',
    },
    [`${appRoot}/src/App.tsx`]: {
      file_name: 'App.tsx',
      file_path: `/${appRoot}/src/App.tsx`,
      encoding: 'text',
      content: `export default function App() {
  return <div>Mock published code preview</div>;
}
`,
      language: 'typescript',
    },
    [`${appRoot}/src/index.tsx`]: {
      file_name: 'index.tsx',
      file_path: `/${appRoot}/src/index.tsx`,
      encoding: 'text',
      content: `import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
`,
      language: 'typescript',
    },
    [`${appRoot}/src/index.css`]: {
      file_name: 'index.css',
      file_path: `/${appRoot}/src/index.css`,
      encoding: 'text',
      content: `body {\n  margin: 0;\n  font-family: sans-serif;\n}\n`,
      language: 'css',
    },
    [`${appRoot}/src/App.css`]: {
      file_name: 'App.css',
      file_path: `/${appRoot}/src/App.css`,
      encoding: 'text',
      content: `.App {\n  text-align: center;\n}\n`,
      language: 'css',
    },
    [`${appRoot}/docs/published-code-flow.md`]: {
      file_name: 'published-code-flow.md',
      file_path: `/${appRoot}/docs/published-code-flow.md`,
      encoding: 'text',
      content: `# Published code flow

1. Agent generates code.
2. Code is published to the source-code folder.
3. Canvas requests the published tree.
4. Clicking a file fetches its content.
`,
      language: 'markdown',
    },
  };
};

const wait = (ms = 120): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const toPublishedCodeRecords = (items: GitLabTreeResponseItem[]): PublishedCodeTreeFileRecord[] =>
  items.map((item) => ({
    path: item.path,
    language: item.language,
    type: item.type === 'tree' ? 'folder' : 'file',
  }));

export const fetchMockPublishedCodeTree = async (folderPath: string) => {
  await wait();
  return buildPublishedCodeTree(toPublishedCodeRecords(rawMockTreeResponse(folderPath)));
};

export const fetchMockPublishedCodeFileContent = async (
  filePath: string
): Promise<PublishedCodeFileContentResponse> => {
  await wait();
  const normalized = normalizePublishedCodePath(filePath);
  const folderPath = normalized.split('/custom-app/')[0];
  const rawContent = rawMockContentResponse(folderPath);
  const entry = rawContent[normalized] ?? rawContent[`/${normalized}`];
  if (!entry) {
    throw new Error(`Published code file not found: ${filePath}`);
  }

  return {
    path: entry.file_path,
    content: entry.content,
    language: entry.language,
  };
};

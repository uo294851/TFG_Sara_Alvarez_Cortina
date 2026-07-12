# Front-End Editor (React + Vite + GoRules JDM Editor)

This module provides the visual editor used to create and manage business rules as decision graphs.

## Purpose

- Build and edit decision graphs (`nodes` and `edges`) visually.
- Add custom nodes to extend rule modeling.
- Export and import graph JSON files through GitHub.

## Tech Stack

- React 18
- Vite
- `@gorules/jdm-editor`
- `reactflow`

## Requirements

- Node.js 18+ (recommended)
- npm

## Installation

From `goRules/frontend-editor`:

```bash
npm install
```

## Available Scripts

```bash
npm run dev      # Start local development server
npm run build    # Build production bundle
npm run preview  # Preview production build locally
npm run lint     # Run ESLint
```

## Run in Development

```bash
npm run dev
```

Then open the local URL shown by Vite (usually `http://localhost:5173`).

## Project Structure

```text
frontend-editor/
  public/
    GitHubSubir.png
    GitHubBajar.png
  src/
    App.jsx
    Service.js
    main.jsx
    TestsPanel.jsx
  package.json
```

## Core Behavior

`src/App.jsx` includes:

- `DecisionGraph` wrapped with `JdmConfigProvider`.
- Local graph state:
  - `graph.nodes`
  - `graph.edges`
- Custom left-side panels for:
  - GitHub export
  - GitHub import
  - AI panel
  - Tests panel
  - Simulator panel
- A modal to enter GitHub credentials and perform import/export actions.
- `src/Service.js` defines all integration functions (export, import, file listing...).

## Interface Customization

You can modify the workspace by adding elements to different areas:

- Left Panel (`panels`): Adds new icons/tabs to the sidebar (for example, GitHub integration).
- Superior Menu (`tabBarExtraContent`): Injects buttons or extra information into the top navigation bar.
- Right Menu (`customNodes`): Adds a new node.
## Custom Node Example

A custom node follows this shape:

```jsx
{
  kind: 'alertaSimple',
  displayName: 'Alerta',
  icon: '??',
  group: 'Custom',
  generateNode: () => ({ name: 'Nueva Alerta' }),
  renderNode: ({ data, selected }) => (
    <div>
      <span>??</span>
      <span>{data.name || 'ALERTA'}</span>
    </div>
  )
}
```

Then register it in the `customNodes` prop of `DecisionGraph`.

## Simulator
To include the simulator mode in the code, use `<GraphSimulator>` which needs the current context of the graph, it can be created with `React.createContext(null)`

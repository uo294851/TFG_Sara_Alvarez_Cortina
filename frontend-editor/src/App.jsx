import React, { useState, useMemo, useEffect, useCallback, useContext, useRef  } from 'react';
import { DecisionGraph, JdmConfigProvider, GraphSimulator } from '@gorules/jdm-editor';
import '@gorules/jdm-editor/dist/style.css';
import { Service } from './Service.js';
import { alertaNode, apiNode, databaseNode, decisionNode } from './nodes';
import TestsPanelUI from './TestsPanel.jsx';

function getUniqueName(baseName, existingNames) {
  if (!existingNames.includes(baseName)) return baseName;
  let counter = 1;
  while (existingNames.includes(`${baseName} (${counter})`)) counter++;
  return `${baseName} (${counter})`;
}

export const GraphsContext = React.createContext({
  graphs: {},
  graphNames: {},
  archivosDisponibles: [],
  githubData: { user: '', repo: '', token: '', branch: 'main' },
  githubFolderContents: {},
});

// Contexto para compartir el estado del simulador con el panel de forma estable
const SimulatorContext = React.createContext(null);
const AIContext = React.createContext(null);
export const TestsContext = React.createContext(null);

// Componente de panel a nivel de módulo — referencia siempre estable,
// evita que jdm-editor desmonte el panel al cambiar el estado de loading
function SimulatorRenderPanel() {
  const { simulateLoading, handleSimulate, clearSimulate } = useContext(SimulatorContext);
  return (
    <GraphSimulator
      loading={simulateLoading}
      onRun={handleSimulate}
      onClear={clearSimulate}
    />
  );
}

function AIChatPanel() {
  const { aiMessages, aiInput, setAiInput, handleAISend, handleAIClear, aiLoading } = useContext(AIContext);
  return (
    <div style={{
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      background: 'linear-gradient(180deg, #f7f7fb 0%, #ffffff 60%)',
      fontFamily: 'sans-serif',
    }}>
      <div style={{
        padding: '12px 14px',
        borderBottom: '1px solid #e6e6f0',
        background: 'white',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div style={{ fontWeight: 'bold', fontSize: '13px', color: '#111827' }}>Panel IA</div>
        <button
          onClick={handleAIClear}
          style={{
            border: '1px solid #e5e7eb',
            background: '#fff',
            borderRadius: '6px',
            padding: '4px 8px',
            cursor: 'pointer',
            fontSize: '11px',
            color: '#6b7280',
          }}
        >
          Limpiar
        </button>
      </div>

      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}>
        {aiMessages.length === 0 && (
          <div style={{
            border: '1px dashed #d1d5db',
            borderRadius: '10px',
            padding: '12px',
            fontSize: '12px',
            color: '#6b7280',
            background: '#f9fafb',
          }}>
            Escribe un mensaje para iniciar la conversación con la IA.
          </div>
        )}
        {aiMessages.map((m) => (
          <div
            key={m.id}
            style={{
              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              maxWidth: '90%',
            }}
          >
            {m.role !== 'user' && (
              <div style={{
                width: '35px',
                height: '35px',
                borderRadius: '30%',
                background: '#ffffff',
                border: '1px solid #e5e7eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                flexShrink: 0,
                marginTop: '2px',
              }}>
                <img
                  src="/Robot.png"
                  alt="IA"
                  style={{ width: '50px', height: '30px' }}
                />
              </div>
            )}
            <div
              style={{
                maxWidth: '100%',
                padding: '10px 12px',
                borderRadius: '12px',
                fontSize: '12px',
                lineHeight: 1.4,
                background: m.role === 'user' ? '#111827' : '#ffffff',
                color: m.role === 'user' ? '#ffffff' : '#111827',
                border: m.role === 'user' ? '1px solid #111827' : '1px solid #e5e7eb',
                boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                whiteSpace: 'pre-wrap',
              }}
            >
              {m.text}
            </div>
          </div>
        ))}
        {aiLoading && (
          <div
            style={{
              alignSelf: 'flex-start',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              maxWidth: '90%',
            }}
          >
            <div style={{
              width: '35px',
              height: '35px',
              borderRadius: '30%',
              background: '#ffffff',
              border: '1px solid #e5e7eb',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
              flexShrink: 0,
              marginTop: '2px',
            }}>
              <img src="/Robot.png" alt="IA" style={{ width: '50px', height: '30px' }} />
            </div>
            <div style={{
              maxWidth: '100%',
              padding: '10px 12px',
              borderRadius: '12px',
              fontSize: '12px',
              lineHeight: 1.4,
              background: '#ffffff',
              color: '#111827',
              border: '1px solid #e5e7eb',
              boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}>
              <span>Pensando</span>
              <span style={{ fontFamily: 'monospace' }}>...</span>
            </div>
          </div>
        )}
      </div>

      <div style={{ padding: '10px 12px', borderTop: '1px solid #e6e6f0', background: '#ffffff' }}>
        <div style={{
          display: 'flex',
          gap: '8px',
          alignItems: 'flex-end',
          background: '#f9fafb',
          border: '1px solid #e5e7eb',
          borderRadius: '10px',
          padding: '8px',
        }}>
          <textarea
            value={aiInput}
            onChange={(e) => setAiInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAISend();
              }
            }}
            rows={2}
            placeholder="Escribe tu mensaje..."
            style={{
              flex: 1,
              resize: 'none',
              border: 'none',
              outline: 'none',
              fontSize: '12px',
              background: 'transparent',
              fontFamily: 'inherit',
              color: '#111827',
            }}
          />
          <button
            onClick={handleAISend}
            style={{
              background: '#111827',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 10px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 'bold',
              opacity: aiLoading ? 0.6 : 1,
            }}
            disabled={aiLoading}
          >
            {aiLoading ? 'Enviando...' : 'Enviar'}
          </button>
        </div>
        <div style={{ marginTop: '6px', fontSize: '11px', color: '#9ca3af' }}>
          Enter para enviar, Shift+Enter para salto de línea.
        </div>
      </div>
    </div>
  );
}

function TestsRenderPanel() {
  return <TestsPanelUI />;
}

export default function App() {
  const inputStyle = {
    width: '100%',
    padding: '8px',
    marginBottom: '10px',
    border: '1px solid #ccc',
    borderRadius: '4px',
    display: 'block',
    boxSizing: 'border-box',
  };

  const btnStyle = {
    padding: '8px 12px',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    background: '#001529',
    color: 'white',
    fontWeight: 'bold',
  };

  // ===== ESTADO PRINCIPAL =====
  const [graphs, setGraphs] = useState({ 'graph-1': { nodes: [], edges: [] } });
  const [currentGraphId, setCurrentGraphId] = useState('graph-1');
  const [graphNames, setGraphNames] = useState({ 'graph-1': 'G-1' });
  const [editingGraphId, setEditingGraphId] = useState(null);
  const [editingGraphName, setEditingGraphName] = useState('');
  const [editingFolderId, setEditingFolderId] = useState(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Carpetas
  const [folders, setFolders] = useState({});
  const [graphFolders, setGraphFolders] = useState({}); // graphId -> folderId | undefined
  const [collapsedFolders, setCollapsedFolders] = useState({});

  // Menú "+"
  const [showNewMenu, setShowNewMenu] = useState(false);

  // Drag & drop sidebar
  const [dragOverTarget, setDragOverTarget] = useState(null); // folderId | 'root' | null

  // Modal GitHub
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('export');
  const [archivosDisponibles, setArchivosDisponibles] = useState([]);
  const [githubFolderContents, setGithubFolderContents] = useState({}); // dirName -> [items]
  const [expandedGithubFolders, setExpandedGithubFolders] = useState({}); // dirName -> bool
  const [branches, setBranches] = useState([]);
  const [panelRamasAbierto, setPanelRamasAbierto] = useState(false);
  const [githubData, setGithubData] = useState({ user: '', repo: '', token: '', branch: 'main' });
  const isGithubConnected = !!(githubData.user && githubData.repo && githubData.token);

  // Simulador
  const [simulate, setSimulate] = useState(undefined);
  const [simulateLoading, setSimulateLoading] = useState(false);

  // Tests
  const [testCases, setTestCases] = useState([]);
  const [testResults, setTestResults] = useState([]);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
//Undo y redo
 const [graphHistory, setGraphHistory] = useState({});
  const [graphFuture, setGraphFuture] = useState({});
  const graphsRef = useRef(graphs);
useEffect(() => { graphsRef.current = graphs; }, [graphs]);

  // Panel IA
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [isPanelIAOpen, setIsPanelIAOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  const handleAISend = useCallback(async () => {
    const text = aiInput.trim();
    if (!text || aiLoading) return;

    const userMessage = { id: `u-${Date.now()}`, role: 'user', text };
    const conversation = [...aiMessages, userMessage].map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.text,
    }));
    const currentGraph = graphs[currentGraphId] || { nodes: [], edges: [] };

    setAiMessages(prev => [...prev, userMessage]);
    setAiInput('');
    setAiLoading(true);

    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:8000';
      const response = await fetch(`${backendUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: conversation, graph: currentGraph }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      let graphApplied = false;
      if (data && data.graph && Array.isArray(data.graph.nodes) && Array.isArray(data.graph.edges)) {
        const sameGraph = JSON.stringify(currentGraph) === JSON.stringify(data.graph);
        if (!sameGraph) {
          setGraphs(prev => ({ ...prev, [currentGraphId]: data.graph }));
          graphApplied = true;
        }
      }
      let assistantText = (data && typeof data.text === 'string' && data.text.trim())
        ? data.text
        : 'No he recibido respuesta de Claude.';
      if (data && data.graph && !graphApplied) {
        assistantText = 'La IA devolvió un JSON idéntico al actual, no se aplicaron cambios.';
      }
      const assistantMessage = { id: `a-${Date.now() + 1}`, role: 'assistant', text: assistantText };
      setAiMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      const assistantMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: `Error al conectar con Claude: ${error.message}`,
      };
      setAiMessages(prev => [...prev, assistantMessage]);
    } finally {
      setAiLoading(false);
    }
  }, [aiInput, aiMessages, aiLoading, graphs, currentGraphId]);

  const handleAIClear = useCallback(() => {
    setAiMessages([]);
    setAiInput('');
  }, []);

  // ===== GITHUB =====
  const handleExportToGitHub = async () => {
    try {
      const graphIds = Object.keys(graphs);
      if (graphIds.length === 0) {
        alert('No hay grafos para exportar.');
        return;
      }

      const errors = [];
      for (const graphId of graphIds) {
        const graph = graphs[graphId] || { nodes: [], edges: [] };
        const folderId = graphFolders[graphId];
        const baseNameRaw = getGraphDisplayName(graphId) || graphId.replace('graph-', 'G-');
        const baseName = baseNameRaw.replace(/[\\/:*?"<>|]/g, '-').trim() || graphId.replace('graph-', 'G-');
        const folderName = folderId ? (folders[folderId]?.name || `carpeta-${folderId}`) : null;
        const filePath = folderName ? `${folderName}/${baseName}.json` : `${baseName}.json`;
        try {
          await Service.exportFile(githubData, graph, filePath);
        } catch (e) {
          errors.push(`${filePath}: ${e.message}`);
        }
      }

      if (errors.length > 0) throw new Error(errors.join('\n'));
      alert(`¡Exportación completa! (${graphIds.length} grafos)`);
      setIsModalOpen(false);
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  const handleListarRamas = async () => {
    try {
      const lista = await Service.getBranches(githubData);
      setBranches(lista);
      setArchivosDisponibles([]);
      setPanelRamasAbierto(true);
    } catch (error) {
      alert('Error al listar ramas: ' + error.message);
    }
  };

  const handleSeleccionarRama = (rama) => {
    setGithubData(prev => ({ ...prev, branch: rama }));
    setArchivosDisponibles([]);
  };

  const handleCargarEspecifico = async (nombre) => {
    try {
      const contenido = await Service.importFile(githubData, nombre);
      const newGraphId = `graph-${nombre.replace('.json', '')}-${Date.now()}`;
      const rawName = nombre.replace('.json', '');
      const uniqueName = getUniqueName(rawName, Object.values(graphNames));
      setGraphs(prev => ({ ...prev, [newGraphId]: contenido }));
      setGraphNames(prev => ({ ...prev, [newGraphId]: uniqueName }));
      setCurrentGraphId(newGraphId);
      setIsModalOpen(false);
      alert(`Archivo "${nombre}" cargado correctamente como nuevo grafo.`);
    } catch (error) {
      alert('Error al importar: ' + error.message);
    }
  };

  const toggleGithubFolder = async (dirName) => {
    const isExpanded = expandedGithubFolders[dirName];
    setExpandedGithubFolders(prev => ({ ...prev, [dirName]: !isExpanded }));
    // Carga el contenido solo la primera vez
    if (!isExpanded && !githubFolderContents[dirName]) {
      try {
        const { user, repo, token, branch } = githubData;
        const url = `https://api.github.com/repos/${user}/${repo}/contents/${dirName}?ref=${branch}`;
        const response = await fetch(url, { headers: { 'Authorization': `token ${token}` } });
        if (!response.ok) throw new Error();
        const items = await response.json();
        const jsonFiles = items.filter(i => i.type === 'file' && i.name.endsWith('.json'));
        setGithubFolderContents(prev => ({ ...prev, [dirName]: jsonFiles }));
      } catch {
        setGithubFolderContents(prev => ({ ...prev, [dirName]: [] }));
      }
    }
  };

  const handleCargarCarpetaGitHub = async (dirName) => {
    try {
      const archivos = await Service.importFolder(githubData, dirName);
      const fileNames = Object.keys(archivos);
      if (fileNames.length === 0) {
        alert(`La carpeta "${dirName}" no tiene archivos JSON.`);
        return;
      }
      // Crear carpeta local
      const folderId = `folder-${Date.now()}`;
      setFolders(prev => ({ ...prev, [folderId]: { name: dirName } }));
      // Crear un grafo por cada archivo
      const newGraphEntries = {};
      const newGraphFolderEntries = {};
      const newGraphNameEntries = {};
      let firstGraphId = null;
      const currentNames = Object.values(graphNames);
      fileNames.forEach((fileName, i) => {
        const graphId = `graph-${dirName}-${fileName.replace('.json', '')}-${Date.now() + i}`;
        newGraphEntries[graphId] = archivos[fileName];
        newGraphFolderEntries[graphId] = folderId;
        const takenNames = [...currentNames, ...Object.values(newGraphNameEntries)];
        newGraphNameEntries[graphId] = getUniqueName(fileName.replace('.json', ''), takenNames);
        if (i === 0) firstGraphId = graphId;
      });
      setGraphs(prev => ({ ...prev, ...newGraphEntries }));
      setGraphFolders(prev => ({ ...prev, ...newGraphFolderEntries }));
      setGraphNames(prev => ({ ...prev, ...newGraphNameEntries }));
      if (firstGraphId) setCurrentGraphId(firstGraphId);
      alert(`Carpeta "${dirName}" importada con ${fileNames.length} grafo(s).`);
    } catch (error) {
      alert('Error al importar carpeta: ' + error.message);
    }
  };

  // ===== SIMULADOR =====
  const buildSubGraphs = useCallback(async (graphNodes) => {
    const subGraphs = {};
    const collect = async (nodes) => {
      for (const n of (nodes || [])) {
        const kind = n.content?.kind || n.kind;
        if (kind !== 'decision') continue;
        const cfg = n.content?.config || n.config || {};
        const { source, graphId, graphName } = cfg;
        // Para grafos locales usamos el nombre como clave (estable entre recargas);
        // para GitHub usamos el graphId que ya es la ruta del archivo.
        const subKey = source !== 'github' ? (graphName || graphId) : graphId;
        if (!subKey || subGraphs[subKey]) continue;
        if (source === 'github') {
          try {
            const subGraph = await Service.importFile(githubData, graphId);
            subGraphs[subKey] = subGraph;
            await collect(subGraph?.nodes);
          } catch (e) {
            console.warn('No se pudo cargar sub-grafo de GitHub:', graphId, e);
          }
        } else {
          // Buscar el grafo local por nombre en vez de por ID
          const foundId = Object.keys(graphs).find(
            gId => (graphNames[gId] || gId.replace('graph-', 'G-')) === graphName
          ) || graphId;
          if (graphs[foundId]) {
            subGraphs[subKey] = graphs[foundId];
            await collect(graphs[foundId]?.nodes);
          }
        }
      }
    };
    await collect(graphNodes);
    return subGraphs;
  }, [graphs, graphNames, githubData]);

  const handleSimulate = useCallback(async ({ graph, context }) => {
    setSimulateLoading(true);
    try {
      const subGraphs = await buildSubGraphs(graph.nodes);
      const backendUrl = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:8000';
      const response = await fetch(`${backendUrl}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graph, context, subGraphs }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setSimulate(data);
    } catch (error) {
      setSimulate({ error: { title: 'Error de conexión', message: error.message, data: {} } });
    } finally {
      setSimulateLoading(false);
    }
  }, [graphs, githubData, buildSubGraphs]);

  // ===== TESTS =====
  const addTestCase = useCallback(() => {
    const id = `tc-${Date.now()}`;
    setTestCases(prev => [...prev, { id, name: `Caso ${prev.length + 1}`, contextStr: '{}', expectedStr: '{}' }]);
  }, []);

  const updateTestCase = useCallback((id, field, value) => {
    setTestCases(prev => prev.map(tc => tc.id === id ? { ...tc, [field]: value } : tc));
  }, []);

  const deleteTestCase = useCallback((id) => {
    setTestCases(prev => prev.filter(tc => tc.id !== id));
    setTestResults(prev => prev.filter(r => r.id !== id));
  }, []);

  const runTests = useCallback(async () => {
    if (testCases.length === 0) return;
    setBatchLoading(true);
    setBatchProgress({ current: 0, total: testCases.length });
    setTestResults([]);
    const graph = graphs[currentGraphId] || { nodes: [], edges: [] };
    const backendUrl = import.meta.env.VITE_BACKEND_URL ?? 'http://localhost:8000';
    const results = [];
    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      setBatchProgress({ current: i + 1, total: testCases.length });
      try {
        const context = JSON.parse(tc.contextStr);
        const expected = JSON.parse(tc.expectedStr);
        const subGraphs = await buildSubGraphs(graph.nodes);
        const response = await fetch(`${backendUrl}/evaluate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ graph, context, subGraphs }),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (data?.error) throw new Error(data.error.message || 'Error de evaluación');
        const actual = data?.result?.result ?? {};
        const passed = Object.keys(expected).length === Object.keys(actual).length &&
          Object.entries(expected).every(
            ([k, v]) => JSON.stringify(actual[k]) === JSON.stringify(v)
          );
        results.push({ id: tc.id, passed, actual });
      } catch (e) {
        results.push({ id: tc.id, passed: false, actual: null, error: e.message });
      }
    }
    setTestResults(results);
    setBatchLoading(false);
  }, [testCases, graphs, currentGraphId, buildSubGraphs]);

  const clearSimulate = useCallback(() => setSimulate(undefined), []);

  // ===== EFECTOS =====
  // Cierra el menú "+" al hacer clic fuera
  useEffect(() => {
    if (!showNewMenu) return;
    const close = () => setShowNewMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [showNewMenu]);

  // Carga automática de archivos GitHub cuando las credenciales están completas
  useEffect(() => {
    if (!githubData.user || !githubData.repo || !githubData.token) {
      setArchivosDisponibles([]);
      return;
    }
    setGithubFolderContents({});
    setExpandedGithubFolders({});
    Service.listFiles(githubData)
      .then(lista => setArchivosDisponibles(lista))
      .catch(() => {});
  }, [githubData.user, githubData.repo, githubData.token, githubData.branch]);

  // ===== GRAFOS =====
  const getCurrentGraph = useCallback(() => graphs[currentGraphId] || { nodes: [], edges: [] }, [graphs, currentGraphId]);

const updateCurrentGraph = useCallback((newGraph) => {
    const current = graphsRef.current[currentGraphId] || { nodes: [], edges: [] };
    const structuralChange =
      JSON.stringify(current.nodes) !== JSON.stringify(newGraph.nodes) ||
      JSON.stringify(current.edges) !== JSON.stringify(newGraph.edges);

    if (structuralChange) {
      setGraphHistory(prev => {
        const history = prev[currentGraphId] ?? [];
        return { ...prev, [currentGraphId]: [...history, current].slice(-3) };
      });
      setGraphFuture(prev => ({ ...prev, [currentGraphId]: [] }));
    }

    setGraphs(prev => ({ ...prev, [currentGraphId]: newGraph }));
  }, [currentGraphId]);
  const rollback = useCallback(() => {
    const history = graphHistory[currentGraphId] ?? [];
    if (history.length === 0) return;
    const current = graphsRef.current[currentGraphId] || { nodes: [], edges: [] };
    const previous = history[history.length - 1];
    setGraphFuture(prev => {
      const future = prev[currentGraphId] ?? [];
      return { ...prev, [currentGraphId]: [...future, current].slice(-3) };
    });
    setGraphHistory(prev => {
      const next = [...(prev[currentGraphId] ?? [])];
      next.pop();
      return { ...prev, [currentGraphId]: next };
    });
    setGraphs(prev => ({ ...prev, [currentGraphId]: previous }));
  }, [currentGraphId, graphHistory]);

  const redo = useCallback(() => {
    const future = graphFuture[currentGraphId] ?? [];
    if (future.length === 0) return;
    const current = graphsRef.current[currentGraphId] || { nodes: [], edges: [] };
    const next = future[future.length - 1];
    setGraphHistory(prev => {
      const history = prev[currentGraphId] ?? [];
      return { ...prev, [currentGraphId]: [...history, current].slice(-3) };
    });
    setGraphFuture(prev => {
      const nextFuture = [...(prev[currentGraphId] ?? [])];
      nextFuture.pop();
      return { ...prev, [currentGraphId]: nextFuture };
    });
    setGraphs(prev => ({ ...prev, [currentGraphId]: next }));
  }, [currentGraphId, graphFuture]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        rollback();
      } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rollback, redo]);

  const createNewGraph = useCallback((folderId = null) => {
    const newGraphId = `graph-${Date.now()}`;
    const uniqueName = getUniqueName('Nuevo grafo', Object.values(graphNames));
    setGraphs(prev => ({ ...prev, [newGraphId]: { nodes: [], edges: [] } }));
    setGraphNames(prev => ({ ...prev, [newGraphId]: uniqueName }));
    if (folderId) setGraphFolders(prev => ({ ...prev, [newGraphId]: folderId }));
    setCurrentGraphId(newGraphId);
    setShowNewMenu(false);
  }, [graphNames]);

  const switchGraph = useCallback((graphId) => {
    if (graphId in graphs) setCurrentGraphId(graphId);
  }, [graphs]);

  const deleteGraph = useCallback((graphId) => {
    if (Object.keys(graphs).length === 1) {
      alert('No se puede eliminar el único grafo. Crea uno nuevo primero.');
      return;
    }
    const newGraphs = { ...graphs };
    delete newGraphs[graphId];
    setGraphs(newGraphs);
    setGraphNames(prev => { const u = { ...prev }; delete u[graphId]; return u; });
    setGraphFolders(prev => { const u = { ...prev }; delete u[graphId]; return u; });
    if (currentGraphId === graphId) setCurrentGraphId(Object.keys(newGraphs)[0]);
  }, [graphs, currentGraphId]);

  const getGraphDisplayName = useCallback((graphId) => {
    return graphNames[graphId] || graphId.replace('graph-', 'G-');
  }, [graphNames]);

  const startGraphRename = useCallback((graphId) => {
    setEditingGraphId(graphId);
    setEditingGraphName(getGraphDisplayName(graphId));
  }, [getGraphDisplayName]);

  const commitGraphRename = useCallback((graphId) => {
    const nextName = editingGraphName.trim();
    if (!nextName) {
      setEditingGraphId(null);
      setEditingGraphName('');
      return;
    }
    const otherNames = Object.entries(graphNames)
      .filter(([id]) => id !== graphId)
      .map(([, name]) => name);
    const uniqueName = getUniqueName(nextName, otherNames);
    setGraphNames(prev => ({ ...prev, [graphId]: uniqueName }));
    setEditingGraphId(null);
    setEditingGraphName('');
  }, [editingGraphName, graphNames]);

  const cancelGraphRename = useCallback(() => {
    setEditingGraphId(null);
    setEditingGraphName('');
  }, []);

  // ===== CARPETAS =====
  const createNewFolder = useCallback(() => {
    const name = prompt('Nombre de la carpeta:');
    if (!name || !name.trim()) return;
    const folderId = `folder-${Date.now()}`;
    setFolders(prev => ({ ...prev, [folderId]: { name: name.trim() } }));
    setShowNewMenu(false);
  }, []);

  const deleteFolder = useCallback((folderId) => {
    setGraphFolders(prev => {
      const updated = { ...prev };
      Object.keys(updated).forEach(gId => { if (updated[gId] === folderId) delete updated[gId]; });
      return updated;
    });
    setFolders(prev => { const u = { ...prev }; delete u[folderId]; return u; });
  }, []);

  const toggleFolder = useCallback((folderId) => {
    setCollapsedFolders(prev => ({ ...prev, [folderId]: !prev[folderId] }));
  }, []);

  const startFolderRename = useCallback((folderId) => {
    setEditingFolderId(folderId);
    setEditingFolderName(folders[folderId]?.name || '');
  }, [folders]);

  const commitFolderRename = useCallback((folderId) => {
    const nextName = editingFolderName.trim();
    if (!nextName) {
      setEditingFolderId(null);
      setEditingFolderName('');
      return;
    }
    setFolders(prev => ({
      ...prev,
      [folderId]: { ...prev[folderId], name: nextName },
    }));
    setEditingFolderId(null);
    setEditingFolderName('');
  }, [editingFolderName]);

  const cancelFolderRename = useCallback(() => {
    setEditingFolderId(null);
    setEditingFolderName('');
  }, []);

  const moveGraphToFolder = useCallback((graphId, folderId) => {
    setGraphFolders(prev => {
      const updated = { ...prev };
      if (folderId === null) delete updated[graphId];
      else updated[graphId] = folderId;
      return updated;
    });
  }, []);

  // ===== TRACE / SIMULACIÓN =====
  const simulateForDisplay = useMemo(() => {
    const baseTrace = {};
    (getCurrentGraph().nodes ?? []).forEach((node, index) => {
      baseTrace[node.id] = { name: node.name || '(sin nombre)', order: index };
    });
    const hasNodes = Object.keys(baseTrace).length > 0;

    if (simulate?.result) {
      const mergedTrace = { ...baseTrace };
      if (simulate.result.trace && typeof simulate.result.trace === 'object') {
        Object.entries(simulate.result.trace).forEach(([nodeId, traceData]) => {
          const base = baseTrace[nodeId] || { name: '(sin nombre)', order: 0 };
          const extra = (traceData && typeof traceData === 'object') ? traceData : {};
          mergedTrace[nodeId] = { ...base, ...extra };
        });
      }
      return {
        ...simulate,
        result: { ...simulate.result, trace: mergedTrace },
      };
    }
    if (simulate?.error) return simulate;
    return hasNodes ? { result: { trace: baseTrace, result: null } } : undefined;
  }, [simulate, graphs, currentGraphId]);

  // ===== PANELES =====
  const misPaneles = useMemo(() => [
    {
      id: 'github-exportar',
      title: 'ExportarGitHub',
      icon: <img src="/GitHubSubir.png" style={{ width: '50px', height: '50px', objectFit: 'contain', borderRadius: '50%' }} />,
      onClick: () => { setIsModalOpen(true); setModalMode('export'); },
    },
    {
      id: 'github-importar',
      title: 'ImportarGitHub',
      icon: <img src="/GitHubBajar.png" style={{ width: '40px', height: '40px', objectFit: 'contain', borderRadius: '50%' }} />,
      onClick: () => { setIsModalOpen(true); setModalMode('import'); setBranches([]); setArchivosDisponibles([]); },
    },
    {
      id:'Panel-IA',
      title: 'Panel IA',
      icon: <img src="/Robot.png" style={{ width: '80px', height: '80px', objectFit: 'contain', borderRadius: '10%' }} />,
      onClick: () => setIsPanelIAOpen(v => !v),
    },
    {
      id: 'simulator',
      title: 'Simulador',
      icon: <span style={{ fontSize: '22px', lineHeight: 1 }}>➜</span>,
      renderPanel: SimulatorRenderPanel,
    },
    {
      id: 'tests',
      title: 'Tests',
      icon: <span style={{ fontSize: '20px', lineHeight: 1 }}>✓</span>,
      renderPanel: TestsRenderPanel,
    },
  ], []);

  const customNodes = useMemo(() => [alertaNode, apiNode, databaseNode, decisionNode], []);
  const openedGraphIds = useMemo(() => Object.keys(graphs), [graphs]);

  // ===== RENDER =====
  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex' }}>
      <style>{`
        .grl-dg__aside__side-bar { justify-content: flex-start !important; gap: 10px !important; padding-top: 10px !important; }
        .grl-dg__aside__side-bar__bottom { display: flex !important; flex-direction: column !important; gap: 10px !important; }
        .ant-tooltip, .ant-tooltip-pure { display: none !important; visibility: hidden !important; opacity: 0 !important; }
        .grl-dg__aside .ant-tabs-nav-list { display: none !important; }
      `}</style>

      {/* MENÚ DE GRAFOS */}
      <div style={{
        width: '220px', flexShrink: 0, height: '100%',
        backgroundColor: 'white', borderRight: '1px solid #e8e8e8',
        padding: '12px', fontFamily: 'sans-serif', overflowY: 'auto', boxSizing: 'border-box',
      }}>
        {/* Cabecera con botón "+" */}
        <div style={{ marginBottom: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#333' }}>Mis Grafos</span>
          <button
            onClick={() => setShowNewMenu(v => !v)}
            style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px', color: '#28a745', lineHeight: 1, padding: '0 2px' }}
            title="Nuevo..."
          >+</button>
          {showNewMenu && (
            <div
              onMouseDown={e => e.stopPropagation()}
              style={{
                position: 'absolute', top: '24px', right: 0, zIndex: 100,
                background: 'white', border: '1px solid #ddd', borderRadius: '6px',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)', minWidth: '150px', overflow: 'hidden',
              }}
            >
              <div
                onClick={() => createNewGraph()}
                style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                onMouseEnter={e => e.currentTarget.style.background = '#f0f0f0'}
                onMouseLeave={e => e.currentTarget.style.background = 'white'}
              >📄 Nuevo grafo</div>
              <div
                onClick={createNewFolder}
                style={{ padding: '8px 12px', cursor: 'pointer', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', borderTop: '1px solid #eee' }}
                onMouseEnter={e => e.currentTarget.style.background = '#f0f0f0'}
                onMouseLeave={e => e.currentTarget.style.background = 'white'}
              >📁 Nueva carpeta</div>
            </div>
          )}
        </div>

        <div style={{ borderTop: '1px solid #eee', paddingTop: '8px' }}>
          {/* Carpetas */}
          {Object.entries(folders).map(([folderId, folder]) => {
            const isCollapsed = collapsedFolders[folderId];
            const folderGraphs = Object.keys(graphs).filter(gId => graphFolders[gId] === folderId);
            return (
              <div key={folderId} style={{ marginBottom: '4px' }}>
                {/* Cabecera carpeta — zona de drop */}
                <div
                  onDragOver={e => { e.preventDefault(); setDragOverTarget(folderId); }}
                  onDragLeave={() => setDragOverTarget(null)}
                  onDrop={e => {
                    e.preventDefault();
                    const graphId = e.dataTransfer.getData('graphId');
                    if (graphId) moveGraphToFolder(graphId, folderId);
                    setDragOverTarget(null);
                  }}
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '5px 8px', borderRadius: '4px', fontSize: '12px',
                    backgroundColor: dragOverTarget === folderId ? '#fde68a' : '#fff8e1',
                    borderLeft: `3px solid ${dragOverTarget === folderId ? '#d97706' : '#f59e0b'}`,
                    cursor: 'pointer', transition: 'background-color 0.15s',
                  }}
                >
                  {editingFolderId === folderId ? (
                    <input
                      value={editingFolderName}
                      onChange={e => setEditingFolderName(e.target.value)}
                      onBlur={() => commitFolderRename(folderId)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') commitFolderRename(folderId);
                        if (e.key === 'Escape') cancelFolderRename();
                      }}
                      autoFocus
                      onClick={e => e.stopPropagation()}
                      onDoubleClick={e => e.stopPropagation()}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        fontSize: '12px',
                        padding: '2px 4px',
                        border: '1px solid #cbd5e1',
                        borderRadius: '3px',
                      }}
                    />
                  ) : (
                    <span
                      onClick={() => toggleFolder(folderId)}
                      onDoubleClick={() => startFolderRename(folderId)}
                      style={{ flex: 1, fontWeight: 'bold', color: '#92400e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                    >
                      {isCollapsed ? '▶' : '▼'} 📁 {folder.name}
                    </span>
                  )}
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button onClick={() => createNewGraph(folderId)} title="Nuevo grafo en esta carpeta"
                      style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#28a745', fontSize: '14px', lineHeight: 1, padding: '0 2px' }}>+</button>
                    <button onClick={() => deleteFolder(folderId)}
                      style={{ backgroundColor: '#ffebee', border: '1px solid #c62828', color: '#c62828', borderRadius: '3px', padding: '1px 5px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>×</button>
                  </div>
                </div>
                {/* Grafos dentro de la carpeta */}
                {!isCollapsed && folderGraphs.map(graphId => (
                  <div
                    key={graphId}
                    draggable
                    onDragStart={e => e.dataTransfer.setData('graphId', graphId)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '5px 8px', marginTop: '2px', marginLeft: '12px', borderRadius: '4px',
                      cursor: 'grab', fontSize: '12px',
                      backgroundColor: currentGraphId === graphId ? '#e3f2fd' : '#f5f5f5',
                      borderLeft: currentGraphId === graphId ? '3px solid #1976d2' : '3px solid transparent',
                    }}
                  >
                    {editingGraphId === graphId ? (
                      <input
                        value={editingGraphName}
                        onChange={e => setEditingGraphName(e.target.value)}
                        onBlur={() => commitGraphRename(graphId)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') commitGraphRename(graphId);
                          if (e.key === 'Escape') cancelGraphRename();
                        }}
                        autoFocus
                        onClick={e => e.stopPropagation()}
                        onDoubleClick={e => e.stopPropagation()}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          fontSize: '12px',
                          padding: '2px 4px',
                          border: '1px solid #cbd5e1',
                          borderRadius: '3px',
                        }}
                      />
                    ) : (
                      <span
                        onClick={() => switchGraph(graphId)}
                        onDoubleClick={() => startGraphRename(graphId)}
                        style={{
                          flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          fontWeight: currentGraphId === graphId ? 'bold' : 'normal',
                          color: currentGraphId === graphId ? '#1976d2' : '#555',
                        }}
                      >
                        📄 {getGraphDisplayName(graphId)}
                      </span>
                    )}
                    <button onClick={() => deleteGraph(graphId)}
                      style={{ marginLeft: '4px', backgroundColor: '#ffebee', border: '1px solid #c62828', color: '#c62828', borderRadius: '3px', padding: '2px 6px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>×</button>
                  </div>
                ))}
              </div>
            );
          })}

          {/* Zona de drop para raíz */}
          <div
            onDragOver={e => { e.preventDefault(); setDragOverTarget('root'); }}
            onDragLeave={() => setDragOverTarget(null)}
            onDrop={e => {
              e.preventDefault();
              const graphId = e.dataTransfer.getData('graphId');
              if (graphId) moveGraphToFolder(graphId, null);
              setDragOverTarget(null);
            }}
            style={{
              minHeight: '6px', marginBottom: '4px', borderRadius: '4px',
              backgroundColor: dragOverTarget === 'root' ? '#e3f2fd' : 'transparent',
              border: dragOverTarget === 'root' ? '2px dashed #1976d2' : '2px dashed transparent',
              transition: 'all 0.15s',
            }}
          />

          {/* Grafos en raíz */}
          {Object.keys(graphs).filter(gId => !graphFolders[gId]).map((graphId) => (
            <div
              key={graphId}
              draggable
              onDragStart={e => e.dataTransfer.setData('graphId', graphId)}
              style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '6px 8px', marginBottom: '4px', borderRadius: '4px', cursor: 'grab', fontSize: '12px',
                backgroundColor: currentGraphId === graphId ? '#e3f2fd' : '#f5f5f5',
                borderLeft: currentGraphId === graphId ? '3px solid #1976d2' : '3px solid transparent',
              }}
            >
              {editingGraphId === graphId ? (
                <input
                  value={editingGraphName}
                  onChange={e => setEditingGraphName(e.target.value)}
                  onBlur={() => commitGraphRename(graphId)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') commitGraphRename(graphId);
                    if (e.key === 'Escape') cancelGraphRename();
                  }}
                  autoFocus
                  onClick={e => e.stopPropagation()}
                  onDoubleClick={e => e.stopPropagation()}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: '12px',
                    padding: '2px 4px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '3px',
                  }}
                />
              ) : (
                <span
                  onClick={() => switchGraph(graphId)}
                  onDoubleClick={() => startGraphRename(graphId)}
                  style={{
                    flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    fontWeight: currentGraphId === graphId ? 'bold' : 'normal',
                    color: currentGraphId === graphId ? '#1976d2' : '#333',
                  }}
                >
                  📄 {getGraphDisplayName(graphId)}
                </span>
              )}
              <button onClick={() => deleteGraph(graphId)}
                style={{ marginLeft: '4px', backgroundColor: '#ffebee', border: '1px solid #c62828', color: '#c62828', borderRadius: '3px', padding: '2px 6px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>×</button>
            </div>
          ))}
        </div>

        {/* Archivos y carpetas GitHub */}
        {archivosDisponibles.length > 0 && (
          <div style={{ marginTop: '12px', borderTop: '1px solid #eee', paddingTop: '8px' }}>
            <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#888', marginBottom: '6px' }}>GitHub</div>
            {archivosDisponibles.map(item => {
              if (item.type === 'dir') {
                const isExpanded = expandedGithubFolders[item.name];
                const children = githubFolderContents[item.name];
                return (
                  <div key={item.sha} style={{ marginBottom: '4px' }}>
                    {/* Cabecera de carpeta GitHub */}
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '5px 8px', borderRadius: '4px', fontSize: '12px',
                      backgroundColor: '#fff8e1', borderLeft: '3px solid #f59e0b', cursor: 'pointer',
                    }}>
                      <span
                        onClick={() => toggleGithubFolder(item.name)}
                        style={{ flex: 1, fontWeight: 'bold', color: '#92400e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                      >
                        {isExpanded ? '▼' : '▶'} 📁 {item.name}
                      </span>
                      <button
                        onClick={() => handleCargarCarpetaGitHub(item.name)}
                        title="Importar carpeta completa"
                        style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '13px', padding: '0 2px' }}
                      >⬇</button>
                    </div>
                    {/* Archivos dentro de la carpeta */}
                    {isExpanded && (
                      <div>
                        {!children && (
                          <div style={{ marginLeft: '12px', padding: '4px 8px', fontSize: '11px', color: '#888' }}>Cargando...</div>
                        )}
                        {children?.length === 0 && (
                          <div style={{ marginLeft: '12px', padding: '4px 8px', fontSize: '11px', color: '#aaa' }}>Sin archivos JSON</div>
                        )}
                        {children?.map(file => (
                          <div
                            key={file.sha}
                            onClick={() => handleCargarEspecifico(`${item.name}/${file.name}`)}
                            title={file.name}
                            style={{
                              padding: '5px 8px', marginTop: '2px', marginLeft: '12px', borderRadius: '4px',
                              cursor: 'pointer', fontSize: '12px', backgroundColor: '#f5f5f5',
                              borderLeft: '3px solid transparent', color: '#333',
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}
                          >
                            📄 {file.name.replace('.json', '')}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              }
              // Archivo raíz
              return (
                <div
                  key={item.sha}
                  onClick={() => handleCargarEspecifico(item.name)}
                  title={item.name}
                  style={{
                    padding: '6px 8px', marginBottom: '4px', borderRadius: '4px',
                    cursor: 'pointer', fontSize: '12px', backgroundColor: '#f5f5f5',
                    borderLeft: '3px solid transparent', color: '#333',
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                  }}
                >
                  📄 {item.name.replace('.json', '')}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AIContext.Provider value={{ aiMessages, aiInput, setAiInput, handleAISend, handleAIClear, aiLoading }}>
      {/* EDITOR PRINCIPAL */}
      <div style={{ flex: 1, minWidth: 0, height: '100vh' }}>
        <GraphsContext.Provider value={{ graphs, graphNames, archivosDisponibles, githubData, githubFolderContents }}>
        <TestsContext.Provider value={{ testCases, testResults, batchLoading, batchProgress, runTests, addTestCase, updateTestCase, deleteTestCase }}>
        <SimulatorContext.Provider value={{ simulateLoading, handleSimulate, clearSimulate }}>
          <JdmConfigProvider>
            <DecisionGraph
              key={currentGraphId}
              value={getCurrentGraph()}
              onChange={updateCurrentGraph}
              customNodes={customNodes}
              panels={misPaneles}
              simulate={simulateForDisplay}
              tabBarExtraContent={{
                left: (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingLeft: '10px', maxWidth: '70vw', overflowX: 'auto' }}>
                    {openedGraphIds.map((graphId) => (
                      <button
                        key={graphId}
                        onClick={() => switchGraph(graphId)}
                        title={graphId}
                        style={{
                          border: currentGraphId === graphId ? '1px solid #1976d2' : '1px solid #d9d9d9',
                          background: currentGraphId === graphId ? '#e3f2fd' : '#fff',
                          color: currentGraphId === graphId ? '#1976d2' : '#555',
                          borderRadius: '4px',
                          padding: '4px 8px',
                          fontSize: '12px',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          fontWeight: currentGraphId === graphId ? 'bold' : 'normal',
                        }}
                      >
                        📄 {getGraphDisplayName(graphId)}
                      </button>
                    ))}
                  </div>
                ),
                right: (
  <div style={{ paddingRight: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
    <button
      onClick={rollback}
      disabled={(graphHistory[currentGraphId]?.length ?? 0) === 0}
      title={`Deshacer Ctrl+Z (${graphHistory[currentGraphId]?.length ?? 0}/3 pasos)`}
      style={{
        border: '1px solid #d9d9d9',
        background: '#fff',
        borderRadius: '4px',
        padding: '4px 8px',
        cursor: (graphHistory[currentGraphId]?.length ?? 0) > 0 ? 'pointer' : 'not-allowed',
        fontSize: '12px',
        color: (graphHistory[currentGraphId]?.length ?? 0) > 0 ? '#333' : '#bbb',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
      }}
    >
      ↩ {graphHistory[currentGraphId]?.length ?? 0}
    </button>
    <button
      onClick={redo}
      disabled={(graphFuture[currentGraphId]?.length ?? 0) === 0}
      title={`Rehacer Ctrl+Y (${graphFuture[currentGraphId]?.length ?? 0}/3 pasos)`}
      style={{
        border: '1px solid #d9d9d9',
        background: '#fff',
        borderRadius: '4px',
        padding: '4px 8px',
        cursor: (graphFuture[currentGraphId]?.length ?? 0) > 0 ? 'pointer' : 'not-allowed',
        fontSize: '12px',
        color: (graphFuture[currentGraphId]?.length ?? 0) > 0 ? '#333' : '#bbb',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
      }}
    >
      ↪ {graphFuture[currentGraphId]?.length ?? 0}
    </button>
    {isGithubConnected && (
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#555' }}>
        🌿 <span style={{ fontWeight: 'bold' }}>{githubData.branch}</span>
      </div>
    )}
  </div>
),
              }}
            />
          </JdmConfigProvider>
        </SimulatorContext.Provider>
        </TestsContext.Provider>
        </GraphsContext.Provider>
      </div>

      {/* PANEL IA LATERAL */}
      <div style={{
        width: isPanelIAOpen ? '320px' : '0px',
        borderLeft: isPanelIAOpen ? '1px solid #e5e7eb' : '0px',
        transition: 'width 0.2s ease',
        overflow: 'hidden',
        height: '100vh',
        background: '#ffffff',
      }}>
        {isPanelIAOpen && (
          <AIChatPanel />
        )}
      </div>
      </AIContext.Provider>

      {/* MODAL GITHUB */}
      {isModalOpen && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
          backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center',
          alignItems: 'center', zIndex: 10000, color: '#333',
        }}>
          <div style={{ background: 'white', padding: '25px', borderRadius: '12px', width: '320px', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', fontFamily: 'sans-serif' }}>
            <h3 style={{ marginTop: 0, marginBottom: '20px' }}>Configuración GitHub</h3>

            <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Usuario</label>
            <input style={inputStyle} placeholder="Tu usuario" value={githubData.user} onChange={e => setGithubData({ ...githubData, user: e.target.value })} />

            <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Repositorio</label>
            <input style={inputStyle} placeholder="Nombre del repo" value={githubData.repo} onChange={e => setGithubData({ ...githubData, repo: e.target.value })} />

            <label style={{ fontSize: '12px', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>Token (PAT)</label>
            <input type="password" style={inputStyle} placeholder="ghp_xxxxxxxxxxxx" value={githubData.token} onChange={e => setGithubData({ ...githubData, token: e.target.value })} />

            <div style={{ marginTop: '4px' }}>
              <button onClick={handleListarRamas} style={{ ...btnStyle, background: '#28a745', width: '100%' }}>
                🌿 Cambiar rama <span style={{ fontWeight: 'normal', opacity: 0.8 }}>({githubData.branch})</span>
              </button>
              {branches.length > 0 && panelRamasAbierto && (
                <div style={{ marginTop: '6px', maxHeight: '100px', overflowY: 'auto', border: '1px solid #ddd', borderRadius: '4px' }}>
                  {branches.map(rama => (
                    <div key={rama} onClick={() => { handleSeleccionarRama(rama); setPanelRamasAbierto(false); }}
                      style={{ padding: '6px 8px', cursor: 'pointer', borderBottom: '1px solid #eee', background: githubData.branch === rama ? '#e6f4ff' : 'white', fontWeight: githubData.branch === rama ? 'bold' : 'normal' }}>
                      🌿 {rama}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {modalMode === 'export' && (
              <>
                <div style={{ fontSize: '12px', color: '#555', marginTop: '10px' }}>
                  Se exportarán todos los grafos. Los que estén en carpetas se subirán a la misma carpeta en GitHub.
                </div>
              </>
            )}

            <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
              {modalMode === 'export' && <button onClick={handleExportToGitHub} style={btnStyle}>Subir</button>}
              <button onClick={() => setIsModalOpen(false)} style={btnStyle}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState, useEffect, useMemo, useContext } from 'react';
import { GraphNode, createJdmNode, useDecisionGraphActions, useDecisionGraphState } from '@gorules/jdm-editor';
import { GraphsContext } from '../App';

export const decisionNode = createJdmNode({
  kind: 'decision',
  displayName: 'Decisión',
  icon: '🔀',
  color: '#1FFFE1',
  group: 'Custom',
  handleLeft: true,
  handleRight: true,
  type: 'customNode',
  generateNode: () => ({
    name: 'Nueva Decisión',
    config: { graphId: '', graphName: '', source: 'local' },
  }),
  renderNode: ({ id, data, selected, specification }) => {
    const { updateNode } = useDecisionGraphActions();
    const { graphs, graphNames, archivosDisponibles, githubData, githubFolderContents } =
      useContext(GraphsContext);

    const nodeConfig = useDecisionGraphState(
      state => {
        const node = (state.decisionGraph?.nodes || []).find(n => n.id === id);
        return node?.content?.config ?? node?.config ?? {};
      }
    );
    const graphId = nodeConfig.graphId ?? '';
    const graphName = nodeConfig.graphName ?? '';
    const graphSource = nodeConfig.source ?? 'local';

    const [showPanel, setShowPanel] = useState(false);
    const [searchText, setSearchText] = useState('');
    const [fetchedFolders, setFetchedFolders] = useState({});
    const [loadingFolders, setLoadingFolders] = useState(false);

    // Fetch contenidos de carpetas de GitHub al abrir el panel
    useEffect(() => {
      if (!showPanel) return;
      const { user, repo, token, branch } = githubData || {};
      if (!user || !repo || !token) return;

      const dirs = (archivosDisponibles || []).filter(item => item.type === 'dir');
      const unfetched = dirs.filter(
        dir => !githubFolderContents[dir.name] && !fetchedFolders[dir.name]
      );
      if (unfetched.length === 0) return;

      setLoadingFolders(true);
      const promises = unfetched.map(async dir => {
        try {
          const url = `https://api.github.com/repos/${user}/${repo}/contents/${dir.name}?ref=${branch}`;
          const resp = await fetch(url, { headers: { Authorization: `token ${token}` } });
          if (!resp.ok) return {};
          const items = await resp.json();
          return { [dir.name]: items.filter(i => i.type === 'file' && i.name.endsWith('.json')) };
        } catch {
          return {};
        }
      });

      Promise.all(promises).then(results => {
        setFetchedFolders(prev => ({ ...prev, ...Object.assign({}, ...results) }));
        setLoadingFolders(false);
      });
    }, [showPanel]);

    // Lista de grafos locales
    const localGraphs = useMemo(() =>
      Object.keys(graphs).map(gId => ({
        id: gId,
        name: graphNames[gId] || gId.replace('graph-', 'G-'),
        source: 'local',
      })),
      [graphs, graphNames]
    );

    // Lista plana de archivos de GitHub
    const githubFiles = useMemo(() => {
      const files = [];
      const allFolderContents = { ...githubFolderContents, ...fetchedFolders };
      (archivosDisponibles || []).forEach(item => {
        if (item.type === 'file' && item.name.endsWith('.json')) {
          files.push({
            id: item.name,
            name: item.name.replace('.json', ''),
            source: 'github',
          });
        } else if (item.type === 'dir') {
          (allFolderContents[item.name] || []).forEach(child => {
            files.push({
              id: `${item.name}/${child.name}`,
              name: `${item.name} / ${child.name.replace('.json', '')}`,
              source: 'github',
            });
          });
        }
      });
      return files;
    }, [archivosDisponibles, githubFolderContents, fetchedFolders]);

    const isGithubConnected = !!(githubData?.user && githubData?.repo && githubData?.token);

    const previewGraph = useMemo(() => {
      if (!graphName || graphSource !== 'local') return null;
      const foundId = Object.keys(graphs).find(
        gId => (graphNames[gId] || gId.replace('graph-', 'G-')) === graphName
      );
      return foundId ? graphs[foundId] : null;
    }, [graphs, graphNames, graphName, graphSource]);

    const previewData = useMemo(() => {
      if (!previewGraph) return null;
      const rawNodes = Array.isArray(previewGraph.nodes) ? previewGraph.nodes : [];
      const rawEdges = Array.isArray(previewGraph.edges) ? previewGraph.edges : [];
      if (rawNodes.length === 0) {
        return {
          nodes: [],
          edges: [],
          width: 180,
          height: 110,
          empty: true,
          count: { nodes: 0, edges: 0 },
        };
      }

      const width = 180;
      const height = 110;
      const padding = 10;

      const withPos = rawNodes.map((node, index) => {
        const pos = node?.position;
        if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
          return { id: node.id, x: pos.x, y: pos.y, kind: node?.content?.kind || node?.kind || node?.type };
        }
        const cols = 4;
        const x = (index % cols) * 140;
        const y = Math.floor(index / cols) * 90;
        return { id: node.id, x, y, kind: node?.content?.kind || node?.kind || node?.type };
      });

      let minX = withPos[0].x;
      let maxX = withPos[0].x;
      let minY = withPos[0].y;
      let maxY = withPos[0].y;
      withPos.forEach(p => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });

      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);
      const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);

      const nodes = withPos.map(p => ({
        ...p,
        x: (p.x - minX) * scale + padding,
        y: (p.y - minY) * scale + padding,
      }));

      const nodeMap = new Map(nodes.map(n => [n.id, n]));
      const edges = rawEdges
        .map(edge => {
          const source = nodeMap.get(edge.sourceId);
          const target = nodeMap.get(edge.targetId);
          if (!source || !target) return null;
          return { id: edge.id, x1: source.x, y1: source.y, x2: target.x, y2: target.y };
        })
        .filter(Boolean);

      return {
        nodes,
        edges,
        width,
        height,
        empty: false,
        count: { nodes: rawNodes.length, edges: rawEdges.length },
      };
    }, [previewGraph]);

    const filterItems = items => {
      const q = searchText.trim().toLowerCase();
      if (!q) return items;
      return items.filter(g => g.name.toLowerCase().includes(q));
    };

    const filteredLocal = filterItems(localGraphs);
    const filteredGithub = filterItems(githubFiles);

    const selectItem = item => {
      updateNode(id, draft => {
        draft.config = draft.config ?? {};
        draft.config.graphId = item.id;
        draft.config.graphName = item.name;
        draft.config.source = item.source;
        draft.content = draft.content ?? {};
        draft.content.config = draft.content.config ?? {};
        draft.content.config.graphId = item.id;
        draft.content.config.graphName = item.name;
        draft.content.config.source = item.source;
      });
      setShowPanel(false);
    };

    const openPanel = () => {
      setSearchText('');
      setShowPanel(true);
    };

    const rowStyle = isSelected => ({
      padding: '9px 12px',
      cursor: 'pointer',
      borderBottom: '1px solid #f0f0f0',
      fontSize: '13px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      background: isSelected ? '#e6f4ff' : 'white',
      fontWeight: isSelected ? 'bold' : 'normal',
      color: isSelected ? '#1890ff' : '#333',
    });

    const sectionHeader = label => (
      <div
        style={{
          padding: '6px 12px',
          fontSize: '11px',
          fontWeight: 'bold',
          color: '#888',
          background: '#fafafa',
          borderBottom: '1px solid #f0f0f0',
          textTransform: 'uppercase',
          letterSpacing: '0.5px',
        }}
      >
        {label}
      </div>
    );

    return (
      <GraphNode
        id={id}
        specification={specification}
        name={data.name}
        isSelected={selected}
        noBodyPadding
        handleLeft
        handleRight
      >
        <div
          style={{
            padding: '0px',
            background: 'white',
            border: selected ? '2px solid #1890ff' : '1px solid #d9d9d9',
            borderRadius: '8px',
            minWidth: '200px',
            boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            color: '#333',
          }}
        >
          {graphName ? (
            <div style={{ padding: '8px 8px 0' }}>
              <div style={{ fontSize: '10px', color: '#888', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                Grafo seleccionado
              </div>
              <div style={{ fontSize: '13px', fontWeight: 'bold', color: '#1f2937', wordBreak: 'break-all' }}>
                {graphName}
              </div>
              {graphName && graphSource === 'local' && !Object.keys(graphs).some(
                gId => (graphNames[gId] || gId.replace('graph-', 'G-')) === graphName
              ) && (
                <div style={{ marginTop: '4px', fontSize: '11px', color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '4px', padding: '3px 6px' }}>
                  ⚠️ Grafo no encontrado en el workspace
                </div>
              )}
            </div>
          ) : (
            <div style={{ fontSize: '20px', textAlign: 'center', color: '#333', padding: '8px 8px 0' }}>
              Sin grafo seleccionado
            </div>
          )}
          {graphId ? (
            <div style={{ padding: '0 8px' }}>
              {previewData ? (
                <div
                  style={{
                    border: '1px solid #e5e7eb',
                    borderRadius: '6px',
                    background: '#f8fafc',
                    padding: '6px',
                  }}
                >
                  <svg
                    width={previewData.width}
                    height={previewData.height}
                    viewBox={`0 0 ${previewData.width} ${previewData.height}`}
                    style={{ display: 'block', width: '100%', height: 'auto' }}
                  >
                    {previewData.edges.map(edge => (
                      <line
                        key={edge.id}
                        x1={edge.x1}
                        y1={edge.y1}
                        x2={edge.x2}
                        y2={edge.y2}
                        stroke="#94a3b8"
                        strokeWidth="1"
                      />
                    ))}
                    {previewData.nodes.map(node => (
                      <circle
                        key={node.id}
                        cx={node.x}
                        cy={node.y}
                        r="6"
                        fill={node.kind === 'decision' ? '#38bdf8' : '#60a5fa'}
                        stroke="#1e3a8a"
                        strokeWidth="1"
                      />
                    ))}
                  </svg>
                  <div style={{ fontSize: '10px', color: '#64748b', textAlign: 'center', marginTop: '4px' }}>
                    {previewData.count.nodes} nodos · {previewData.count.edges} aristas
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    fontSize: '10px',
                    color: '#94a3b8',
                    textAlign: 'center',
                    border: '1px dashed #e2e8f0',
                    borderRadius: '6px',
                    padding: '8px 6px',
                    background: '#f8fafc',
                  }}
                >
                  {graphSource === 'github'
                    ? 'Vista previa no disponible (grafo en GitHub)'
                    : 'Vista previa no disponible'}
                </div>
              )}
            </div>
          ) : null}
          <button
            className="nodrag"
            onClick={openPanel}
            style={{
              width: '100%',
              padding: '6px',
              cursor: 'pointer',
              background: '#f5f5f5',
              border: '1px solid #d9d9d9',
              borderRadius: '4px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '5px',
            }}
          >
            {graphName ? 'Cambiar grafo' : 'Seleccionar grafo'}
          </button>
        </div>

        {showPanel && (
          <div
            className="nodrag"
            onMouseDown={e => { e.stopPropagation(); setShowPanel(false); }}
            onPointerDown={e => e.stopPropagation()}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.3)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              paddingTop: '72px',
              zIndex: 10000,
            }}
          >
            <div
              onMouseDown={e => e.stopPropagation()}
              onPointerDown={e => e.stopPropagation()}
              style={{
                width: 'min(420px, 92vw)',
                background: '#fff',
                border: '1px solid #d9d9d9',
                borderRadius: '8px',
                boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
                display: 'flex',
                flexDirection: 'column',
                maxHeight: '65vh',
              }}
            >
              {/* Header */}
              <div
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid #eee',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '13px',
                  fontWeight: 'bold',
                }}
              >
                <span>Seleccionar grafo</span>
                <button
                  className="nodrag"
                  onClick={() => setShowPanel(false)}
                  style={{
                    border: '1px solid #d9d9d9',
                    background: '#fff',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  Cerrar
                </button>
              </div>

              {/* Barra de búsqueda */}
              <div style={{ padding: '10px 12px', borderBottom: '1px solid #eee' }}>
                <input
                  className="nodrag"
                  type="text"
                  placeholder="Buscar grafo..."
                  value={searchText}
                  onChange={e => setSearchText(e.target.value)}
                  onKeyDown={e => e.stopPropagation()}
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px solid #d9d9d9',
                    borderRadius: '6px',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Lista */}
              <div style={{ overflowY: 'auto', flex: 1 }}>

                {/* Sección local */}
                {sectionHeader('Mis Grafos')}
                {filteredLocal.length === 0 && (
                  <div style={{ padding: '10px 12px', fontSize: '12px', color: '#aaa' }}>
                    Sin resultados
                  </div>
                )}
                {filteredLocal.map(g => (
                  <div
                    key={g.id}
                    onClick={() => selectItem(g)}
                    style={rowStyle(graphSource === 'local' && graphName === g.name)}
                    onMouseEnter={e => { if (!(graphSource === 'local' && graphName === g.name)) e.currentTarget.style.background = '#f5f5f5'; }}
                    onMouseLeave={e => { if (!(graphSource === 'local' && graphName === g.name)) e.currentTarget.style.background = 'white'; }}
                  >
                    📄 {g.name}
                    {graphSource === 'local' && graphName === g.name && <span style={{ marginLeft: 'auto', fontSize: '11px' }}>✓</span>}
                  </div>
                ))}

                {/* Sección GitHub */}
                {isGithubConnected && (
                  <>
                    {sectionHeader('GitHub')}
                    {loadingFolders && (
                      <div style={{ padding: '10px 12px', fontSize: '12px', color: '#aaa' }}>
                        Cargando archivos...
                      </div>
                    )}
                    {!loadingFolders && filteredGithub.length === 0 && (
                      <div style={{ padding: '10px 12px', fontSize: '12px', color: '#aaa' }}>
                        {searchText ? 'Sin resultados' : 'No hay archivos JSON en el repositorio'}
                      </div>
                    )}
                    {filteredGithub.map(g => (
                      <div
                        key={g.id}
                        onClick={() => selectItem(g)}
                        style={rowStyle(graphId === g.id)}
                        onMouseEnter={e => { if (graphId !== g.id) e.currentTarget.style.background = '#f5f5f5'; }}
                        onMouseLeave={e => { if (graphId !== g.id) e.currentTarget.style.background = 'white'; }}
                      >
                        ☁️ {g.name}
                        {graphId === g.id && <span style={{ marginLeft: 'auto', fontSize: '11px' }}>✓</span>}
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </GraphNode>
    );
  },
});

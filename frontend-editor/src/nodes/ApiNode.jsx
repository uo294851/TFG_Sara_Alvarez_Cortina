import React, { useState, useEffect } from 'react';
import {
  GraphNode,
  createJdmNode,
  useDecisionGraphActions,
  useDecisionGraphState,
} from '@gorules/jdm-editor';

export const apiNode = createJdmNode({
  kind: 'api',
  displayName: 'API',
  icon: '💻',
  group: 'Custom',
  handleLeft: true,
  handleRight: true,
  type: 'customNode',
  generateNode: () => ({
    name: 'Nueva API',
    config: { apiUrl: '' 
      ,authType: 'none',
      method: 'GET',
      username: '',
      password: '',
      token: '',
    },

  }),
  renderNode: ({ id, data, selected, specification }) => {
    const { updateNode } = useDecisionGraphActions();
    // Leer config desde el estado interno JDM (la única fuente de verdad)
    const config = useDecisionGraphState(
      (state) => {
        const node = (state.decisionGraph?.nodes || []).find((n) => n.id === id);
        return node?.content?.config ?? node?.config ?? {};
      }
    );
    const [urlInput, setUrlInput] = useState(config.apiUrl ?? '');
    const [showPanel, setShowPanel] = useState(false);
    // Sincronizar urlInput cuando config cambia (import / switch de grafo)
    useEffect(() => {
      setUrlInput(config.apiUrl ?? '');
    }, [config.apiUrl]);

    const commitUrl = () => {
      updateNode(id, (draft) => {
        draft.config = draft.config ?? {};
        draft.config.apiUrl = urlInput;
        draft.content = draft.content ?? {};
        draft.content.config = draft.content.config ?? {};
        draft.content.config.apiUrl = urlInput;
      });
    };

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
          <span style={{ fontSize: '20px', textAlign: 'center' }}>API</span>
          <button
            className="nodrag"
            onClick={() => setShowPanel(true)}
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
            Configurar API
          </button>
        </div>
        {showPanel && (
          <div
            className="nodrag"
            onMouseDown={(e) => {
              e.stopPropagation();
              setShowPanel(false);
            }}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0, 0, 0, 0.3)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              paddingTop: '72px',
              zIndex: 10000,
            }}
          >
            <div
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              style={{
                width: 'min(900px, 92vw)',
                background: '#fff',
                border: '1px solid #d9d9d9',
                borderRadius: '8px',
                boxShadow: '0 10px 30px rgba(0, 0, 0, 0.2)',
              }}
            >
              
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
                <span>Configuracion API</span>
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
              <div style ={{ padding: '16px', borderBottom: '1px solid #eee' }}>
                <label
                  style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: 'bold', color: '#333' }}
                >
                  Método HTTP
                </label>
                <select
                value={config.method ?? 'GET'}
                onChange={(e) =>{
                  updateNode(id, (draft) => {
                    draft.config = draft.config ?? {};
                    draft.config.method = e.target.value;
                    draft.content = draft.content ?? {};
                    draft.content.config = draft.content.config ?? {};
                    draft.content.config.method = e.target.value;
                  });
                }}
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>
              <div style ={{ padding: '16px', borderBottom: '1px solid #eee' }}>
                <label
                  style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: 'bold', color: '#333' }}
                >
                 Autenticacion </label>
                <select
                value={config.authType ?? 'none'}
                onChange={(e) =>{
                  updateNode(id, (draft) => {
                    draft.config = draft.config ?? {};
                    draft.config.authType = e.target.value;
                    draft.content = draft.content ?? {};
                    draft.content.config = draft.content.config ?? {};
                    draft.content.config.authType = e.target.value;
                  });
                }}

                >
                  <option value="none">Ninguna</option>
                  <option value="basic">Basic</option>
                  <option value="bearer">Bearer Token</option>
                </select>
                {(config.authType ?? 'none') === 'basic' && (
                  <div style={{ marginTop: '12px' }}>
                    <input type="text" placeholder="Usuario"
                    value={config.username ?? ''}
                    style={{ marginBottom: '8px', width: '100%' }}
                    onChange={(e) => updateNode(id, (draft) => {
                      draft.config = draft.config ?? {};
                      draft.config.username = e.target.value;
                      draft.content = draft.content ?? {};
                      draft.content.config = draft.content.config ?? {};
                      draft.content.config.username = e.target.value;
                    })}
                    />
                    <input type="password" placeholder="Contraseña"
                    value={config.password ?? ''}
                    style={{ width: '100%' }}
                    onChange={(e) => updateNode(id, (draft) => {
                      draft.config = draft.config ?? {};
                      draft.config.password = e.target.value;
                      draft.content = draft.content ?? {};
                      draft.content.config = draft.content.config ?? {};
                      draft.content.config.password = e.target.value;
                    })}
                    />
                  </div>
                )}
                {(config.authType ?? 'none') === 'bearer' && (
                  <div style={{ marginTop: '12px' }}>
                    <input type="password" placeholder="Token" style={{ width: '100%' }}
                    value={config.authToken ?? ''}
                    onChange={(e) => updateNode(id, (draft) => {
                      draft.config = draft.config ?? {};
                      draft.config.authToken = e.target.value;
                      draft.content = draft.content ?? {};
                      draft.content.config = draft.content.config ?? {};
                      draft.content.config.authToken = e.target.value;
                    })}
                    />
                  </div>
                )}
              </div>
              <div style={{ padding: '16px' }}>
                <label
                  style={{ display: 'block', marginBottom: '6px', fontSize: '12px', fontWeight: 'bold', color: '#333' }}
                >
                  URL de la API
                </label>
                <input
                  className="nodrag"
                  type="url"
                  value={urlInput}
                  placeholder="https://mi-api.com/endpoint"
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitUrl();
                      e.currentTarget.blur();
                    }
                  }}
                  onChange={(e) => setUrlInput(e.target.value)}
                  onBlur={commitUrl}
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
            </div>
          </div>
        )}
      </GraphNode>
    );
  },
});
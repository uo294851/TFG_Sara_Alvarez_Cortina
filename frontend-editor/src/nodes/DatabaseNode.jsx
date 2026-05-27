import React, { useState, useCallback, useEffect, useRef } from 'react';
import { GraphNode, createJdmNode, useDecisionGraphActions, useDecisionGraphState } from '@gorules/jdm-editor';
// --- ESTILOS PARA EL MODAL ---
const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0, 0, 0, 0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const modalContentStyle = {
  width: 'min(600px, 90vw)',
  background: '#fff',
  borderRadius: '8px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
  overflow: 'hidden',
};

const headerStyle = {
  padding: '12px 16px',
  borderBottom: '1px solid #eee',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  fontWeight: 'bold',
};

const labelStyle = {
  display: 'block',
  marginBottom: '8px',
  fontSize: '14px',
  fontWeight: '500',
};
const ENV_VAR_RE = /^\$\{[A-Za-z_][A-Za-z0-9_]*\}$/;
const isEnvVar = (val) => !val || ENV_VAR_RE.test(val);
const envVarError = 'Usa el formato ${VARIABLE} (ej: ${DB_PASSWORD})';

// --- NODO BASE DE DATOS ---
export const databaseNode = createJdmNode({
  kind: 'database',
  displayName: 'DataBase',
  icon: '🛢️',
  color: '#f05b40',
  group: 'Custom',
  handleLeft: true,
  handleRight: true,
  type: 'customNode',
  generateNode: () => ({
    name: 'Base de Datos',
    content: {
      kind: 'database', // Importante para que el backend lo reconozca
      config: {
        query: 'SELECT * FROM clientes WHERE id = {id}',
        dbType: 'postgres',
        host: '',
        port: '',
        database: '',
        username: '',
        password: '',
        schema: '',
        ssl: false,
        connectionString: '',
        timeoutMs: '',
        poolMin: '',
        poolMax: '',
        options: '',
      },
    },
  }),
  renderNode: ({ id, data, selected, specification }) => {
    const { updateNode } = useDecisionGraphActions();
    const [showPanel, setShowPanel] = useState(false);
    const [showConfig, setShowConfig] = useState(false);
    const queryDivRef = useRef(null);

    // Leer config desde el estado interno JDM (la única fuente de verdad)
    const config = useDecisionGraphState(
      (state) => (state.decisionGraph?.nodes || []).find((n) => n.id === id)?.content?.config ?? {}
    );

    // Inicializar el editor de texto al abrir el panel
    useEffect(() => {
      if (showPanel && queryDivRef.current) {
        queryDivRef.current.innerText = config.query ?? '';
      }
    }, [showPanel]);

    const updateConfigField = useCallback((field, value) => {
      updateNode(id, (draft) => {
        if (!draft.content) draft.content = { kind: 'database', config: {} };
        if (!draft.content.config) draft.content.config = {};
        draft.content.config[field] = value;
      });
    }, [id, updateNode]);
    
    return (
      <GraphNode id={id} specification={specification} name={data.name} isSelected={selected}>
        {/* 1. Vista en el Grafo (Cajita) */}
        <div style={{ padding: '8px', background: 'white', minWidth: '160px' }}>
          <div style={{ fontSize: '10px', color: '#888', marginBottom: '4px' }}>SQL PREVIEW:</div>
          <code style={{ fontSize: '9px', display: 'block', background: '#f5f5f5', padding: '4px', borderRadius: '4px', overflow: 'hidden' }}>
            {(config.query ?? '').length > 0 ? ((config.query ?? '').substring(0, 30) + ((config.query ?? '').length > 30 ? '...' : '')) : 'Sin consulta'}
          </code>
          <button 
            className="nodrag"
            onClick={() => setShowPanel(true)}
            style={{ 
              width: '100%', 
              marginTop: '8px', 
              cursor: 'pointer', 
              fontSize: '11px',
              padding: '4px',
              borderRadius: '4px',
              border: '1px solid #d9d9d9'
            }}
          >
            Editar Consulta
          </button>
        </div>

        {/* 2. El Panel (Modal) */}
        {showPanel && (
          <div className="nodrag" style={modalOverlayStyle} onClick={() => setShowPanel(false)}>
            <div style={modalContentStyle} onClick={(e) => e.stopPropagation()}>
              <div style={headerStyle}>
                <span>Configuración de Base de Datos</span>
                <button 
                  onClick={() => setShowPanel(false)}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '18px' }}
                >
                  ×
                </button>
              </div>

              
              <div style={{ padding: '10px' }}>
                <label style={labelStyle}>Consulta SQL (SQLite)</label>

<div
  ref={queryDivRef}
  className="nodrag"
  contentEditable={true}
  suppressContentEditableWarning={true}
  style={{
    width: '100%',
    minHeight: '150px',
    fontFamily: 'monospace',
    padding: '10px',
    border: '2px solid #1890ff',
    borderRadius: '4px',
    backgroundColor: '#ffffff',
    color: '#000',
    outline: 'none',
    whiteSpace: 'pre-wrap'
  }}
  onKeyDown={(e) => e.stopPropagation()}
  onKeyUp={(e) => e.stopPropagation()}
  onPointerDown={(e) => e.stopPropagation()}
  onInput={(e) => {
    updateConfigField('query', e.currentTarget.innerText);
  }}
/>
                <p style={{ fontSize: '12px', color: '#666', marginTop: '10px' }}>
                  Ejemplo: <code>SELECT * FROM clientes WHERE id = {"{id}"}</code>
                </p>
                <button
                  type="button"
                  className="nodrag"
                  onClick={() => setShowConfig(v => !v)}
                  style={{
                    marginTop: '10px',
                    padding: '6px 10px',
                    borderRadius: '4px',
                    border: '1px solid #d9d9d9',
                    background: '#f8f8f8',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  {showConfig ? 'Ocultar configuración' : 'Configurar conexión'}
                </button>

                {showConfig && (
                  <div style={{ marginTop: '12px', padding: '0px' }}>
                    <label style={labelStyle}>Tipo de base de datos</label>
                    <select
                      className="nodrag"
                      style={{ width: '100%', padding: '5px', marginBottom: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
                      value={config.dbType ?? 'postgres'}
                      onChange={e => { updateConfigField('dbType', e.target.value); }}
                    >
                      <option value="postgres">PostgreSQL</option>
                      <option value="mysql">MySQL</option>
                      <option value="sqlite">SQLite</option>
                      </select>
                
                    {((config.dbType ?? 'postgres') === 'postgres' || (config.dbType ?? 'postgres') === 'mysql') && (
                    <div style={{ display: 'flex', gap: '10px', marginBottom: '10px' }}>
                      <div style={{ flex: 3 }}>
                      <label style={labelStyle}>Host</label>
                      <input
                        className="nodrag"
                        style={{ width: '100%', padding: '8px', marginBottom: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
                        placeholder="db.ejemplo.com"
                        value={config.host ?? ''}
                        onChange={e => { updateConfigField('host', e.target.value); }}
                      />
                      </div>
                      <div style={{ flex: 1 }}>

                      <label style={labelStyle}>Puerto</label>
                      <input
                        className="nodrag"
                        style={{ width: '100%', padding: '8px', marginBottom: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
                        placeholder="5432"
                        value={config.port ?? ''}
                        onChange={e => { updateConfigField('port', e.target.value); }}
                      />
                      </div>
                    </div>
                    )}
                    <label style={labelStyle}>Base de datos</label>
                    <input
                      className="nodrag"
                      style={{ width: '100%', padding: '8px', marginBottom: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
                      placeholder="nombre_db"
                      value={config.database ?? ''}
                      onChange={e => { updateConfigField('database', e.target.value); }}
                    />

                  {((config.dbType ?? 'postgres') === 'postgres' || (config.dbType ?? 'postgres') === 'mysql') && (
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>Usuario</label>
                        <input
                          className="nodrag"
                          style={{ width: '100%', padding: '8px', marginBottom: '4px', border: `1px solid ${isEnvVar(config.username ?? '') ? '#ccc' : '#ff4d4f'}`, borderRadius: '4px' }}
                          placeholder="${DB_USER}"
                          value={config.username ?? ''}
                          onChange={e => { updateConfigField('username', e.target.value); }}
                        />
                        {!isEnvVar(config.username ?? '') && <p style={{ color: '#ff4d4f', fontSize: '11px', margin: '0 0 10px' }}>{envVarError}</p>}
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>Contraseña</label>
                        <input
                          className="nodrag"
                          style={{ width: '100%', padding: '8px', marginBottom: '4px', border: `1px solid ${isEnvVar(config.password ?? '') ? '#ccc' : '#ff4d4f'}`, borderRadius: '4px' }}
                          placeholder="${DB_PASSWORD}"
                          value={config.password ?? ''}
                          onChange={e => { updateConfigField('password', e.target.value); }}
                        />
                        {!isEnvVar(config.password ?? '') && <p style={{ color: '#ff4d4f', fontSize: '11px', margin: '0 0 10px' }}>{envVarError}</p>}
                      </div>
                    </div>
                  )}

                    <label style={labelStyle}>Connection string (opcional)</label>
                    <input
                      className="nodrag"
                      style={{ width: '100%', padding: '8px', marginBottom: '10px', border: '1px solid #ccc', borderRadius: '4px' }}
                      placeholder="postgres://user:pass@host:5432/db"
                      value={config.connectionString ?? ''}
                      onChange={e => { updateConfigField('connectionString', e.target.value); }}
                    />
                    {(config.dbType ?? 'postgres') !== 'sqlite' && (
                      <div>
                        <label style={labelStyle}>SSL</label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', fontSize: '13px' }}>
                          <input
                            type="checkbox"
                            checked={!!config.ssl}
                            onChange={e => { updateConfigField('ssl', e.target.checked); }}
                          />
                          Habilitar SSL/TLS
                        </label>
                      </div>
                    )}
                    <label style={labelStyle}>Opciones adicionales</label>
                    <input
                      className="nodrag"
                      style={{ width: '100%', padding: '8px', border: '1px solid #ccc', borderRadius: '4px' }}
                      placeholder="param1=valor&param2=valor"
                      value={config.options ?? ''}
                      onChange={e => { updateConfigField('options', e.target.value); }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </GraphNode>
    );
  },
});

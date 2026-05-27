import React, { useContext, useState } from 'react';
import { TestsContext } from './App.jsx';

const labelStyle = {
  fontSize: '11px',
  fontWeight: 'bold',
  color: '#6b7280',
  display: 'block',
  marginBottom: '3px',
};

const textareaStyle = {
  width: '100%',
  fontSize: '11px',
  fontFamily: 'monospace',
  border: '1px solid #e5e7eb',
  borderRadius: '4px',
  padding: '6px',
  resize: 'vertical',
  outline: 'none',
  boxSizing: 'border-box',
  background: '#f9fafb',
};

function TestCase({ tc, result, onChange, onDelete }) {
  const [expanded, setExpanded] = useState(true);

  const statusColor = result ? (result.passed ? '#16a34a' : '#dc2626') : '#9ca3af';
  const statusIcon = result ? (result.passed ? '✓' : '✗') : '○';
  const bgColor = result ? (result.passed ? '#f0fdf4' : '#fff5f5') : '#ffffff';
  const borderColor = result ? (result.passed ? '#bbf7d0' : '#fecaca') : '#e5e7eb';

  return (
    <div style={{
      border: `1px solid ${borderColor}`,
      borderRadius: '8px',
      background: bgColor,
      overflow: 'hidden',
      transition: 'background 0.2s, border-color 0.2s',
      flexShrink: 0,
    }}>
      {/* Cabecera del caso */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '8px 10px' }}>
        <span style={{ color: statusColor, fontWeight: 'bold', fontSize: '14px', flexShrink: 0, width: '16px', textAlign: 'center' }}>
          {statusIcon}
        </span>
        <input
          value={tc.name}
          onChange={e => onChange('name', e.target.value)}
          placeholder="Nombre del caso"
          style={{
            flex: 1,
            fontSize: '12px',
            border: 'none',
            background: 'transparent',
            outline: 'none',
            fontWeight: 'bold',
            color: '#111827',
            minWidth: 0,
          }}
        />
        <button
          onClick={() => setExpanded(v => !v)}
          style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '11px', color: '#9ca3af', padding: '2px 4px' }}
        >
          {expanded ? '▲' : '▼'}
        </button>
        <button
          onClick={onDelete}
          style={{
            border: '1px solid #fca5a5',
            background: '#fff5f5',
            color: '#dc2626',
            borderRadius: '4px',
            cursor: 'pointer',
            fontSize: '11px',
            padding: '2px 6px',
            fontWeight: 'bold',
          }}
        >×</button>
      </div>

      {expanded && (
        <div style={{ padding: '8px 10px', borderTop: '1px solid #e5e7eb', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div>
            <label style={labelStyle}>Contexto de entrada (JSON)</label>
            <textarea
              value={tc.contextStr}
              onChange={e => onChange('contextStr', e.target.value)}
              rows={3}
              placeholder='{"campo": "valor"}'
              style={textareaStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Output esperado (JSON)</label>
            <textarea
              value={tc.expectedStr}
              onChange={e => onChange('expectedStr', e.target.value)}
              rows={3}
              placeholder='{"resultado": "valor"}'
              style={textareaStyle}
            />
          </div>
          {result && !result.passed && (
            <div>
              <label style={{ ...labelStyle, color: '#dc2626' }}>
                {result.error ? 'Error' : 'Output obtenido'}
              </label>
              <pre style={{
                fontSize: '11px',
                fontFamily: 'monospace',
                background: '#fff5f5',
                border: '1px solid #fecaca',
                borderRadius: '4px',
                padding: '6px',
                margin: 0,
                overflowX: 'auto',
                color: '#991b1b',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}>
                {result.error ?? JSON.stringify(result.actual, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function TestsPanel() {
  const {
    testCases,
    testResults,
    batchLoading,
    batchProgress,
    runTests,
    addTestCase,
    updateTestCase,
    deleteTestCase,
  } = useContext(TestsContext);

  const passed = testResults.filter(r => r.passed).length;
  const total = testResults.length;
  const percentage = total > 0 ? Math.round((passed / total) * 100) : null;
  const allPassed = total > 0 && passed === total;

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', background: '#f7f7fb', fontFamily: 'sans-serif' }}>
      {/* Cabecera */}
      <div style={{
        padding: '12px 14px',
        borderBottom: '1px solid #e6e6f0',
        background: 'white',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div style={{ fontWeight: 'bold', fontSize: '13px', color: '#111827' }}>Tests</div>
        <button
          onClick={runTests}
          disabled={batchLoading || testCases.length === 0}
          style={{
            border: 'none',
            background: batchLoading || testCases.length === 0 ? '#e5e7eb' : '#111827',
            color: batchLoading || testCases.length === 0 ? '#9ca3af' : 'white',
            borderRadius: '6px',
            padding: '5px 10px',
            cursor: batchLoading || testCases.length === 0 ? 'not-allowed' : 'pointer',
            fontSize: '12px',
            fontWeight: 'bold',
            transition: 'background 0.15s',
          }}
        >
          {batchLoading ? `${batchProgress.current}/${batchProgress.total}...` : 'Ejecutar todos'}
        </button>
      </div>

      {/* Resumen de resultados */}
      {total > 0 && (
        <div style={{ padding: '10px 14px', background: 'white', borderBottom: '1px solid #e6e6f0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', marginBottom: '6px' }}>
            <span style={{ fontWeight: 'bold', color: allPassed ? '#16a34a' : '#dc2626' }}>
              {passed}/{total} pasados ({percentage}%)
            </span>
            {!allPassed && (
              <span style={{ color: '#dc2626', fontSize: '11px' }}>
                {total - passed} fallido{total - passed !== 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div style={{ height: '6px', background: '#fee2e2', borderRadius: '3px', overflow: 'hidden' }}>
            <div style={{
              height: '100%',
              width: `${percentage}%`,
              background: '#16a34a',
              borderRadius: '3px',
              transition: 'width 0.4s ease',
            }} />
          </div>
        </div>
      )}

      {/* Lista de casos */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {testCases.length === 0 ? (
          <div style={{
            border: '1px dashed #d1d5db',
            borderRadius: '10px',
            padding: '20px 16px',
            fontSize: '12px',
            color: '#6b7280',
            background: '#f9fafb',
            textAlign: 'center',
            lineHeight: 1.6,
          }}>
            Añade casos de prueba para empezar.<br />
            Cada caso define un input y el output esperado.
          </div>
        ) : (
          testCases.map(tc => {
            const result = testResults.find(r => r.id === tc.id);
            return (
              <TestCase
                key={tc.id}
                tc={tc}
                result={result}
                onChange={(field, val) => updateTestCase(tc.id, field, val)}
                onDelete={() => deleteTestCase(tc.id)}
              />
            );
          })
        )}
      </div>

      {/* Pie */}
      <div style={{ padding: '10px 14px', borderTop: '1px solid #e6e6f0', background: 'white' }}>
        <button
          onClick={addTestCase}
          style={{
            width: '100%',
            padding: '8px',
            background: '#111827',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '12px',
            fontWeight: 'bold',
          }}
        >
          + Añadir caso
        </button>
      </div>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { GraphNode, createJdmNode, useDecisionGraphActions } from '@gorules/jdm-editor';

export const alertaNode = createJdmNode({
  kind: 'alerta',
  displayName: 'Alerta',
  icon: '🚨',
  group: 'Custom',
  handleLeft: true,
  handleRight: true,
  type: 'customNode',
  generateNode: () => ({
    name: 'Nueva Alerta',
    config: { factor: 2.0 },
  }),
  renderNode: ({ id, data, selected, specification }) => {
    const { updateNode } = useDecisionGraphActions();
    const factorValue = data?.content?.config?.factor ?? data?.config?.factor ?? 2.0;
    const [factorInput, setFactorInput] = useState(String(factorValue));

    useEffect(() => {
      setFactorInput(String(factorValue));
    }, [factorValue]);

    const commitFactor = () => {
      const value = Number.parseFloat(factorInput);
      updateNode(id, (draft) => {
        draft.config = draft.config ?? {};
        draft.config.factor = Number.isFinite(value) ? value : 0;
        draft.content = draft.content ?? {};
        draft.content.config = draft.content.config ?? {};
        draft.content.config.factor = Number.isFinite(value) ? value : 0;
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
        <div style={{
          padding: '12px',
          background: 'white',
          border: selected ? '2px solid #1890ff' : '1px solid #d9d9d9',
          borderRadius: '8px',
          minWidth: '180px',
          boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          alignItems: 'center',
          color: '#333',
        }}>
          <span style={{ fontSize: '20px' }}>🚨</span>
          <input
            className="nodrag"
            type="number"
            step="0.1"
            value={factorInput}
            placeholder="Factor"
            onMouseDown={e => e.stopPropagation()}
            onPointerDown={e => e.stopPropagation()}
            onKeyDown={e => e.stopPropagation()}
            onChange={e => setFactorInput(e.target.value)}
            onBlur={commitFactor}
            style={{
              width: '100%',
              padding: '6px 8px',
              border: '1px solid #d9d9d9',
              borderRadius: '6px',
              fontSize: '12px',
            }}
          />
        </div>
      </GraphNode>
    );
  },
});

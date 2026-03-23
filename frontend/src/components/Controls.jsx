import React from 'react';

export default function Controls({ minimized, onMinimize, onHideGranular }) {
  return (
    <div className="graph-controls">
      <button type="button" onClick={onMinimize}>
        {minimized ? 'Restore' : 'Minimize'}
      </button>
      <button type="button" onClick={onHideGranular}>Hide Granular Overlay</button>
    </div>
  );
}

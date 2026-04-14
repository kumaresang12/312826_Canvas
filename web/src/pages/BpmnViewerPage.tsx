import React, { useEffect, useState } from 'react';

import BpmnDiagramViewer from '../components/BpmnDiagramViewer';

const STORAGE_KEY = 'canvas:bpmn-xml';

/**
 * Standalone full-screen BPMN viewer page.
 * Reads BPMN XML from sessionStorage (written by the BPMN button in the journey flow toolbar).
 */
const BpmnViewerPage: React.FC = () => {
  const [xml, setXml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (stored) {
      setXml(stored);
    } else {
      setError('No BPMN data found. Please open this page from the journey flow toolbar.');
    }
  }, []);

  if (error) {
    return (
      <div className="bpmn-page bpmn-page--error">
        <p className="bpmn-page__error-title">Unable to load BPMN diagram</p>
        <p className="bpmn-page__error-detail">{error}</p>
      </div>
    );
  }

  if (!xml) {
    return (
      <div className="bpmn-page bpmn-page--loading">
        <p>Loading BPMN diagram…</p>
      </div>
    );
  }

  return (
    <div className="bpmn-page">
      <BpmnDiagramViewer xml={xml} className="bpmn-page__viewer" />
    </div>
  );
};

export default BpmnViewerPage;

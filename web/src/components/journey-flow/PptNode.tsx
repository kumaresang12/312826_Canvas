import React from 'react';
import type { NodeProps } from '@xyflow/react';
import PptPreview from '../PptPreview';
// Import local PPT asset so Vite resolves it to a public URL
// Import PPT as a URL so Vite treats it as a static asset instead of parsing it as JS
import checkPpt from '../../assets/check_ppt.pptx?url';

const PptNode: React.FC<NodeProps> = ({ data }) => {
  const src = typeof data?.src === 'string' && data.src.length > 0 ? data.src : (checkPpt as string);
  const title = typeof data?.title === 'string' ? data.title : 'PPT Preview';

  return (
    <div className="journey-flow-ppt-node" style={{ width: 720, height: 480, display: 'flex' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <PptPreview src={src} title={title} />
      </div>
    </div>
  );
};

export default PptNode;

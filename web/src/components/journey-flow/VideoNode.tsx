import React from 'react';
import type { NodeProps } from '@xyflow/react';
import VideoPreview from '../VideoPreview';
import checkVideo from '../../assets/check-video.mp4';

const VideoNode: React.FC<NodeProps> = ({ data }) => {
  // Prefer explicit src from node data (for flexibility), otherwise use the imported asset
  const src = typeof data?.src === 'string' && data.src.length > 0 ? data.src : checkVideo;
  const title = typeof data?.title === 'string' ? data.title : 'Video Preview';

  return (
    <div className="journey-flow-video-node" style={{ width: 720, height: 480 }}>
      <VideoPreview src={src} title={title} />
    </div>
  );
};

export default VideoNode;

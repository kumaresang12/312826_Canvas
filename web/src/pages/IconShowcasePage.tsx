import React from 'react';

import IconShowcase from '../components/IconShowcase';
import '../styles/icon-showcase.scss';

/**
 * Icon Showcase Page
 *
 * Visual documentation page displaying all available Material Design icons
 * from react-icons/md in a searchable, filterable grid.
 */
const IconShowcasePage: React.FC = () => {
  return <IconShowcase columns={8} iconSize={24} showSearch={true} showCopyButton={true} />;
};

export default IconShowcasePage;

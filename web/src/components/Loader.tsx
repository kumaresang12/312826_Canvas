import { EllipseLoader, Typography } from '@reinvention-ai/canvas-core';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { BsFillHandIndexThumbFill } from 'react-icons/bs';

type LoaderProps = {
  /** Pre-translated display string */
  text?: string;
  /** Key under the `status` namespace (e.g. `loading?.default`) */
  textKey?: string;
  textKeyValues?: Record<string, string | number>;
  showIcon?: boolean;
};

const Loader: React.FC<LoaderProps> = ({
  text,
  textKey,
  textKeyValues,
  showIcon = false,
}) => {
  const { t } = useTranslation('status');

  const displayText =
    text ??
    (textKey ? t(textKey, textKeyValues) : t('loading?.clientContextAssembly'));

  return (
    <div className="flex flex-col items-center justify-center h-[80vh] bg-bg-default">
      <EllipseLoader />
      <Typography variant="body-lg">{displayText}</Typography>
      {showIcon && <BsFillHandIndexThumbFill className="text-black text-2xl mt-2" />}
    </div>
  );
};

export default Loader;

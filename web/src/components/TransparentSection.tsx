import type { PropsWithChildren } from 'react';

type TransparentSectionProps = PropsWithChildren<{
  className?: string;
}>;

export default function TransparentSection({ children, className = '' }: TransparentSectionProps) {
  return (
    <div className="w-full h-full min-h-0">
      <div
        className={`h-full w-full min-h-0 flex flex-col overflow-hidden rounded-[12px] bg-transparent pb-[8px] pl-[16px] pr-[24px] pt-[20px] font-sans ${className}`}
      >
        {children}
      </div>
    </div>
  );
}

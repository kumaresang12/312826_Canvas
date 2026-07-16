import React from 'react';

const iconClass = 'flex-shrink-0';

/** Document/task style icon – use when API returns icon key "task" */
export function IconTask(props: React.SVGProps<SVGSVGElement>) {
  const { className, ...restProps } = props;
  const mergedClassName = [iconClass, className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergedClassName}
      {...restProps}
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
      <path d="M10 9H8" />
    </svg>
  );
}

/** People/resource icon – use when API returns icon key "people" */
export function IconPeople(props: React.SVGProps<SVGSVGElement>) {
  const { className, ...restProps } = props;
  const mergedClassName = [iconClass, className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergedClassName}
      {...restProps}
    >
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

/** Clock/blocker icon – use when API returns icon key "clock" */
export function IconClock(props: React.SVGProps<SVGSVGElement>) {
  const { className, ...restProps } = props;
  const mergedClassName = [iconClass, className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergedClassName}
      {...restProps}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}

/** Alert/info icon – use when API returns icon key "alert" */
export function IconAlert(props: React.SVGProps<SVGSVGElement>) {
  const { className, ...restProps } = props;
  const mergedClassName = [iconClass, className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergedClassName}
      {...restProps}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

/** Check/success icon – use when API returns icon key "check" */
export function IconCheck(props: React.SVGProps<SVGSVGElement>) {
  const { className, ...restProps } = props;
  const mergedClassName = [iconClass, className].filter(Boolean).join(' ');
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={mergedClassName}
      {...restProps}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M8 12l3 3 5-5" />
    </svg>
  );
}

type IconComponent = React.FC<React.SVGProps<SVGSVGElement>>;

/** Map API icon key to icon component. Backend returns icon key in notification payload. */
export const iconKeyToComponent: Record<string, IconComponent> = {
  task: IconTask,
  people: IconPeople,
  clock: IconClock,
  alert: IconAlert,
  check: IconCheck,
};

/** Renders the icon for a notification using the icon key from the API response. */
export function NotificationIcon({
  iconKey,
  className: propsClassName,
  ...restProps
}: { iconKey?: string } & React.SVGProps<SVGSVGElement>) {
  const Icon = (iconKey && iconKeyToComponent[iconKey]) || IconTask;
  const mergedClassName = [propsClassName].filter(Boolean).join(' ');
  return <Icon className={mergedClassName || undefined} {...restProps} />;
}

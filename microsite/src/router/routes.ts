export const ROUTE_PATHS = {
  MICROSITE: "/home",
  EXPLORE_DIGITAL_CORE: "/explore/digital-core",
  EXPLORE_CYBERSECURITY: "/explore/cybersecurity",
  EXPLORE_FINANCE: "/explore/finance",
  EXPLORE_INDUSTRY_ENTERPRISE: "/explore/industry-enterprise",
  EXPLORE_SUPPLY_CHAIN: "/explore/supply-chain",
  EXPLORE_SONG: "/explore/song",
  WHY_REINVENTION_AI: "/why-reinvention-ai",
  LEARN: "/learn",
  CONNECT: "/connect",
} as const;

export type RoutePath = (typeof ROUTE_PATHS)[keyof typeof ROUTE_PATHS];

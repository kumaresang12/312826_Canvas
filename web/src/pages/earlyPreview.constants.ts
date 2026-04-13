import type { DropdownOption } from '@reinvention-ai/canvas-core';

export type EarlyPreviewFormState = {
  email: string;
  businessAndRegions: string;
  marketsIndustryDetails: string;
  location: string;
  consentAccepted: boolean;
};

export const BUSINESS_UNIT_OPTIONS: DropdownOption[] = [
  {
    id: 'reinvention-partners',
    label: 'Reinvention Partners',
    value: 'reinvention-partners',
    children: [
      { id: 'cybersecurity', label: 'Cybersecurity', value: 'Cybersecurity' },
      { id: 'digital-core', label: 'Digital Core', value: 'Digital Core' },
      { id: 'finance', label: 'Finance', value: 'Finance' },
      {
        id: 'industry-and-enterprise',
        label: 'Industry and Enterprise',
        value: 'Industry and Enterprise',
      },
      { id: 'song', label: 'Song', value: 'Song' },
      {
        id: 'supply-chain-and-engineering',
        label: 'Supply Chain and Engineering',
        value: 'Supply Chain and Engineering',
      },
      { id: 'talent', label: 'Talent', value: 'Talent' },
    ],
  },
  {
    id: 'reinvention-engines',
    label: 'Reinvention Engines',
    value: 'reinvention-engines',
    children: [
      { id: 'industry-and-process', label: 'Industry and Process', value: 'Industry and Process' },
      { id: 'technology', label: 'Technology', value: 'Technology' },
      { id: 'ai-and-data', label: 'AI and Data', value: 'AI and Data' },
    ],
  },
  {
    id: 'client-success-commercial',
    label: 'Client Success',
    value: 'client-success-commercial',
    children: [
      { id: 'commercial', label: 'Commercial', value: 'Commercial' },
      { id: 'offerings-and-products', label: 'Offerings and Products', value: 'Offerings and Products' },
      {
        id: 'integrated-delivery-governance',
        label: 'Integrated Delivery Governance',
        value: 'Integrated Delivery Governance',
      },
      {
        id: 'integrated-quality-group',
        label: 'Integrated Quality Group',
        value: 'Integrated Quality Group',
      },
      { id: 'growth-and-strategy', label: 'Growth and Strategy', value: 'Growth and Strategy' },
    ],
  },
  {
    id: 'others',
    label: 'Others',
    value: 'Others',
  },
];

export const INDUSTRY_OPTIONS: DropdownOption[] = [
  { id: 'communications-media', label: 'Communications & Media', value: 'Communications & Media' },
  { id: 'software-platforms', label: 'Software & Platforms', value: 'Software & Platforms' },
  { id: 'banking', label: 'Banking', value: 'Banking' },
  { id: 'capital-markets', label: 'Capital Markets', value: 'Capital Markets' },
  { id: 'insurance', label: 'Insurance', value: 'Insurance' },
  { id: 'health', label: 'Health', value: 'Health' },
  { id: 'public-service', label: 'Public Service', value: 'Public Service' },
  { id: 'aerospace-defense', label: 'Aerospace & Defense', value: 'Aerospace & Defense' },
  { id: 'automotive-mobility', label: 'Automotive & Mobility', value: 'Automotive & Mobility' },
  {
    id: 'industrial-equipment-infrastructure-services',
    label: 'Industrial Equipment, Infrastructure & Services',
    value: 'Industrial Equipment, Infrastructure & Services',
  },
  { id: 'consumer-goods-services', label: 'Consumer Goods & Services', value: 'Consumer Goods & Services' },
  { id: 'retail', label: 'Retail', value: 'Retail' },
  { id: 'travel', label: 'Travel', value: 'Travel' },
  { id: 'life-sciences', label: 'Life Sciences', value: 'Life Sciences' },
  { id: 'chemicals', label: 'Chemicals', value: 'Chemicals' },
  { id: 'natural-resources', label: 'Natural Resources', value: 'Natural Resources' },
  { id: 'energy', label: 'Energy', value: 'Energy' },
  { id: 'utilities', label: 'Utilities', value: 'Utilities' },
  { id: 'others', label: 'Others', value: 'Others' },
];

export const LOCATION_OPTIONS: DropdownOption[] = [
  { id: 'argentina', label: 'Argentina', value: 'Argentina' },
  { id: 'australia', label: 'Australia', value: 'Australia' },
  { id: 'austria', label: 'Austria', value: 'Austria' },
  { id: 'bangladesh', label: 'Bangladesh', value: 'Bangladesh' },
  { id: 'belgium', label: 'Belgium', value: 'Belgium' },
  { id: 'brazil', label: 'Brazil', value: 'Brazil' },
  { id: 'canada', label: 'Canada', value: 'Canada' },
  { id: 'chile', label: 'Chile', value: 'Chile' },
  { id: 'china', label: 'China', value: 'China' },
  { id: 'colombia', label: 'Colombia', value: 'Colombia' },
  { id: 'costa-rica', label: 'Costa Rica', value: 'Costa Rica' },
  { id: 'czech-republic', label: 'Czech Republic', value: 'Czech Republic' },
  { id: 'denmark', label: 'Denmark', value: 'Denmark' },
  { id: 'egypt', label: 'Egypt', value: 'Egypt' },
  { id: 'finland', label: 'Finland', value: 'Finland' },
  { id: 'france', label: 'France', value: 'France' },
  { id: 'germany', label: 'Germany', value: 'Germany' },
  { id: 'greece', label: 'Greece', value: 'Greece' },
  { id: 'hungary', label: 'Hungary', value: 'Hungary' },
  { id: 'india', label: 'India', value: 'India' },
  { id: 'indonesia', label: 'Indonesia', value: 'Indonesia' },
  { id: 'ireland', label: 'Ireland', value: 'Ireland' },
  { id: 'israel', label: 'Israel', value: 'Israel' },
  { id: 'italy', label: 'Italy', value: 'Italy' },
  { id: 'japan', label: 'Japan', value: 'Japan' },
  { id: 'kenya', label: 'Kenya', value: 'Kenya' },
  { id: 'kuwait', label: 'Kuwait', value: 'Kuwait' },
  { id: 'luxembourg', label: 'Luxembourg', value: 'Luxembourg' },
  { id: 'malaysia', label: 'Malaysia', value: 'Malaysia' },
  { id: 'mauritius', label: 'Mauritius', value: 'Mauritius' },
  { id: 'mexico', label: 'Mexico', value: 'Mexico' },
  { id: 'morocco', label: 'Morocco', value: 'Morocco' },
  { id: 'netherlands', label: 'Netherlands', value: 'Netherlands' },
  { id: 'new-zealand', label: 'New Zealand', value: 'New Zealand' },
  { id: 'norway', label: 'Norway', value: 'Norway' },
  { id: 'oman', label: 'Oman', value: 'Oman' },
  { id: 'pakistan', label: 'Pakistan', value: 'Pakistan' },
  { id: 'panama', label: 'Panama', value: 'Panama' },
  { id: 'peru', label: 'Peru', value: 'Peru' },
  { id: 'philippines', label: 'Philippines', value: 'Philippines' },
  { id: 'poland', label: 'Poland', value: 'Poland' },
  { id: 'portugal', label: 'Portugal', value: 'Portugal' },
  { id: 'qatar', label: 'Qatar', value: 'Qatar' },
  { id: 'romania', label: 'Romania', value: 'Romania' },
  { id: 'saudi-arabia', label: 'Saudi Arabia', value: 'Saudi Arabia' },
  { id: 'singapore', label: 'Singapore', value: 'Singapore' },
  { id: 'slovakia', label: 'Slovakia', value: 'Slovakia' },
  { id: 'south-africa', label: 'South Africa', value: 'South Africa' },
  { id: 'south-korea', label: 'South Korea', value: 'South Korea' },
  { id: 'spain', label: 'Spain', value: 'Spain' },
  { id: 'sri-lanka', label: 'Sri Lanka', value: 'Sri Lanka' },
  { id: 'sweden', label: 'Sweden', value: 'Sweden' },
  { id: 'switzerland', label: 'Switzerland', value: 'Switzerland' },
  { id: 'taiwan', label: 'Taiwan', value: 'Taiwan' },
  { id: 'thailand', label: 'Thailand', value: 'Thailand' },
  { id: 'turkey', label: 'Turkey', value: 'Turkey' },
  { id: 'uae', label: 'United Arab Emirates', value: 'United Arab Emirates' },
  { id: 'uk', label: 'United Kingdom', value: 'United Kingdom' },
  { id: 'us', label: 'United States', value: 'United States' },
  { id: 'vietnam', label: 'Vietnam', value: 'Vietnam' },
  { id: 'others', label: 'Others', value: 'Others' },
];

export const INITIAL_FORM_STATE: EarlyPreviewFormState = {
  email: '',
  businessAndRegions: '',
  marketsIndustryDetails: '',
  location: '',
  consentAccepted: false,
};

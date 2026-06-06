export interface TeamMember {
  id: string;
  initials: string;
  name: string;
}

export interface MockProject {
  id: string;
  title: string;
  description: string;
  associatedEntity: string;
  date: string;
  teamMembers: TeamMember[];
  isFavorite?: boolean;
  createdByMe?: boolean;
  assignedToMe?: boolean;
}

export const mockProjects: MockProject[] = [
  {
    id: '1',
    title: 'Application Rationalization - Bluewave',
    description:
      'Streamline and modernize legacy applications to reduce technical debt and improve operational efficiency across the organization.',
    associatedEntity: 'Pacific Holdings',
    date: 'Jan 2025',
    teamMembers: [
      { id: '1', initials: 'S', name: 'Sarah' },
      { id: '2', initials: 'J', name: 'John' },
      { id: '3', initials: 'M', name: 'Mike' },
    ],
    isFavorite: false,
    createdByMe: true,
    assignedToMe: true,
  },
  {
    id: '2',
    title: 'SAP S/4HANA Migration',
    description:
      'Migrate from legacy SAP ECC to S/4HANA to enable real-time analytics and improve business process efficiency.',
    associatedEntity: 'Acme Corporation',
    date: 'Jan 2025',
    teamMembers: [
      { id: '4', initials: 'A', name: 'Alice' },
      { id: '5', initials: 'B', name: 'Bob' },
    ],
    isFavorite: false,
    createdByMe: false,
    assignedToMe: true,
  },
  {
    id: '3',
    title: 'Cloud Cost Optimization',
    description:
      'Analyze and optimize cloud infrastructure spending to reduce costs while maintaining performance and reliability.',
    associatedEntity: 'Global Enterprises Inc.',
    date: 'Jan 2025',
    teamMembers: [
      { id: '6', initials: 'C', name: 'Carol' },
      { id: '7', initials: 'D', name: 'David' },
      { id: '8', initials: 'E', name: 'Emma' },
    ],
    isFavorite: true,
    createdByMe: true,
    assignedToMe: false,
  },
];

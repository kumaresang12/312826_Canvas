const EMAIL_ROLE_MAP: Record<string, string> = {
  'julie.sweet@accenture.com': 'Chair and CEO',
  't.indrajit@accenture.com': 'Delivery Manager',
  'neelima.ratra@accenture.com': 'Software Prod and Plat Eng Assoc Director',
  'manish.sharma@accenture.com': 'Chief Strategy & Services Officer',
  'senthil.ramani@accenture.com': 'Chief Offerings and Products Officer',
  'lan.guan@accenture.com': 'Chief AI & Data Officer',
  'aditi.kulkarni@accenture.com': 'Lead - Global Technology Delivery and ATC Global Network',
  'mv.koushik@accenture.com': 'Senior Technology Director',
  'rajendra.t.prasad@accenture.com': 'Chief Technology Officer & Group CEO - Technology',
  'ravi.krishnaswamy@accenture.com': 'SMD - Senior Technology Director',
  'rajesh.ramamurthi@accenture.com': 'Sr Tech Architecture Executive',
  'k.challagondla@accenture.com': 'Portfolio Delivery Lead Sr Executive',
  'mathangi.sandilya@accenture.com': 'Technology Director',
  'nirav.sampat@accenture.com': 'Lead - Operations - Delivery and Transformation',
  'srihari.hosahalli@accenture.com': 'Platform & Product Engineering Director',
  'vijeth.s.hegde@accenture.com': 'Platform & Product Engineering Executive',
};

const DEFAULT_ROLE = 'Client Account Lead';

export function getRoleByEmail(email: string | null | undefined): string {
  if (!email) return DEFAULT_ROLE;
  return EMAIL_ROLE_MAP[email.toLowerCase()] ?? DEFAULT_ROLE;
}

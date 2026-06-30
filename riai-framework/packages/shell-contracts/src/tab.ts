export interface TabConfig {
  label?: string;
  icon?: string;
  closable?: boolean;
  /** When true, each navigation opens a NEW tab. Use for /playground/:chatId etc. */
  newTab?: boolean;
}

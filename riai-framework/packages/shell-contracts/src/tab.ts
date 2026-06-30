export interface TabConfig {
  /**
   * Static tab label. Takes lower precedence than `location.state.tabLabel`
   * passed at navigate-time. For dynamic labels (e.g. chat title), omit this
   * and pass the label via: navigate(path, { state: { tabLabel: 'My Chat' } })
   */
  label?: string;
  icon?: string;
  closable?: boolean;
  /**
   * When true, navigating to this route always opens a NEW tab even if the
   * shell is already at this path. Use for parametric routes like /playground/:chatId
   * where each ID should be its own tab.
   */
  newTab?: boolean;
}

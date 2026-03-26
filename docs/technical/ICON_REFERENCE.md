# Material Design Icons Reference

This document provides a visual reference for all available Material Design
icons from `react-icons/md`.

## Quick Start

To use any icon in your components:

```tsx
import { MdSearch } from 'react-icons/md';

<MdSearch size={24} />;
```

Or with the IconButton component:

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import { MdSearch } from 'react-icons/md';

<IconButton icon={MdSearch} aria-label="Search" size="md" />;
```

## Visual Icon Showcase

To see all icons visually, use the `IconShowcase` component:

```tsx
import { IconShowcase } from '@reinvention-ai/canvas-core';

<IconShowcase />;
```

The showcase component provides:

- **Visual Grid**: All icons displayed in a searchable grid
- **Search Functionality**: Filter icons by name
- **Copy to Clipboard**: One-click copy of import statements
- **Responsive Layout**: Adjustable column count

## Icon Categories

### Navigation & Actions

- `MdHome` - Home
- `MdSearch` - Search
- `MdMenu` - Menu
- `MdClose` - Close
- `MdArrowBack` - Back arrow
- `MdArrowForward` - Forward arrow
- `MdAdd` - Add
- `MdRemove` - Remove
- `MdDelete` - Delete
- `MdEdit` - Edit
- `MdSave` - Save
- `MdCancel` - Cancel
- `MdCheck` - Check
- `MdMoreVert` - More options (vertical)
- `MdMoreHoriz` - More options (horizontal)

### Communication

- `MdEmail` - Email
- `MdPhone` - Phone
- `MdChat` - Chat
- `MdMessage` - Message
- `MdNotifications` - Notifications
- `MdSend` - Send
- `MdCall` - Call
- `MdVideoCall` - Video call

### Files & Documents

- `MdDescription` - Document
- `MdFolder` - Folder
- `MdFileUpload` - Upload
- `MdFileDownload` - Download
- `MdImage` - Image
- `MdPictureAsPdf` - PDF
- `MdInsertDriveFile` - File

### Settings & Configuration

- `MdSettings` - Settings
- `MdBuild` - Build/Tools
- `MdTune` - Tune/Adjust
- `MdPalette` - Palette/Colors
- `MdBrightness` - Brightness
- `MdDarkMode` - Dark mode
- `MdLightMode` - Light mode

### User & Account

- `MdAccountCircle` - User account
- `MdPerson` - Person
- `MdPersonAdd` - Add person
- `MdGroup` - Group
- `MdSupervisorAccount` - Supervisor
- `MdLogin` - Login
- `MdLogout` - Logout

### Media & Playback

- `MdPlayArrow` - Play
- `MdPause` - Pause
- `MdStop` - Stop
- `MdSkipNext` - Skip next
- `MdSkipPrevious` - Skip previous
- `MdVolumeUp` - Volume up
- `MdVolumeDown` - Volume down
- `MdVolumeOff` - Volume off
- `MdMic` - Microphone
- `MdVideocam` - Video camera

### Data & Analytics

- `MdBarChart` - Bar chart
- `MdPieChart` - Pie chart
- `MdShowChart` - Line chart
- `MdAnalytics` - Analytics
- `MdDashboard` - Dashboard
- `MdAssessment` - Assessment

### Location & Maps

- `MdLocationOn` - Location
- `MdMap` - Map
- `MdPlace` - Place
- `MdNavigation` - Navigation
- `MdDirections` - Directions
- `MdMyLocation` - My location

### Shopping & Commerce

- `MdShoppingCart` - Shopping cart
- `MdStore` - Store
- `MdPayment` - Payment
- `MdCreditCard` - Credit card
- `MdReceipt` - Receipt
- `MdLocalOffer` - Offer/Discount

### Time & Calendar

- `MdAccessTime` - Time
- `MdCalendarToday` - Calendar
- `MdSchedule` - Schedule
- `MdEvent` - Event
- `MdHistory` - History
- `MdWatchLater` - Watch later

### Social & Sharing

- `MdShare` - Share
- `MdFavorite` - Favorite
- `MdFavoriteBorder` - Favorite (outline)
- `MdThumbUp` - Thumb up
- `MdThumbDown` - Thumb down
- `MdComment` - Comment
- `MdReply` - Reply

### Status & Feedback

- `MdCheckCircle` - Success
- `MdError` - Error
- `MdWarning` - Warning
- `MdInfo` - Info
- `MdHelp` - Help
- `MdDone` - Done
- `MdPending` - Pending

### Common UI Icons

- `MdAdd` - Add
- `MdRemove` - Remove
- `MdClose` - Close
- `MdCheck` - Check
- `MdCancel` - Cancel
- `MdEdit` - Edit
- `MdDelete` - Delete
- `MdSave` - Save
- `MdRefresh` - Refresh
- `MdFullscreen` - Fullscreen
- `MdFullscreenExit` - Exit fullscreen
- `MdExpandMore` - Expand
- `MdExpandLess` - Collapse
- `MdArrowUpward` - Arrow up
- `MdArrowDownward` - Arrow down
- `MdArrowBack` - Arrow back
- `MdArrowForward` - Arrow forward

## Icon Naming Convention

All Material Design icons follow this pattern:

- **Prefix**: `Md` (Material Design)
- **Name**: PascalCase descriptive name
- **Variants**: Some icons have outline variants (e.g., `MdFavorite` vs
  `MdFavoriteBorder`)

### Common Suffixes

- `Outline` - Outline version (e.g., `MdFavoriteBorder`)
- `Off` - Disabled/off state (e.g., `MdNotificationsOff`)
- `On` - Enabled/on state (e.g., `MdNotificationsOn`)

## Usage with IconButton

All icons work seamlessly with the `IconButton` component:

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import { MdSearch, MdSettings, MdDelete } from 'react-icons/md';

// Basic usage
<IconButton icon={MdSearch} aria-label="Search" />

// With variants
<IconButton
  icon={MdSettings}
  aria-label="Settings"
  variant="outlined"
  color="primary"
/>

// With states
<IconButton
  icon={MdDelete}
  aria-label="Delete"
  color="danger"
  disabled={isDeleting}
  loading={isDeleting}
/>
```

## Finding Icons

### Method 1: Use IconShowcase Component

The easiest way to find icons is to use the visual showcase:

```tsx
import { IconShowcase } from '@reinvention-ai/canvas-core';

<IconShowcase
  columns={8}
  iconSize={24}
  showSearch={true}
  showCopyButton={true}
/>;
```

### Method 2: Search in IDE

In your IDE, you can:

1. Type `Md` and use autocomplete
2. Search for keywords (e.g., "search", "home", "settings")
3. Browse the `react-icons/md` exports

### Method 3: Online Reference

Visit
[react-icons.github.io/react-icons](https://react-icons.github.io/react-icons/)
for:

- Visual icon browser
- Search functionality
- Copy-paste import statements

## Icon Size Guidelines

Recommended icon sizes for different contexts:

- **Small (16-20px)**: Inline with text, dense UIs
- **Medium (24px)**: Default size, most common
- **Large (32-40px)**: Prominent actions, headers
- **Extra Large (48px+)**: Hero sections, landing pages

## Color Guidelines

Icons inherit color from their parent by default. Use color variants with
`IconButton`:

- `default` - Neutral gray
- `primary` - Brand primary color
- `secondary` - Secondary color
- `success` - Green (success states)
- `warning` - Yellow (warning states)
- `danger` - Red (error/destructive actions)
- `info` - Blue (informational)

## Accessibility

Always provide `aria-label` when using icons:

```tsx
// ??? Good
<IconButton icon={MdSearch} aria-label="Search" />

// ??? Bad - no accessible label
<IconButton icon={MdSearch} />
```

For decorative icons (no action), use `aria-hidden`:

```tsx
<MdSearch aria-hidden="true" />
```

## Performance

Icons are tree-shakeable. Only import what you need:

```tsx
// ??? Good - only imports what you use
import { MdSearch, MdHome } from 'react-icons/md';

// ??? Bad - imports entire icon set
import * as MdIcons from 'react-icons/md';
```

## Complete Icon List

For a complete list of all available icons, see the `IconShowcase` component or
visit the
[react-icons documentation](https://react-icons.github.io/react-icons/).

Total icons available: **~1000+ Material Design icons**

## Examples

### Header Icons

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import { MdSearch, MdLightMode, MdNotifications } from 'react-icons/md';

<div>
  <IconButton icon={MdSearch} aria-label="Search" size="sm" />
  <IconButton icon={MdLightMode} aria-label="Toggle theme" size="sm" />
  <IconButton icon={MdNotifications} aria-label="Notifications" size="sm" />
</div>;
```

### Sidebar Navigation

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import {
  MdAutoAwesome,
  MdHome,
  MdLightbulb,
  MdSettings,
  MdAccessTime,
} from 'react-icons/md';

<div>
  <IconButton icon={MdAutoAwesome} aria-label="Strategy" size="md" active />
  <IconButton icon={MdHome} aria-label="Home" size="md" />
  <IconButton icon={MdLightbulb} aria-label="Ideas" size="md" />
  <IconButton icon={MdSettings} aria-label="Settings" size="md" />
  <IconButton icon={MdAccessTime} aria-label="History" size="md" />
</div>;
```

### Action Buttons

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import { MdShare, MdPersonAdd, MdDownload, MdFullscreen } from 'react-icons/md';

<div>
  <IconButton icon={MdShare} aria-label="Share" size="sm" />
  <IconButton icon={MdPersonAdd} aria-label="Add user" size="sm" />
  <IconButton icon={MdDownload} aria-label="Download" size="sm" />
  <IconButton icon={MdFullscreen} aria-label="Fullscreen" size="sm" />
</div>;
```

### Chat Interface

```tsx
import { IconButton } from '@reinvention-ai/canvas-core';
import { MdClose, MdAdd, MdMic, MdSend } from 'react-icons/md';

<div>
  <IconButton icon={MdClose} aria-label="Close tab" size="xs" />
  <IconButton icon={MdAdd} aria-label="New tab" size="xs" />
  <IconButton icon={MdMic} aria-label="Voice input" size="sm" />
  <IconButton icon={MdSend} aria-label="Send" size="sm" />
</div>;
```

## Tips

1. **Consistency**: Use the same icon size within a component group
2. **Semantic Meaning**: Choose icons that clearly represent their action
3. **Accessibility**: Always provide descriptive `aria-label` attributes
4. **Visual Hierarchy**: Use size and color to indicate importance
5. **Loading States**: Use the `loading` prop for async actions
6. **Tooltips**: Add `tooltip` prop for additional context

## Resources

- [React Icons Documentation](https://react-icons.github.io/react-icons/)
- [Material Design Icons](https://fonts.google.com/icons)
- [IconButton Component Documentation](../components/IconButton.tsx)

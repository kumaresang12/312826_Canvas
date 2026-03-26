# Input Component

A reusable, design-system???ready **Input** component built with **React +
TypeScript + Tailwind CSS**. This component supports:

- Labels
- Error & success states
- Start and end icon slots

---

## Features

- **Error & success states** with helper text
- **Start / end icon slots** (email icon, check icon, etc.)
- **Tailwind-first styling**
- **Message-driven validation** (`error` / `success` as strings)
- **Reusable & design-system friendly**

---

## Props

| Prop        | Type                  | Description                                              |
| ----------- | --------------------- | -------------------------------------------------------- |
| `label`     | `string`              | Label displayed above the input                          |
| `error`     | `string`              | Error message (also triggers error state)                |
| `success`   | `string`              | Success message (shown only if no error)                 |
| `startIcon` | `ReactNode`           | Icon rendered inside input on the left                   |
| `endIcon`   | `ReactNode`           | Icon rendered inside input on the right                  |
| `...props`  | `InputHTMLAttributes` | All native input props (value, onChange, disabled, etc.) |

---

## Usage Examples

### Basic input

```tsx
<Input label="Email" placeholder="your@company.com" />
```

---

### With error state

```tsx
<Input label="Email" error="Please enter a valid email" />
```

---

### With success state

```tsx
<Input label="Email" success="Verified" />
```

---

### With icons

```tsx
<Input
  label="Email"
  startIcon={<MailIcon size={16} />}
  endIcon={<CheckIcon size={16} />}
  success="Verified"
/>
```

---

### Disabled input

```tsx
<Input label="Email" disabled placeholder="Disabled input" />
```

---

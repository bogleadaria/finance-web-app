---
name: "BillBuddy — Botanical Ledger"
description: "A warm, approachable, and restrained personal finance design system pairing alabaster surfaces, deep botanical sage, and soft apricot accents."
---

## Overview

BillBuddy is a personal finance web application designed for students and young professionals who want clarity over their recurring payments, daily expenses, and monthly budgets without the coldness of a spreadsheet or the clutter of a banking portal.

The visual language balances **warm minimalism** with **subtle, friendly character**: crisp `1px` hairline borders, softly rounded `12px` cards, warm alabaster grounds, and expressive geometric headlines in **Bricolage Grotesque** paired with **Inter** for scannable UI copy and **JetBrains Mono** for tabular monetary figures. It feels lightly charming and human, never childish or overly decorative.

## Colors

The palette pairs a warm alabaster ground with deep botanical sage for primary actions and trust, and soft apricot/terracotta accents for highlights and bills. Semantic status colors are reserved strictly for budget thresholds (green below 80%, amber 80%–99%, red at 100%+) and overdue bill alerts.

- **Primary:** Deep botanical sage (`#005541`) for primary buttons, active navigation states, and subscription auto-pay trust indicators.
- **Secondary:** Warm terracotta-apricot (`#934A29` / `#FD9E77`) for bill highlights, secondary callouts, and smart import prompts.
- **Surfaces:** Very light earthy sage off-white (`#F5F8F6`) page canvas with pure white (`#FFFFFF`) elevated cards and sidebar, plus subtle stone containers (`#F4F3F1`, `#EFEEEB`).
- **Status:** Semantic `success`, `warning`, and `danger` pairs for budget progress bars, overdue bills, and confidence badges.

```yaml
colors:
  success: "#1B6E4A"
  on-success: "#FFFFFF"
  success-container: "#D3F4E2"
  on-success-container: "#0B3D26"
  warning: "#9A6200"
  on-warning: "#FFFFFF"
  warning-container: "#FDE7B0"
  on-warning-container: "#4A2E00"
  danger: "#BA1A1A"
  on-danger: "#FFFFFF"
  danger-container: "#FFDAD6"
  on-danger-container: "#690005"
  light:
    primary: "#005541"
    on-primary: "#FFFFFF"
    primary-container: "#1F6E58"
    on-primary-container: "#A2EDD1"
    secondary: "#934A29"
    on-secondary: "#FFFFFF"
    secondary-container: "#FD9E77"
    on-secondary-container: "#763315"
    tertiary: "#763730"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#934E46"
    on-tertiary-container: "#FFD4CE"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F5F8F6"
    on-background: "#1A1C1A"
    surface: "#F5F8F6"
    surface-dim: "#DBDAD7"
    surface-bright: "#F5F8F6"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F4F3F1"
    surface-container: "#EFEEEB"
    surface-container-high: "#E9E8E5"
    surface-container-highest: "#E3E2E0"
    on-surface: "#1A1C1A"
    surface-variant: "#DAE5DF"
    on-surface-variant: "#3F4944"
    outline: "#6F7974"
    outline-variant: "#BEC9C3"
    inverse-surface: "#2F312F"
    inverse-on-surface: "#F1F1EE"
    inverse-primary: "#8AD5BA"
  dark:
    primary: "#8AD5BA"
    on-primary: "#00382A"
    primary-container: "#1F6E58"
    on-primary-container: "#A2EDD1"
    secondary: "#FFB598"
    on-secondary: "#581D01"
    secondary-container: "#763314"
    on-secondary-container: "#FC9D76"
    tertiary: "#FFB4AA"
    on-tertiary: "#561E19"
    tertiary-container: "#934E46"
    on-tertiary-container: "#FFD4CE"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#121412"
    on-background: "#E3E2E0"
    surface: "#121412"
    surface-dim: "#121412"
    surface-bright: "#383938"
    surface-container-lowest: "#0D0F0D"
    surface-container-low: "#1A1C1A"
    surface-container: "#1F201E"
    surface-container-high: "#292A29"
    surface-container-highest: "#343533"
    on-surface: "#E3E2E0"
    surface-variant: "#3F4944"
    on-surface-variant: "#BEC9C3"
    outline: "#89938E"
    outline-variant: "#3F4944"
    inverse-surface: "#E3E2E0"
    inverse-on-surface: "#2F312F"
    inverse-primary: "#1A6A55"
```

## Typography

**Bricolage Grotesque** brings gentle warmth and distinct character to page titles and hero metric figures. **Inter** handles all interface labels, table rows, and body copy with clean legibility. **JetBrains Mono** renders currency amounts, percentages, and due dates with strict `tabular-nums` alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Bricolage Grotesque"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Bricolage Grotesque"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Bricolage Grotesque"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.25px
  mono-lg:
    fontFamily: "JetBrains Mono"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.25px
  mono-md:
    fontFamily: "JetBrains Mono"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

The desktop web application uses a fixed `240px` left navigation sidebar paired with a fluid `12-column` main workspace (`max-width: 1200px` centered inside the content area) on an `8px` spacing grid. Cards use generous `24px` to `32px` internal padding so financial metrics breathe comfortably.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 32px
```

## Elevation & Depth

BillBuddy relies on **flat tonal layering** and **crisp `1px` hairline borders** (`outline-variant`) rather than heavy drop shadows. The alabaster canvas (`light-surface`) sits behind pure white cards (`light-surface-container-lowest`), while subtle stone containers (`light-surface-container-low`) group secondary metadata and filter bars. Interactive modals and dropdowns use a soft, diffused ambient shadow.

## Shapes

Corners are softly rounded to feel friendly without looking bubbly: `12px` (`md`) for cards and panels, `10px` (`DEFAULT`) for buttons and form inputs, `8px` (`sm`) for icon badges and list rows, and `9999px` (`full`) for status pills and category chips.

```yaml
rounded:
  sm: 8px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, quiet, and purposeful. Button and row hover transitions settle in `120ms`, while dialogs and drawers enter smoothly in `220ms` with a gentle deceleration curve. Nothing bounces or loops.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Warm, clear, and practical. No financial jargon, no lecturing, and no generic SaaS buzzwords.
- **Capitalisation:** Sentence case for headings, buttons, and labels; Title Case for navigation items and proper nouns (e.g., `Smart Import`, `Mark as paid`).
- **Domain Terminology:** Strictly distinguish **Subscriptions** (paid automatically on due date; never show a "Mark as paid" button) from **Bills** (paid manually via "Mark as paid"; can be overdue).
- **Numbers & Dates:** Format currency with 2 decimal places (`$14.99`, `$1,240.00`) in `tabular-nums`, and dates as `Nov 18, 2026` or `Due in 3 days`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`

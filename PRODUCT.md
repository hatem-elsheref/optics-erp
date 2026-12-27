# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Shop staff:** cashiers, optometrists, warehouse keepers and lab technicians in Egyptian optical shops. They work all day at a desktop or tablet at the counter, often with a customer in front of them, so speed and clarity come first.
- **Shop owners and managers:** they watch the numbers across one or more branches, often from a phone, and manage staff, roles and branches.
- Both audiences count equally (owner decision, 2026-12-27).

## Product Purpose

Multi-tenant SaaS ERP for optical shops. Each shop is a tenant with its own database and one or more branches. The product runs the shop's whole day: customers and eye prescriptions, job orders to external labs, invoices with deposits and partial payments, barcode stock, and reports. Success means a shop can run its full day on it and the owner can see every branch at a glance.

## Positioning

Built for Egyptian optical retail specifically: OD/OS prescriptions, lab job workflow, branch-isolated stock, Arabic-first, and a data model ready for ETA e-invoicing. It is not a generic POS with optics bolted on.

## Operating Context

- The counter: a desktop or tablet, a thermal printer and a barcode scanner, with a customer waiting.
- The owner checks branches remotely from a phone.
- Each shop lives on its own subdomain. Staff pick their active branch from a header switcher.
- WhatsApp is how shops talk to customers (wa.me links first, Cloud API later).

## Capabilities and Constraints

- **Built (Phase 0):** tenants, branches, staff with one role plus allowed branches, permissions with delegation limits, an immutable audit log, and profile screens.
- **Planned MVP:** customers and prescriptions, catalog and stock, job orders, invoices and payments, wa.me messages, basic reports.
- **Stack:** Laravel 13 API with React 19, Vite, TypeScript, Tailwind 4, shadcn, TanStack Query, react-router 7, rhf and zod, i18next.
- **Language:** Arabic is the default and RTL. English is the second language. Times are Africa/Cairo.
- **Phase 0 data that exists:** branches, users, roles and audit only. There is no sales, stock or job data yet.

## Brand Commitments

- No name or logo yet. The working title "إدارة محل النظارات" is a placeholder.
- **Font:** Tajawal (owner, 2026-12-28), self-hosted Arabic and Latin; Cairo stays available as a per-device choice.
- **Appearance:** each device may choose mode, theme colour, sidebar style and width, density and text size in Settings; teal on dark is the default.
- **Standing visual preference (owner, 2026-12-27):** follow the owner's Borshama product (../Borshama/frontend), refined. Keep the Kivo-family neutrals and status colours, the Borshama shell (sidebar with a branch card, header with search and alerts, Ctrl+K), and dark as the default with light available. The owner picked "Borshama, dark, as is" over lighter variants and over the generic SaaS canon.

## Evidence on Hand

No customers, testimonials or metrics exist. A dev demo tenant `demo` exists. Never fabricate sales figures, customers or KPIs. A dashboard may show only data the system actually holds.

## Product Principles

1. Counter speed first: the common task in the fewest steps, keyboard-friendly.
2. Arabic-first, not Arabic-translated: RTL, Arabic typography and Egyptian terms are the default.
3. Branch clarity: the user always knows which branch they are acting in.
4. Trust through records: nothing is silently changed, and history is visible.
5. Professional and light: it should feel like a modern SaaS product, not a legacy desktop ERP.

## Accessibility & Inclusion

Keyboard operable throughout, readable contrast for long shifts, and usable on tablets with touch.

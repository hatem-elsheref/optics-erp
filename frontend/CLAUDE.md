# Optics ERP — frontend

React 19 + Vite + TypeScript (strict), Tailwind 4, shadcn/ui, TanStack Query, react-router 7, react-hook-form + zod,
i18next (Arabic default, RTL). API: `../backend` (see its CLAUDE.md for error codes and permissions).

## Run and check

- Node 20, npm. Copy `.env.example` to `.env` and set `VITE_DEV_TENANT_ORIGIN` to a shop that exists
  (`platform:onboard`); Herd must serve `backend/public` on that host (`cd backend && herd link optics`).
- `npm run dev` proxies `/api` and `/sanctum` there. In production the shop's host serves both (`/` SPA, `/api`).
- Before commit: `npm run typecheck && npm run lint && npm test && npm run build && npm run format:check`.
- Stay on majors that run on Node 20: vitest 4, react-router 7, i18next 26, react-i18next 17, msw 2.

## Layout

- `src/features/<feature>/` — screens, components, hooks and tests of one feature, with its API calls in
  `api.ts` (request functions and types) and `hooks.ts` (useQuery / useMutation). Features do not import each other;
  what two need moves to `src/components` or `src/lib`.
- `src/api/` — the HTTP client, error mapping, query client, query keys. `src/lib/` — pure logic and small stores.
- `src/components/ui/` — shadcn primitives (hand-kept). `src/i18n/`, `src/test/`, `src/Providers.tsx`, `src/App.tsx`.
- Import with `@/…`. A component file stays under ~200 lines (lint fails above it): split into sub-components or hooks.

## HTTP

- Only `src/api/http.ts` calls `fetch`: `apiJson<T>` (returns the whole `{data, meta}`), `apiBlob`, `apiUpload`.
  Cookies, CSRF, `Accept-Language` and errors are handled there.
- Pass `branchScoped: true` for branch-scoped endpoints (sends `X-Branch-Id` from `branchStore`).
- Failures are `ApiError { status, message, errors }`. Never show `message` (English server text): use
  `errorMessage(error)` from `@/api/errors`.
- `onUnauthorized` / `onTenantSuspended` report 401 / 402; the app shell subscribes once.
- Lists are cursor-paginated (`meta.next_cursor`): use `useInfiniteQuery`.
- Nothing secret goes in localStorage: sign-in is the session cookie.

## Query keys

- Only from `queryKeys` (`src/api/queryKeys.ts`); no inline key arrays.
- Every key starts `['t', tenant, …]`. Anything fetched with `branchScoped: true` uses
  `queryKeys.inBranch(name, …)` → `['t', tenant, 'b', branchId, name, …]`.
- Read the branch in components with `useSyncExternalStore(branchStore.subscribe, branchStore.get)`, so a switch
  re-renders and the new key is used.
- Invalidate the narrowest key: `queryKeys.users.all()` after a user write. Also reset the cache on a branch switch
  (`queryClient.resetQueries()`) and clear it on sign-out (`queryClient.clear()`, `branchStore.clear()`).
- A new domain is one line in `queryKeys.ts`.

## Branch

After `/auth/me`: `branchStore.load(user.id, me.branches.map((b) => b.id))`, then `branchStore.set(id)` on a switch.

## Mutations and toasts

- `meta: { done: 'common.saved' }` toasts success. Failures toast by themselves.
- A form that maps errors itself sets `meta.handlesError: true`.
- Other toasts: `toast` from `sonner`.

## Forms

react-hook-form + zod + `<Field>` + `applyServerErrors`. The working example is `src/test/formPattern.test.tsx`.

- Give **every** field a `defaultValues` entry: server errors are matched to fields through them.
- Name form fields as the API does (`branch_ids`, `role_id`).
- zod messages are translations (`t('errors.required')`); build the schema inside the component or a `(t) => schema`.
- On error: `const rest = applyServerErrors(form, error); if (rest) toast.error(rest)`.
- `<Field error={…}>{(control) => <Input {...control} {...form.register('name')} />}</Field>`. For Radix controls
  (`Select`, `Checkbox`) use `Controller` and spread `control` on the trigger.
- Disable submit while pending.

## Words and direction

- Every user-visible string (labels, placeholders, aria-labels, toasts) is in both `ar.json` and `en.json`;
  `t()` keys are type-checked. A new error code needs `errors.<code>` in both (and in `i18n.test.ts`).
- `<html lang dir>` follows the language. Use logical classes only: `ms-` `me-` `ps-` `pe-` `start-` `end-`
  `text-start` `text-end`, never `ml-` `mr-` `pl-` `pr-` `left-` `right-`. Mirror directional icons with `rtl:rotate-180`.
- Digits/Latin text inside Arabic (phones, codes): `dir="ltr"` on the element.

## Tests

- Vitest + happy-dom + Testing Library + MSW; test files sit beside what they test.
- `renderApp(<Screen />, { route })` from `@/test/render` gives providers, router, fresh cache and `user`.
- Handlers: `server.use(http.get(url('/api/branches'), …))` with `server`, `url` from `@/test/server`. An unhandled
  request fails. A test that writes also handles `url('/sanctum/csrf-cookie')`.
- Tests run in Arabic (`ar.json`); query by role or label. `setup.ts` resets handlers, storage, branch and language.

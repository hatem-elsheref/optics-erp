import { lazy, type ComponentType } from 'react'

// React's own bound for `lazy`: any component, whatever its props.
// oxlint-disable-next-line typescript/no-explicit-any
type AnyComponent = ComponentType<any>

/** `lazy` for a named export. */
export const lazyNamed = <Name extends string, Module extends Record<Name, AnyComponent>>(
  load: () => Promise<Module>,
  name: Name,
) => lazy<Module[Name]>(async () => ({ default: (await load())[name] }))

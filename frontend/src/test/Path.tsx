import { useLocation } from 'react-router'

/** Shows where the router is. */
export function Path() {
  return <output data-testid="path">{useLocation().pathname}</output>
}

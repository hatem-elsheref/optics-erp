import { useLocation } from 'react-router'

/** Shows where the router is: the path, and the query in `data-search`. */
export function Path() {
  const location = useLocation()
  return (
    <output data-testid="path" data-search={location.search}>
      {location.pathname}
    </output>
  )
}

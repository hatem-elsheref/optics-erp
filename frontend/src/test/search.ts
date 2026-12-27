/** The query string's parameters, as `<Path />` (`@/test/Path`) shows them in `data-search`. */
export const searchOf = (element: HTMLElement) =>
  Object.fromEntries(new URLSearchParams(element.getAttribute('data-search') ?? ''))

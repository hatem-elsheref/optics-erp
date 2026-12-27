/** Folds what Arabic typing varies (alef forms, ya/alef maqsura, ta marbuta) and case, so a search finds either. */
export const fold = (text: string) => text.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')

/** Whether an option matches what was typed: its label or hint. */
export const matches = (option: { label: string; hint?: string }, query: string) => {
  const wanted = fold(query.trim())
  return wanted === '' || fold(`${option.label} ${option.hint ?? ''}`).includes(wanted)
}

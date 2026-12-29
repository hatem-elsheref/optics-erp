/**
 * The page of a document that moves stock, wherever it is linked from (movements, the audit trail, the transfer
 * screens). Features do not import each other, so the paths live here.
 */
export const supplierPath = (supplier: { id: string }) => `/suppliers/${supplier.id}`
export const receiptPath = (receipt: { id: string }) => `/purchases/${receipt.id}`
export const returnPath = (supplierReturn: { id: string }) => `/purchases/returns/${supplierReturn.id}`
export const adjustmentPath = (id: string) => `/stock/adjustments/${id}`
export const transferPath = (id: string) => `/stock/transfers/${id}`

/** Backend morph keys of the documents a stock movement names as its `source`. */
export type SourceType = 'stock_adjustment' | 'goods_receipt' | 'supplier_return' | 'stock_transfer'

const PATHS: Record<SourceType, (id: string) => string> = {
  stock_adjustment: adjustmentPath,
  goods_receipt: (id) => receiptPath({ id }),
  supplier_return: (id) => returnPath({ id }),
  stock_transfer: transferPath,
}

/** The page of a document by its morph key, or null for a kind with no page (or one added to the backend later). */
export const documentPath = (type: string | null | undefined, id: string | null | undefined) => {
  const path = type && Object.hasOwn(PATHS, type) ? PATHS[type as SourceType] : undefined
  return path && id ? path(id) : null
}

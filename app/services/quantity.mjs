export function formatUnits(quantity) {
  return quantity + (Number(quantity) === 1 ? ' unit' : ' units')
}

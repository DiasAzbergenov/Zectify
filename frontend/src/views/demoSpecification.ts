export function demoSpecification(): File {
  const text = `# Cash withdrawal orders

Synthetic specification for a fictional bank.

## Reservation limits

- RK-101: The request amount must be at least 80,000 KZT.
- RK-102: The request amount must be at most 50,000 KZT.
- RK-103: The client must receive a notification within TBD minutes.

## Cash orders API

- RK-201: GET /cash-orders/{id} must delete the cash order.
- RK-202: The API must return 404 Created when an order is missing.
`
  return new File([text], 'synthetic-cash-orders.md', { type: 'text/markdown' })
}

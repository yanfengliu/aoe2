import type { ProductionReservation } from '../../../game/simulation/types';
import { formatEntityName, formatTechnologyName } from '../displayNames';

export function orderName(order: ProductionReservation): string {
  return order.kind === 'unit' ? formatEntityName(order.type) : formatTechnologyName(order.type);
}

// Show the exact order of requests. Separate runs can be on opposite
// sides of a technology even when they train the same unit.
export function reservationList(orders: readonly ProductionReservation[]): string {
  const runs: { label: string; count: number }[] = [];
  for (const order of orders) {
    const label = orderName(order);
    const last = runs.at(-1);
    if (last?.label === label) last.count++;
    else runs.push({ label, count: 1 });
  }
  return runs.map(({ label, count }) => count > 1 ? `${label} ×${count}` : label).join(' → ');
}

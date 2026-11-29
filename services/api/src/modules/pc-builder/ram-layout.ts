type MemorySku = {
  name: string;
  price: number;
  stock: number;
  specs?: Record<string, string>;
  quantity?: number;
};

export function readRamLayout(item: MemorySku) {
  const pair = item.name.match(/\b(\d+)\s*[x×]\s*(\d+)\s*(?:GB|G)\b/i);
  const sticks = Number(pair?.[1] || item.specs?.ram_sticks?.match(/\d+/)?.[0] || (/\bkit\b/i.test(item.name) ? 0 : 1));
  const capacity = pair ? Number(pair[1]) * Number(pair[2]) :
    Number(item.name.match(/\b(\d+)\s*(?:GB|G)\b/i)?.[1] || item.specs?.ram_capacity?.match(/\d+/)?.[0]);
  return { sticks, capacity };
}

export function chooseRamLayout<T extends MemorySku>(
  current: T,
  inventory: T[],
  board: { specs?: Record<string, string> },
  remainingBudget: number,
  keepFreeSlot = false
) {
  const slots = Number(board.specs?.ram_slots);
  const type = board.specs?.ram_type?.match(/DDR\d/i)?.[0].toUpperCase();
  const memoryType = (item: MemorySku) => (item.specs?.ram_type || item.name).match(/DDR\d/i)?.[0].toUpperCase();
  const { sticks, capacity } = readRamLayout(current);
  if (!(slots >= 2) || !type || memoryType(current) !== type || !capacity || sticks !== 1 ||
      (current.quantity || 1) !== 1 || /so[ -]?dimm|\brdimm\b|\becc\b/i.test(current.name)) return null;

  const options = inventory.flatMap(item => {
    const layout = readRamLayout(item);
    if (memoryType(item) !== type || !(item.price > 0) ||
        ![1, 2].includes(layout.sticks) || /so[ -]?dimm|\brdimm\b|\becc\b/i.test(item.name)) return [];
    const quantity = 2 / layout.sticks;
    if (layout.capacity * quantity !== capacity || item.stock < quantity ||
        (keepFreeSlot && slots === 2)) return [];
    return [{ item, quantity, price: item.price * quantity }];
  });
  const alternative = options.sort((a, b) => a.price - b.price)[0];
  if (!alternative || alternative.price > remainingBudget) return null;
  return { ...alternative, capacity, previous: current };
}

// Frontend-only mock data for the Seller Orders section. Built on the client so deadlines are relative to "now".
const H = 3600 * 1000;
const buyers = {
  mona: { name: 'Mona Hassan', email: 'mona.h@example.com', phone: '+20 100 234 5678', city: 'Cairo', address: '12 Tahrir St, Dokki, Giza' },
  omar: { name: 'Omar Khaled', email: 'omar.k@example.com', phone: '+20 111 876 5432', city: 'Alexandria', address: '45 Corniche Rd, Smouha' },
  sara: { name: 'Sara Adel', email: 'sara.a@example.com', phone: '+20 122 456 7890', city: 'Mansoura', address: '8 El Gomhoria St' },
  youssef: { name: 'Youssef Nabil', email: 'y.nabil@example.com', phone: '+20 109 321 6540', city: 'Cairo', address: '90 Road 9, Maadi' },
  hana: { name: 'Hana Mostafa', email: 'hana.m@example.com', phone: '+20 115 987 1234', city: 'Tanta', address: '3 El Bahr St' },
};

export function buildMockOrders(now = Date.now()) {
  const o = (id, kind, title, tone, buyer, qty, unit, ago, extra) => ({
    id, kind, title, tone, buyer: buyers[buyer], qty, unit, total: qty * unit, createdAt: now - ago * H,
    status: 'new', payment: 'pending', shipping: null, deposit: 'none', deadline: null, ...extra,
  });
  return [
    // Requests
    o('REQ-1048', 'listing', 'Used office chairs (bulk)', 120, 'mona', 6, 850, 3),
    o('REQ-1047', 'listing', 'Industrial sewing machine', 30, 'omar', 1, 14500, 9),
    o('REQ-1045', 'listing', 'Recycled plastic pallets', 200, 'sara', 40, 135, 20),
    o('REQ-1039', 'listing', 'Copper wire spools', 25, 'youssef', 12, 1900, 52, { status: 'rejected' }),
    // Awaiting payment
    o('ORD-2031', 'listing', 'Stainless steel shelving units', 190, 'hana', 4, 2300, 30, { status: 'awaiting', deadline: now + 5.5 * H }),
    o('ORD-2030', 'listing', 'LED panel lights (box of 20)', 60, 'omar', 3, 1750, 4, { status: 'awaiting', deadline: now + 22 * H }),
    o('ORD-2029', 'listing', 'Wooden packing crates', 40, 'mona', 25, 210, 26, { status: 'awaiting', deadline: now + 95 * 1000 }),
    o('AUC-3012', 'auction', 'Vintage diesel generator 5kVA', 15, 'youssef', 1, 38200, 6, { status: 'awaiting', deadline: now + 17 * H, deposit: 'held', bid: 38200 }),
    o('AUC-3010', 'auction', 'Pallet of ceramic tiles (lot)', 160, 'sara', 1, 11800, 20, { status: 'awaiting', deadline: now + 2.2 * H, deposit: 'none', bid: 11800 }),
    o('ORD-2024', 'listing', 'Aluminium window frames', 90, 'omar', 8, 640, 80, { status: 'expired', payment: 'expired', deadline: now - 30 * H }),
    o('AUC-3004', 'auction', 'Refurbished laser printer', 280, 'hana', 1, 6400, 90, { status: 'expired', payment: 'expired', deadline: now - 50 * H, deposit: 'held', bid: 6400 }),
    o('ORD-2020', 'listing', 'Leather offcuts (10kg)', 20, 'mona', 5, 320, 100, { status: 'cancelled', payment: 'cancelled', deadline: now - 70 * H }),
    // Paid -> shipping
    o('ORD-2018', 'listing', 'Steel bolts assortment', 220, 'sara', 30, 95, 40, { status: 'paid', payment: 'paid', shipping: 'preparing', paidAt: now - 5 * H }),
    o('AUC-2998', 'auction', 'CNC milling table', 250, 'omar', 1, 27500, 60, { status: 'paid', payment: 'paid', shipping: 'shipped', paidAt: now - 28 * H, deposit: 'released', bid: 27500 }),
    o('ORD-2012', 'listing', 'Industrial fans (set of 3)', 140, 'youssef', 3, 1450, 120, { status: 'paid', payment: 'paid', shipping: 'transit', paidAt: now - 70 * H }),
    o('ORD-2007', 'listing', 'Cotton fabric rolls', 10, 'hana', 12, 480, 200, { status: 'paid', payment: 'paid', shipping: 'delivered', paidAt: now - 120 * H }),
    o('AUC-2990', 'auction', 'Hydraulic jack set', 300, 'mona', 1, 5200, 300, { status: 'paid', payment: 'paid', shipping: 'completed', paidAt: now - 200 * H, deposit: 'released', bid: 5200 }),
    o('ORD-2001', 'listing', 'Plastic storage bins', 100, 'sara', 20, 90, 320, { status: 'paid', payment: 'refunded', shipping: 'cancelled', paidAt: now - 250 * H }),
  ];
}

export const SHIP_STEPS = ['preparing', 'shipped', 'transit', 'delivered', 'completed'];
export const SHIP_ALL = [...SHIP_STEPS, 'cancelled'];

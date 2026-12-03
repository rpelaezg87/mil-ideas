// Cálculos de gastos compartidos. Todo se hace en centavos (enteros) para evitar
// errores de redondeo con decimales.
//
// Un gasto:  { kind: 'expense', amount, paidBy: uid, split: [uid, ...] }
//   → quien pagó pone el monto; cada uno de `split` consume una parte igual.
// Un pago:   { kind: 'settlement', amount, paidBy: uidQuePaga, split: [uidQueRecibe] }
//   → quien paga "pone" el monto y quien recibe lo "consume": salda la deuda.

export const toCents = (n) => Math.round(Number(n) * 100);

// Reparte un monto en partes iguales; los centavos que sobran van a los primeros
// (ordenados por uid, para que todos los teléfonos calculen lo mismo).
export function shares(amount, split) {
  const total = toCents(amount);
  const people = [...new Set(split)].sort();
  const n = people.length;
  if (!n) return new Map();
  const base = Math.floor(total / n);
  let rest = total - base * n;
  const out = new Map();
  for (const uid of people) {
    out.set(uid, base + (rest > 0 ? 1 : 0));
    if (rest > 0) rest--;
  }
  return out;
}

// Saldo de cada persona en centavos: positivo = le deben, negativo = debe.
export function balances(expenses) {
  const bal = new Map();
  const add = (uid, c) => bal.set(uid, (bal.get(uid) || 0) + c);
  for (const e of expenses) {
    if (!(e.amount > 0) || !e.paidBy || !e.split?.length) continue;
    add(e.paidBy, toCents(e.amount));
    for (const [uid, c] of shares(e.amount, e.split)) add(uid, -c);
  }
  return bal;
}

// Pagos sugeridos para dejar a todos en cero, con la menor cantidad posible de
// transferencias (algoritmo voraz: el que más debe le paga al que más le deben).
export function settleUp(bal) {
  const debtors = [];
  const creditors = [];
  for (const [uid, c] of bal) {
    if (c < 0) debtors.push({ uid, c: -c });
    else if (c > 0) creditors.push({ uid, c });
  }
  const order = (a, b) => b.c - a.c || (a.uid < b.uid ? -1 : 1);
  debtors.sort(order);
  creditors.sort(order);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].c, creditors[j].c);
    if (pay > 0) out.push({ from: debtors[i].uid, to: creditors[j].uid, cents: pay });
    debtors[i].c -= pay;
    creditors[j].c -= pay;
    if (debtors[i].c === 0) i++;
    if (creditors[j].c === 0) j++;
  }
  return out;
}

// Total gastado (sin contar los pagos entre miembros).
export const totalSpent = (expenses) => expenses
  .filter((e) => e.kind !== 'settlement')
  .reduce((s, e) => s + toCents(e.amount), 0);

// Cuánto me tocó pagar a mí de un gasto (en centavos), o 0.
export const myShare = (e, uid) => (e.kind === 'settlement' ? 0 : shares(e.amount, e.split).get(uid) || 0);

// Fecha local en formato AAAA-MM-DD.
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

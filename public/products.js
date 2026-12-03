// Productos: ícono automático según el nombre y detección de repetidos.
// Todo se calcula en el teléfono a partir del nombre; no se guarda nada extra.

const plain = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// Singular aproximado en español: galletas -> galleta, panes -> pan, nueces -> nuez.
function singular(w) {
  if (w.length > 4 && w.endsWith('ces')) return `${w.slice(0, -3)}z`;
  if (w.length > 4 && /[lrndjy]es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

const words = (name) => plain(name).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean).map(singular);

// Clave para comparar nombres: "Galletas" y "galleta " son el mismo producto.
export const productKey = (name) => words(name).join(' ');

// Palabras (en singular, sin tildes) -> emoji. Las de varias palabras se buscan primero.
const EMOJI = {
  // frases
  'papel higienico': '🧻', 'pasta de diente': '🪥', 'pasta dental': '🪥', 'crema dental': '🪥',
  'cepillo de diente': '🪥', 'gel de bano': '🧴', 'papa frita': '🍟', 'aceite de oliva': '🫒',
  'comida de perro': '🦴', 'comida de gato': '🐟', 'pan rallado': '🍞', 'dulce de leche': '🍮',
  'agua mineral': '💧', 'jugo de naranja': '🧃', 'carne picada': '🥩', 'carne molida': '🥩',
  'queso crema': '🧀', 'pan de molde': '🍞', 'pan lactal': '🍞', 'crema de mano': '🧴',
  // lácteos y huevos
  leche: '🥛', queso: '🧀', yogur: '🥣', yogurt: '🥣', mantequilla: '🧈', manteca: '🧈',
  huevo: '🥚', crema: '🥛', nata: '🥛',
  // panadería y almacén
  pan: '🍞', baguette: '🥖', bizcocho: '🥐', croissant: '🥐', medialuna: '🥐', galleta: '🍪',
  galletita: '🍪', torta: '🎂', pastel: '🎂', arroz: '🍚', fideo: '🍝', pasta: '🍝', espagueti: '🍝',
  harina: '🌾', avena: '🌾', cereal: '🥣', azucar: '🍬', sal: '🧂', pimienta: '🧂', aceite: '🫒',
  vinagre: '🫙', miel: '🍯', mermelada: '🍯', atun: '🐟', lenteja: '🫘', frijol: '🫘', poroto: '🫘',
  garbanzo: '🫘', chocolate: '🍫', caramelo: '🍬', chicle: '🍬', mani: '🥜', nuez: '🥜',
  almendra: '🥜', palomita: '🍿', pochoclo: '🍿', sopa: '🥫', lata: '🥫', salsa: '🥫', ketchup: '🥫',
  mayonesa: '🥫', mostaza: '🥫', tortilla: '🫓', pizza: '🍕', hamburguesa: '🍔', empanada: '🥟',
  // frutas
  manzana: '🍎', banana: '🍌', banano: '🍌', platano: '🍌', naranja: '🍊', mandarina: '🍊',
  limon: '🍋', uva: '🍇', fresa: '🍓', frutilla: '🍓', sandia: '🍉', melon: '🍈', pina: '🍍',
  anana: '🍍', pera: '🍐', durazno: '🍑', melocoton: '🍑', cereza: '🍒', kiwi: '🥝', mango: '🥭',
  coco: '🥥', aguacate: '🥑', palta: '🥑', fruta: '🍎',
  // verduras
  tomate: '🍅', papa: '🥔', patata: '🥔', boniato: '🍠', batata: '🍠', cebolla: '🧅', ajo: '🧄',
  zanahoria: '🥕', lechuga: '🥬', espinaca: '🥬', acelga: '🥬', repollo: '🥬', brocoli: '🥦',
  pepino: '🥒', calabacin: '🥒', zapallito: '🥒', zapallo: '🎃', calabaza: '🎃', pimiento: '🫑',
  morron: '🫑', aji: '🌶️', chile: '🌶️', maiz: '🌽', choclo: '🌽', champinon: '🍄', hongo: '🍄',
  berenjena: '🍆', verdura: '🥬', perejil: '🌿', albahaca: '🌿', cilantro: '🌿',
  // carnes y pescados
  carne: '🥩', bife: '🥩', filete: '🥩', pollo: '🍗', pavo: '🍗', cerdo: '🥓', tocino: '🥓',
  panceta: '🥓', bacon: '🥓', jamon: '🥓', salchicha: '🌭', chorizo: '🌭', pescado: '🐟',
  salmon: '🐟', merluza: '🐟', camaron: '🦐', gamba: '🦐', langostino: '🦐', calamar: '🦑',
  marisco: '🦐', mortadela: '🥓', salame: '🥓',
  // bebidas
  agua: '💧', cafe: '☕', te: '🍵', mate: '🧉', yerba: '🧉', jugo: '🧃', zumo: '🧃', refresco: '🥤',
  gaseosa: '🥤', soda: '🥤', coca: '🥤', cerveza: '🍺', vino: '🍷', champan: '🍾', sidra: '🍾',
  whisky: '🥃', ron: '🥃', vodka: '🥃', hielo: '🧊',
  // dulces fríos
  helado: '🍦', postre: '🍮', flan: '🍮',
  // limpieza e higiene
  jabon: '🧼', detergente: '🧴', lavandina: '🧴', lejia: '🧴', cloro: '🧴', suavizante: '🧴',
  shampoo: '🧴', champu: '🧴', acondicionador: '🧴', gel: '🧴', desodorante: '🧴',
  esponja: '🧽', servilleta: '🧻', panuelo: '🧻', toalla: '🧻', papel: '🧻', panal: '👶',
  cepillo: '🪥', escoba: '🧹', trapo: '🧽', bolsa: '🛍️', basura: '🗑️', vela: '🕯️',
  // otros
  pila: '🔋', bateria: '🔋', bombilla: '💡', lamparita: '💡', foco: '💡', flor: '💐',
  medicamento: '💊', remedio: '💊', pastilla: '💊', vitamina: '💊', curita: '🩹', perro: '🦴',
  gato: '🐱', cumpleanos: '🎂', regalo: '🎁',
};
const PHRASES = Object.keys(EMOJI).filter((k) => k.includes(' ')).map((k) => k.split(' ')).sort((a, b) => b.length - a.length);

// Emoji del producto, o '' si no se reconoce ninguna palabra.
export function productEmoji(name) {
  const w = words(name);
  for (let i = 0; i < w.length; i++) {
    for (const p of PHRASES) {
      if (p.every((x, j) => w[i + j] === x)) return EMOJI[p.join(' ')];
    }
    if (Object.hasOwn(EMOJI, w[i])) return EMOJI[w[i]];
  }
  return '';
}

// Productos pendientes repetidos: Map clave -> lista de productos, del más antiguo al más nuevo
// (solo claves con 2 o más).
export function duplicates(items) {
  const byKey = new Map();
  items.filter((i) => !i.bought).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).forEach((i) => {
    const k = productKey(i.name);
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(i);
  });
  return new Map([...byKey].filter(([, list]) => list.length > 1));
}

// Lugares: ícono según el tipo de comercio. Las cadenas conocidas se reconocen por su
// nombre, pero se muestra el ícono del rubro (no logos de marcas).
const PLACE = {
  'tienda inglesa': '🛒', 'ta ta': '🛒', 'macro mercado': '🛒', 'el dorado': '🛒', 'el clon': '🏬',
  'san roque': '💊', 'mercado libre': '📦', 'mercado agricola': '🧺',
  tata: '🛒', disco: '🛒', devoto: '🛒', geant: '🛒', macromercado: '🛒', multiahorro: '🛒', kinko: '🛒',
  super: '🛒', supermercado: '🛒', hiper: '🛒', hipermercado: '🛒', autoservicio: '🛒',
  almacen: '🏪', kiosco: '🏪', quiosco: '🏪', chino: '🏪', minimercado: '🏪', despensa: '🏪', tienda: '🏬',
  feria: '🧺', mercado: '🧺', verduleria: '🥬', fruteria: '🍎', carniceria: '🥩', polleria: '🍗',
  pescaderia: '🐟', panaderia: '🥖', confiteria: '🍰', pasteleria: '🍰', heladeria: '🍦',
  farmacia: '💊', farmashop: '💊', perfumeria: '🧴', ferreteria: '🔧', bazar: '🏬', libreria: '📚',
  papeleria: '📚', veterinaria: '🐾', shopping: '🏬', online: '📦', amazon: '📦', temu: '📦', shein: '📦',
  bodega: '🍷', vinoteca: '🍷', fiambreria: '🥓', rotiseria: '🍗', drogueria: '🧴', optica: '👓',
};
const PLACE_PHRASES = Object.keys(PLACE).filter((k) => k.includes(' ')).map((k) => k.split(' '));

// Emoji del lugar, o '' si no se reconoce.
export function placeEmoji(place) {
  const w = words(place);
  for (let i = 0; i < w.length; i++) {
    for (const p of PLACE_PHRASES) {
      if (p.every((x, j) => w[i + j] === x)) return PLACE[p.join(' ')];
    }
    if (Object.hasOwn(PLACE, w[i])) return PLACE[w[i]];
  }
  return '';
}

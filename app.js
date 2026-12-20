/**
 * TERRAZACONTROL - SISTEMA DE GESTIÓN GASTRONÓMICA & ROLES
 * Lógica de negocio, autenticación por perfiles, control de acceso RBAC,
 * módulo de pedidos a domicilio (Delivery), inventario, POS y KDS de cocina.
 */

// =============================================================================
// 1. CONFIGURACIÓN DE ROLES Y CREDENCIALES DEL SISTEMA
// =============================================================================

const SYSTEM_ROLES = {
  admin: {
    username: 'admin',
    password: 'admin123',
    pin: '1234',
    name: 'Daniel Medina',
    role: 'admin',
    title: 'Administrador General',
    avatar: '👑',
    allowedTabs: ['tab-dashboard', 'tab-inventario', 'tab-mesas', 'tab-cocina', 'tab-delivery', 'tab-caja', 'tab-configuracion'],
    badgeClass: 'role-badge-admin',
    systemSubtitle: 'Control Total de Operaciones Gastronómicas'
  },
  mesero: {
    username: 'mesero',
    password: 'mesero123',
    pin: '1111',
    name: 'Sofía Gómez',
    role: 'mesero',
    title: 'Mesera de Piso',
    avatar: '🤵',
    allowedTabs: ['tab-dashboard', 'tab-mesas'],
    badgeClass: 'role-badge-mesero',
    systemSubtitle: 'Servicio de Sala, Mesas y Toma de Pedidos'
  },
  cocina: {
    username: 'cocina',
    password: 'cocina123',
    pin: '2222',
    name: 'Chef Mateo',
    role: 'cocina',
    title: 'Jefe de Cocina',
    avatar: '👨‍🍳',
    allowedTabs: ['tab-dashboard', 'tab-cocina'],
    badgeClass: 'role-badge-cocina',
    systemSubtitle: 'Monitor de Producción & Comandero KDS'
  },
  repartidor: {
    username: 'repartidor',
    password: 'delivery123',
    pin: '3333',
    name: 'Carlos Ruiz',
    role: 'repartidor',
    title: 'Repartidor Delivery',
    avatar: '🛵',
    allowedTabs: ['tab-dashboard', 'tab-delivery'],
    badgeClass: 'role-badge-repartidor',
    systemSubtitle: 'Despacho de Pedidos y Rutas a Domicilio'
  }
};

// =============================================================================
// 2. DATOS INICIALES DE DEMOSTRACIÓN
// =============================================================================

const DEFAULT_INVENTORY_CATEGORIES = [
  'Bebidas',
  'Menú del Día',
  'Desechables',
  'Insumos/Cocina'
];

const INITIAL_INVENTORY = [
  // --- BEBIDAS (Para venta directa en el POS) ---
  { id: 'ins_1', name: 'Cerveza Corona Extra 355ml', category: 'Bebidas', stock: 24, minStock: 10, unit: 'Unidades', cost: 24.0, isForSale: true, salePrice: 55.0 },
  { id: 'ins_2', name: 'Refresco Cola Vidrio 355ml', category: 'Bebidas', stock: 18, minStock: 12, unit: 'Unidades', cost: 16.0, isForSale: true, salePrice: 45.0 },
  { id: 'ins_3', name: 'Agua Mineral Manantial 500ml', category: 'Bebidas', stock: 30, minStock: 10, unit: 'Unidades', cost: 10.0, isForSale: true, salePrice: 35.0 },
  { id: 'ins_4', name: 'Limonada Natural Mineral', category: 'Bebidas', stock: 15, minStock: 6, unit: 'Unidades', cost: 14.0, isForSale: true, salePrice: 50.0 },
  { id: 'ins_5', name: 'Mezcalina Artesanal con Cítricos', category: 'Bebidas', stock: 12, minStock: 5, unit: 'Unidades', cost: 35.0, isForSale: true, salePrice: 145.0 },
  { id: 'ins_6', name: 'Margarita Clásica de Tequila', category: 'Bebidas', stock: 10, minStock: 4, unit: 'Unidades', cost: 30.0, isForSale: true, salePrice: 130.0 },

  // --- MENÚ DEL DÍA (Platos especiales para venta directa en el POS) ---
  { id: 'ins_7', name: 'Hamburguesa Clásica Angus con Papas', category: 'Menú del Día', stock: 16, minStock: 8, unit: 'Unidades', cost: 55.0, isForSale: true, salePrice: 175.0 },
  { id: 'ins_8', name: 'Burger Doble Tocino & Cheddar', category: 'Menú del Día', stock: 12, minStock: 5, unit: 'Unidades', cost: 70.0, isForSale: true, salePrice: 225.0 },
  { id: 'ins_9', name: 'Tacos de Ribeye Angus (3 pzas)', category: 'Menú del Día', stock: 14, minStock: 6, unit: 'Unidades', cost: 65.0, isForSale: true, salePrice: 195.0 },
  { id: 'ins_10', name: 'Filete de Salmón al Eneldo con Puré', category: 'Menú del Día', stock: 8, minStock: 4, unit: 'Unidades', cost: 95.0, isForSale: true, salePrice: 235.0 },
  { id: 'ins_11', name: 'Crema Poblana y Medallón de Res', category: 'Menú del Día', stock: 7, minStock: 4, unit: 'Unidades', cost: 85.0, isForSale: true, salePrice: 215.0 },
  // PRODUCTO CON STOCK 0 PARA VALIDAR EL BOTÓN DESHABILITADO Y ESTADO "AGOTADO":
  { id: 'ins_12', name: 'Guacamole Tradicional con Totopos', category: 'Menú del Día', stock: 0, minStock: 5, unit: 'Unidades', cost: 28.0, isForSale: true, salePrice: 110.0 },

  // --- DESECHABLES (Empaques y cubiertos para delivery y llevar) ---
  { id: 'ins_13', name: 'Caja Térmica para Alimentos', category: 'Desechables', stock: 85, minStock: 25, unit: 'Unidades', cost: 3.5, isForSale: false, salePrice: 0 },
  { id: 'ins_14', name: 'Bolsa Kraft con Asas para Reparto', category: 'Desechables', stock: 60, minStock: 20, unit: 'Unidades', cost: 2.0, isForSale: false, salePrice: 0 },
  { id: 'ins_15', name: 'Set de Cubiertos Biodegradables y Servilleta', category: 'Desechables', stock: 100, minStock: 30, unit: 'Unidades', cost: 1.5, isForSale: false, salePrice: 0 },
  { id: 'ins_16', name: 'Vaso Térmico con Tapa para Bebidas', category: 'Desechables', stock: 50, minStock: 15, unit: 'Unidades', cost: 2.5, isForSale: false, salePrice: 0 },

  // --- INSUMOS / COCINA (Materia prima y cocina básica para control de consumo y mermas) ---
  { id: 'ins_17', name: 'Pimentón Dulce en Polvo', category: 'Insumos/Cocina', stock: 4.0, minStock: 1.0, unit: 'Kg', cost: 80.0, isForSale: false, salePrice: 0 },
  { id: 'ins_18', name: 'Carne Angus Patties 200g (Patties Crudos)', category: 'Insumos/Cocina', stock: 35, minStock: 20, unit: 'Unidades', cost: 42.0, isForSale: false, salePrice: 0 },
  { id: 'ins_19', name: 'Pan Brioche Artesanal (Paquete)', category: 'Insumos/Cocina', stock: 40, minStock: 20, unit: 'Unidades', cost: 12.5, isForSale: false, salePrice: 0 },
  { id: 'ins_20', name: 'Queso Cheddar Madurado', category: 'Insumos/Cocina', stock: 4.5, minStock: 2.0, unit: 'Kg', cost: 180.0, isForSale: false, salePrice: 0 },
  { id: 'ins_21', name: 'Aguacate Hass de Michoacán', category: 'Insumos/Cocina', stock: 5.0, minStock: 3.0, unit: 'Kg', cost: 65.0, isForSale: false, salePrice: 0 },
  { id: 'ins_22', name: 'Pechuga de Pollo Fresca', category: 'Insumos/Cocina', stock: 12.0, minStock: 4.0, unit: 'Libras', cost: 48.0, isForSale: false, salePrice: 0 },
  { id: 'ins_23', name: 'Aceite de Oliva Extra Virgen', category: 'Insumos/Cocina', stock: 8.5, minStock: 3.0, unit: 'Litros', cost: 115.0, isForSale: false, salePrice: 0 },
  { id: 'ins_24', name: 'Sal Marina Fina', category: 'Insumos/Cocina', stock: 1200, minStock: 400, unit: 'Gramos', cost: 25.0, isForSale: false, salePrice: 0 }
];

const INITIAL_DAILY_MENU = [];

// =============================================================================
// CATÁLOGO DINÁMICO UNIFICADO CON INVENTARIO
// =============================================================================

function getSellableMenuProducts() {
  return (appState.inventory || []).filter(item => Boolean(item.isForSale));
}
window.getSellableMenuProducts = getSellableMenuProducts;

// Proxy reactivo para garantizar compatibilidad con cualquier acceso heredado a MENU_CATALOG
const MENU_CATALOG = new Proxy([], {
  get(target, prop) {
    const list = getSellableMenuProducts().map(item => ({
      ...item,
      price: item.salePrice || 0
    }));
    if (prop === 'length') return list.length;
    if (typeof list[prop] === 'function') {
      return function (...args) {
        return list[prop].apply(list, args);
      };
    }
    return list[prop];
  }
});

const INITIAL_TABLES = [
  // 4 Mesas en Zona Terraza
  {
    id: 'tbl_1', name: 'Mesa 1', zone: 'Terraza', capacity: 4, status: 'ocupada', currentOrder: [
      { dishId: 'dish_1', name: 'Hamburguesa Clásica Angus', price: 175.0, qty: 2, status: 'Pendiente de preparación', notes: 'Término medio' },
      { dishId: 'dish_5', name: 'Cerveza Corona Extra Fría', price: 55.0, qty: 2, status: 'Pendiente de preparación', notes: 'Bien frías con limón' }
    ], specialNotes: 'Mesa celebrando aniversario'
  },
  {
    id: 'tbl_2', name: 'Mesa 2', zone: 'Terraza', capacity: 2, status: 'ocupada', currentOrder: [
      { dishId: 'dish_4', name: 'Guacamole Tradicional con Totopos', price: 110.0, qty: 1, status: 'Pendiente de preparación', notes: '' },
      { dishId: 'dish_7', name: 'Margarita Clásica de Tequila', price: 130.0, qty: 2, status: 'Pendiente de preparación', notes: 'Escarchada con tajín' }
    ], specialNotes: 'Pidieron cuenta dividida'
  },
  { id: 'tbl_3', name: 'Mesa 3', zone: 'Terraza', capacity: 6, status: 'libre', currentOrder: [], specialNotes: '' },
  { id: 'tbl_4', name: 'Mesa 4', zone: 'Terraza', capacity: 4, status: 'libre', currentOrder: [], specialNotes: '' },

  // 4 Mesas en Salón Principal
  {
    id: 'tbl_5', name: 'Mesa 5', zone: 'Salón Principal', capacity: 4, status: 'ocupada', currentOrder: [
      { dishId: 'dish_2', name: 'Burger Doble Tocino & Cheddar', price: 225.0, qty: 1, status: 'Pendiente de preparación', notes: 'Sin cebolla' },
      { dishId: 'dish_3', name: 'Tacos de Ribeye Angus (3 pzas)', price: 195.0, qty: 1, status: 'Pendiente de preparación', notes: 'Salsa aparte' },
      { dishId: 'dish_6', name: 'Gaseosa / Refresco Cola', price: 45.0, qty: 2, status: 'Pendiente de preparación', notes: '' }
    ], specialNotes: 'Cliente con prisa'
  },
  { id: 'tbl_6', name: 'Mesa 6', zone: 'Salón Principal', capacity: 4, status: 'libre', currentOrder: [], specialNotes: '' },
  { id: 'tbl_7', name: 'Mesa 7', zone: 'Salón Principal', capacity: 6, status: 'libre', currentOrder: [], specialNotes: '' },
  { id: 'tbl_8', name: 'Mesa 8', zone: 'Salón Principal', capacity: 8, status: 'libre', currentOrder: [], specialNotes: '' },

  // 2 Mesas en Barra
  {
    id: 'tbl_9', name: 'Mesa 9', zone: 'Barra', capacity: 2, status: 'ocupada', currentOrder: [
      { dishId: 'dish_8', name: 'Mezcalina de la Casa con Cítricos', price: 145.0, qty: 2, status: 'Pendiente de preparación', notes: 'Poco hielo' }
    ], specialNotes: ''
  },
  { id: 'tbl_10', name: 'Mesa 10', zone: 'Barra', capacity: 2, status: 'libre', currentOrder: [], specialNotes: '' }
];

const INITIAL_KITCHEN_TICKETS = [
  {
    id: 'TC-101',
    tableId: 'tbl_1',
    tableName: 'Mesa 1',
    status: 'Pendiente',
    items: [
      { name: 'Hamburguesa Clásica Angus', qty: 2, notes: 'Término medio' },
      { name: 'Cerveza Corona Extra Fría', qty: 2, notes: 'Bien frías con limón' }
    ],
    specialNotes: 'Mesa celebrando aniversario',
    createdAt: Date.now() - 8 * 60 * 1000
  },
  {
    id: 'TC-102',
    tableId: 'tbl_5',
    tableName: 'Mesa 5',
    status: 'Preparando',
    items: [
      { name: 'Burger Doble Tocino & Cheddar', qty: 1, notes: 'Sin cebolla' },
      { name: 'Tacos de Ribeye Angus (3 pzas)', qty: 1, notes: 'Salsa aparte' },
      { name: 'Gaseosa / Refresco Cola', qty: 2, notes: '' }
    ],
    specialNotes: 'Cliente con prisa',
    createdAt: Date.now() - 3 * 60 * 1000
  },
  {
    id: 'TC-103',
    tableId: 'tbl_9',
    tableName: 'Mesa 9',
    status: 'Pendiente',
    items: [
      { name: 'Mezcalina de la Casa con Cítricos', qty: 2, notes: 'Poco hielo' }
    ],
    specialNotes: '',
    createdAt: Date.now() - 14 * 60 * 1000
  }
];

const INITIAL_DELIVERIES = [
  {
    id: 'DEL-201',
    client: 'Andrea Morales',
    phone: '55-4123-9876',
    address: 'Av. Insurgentes Sur 1425, Depto 402, Col. Mixcoac',
    items: [
      { name: 'Hamburguesa Clásica Angus', qty: 2, price: 175.0 },
      { name: 'Cerveza Corona Extra Fría', qty: 2, price: 55.0 }
    ],
    paymentMethod: 'Efectivo',
    cashChangeNote: 'Paga con billete de $500',
    notes: 'Timbre no funciona, favor de llamar al llegar',
    status: 'Listo', // 'Listo' (en sucursal), 'En Camino', 'Entregado'
    createdAt: Date.now() - 22 * 60 * 1000,
    total: 460.0
  },
  {
    id: 'DEL-202',
    client: 'Roberto Hernández',
    phone: '55-8910-3321',
    address: 'Calle Durango 88, Casa 3, Col. Roma Norte',
    items: [
      { name: 'Burger Doble Tocino & Cheddar', qty: 1, price: 225.0 },
      { name: 'Tacos de Ribeye Angus (3 pzas)', qty: 1, price: 195.0 },
      { name: 'Refresco Cola en Botella', qty: 2, price: 45.0 }
    ],
    paymentMethod: 'Tarjeta',
    cashChangeNote: '',
    notes: 'Llevar terminal con soporte contactless',
    status: 'En Camino',
    createdAt: Date.now() - 38 * 60 * 1000,
    total: 510.0
  },
  {
    id: 'DEL-203',
    client: 'Valeria Sotomayor',
    phone: '55-2244-6688',
    address: 'Paseo de la Reforma 222, Torre A, Piso 12',
    items: [
      { name: 'Guacamole Tradicional con Totopos', qty: 1, price: 110.0 },
      { name: 'Mezcalina de la Casa con Cítricos', qty: 2, price: 145.0 }
    ],
    paymentMethod: 'Transferencia',
    cashChangeNote: '',
    notes: 'Dejar en recepción con vigilancia',
    status: 'Entregado',
    createdAt: Date.now() - 75 * 60 * 1000,
    total: 400.0
  }
];

const INITIAL_SALES_HISTORY = [
  {
    id: 'SALE-1001',
    folio: '#TC-Mesa3-812',
    type: 'mesa',
    concept: 'Mesa 3 (Terraza)',
    itemsSummary: '2x Hamburguesa Clásica Angus, 2x Cerveza Corona Extra Fría',
    itemsCount: 4,
    paymentMethod: 'Efectivo',
    subtotal: 460.0,
    tax: 0.0,
    total: 460.0,
    timestamp: Date.now() - 3 * 3600 * 1000,
    closedBy: 'Daniel Medina'
  },
  {
    id: 'SALE-1002',
    folio: '#DEL-203',
    type: 'delivery',
    concept: 'Domicilio: Valeria Sotomayor (55-2244-6688)',
    itemsSummary: '1x Guacamole Tradicional con Totopos, 2x Mezcalina de la Casa',
    itemsCount: 3,
    paymentMethod: 'Transferencia',
    subtotal: 400.0,
    tax: 0.0,
    total: 400.0,
    timestamp: Date.now() - 75 * 60 * 1000,
    closedBy: 'Carlos Ruiz'
  },
  {
    id: 'SALE-1003',
    folio: '#TC-Mesa5-341',
    type: 'mesa',
    concept: 'Mesa 5 (Salón Principal)',
    itemsSummary: '1x Burger Doble Tocino & Cheddar, 1x Tacos de Ribeye Angus, 2x Refresco Cola',
    itemsCount: 4,
    paymentMethod: 'Tarjeta',
    subtotal: 510.0,
    tax: 81.6,
    total: 591.6,
    timestamp: Date.now() - 40 * 60 * 1000,
    closedBy: 'Daniel Medina'
  }
];

const INITIAL_EXPENSES = [
  {
    id: 'EXP-101',
    concept: 'Compra de Jitomate, Cebolla y Aguacate Hass',
    category: 'Verduras',
    amount: 185.50,
    timestamp: Date.now() - 4 * 3600 * 1000,
    registeredBy: 'Daniel Medina'
  },
  {
    id: 'EXP-102',
    concept: 'Corte de Ribeye Angus Fresco (3 kg)',
    category: 'Carnes',
    amount: 520.00,
    timestamp: Date.now() - 2 * 3600 * 1000,
    registeredBy: 'Daniel Medina'
  },
  {
    id: 'EXP-103',
    concept: 'Bolsas para empaque delivery y servilletas',
    category: 'Abarrotes',
    amount: 140.00,
    timestamp: Date.now() - 60 * 60 * 1000,
    registeredBy: 'Carlos Ruiz'
  }
];

// =============================================================================
// 3. ESTADO GLOBAL DE LA APLICACIÓN
// =============================================================================

const STORAGE_KEY = 'terraza_control_v2_store';

const DEFAULT_SETTINGS = {
  qrImageUrl: 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=TERRAZACONTROL-PAGO-MESA-TRANSFERENCIA',
  bankName: 'BBVA Bancomer',
  accountOwner: 'TerrazaControl Gastrobar S.A.',
  bankClabe: '012180015555555555'
};

let appState = {
  currentUser: null, // Objeto de SYSTEM_ROLES o null si no hay sesión
  inventory: [],
  tables: [],
  kitchenTickets: [],
  deliveries: [],
  salesHistory: [],
  dailyExpenses: [],
  monthlyClosuresHistory: [],
  soundEnabled: true,
  settings: Object.assign({}, DEFAULT_SETTINGS),
  currentTableIdForOrder: null,
  kdsFilter: 'all',
  zoneFilter: 'all',
  deliveryFilter: 'all',
  cajaFilterMethod: 'all',
  cajaSearchTerm: '',
  newDeliveryTempItems: [],
  inventoryCategories: [...DEFAULT_INVENTORY_CATEGORIES],
  readyTablesToServe: [], // IDs de mesas cuyos platos están listos en cocina (esperando al mesero)
  dailyMenu: [] // Platos especiales del Menú del Día con control de porciones en tiempo real
};
window.appState = appState;

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// =============================================================================
// 4. SINTETIZADOR DE AUDIO NATIVO (WEB AUDIO API)
// =============================================================================

let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  return audioCtx;
}

function playSound(type) {
  if (!appState.soundEnabled) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    if (type === 'bell' || type === 'new-order') {
      // Campana de servicio clásica de cocina / despacho (Service Bell "Ding!")
      const bellPartials = [
        { freq: 1760, gain: 0.35, decay: 1.1 },
        { freq: 2793, gain: 0.22, decay: 0.8 },
        { freq: 3520, gain: 0.15, decay: 0.6 },
        { freq: 4400, gain: 0.08, decay: 0.4 }
      ];
      bellPartials.forEach(p => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, now);
        gain.gain.setValueAtTime(p.gain, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.decay + 0.05);
      });
    } else if (type === 'ready') {
      [880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.15);
        gain.gain.setValueAtTime(0.25, now + idx * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.15 + 0.6);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.65);
      });
    } else if (type === 'delivery') {
      // Tono de moto / salida a reparto (doble pitido ágil)
      [600, 750].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.08, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.12);
      });
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    }
  } catch (err) {
    console.warn('Audio contextual bloqueado por política de autoplay:', err);
  }
}

// =============================================================================
// 5. PERSISTENCIA EN LOCALSTORAGE Y CARGA DE DATOS
// =============================================================================

function saveToLocalStorage() {
  try {
    const payload = {
      currentUser: appState.currentUser,
      inventory: appState.inventory,
      tables: appState.tables,
      kitchenTickets: appState.kitchenTickets,
      deliveries: appState.deliveries,
      salesHistory: appState.salesHistory,
      dailyExpenses: appState.dailyExpenses,
      monthlyClosuresHistory: appState.monthlyClosuresHistory,
      soundEnabled: appState.soundEnabled,
      settings: appState.settings,
      inventoryCategories: appState.inventoryCategories,
      readyTablesToServe: appState.readyTablesToServe,
      dailyMenu: appState.dailyMenu
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

    // Registro oculto permanente de cierres mensuales
    try {
      localStorage.setItem('terraza_control_monthly_closures', JSON.stringify(appState.monthlyClosuresHistory || []));
    } catch (errStorage) {
      console.warn('Error al guardar registro oculto de meses en LocalStorage:', errStorage);
    }
  } catch (e) {
    console.error('Error al guardar en LocalStorage:', e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Recuperar sesión activa desde LocalStorage ('terraza_session_active')
      const activeSessionRole = localStorage.getItem('terraza_session_active');
      if (activeSessionRole && SYSTEM_ROLES[activeSessionRole]) {
        appState.currentUser = SYSTEM_ROLES[activeSessionRole];
      } else {
        appState.currentUser = null;
      }
      appState.inventory = parsed.inventory || INITIAL_INVENTORY;
      appState.tables = parsed.tables || INITIAL_TABLES;
      appState.kitchenTickets = parsed.kitchenTickets || INITIAL_KITCHEN_TICKETS;
      appState.deliveries = parsed.deliveries || INITIAL_DELIVERIES;
      appState.salesHistory = parsed.salesHistory || INITIAL_SALES_HISTORY;
      appState.dailyExpenses = Array.isArray(parsed.dailyExpenses) ? parsed.dailyExpenses : JSON.parse(JSON.stringify(INITIAL_EXPENSES));

      // Cargar Menú del Día
      if (Array.isArray(parsed.dailyMenu)) {
        appState.dailyMenu = parsed.dailyMenu;
      } else {
        appState.dailyMenu = [];
      }

      // Cargar categorías dinámicas garantizando las cuatro estándar del sistema
      appState.inventoryCategories = Array.isArray(parsed.inventoryCategories) && parsed.inventoryCategories.length > 0
        ? parsed.inventoryCategories
        : [...DEFAULT_INVENTORY_CATEGORIES];

      ['Bebidas', 'Menú del Día', 'Desechables', 'Insumos/Cocina'].forEach(cat => {
        if (!appState.inventoryCategories.includes(cat)) {
          appState.inventoryCategories.push(cat);
        }
      });

      appState.readyTablesToServe = Array.isArray(parsed.readyTablesToServe) ? parsed.readyTablesToServe : [];

      // Cargar registro oculto de cierres de meses
      const hiddenClosuresRaw = localStorage.getItem('terraza_control_monthly_closures');
      if (hiddenClosuresRaw) {
        try {
          appState.monthlyClosuresHistory = JSON.parse(hiddenClosuresRaw);
        } catch (e) {
          appState.monthlyClosuresHistory = Array.isArray(parsed.monthlyClosuresHistory) ? parsed.monthlyClosuresHistory : [];
        }
      } else {
        appState.monthlyClosuresHistory = Array.isArray(parsed.monthlyClosuresHistory) ? parsed.monthlyClosuresHistory : [];
      }

      // Cargar bitácora de mermas y consumos de cocina
      appState.wasteLogs = Array.isArray(parsed.wasteLogs) ? parsed.wasteLogs : [];

      appState.soundEnabled = parsed.soundEnabled !== undefined ? parsed.soundEnabled : true;
      appState.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
      const storedQr = localStorage.getItem('terraza_qr_base64');
      if (storedQr) {
        appState.settings.qrImageUrl = storedQr;
      }

      // Normalizar inventario, unidades de medida y migrar campos isForSale y salePrice
      const categoryMigrationMap = {
        'Panadería': 'Insumos/Cocina',
        'Lácteos': 'Insumos/Cocina',
        'Vegetales': 'Insumos/Cocina',
        'Verduras': 'Insumos/Cocina',
        'Carnes': 'Insumos/Cocina',
        'Salsas': 'Insumos/Cocina',
        'Abarrotes': 'Insumos/Cocina',
        'Bar': 'Bebidas'
      };

      const unitMigrationMap = {
        'pzas': 'Unidades',
        'piezas': 'Unidades',
        'unidades': 'Unidades',
        'botellas': 'Unidades',
        'paquetes': 'Unidades',
        'kg': 'Kg',
        'kilos': 'Kg',
        'kilogramos': 'Kg',
        'lts': 'Litros',
        'litros': 'Litros',
        'libras': 'Libras',
        'lbs': 'Libras',
        'gramos': 'Gramos',
        'g': 'Gramos'
      };

      const validUnits = ['Unidades', 'Kg', 'Libras', 'Litros', 'Gramos'];

      if (Array.isArray(appState.inventory)) {
        appState.inventory.forEach(item => {
          // Migración de categoría
          if (categoryMigrationMap[item.category] && !item.isForSale) {
            item.category = categoryMigrationMap[item.category];
          }

          // Normalización estricta de Unidad de Medida (Unidades, Kg, Libras, Litros, Gramos)
          const lowerUnit = (item.unit || '').toString().toLowerCase().trim();
          if (unitMigrationMap[lowerUnit]) {
            item.unit = unitMigrationMap[lowerUnit];
          } else if (!validUnits.includes(item.unit)) {
            item.unit = 'Unidades';
          }

          // Asegurar campos isForSale y salePrice
          if (item.isForSale === undefined) {
            if (item.category === 'Bebidas' || item.category === 'Menú del Día') {
              item.isForSale = true;
              item.salePrice = typeof item.salePrice === 'number' ? item.salePrice : (typeof item.price === 'number' ? item.price : Math.round((item.cost || 25) * 2.2));
            } else {
              item.isForSale = false;
              item.salePrice = 0;
            }
          } else {
            item.isForSale = Boolean(item.isForSale);
            item.salePrice = item.isForSale ? (parseFloat(item.salePrice) || 0) : 0;
          }

          item.stock = typeof item.stock === 'number' ? item.stock : (parseFloat(item.stock) || 0);
          item.minStock = typeof item.minStock === 'number' ? item.minStock : (parseFloat(item.minStock) || 5);
        });

        // Si no hay productos en venta en el inventario, re-inyectar los iniciales para demostración completa
        const hasSellable = appState.inventory.some(item => item.isForSale);
        if (!hasSellable) {
          INITIAL_INVENTORY.filter(i => i.isForSale).forEach(initItem => {
            if (!appState.inventory.some(existing => existing.name === initItem.name)) {
              appState.inventory.push(JSON.parse(JSON.stringify(initItem)));
            }
          });
        }

        // Asegurar que existan insumos desechables para pruebas operativas de delivery
        const hasDesechables = appState.inventory.some(item => item.category === 'Desechables');
        if (!hasDesechables) {
          appState.inventory.push(
            { id: 'ins_13', name: 'Caja Térmica para Alimentos', category: 'Desechables', stock: 85, minStock: 25, unit: 'Unidades', cost: 3.5, isForSale: false, salePrice: 0 },
            { id: 'ins_14', name: 'Bolsa Kraft con Asas para Reparto', category: 'Desechables', stock: 60, minStock: 20, unit: 'Unidades', cost: 2.0, isForSale: false, salePrice: 0 },
            { id: 'ins_15', name: 'Set de Cubiertos Biodegradables y Servilleta', category: 'Desechables', stock: 100, minStock: 30, unit: 'Unidades', cost: 1.5, isForSale: false, salePrice: 0 },
            { id: 'ins_16', name: 'Vaso Térmico con Tapa para Bebidas', category: 'Desechables', stock: 50, minStock: 15, unit: 'Unidades', cost: 2.5, isForSale: false, salePrice: 0 }
          );
        }

        // Asegurar que existan insumos de cocina / materia prima (ej. Pimentón Dulce 4 Kg)
        const hasKitchenSupplies = appState.inventory.some(item => item.category === 'Insumos/Cocina');
        if (!hasKitchenSupplies || !appState.inventory.some(i => i.name.toLowerCase().includes('pimentón') || i.name.toLowerCase().includes('pimenton'))) {
          INITIAL_INVENTORY.filter(i => i.category === 'Insumos/Cocina').forEach(kItem => {
            if (!appState.inventory.some(existing => existing.name === kItem.name)) {
              appState.inventory.push(JSON.parse(JSON.stringify(kItem)));
            }
          });
        }
      }

      // Asegurar que las mesas tengan nombres limpios y que existan las 10 mesas completas (4 Terraza, 4 Salón Principal, 2 Barra)
      if (Array.isArray(appState.tables)) {
        appState.tables.forEach((t, i) => {
          if (t.name && (t.name.startsWith('Terraza') || t.name.startsWith('Barra') || t.name.startsWith('Mesa 0'))) {
            t.name = `Mesa ${i + 1}`;
          }
        });
        if (appState.tables.length < 10) {
          appState.tables = JSON.parse(JSON.stringify(INITIAL_TABLES));
        }
      } else {
        appState.tables = JSON.parse(JSON.stringify(INITIAL_TABLES));
      }

      return;
    }
  } catch (e) {
    console.warn('LocalStorage inválido, cargando demo inicial:', e);
  }

  // Fallback demo
  resetToDefaultDemo(false);
}

function resetToDefaultDemo(notify = true) {
  const currentSavedUser = appState.currentUser;
  appState.inventory = JSON.parse(JSON.stringify(INITIAL_INVENTORY));
  appState.tables = JSON.parse(JSON.stringify(INITIAL_TABLES));
  appState.kitchenTickets = JSON.parse(JSON.stringify(INITIAL_KITCHEN_TICKETS));
  appState.deliveries = JSON.parse(JSON.stringify(INITIAL_DELIVERIES));
  appState.salesHistory = JSON.parse(JSON.stringify(INITIAL_SALES_HISTORY));
  appState.dailyExpenses = JSON.parse(JSON.stringify(INITIAL_EXPENSES));
  appState.dailyMenu = JSON.parse(JSON.stringify(INITIAL_DAILY_MENU));
  appState.inventoryCategories = [...DEFAULT_INVENTORY_CATEGORIES];
  appState.readyTablesToServe = [];
  appState.settings = Object.assign({}, DEFAULT_SETTINGS);
  appState.soundEnabled = true;
  appState.currentUser = currentSavedUser;
  saveToLocalStorage();
  renderAll();
  if (notify) {
    showToast('Datos de demostración reiniciados con éxito', 'success');
  }
}

// =============================================================================
// 6. SISTEMA DE AUTENTICACIÓN Y CONTROL DE ACCESO POR ROLES (RBAC)
// =============================================================================

window.selectRoleQuick = function (roleKey) {
  const roleSelect = document.getElementById('loginRoleSelect');
  if (roleSelect) {
    roleSelect.value = roleKey;
  }

  // Sincronizar tarjetas de rol en el modal de inicio
  const cards = document.querySelectorAll('#loginRolesCardsGrid .role-card');
  cards.forEach(card => {
    if (card.getAttribute('data-role') === roleKey) {
      card.classList.add('active');
    } else {
      card.classList.remove('active');
    }
  });

  const errorBox = document.getElementById('loginErrorMessage');
  if (errorBox) errorBox.style.display = 'none';

  const passInput = document.getElementById('loginPassword');
  if (passInput) {
    passInput.value = '';
    passInput.focus();
  }
};

window.loginAsRole = function (roleKey) {
  const roleData = SYSTEM_ROLES[roleKey];
  if (!roleData) return;

  appState.currentUser = roleData;
  localStorage.setItem('terraza_session_active', roleKey);
  saveToLocalStorage();
  updateDashboardPrivacy(roleData.role);
  applyUserSession();
  window.switchTab('tab-dashboard');
  playSound('ready');
  showToast(`Sesión iniciada: ${roleData.name} (${roleData.title})`, 'success');
};

function handleFormLogin(e) {
  if (e) e.preventDefault();

  const roleSelect = document.getElementById('loginRoleSelect');
  const passInput = document.getElementById('loginPassword');
  const errorBox = document.getElementById('loginErrorMessage');
  const errorText = document.getElementById('loginErrorText');

  const selectedRoleKey = roleSelect ? roleSelect.value : 'admin';
  const enteredPin = passInput ? passInput.value.trim() : '';

  const roleData = SYSTEM_ROLES[selectedRoleKey];

  if (!roleData) {
    if (errorBox) {
      if (errorText) errorText.textContent = 'Selecciona un rol válido del sistema.';
      errorBox.style.display = 'flex';
    }
    showToast('Selecciona un rol válido', 'warning');
    return;
  }

  // Validar PIN numérico predeterminado (Admin: 1234, Mesero: 1111, Cocina: 2222, Repartidor: 3333)
  if (roleData.pin && enteredPin === roleData.pin) {
    if (errorBox) errorBox.style.display = 'none';
    appState.currentUser = roleData;
    localStorage.setItem('terraza_session_active', selectedRoleKey);
    saveToLocalStorage();

    if (passInput) passInput.value = '';

    // =========================================================================
    // LÓGICA DE PRIVACIDAD Y RESTRICCIÓN VISUAL EN EL DASHBOARD:
    // Si el rol NO es 'Administrador', oculta por completo (display: none)
    // las tarjetas de Ventas y Caja, y los paneles de Alertas de Stock y Productos Más Vendidos.
    // =========================================================================
    const userRole = roleData.role;
    const cardSales = document.getElementById('dashKpiCardSales');
    const cardCaja = document.getElementById('dashKpiCardCaja');
    const panelStock = document.getElementById('dashPanelStockAlerts');
    const panelTopProducts = document.getElementById('dashPanelTopProducts');
    const cardOrders = document.getElementById('dashKpiCardOrders');
    const cardTables = document.getElementById('dashKpiCardTables');
    const panelActivity = document.getElementById('dashPanelActivity');

    if (userRole !== 'admin' && userRole !== 'Administrador') {
      if (cardSales) cardSales.style.display = 'none';
      if (cardCaja) cardCaja.style.display = 'none';
      if (panelStock) panelStock.style.display = 'none';
      if (panelTopProducts) panelTopProducts.style.display = 'none';
    } else {
      // Restaurar Vista Administrativa: todos los paneles financieros y de inventario visibles
      if (cardSales) cardSales.style.display = 'flex';
      if (cardCaja) cardCaja.style.display = 'flex';
      if (panelStock) panelStock.style.display = 'block';
      if (panelTopProducts) panelTopProducts.style.display = 'block';
    }

    // Visibilidad Permitida para roles operativos (Mesero, Cocina, Repartidor)
    if (cardOrders) cardOrders.style.display = 'flex';
    if (cardTables) cardTables.style.display = 'flex';
    if (panelActivity) panelActivity.style.display = 'block';

    updateDashboardPrivacy(userRole);
    applyUserSession();
    window.switchTab('tab-dashboard');
    playSound('ready');
    showToast(`¡Bienvenido/a ${roleData.name} (${roleData.title})!`, 'success');
  } else {
    const errorMsg = `PIN incorrecto para ${roleData.title}. Ingresa el PIN correcto.`;
    if (errorBox) {
      if (errorText) errorText.textContent = errorMsg;
      errorBox.style.display = 'flex';
    }
    if (passInput) {
      passInput.focus();
      passInput.select();
    }
    showToast(`PIN incorrecto para ${roleData.title}`, 'danger');
  }
}

function logout() {
  appState.currentUser = null;
  localStorage.removeItem('terraza_session_active');
  saveToLocalStorage();

  // Limpiar campos de login y alertas
  const passInput = document.getElementById('loginPassword');
  if (passInput) passInput.value = '';
  const errorBox = document.getElementById('loginErrorMessage');
  if (errorBox) errorBox.style.display = 'none';

  // Restaurar vista administrativa por defecto para que al reingresar como Administrador todo esté visible
  updateDashboardPrivacy('admin');

  applyUserSession();
  playSound('click');
  showToast('Has cerrado sesión correctamente. Vuelve a ingresar tu PIN.', 'info');
}

function applyUserSession() {
  const loginScreen = document.getElementById('loginScreen');
  const appShell = document.getElementById('appShell');

  if (!appState.currentUser) {
    // Modo Login: Ocultar Dashboard por defecto y mostrar pantalla completa de Login
    if (loginScreen) loginScreen.style.display = 'flex';
    if (appShell) appShell.style.display = 'none';
    return;
  }

  // Modo Usuario Autenticado: Ocultar Login y mostrar Dashboard/App
  if (loginScreen) loginScreen.style.display = 'none';
  if (appShell) appShell.style.display = 'flex';

  const user = appState.currentUser;

  // Actualizar Header
  const avatarEl = document.getElementById('headerUserAvatar');
  if (avatarEl) avatarEl.textContent = user.avatar;
  const nameEl = document.getElementById('headerUserName');
  if (nameEl) nameEl.textContent = user.name;

  const roleBadge = document.getElementById('headerUserRoleBadge');
  if (roleBadge) {
    roleBadge.textContent = user.title;
    roleBadge.className = `user-role-badge ${user.badgeClass}`;
  }

  const subtitleEl = document.getElementById('headerSystemSubtitle');
  if (subtitleEl) subtitleEl.textContent = user.systemSubtitle;

  const footerLabel = document.getElementById('footerUserRoleLabel');
  if (footerLabel) footerLabel.textContent = `${user.name} • ${user.title}`;

  // Determinar pestaña inicial según el rol (por defecto Dashboard si está permitido)
  let initialTab = 'tab-dashboard';
  if (!user.allowedTabs || !user.allowedTabs.includes('tab-dashboard')) {
    if (user.role === 'cocina') initialTab = 'tab-cocina';
    else if (user.role === 'mesero') initialTab = 'tab-mesas';
    else if (user.role === 'repartidor') initialTab = 'tab-delivery';
  }

  // Filtrar Pestañas según permisos de rol y allowedTabs
  const tabButtons = document.querySelectorAll('.tab-button');
  tabButtons.forEach(btn => {
    const targetTab = btn.getAttribute('data-tab');
    const allowed = (btn.getAttribute('data-allowed-roles') || '').split(',').map(s => s.trim()).filter(Boolean);
    const hasRoleAccess = allowed.length === 0 || allowed.includes(user.role);
    const hasTabAccess = user.allowedTabs && user.allowedTabs.includes(targetTab);

    if (hasRoleAccess || hasTabAccess) {
      btn.style.display = 'inline-flex';
      if (targetTab === initialTab) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    } else {
      btn.style.display = 'none';
      btn.classList.remove('active');
    }
  });

  // Filtrar Tarjetas de Módulos en el Dashboard (.dashboard-modules-grid .module-action-card)
  // Ej: Un Mesero no debe ver 'Configuración', 'Reportes y Caja', 'Inventario', etc.
  const moduleCards = document.querySelectorAll('.dashboard-modules-grid .module-action-card');
  moduleCards.forEach(card => {
    const modTab = card.getAttribute('data-module-tab');
    if (!modTab || (user.allowedTabs && user.allowedTabs.includes(modTab))) {
      card.style.display = 'flex';
    } else {
      card.style.display = 'none';
    }
  });

  // Mostrar u ocultar botones de retorno al Dashboard según permisos del rol
  const backButtons = document.querySelectorAll('.btn-breadcrumb-back');
  backButtons.forEach(btn => {
    if (user.allowedTabs && user.allowedTabs.includes('tab-dashboard')) {
      btn.style.display = 'inline-flex';
    } else {
      btn.style.display = 'none';
    }
  });

  // Ocultar todos los paneles y activar la pestaña inicial permitida
  const allPanes = document.querySelectorAll('.tab-pane');
  allPanes.forEach(pane => pane.classList.remove('active'));

  const targetPane = document.getElementById(initialTab);
  if (targetPane) {
    targetPane.classList.add('active');
  }

  // Restricciones de interfaz según el rol
  enforceRoleUIConstraints(user.role);

  // Renderizar vistas
  renderAll();
}

function enforceRoleUIConstraints(role) {
  // Botones administrativos
  const btnNewSupply = document.getElementById('btnOpenNewSupplyModal');
  const btnRestockAll = document.getElementById('btnRestockAllSuggested');
  const btnNewTable = document.getElementById('btnOpenNewTableModal');
  const btnNewDelivery = document.getElementById('btnOpenNewDeliveryModal');

  if (role !== 'admin') {
    if (btnNewSupply) btnNewSupply.style.display = 'none';
    if (btnRestockAll) btnRestockAll.style.display = 'none';
    if (btnNewTable) btnNewTable.style.display = 'none';
  } else {
    if (btnNewSupply) btnNewSupply.style.display = 'inline-flex';
    if (btnRestockAll) btnRestockAll.style.display = 'inline-block';
    if (btnNewTable) btnNewTable.style.display = 'inline-flex';
  }

  // Repartidores o Admin pueden crear/ver pedidos de delivery
  if (btnNewDelivery) {
    btnNewDelivery.style.display = (role === 'admin' || role === 'repartidor') ? 'inline-flex' : 'none';
  }

  // Visibilidad de métricas en cabecera
  const chipMesas = document.getElementById('metricMesas');
  const chipCocina = document.getElementById('metricCocina');
  const chipDelivery = document.getElementById('metricDelivery');
  const chipAlertas = document.getElementById('metricAlertas');

  if (role === 'cocina') {
    if (chipMesas) chipMesas.style.display = 'none';
    if (chipAlertas) chipAlertas.style.display = 'none';
    if (chipDelivery) chipDelivery.style.display = 'none';
    if (chipCocina) chipCocina.style.display = 'flex';
  } else if (role === 'mesero') {
    if (chipCocina) chipCocina.style.display = 'none';
    if (chipAlertas) chipAlertas.style.display = 'none';
    if (chipDelivery) chipDelivery.style.display = 'none';
    if (chipMesas) chipMesas.style.display = 'flex';
  } else if (role === 'repartidor') {
    if (chipMesas) chipMesas.style.display = 'none';
    if (chipAlertas) chipAlertas.style.display = 'none';
    if (chipCocina) chipCocina.style.display = 'none';
    if (chipDelivery) chipDelivery.style.display = 'flex';
  } else {
    // Admin ve todas
    if (chipMesas) chipMesas.style.display = 'flex';
    if (chipCocina) chipCocina.style.display = 'flex';
    if (chipDelivery) chipDelivery.style.display = 'flex';
    if (chipAlertas) chipAlertas.style.display = 'flex';
  }

  // Reforzar la privacidad y permisos visuales en el Dashboard
  updateDashboardPrivacy(role);
}

/**
 * Refuerza la privacidad y los permisos visuales en el Dashboard para proteger información financiera e inventario.
 * - Si el rol NO es 'Administrador', oculta por completo (display: none):
 *     1. Tarjeta KPI de Ventas del día (dashKpiCardSales / kpiCardVentas)
 *     2. Tarjeta KPI de Caja actual (dashKpiCardCaja / kpiCardCaja)
 *     3. Panel de Alertas de Stock (dashPanelStockAlerts)
 *     4. Panel de Productos más vendidos hoy (dashPanelTopProducts)
 *     5. Botón 'Ver Caja' del banner hero
 * - Garantiza visibilidad permitida para Mesero, Cocina y Repartidor:
 *     1. Tarjeta KPI de Pedidos activos (dashKpiCardOrders)
 *     2. Tarjeta KPI de Mesas ocupadas (dashKpiCardTables)
 *     3. Panel lateral de Actividad reciente (dashPanelActivity)
 * - Restaurar vista administrativa:
 *     Al reingresar el Administrador, todos los paneles financieros y de inventario vuelven a hacerse visibles automáticamente.
 */
function updateDashboardPrivacy(role) {
  const isAdministrator = (role === 'admin' || role === 'Administrador');

  // Tarjetas KPI Financieras (Ventas del día y Caja actual)
  const cardSales = document.getElementById('dashKpiCardSales') || document.getElementById('kpiCardVentas') || document.querySelector('.kpi-card-ventas');
  const cardCaja = document.getElementById('dashKpiCardCaja') || document.getElementById('kpiCardCaja') || document.querySelector('.kpi-card-caja');

  // Paneles de Inventario y Ventas (Alertas de Stock y Productos Más Vendidos)
  const panelStock = document.getElementById('dashPanelStockAlerts') || document.getElementById('panelAlertasStock') || document.querySelector('.sidebar-alerts-card');
  const panelTopProducts = document.getElementById('dashPanelTopProducts') || document.getElementById('panelTopProductos') || document.querySelector('.top-products-card');

  // Botón rápido financiero en el banner de bienvenida
  const heroBtnCaja = document.getElementById('heroBtnVerCaja');

  // Tarjetas y paneles operativos con visibilidad permitida para Mesero, Cocina y Repartidor
  const cardOrders = document.getElementById('dashKpiCardOrders') || document.getElementById('kpiCardOrders') || document.querySelector('.kpi-card-orders');
  const cardTables = document.getElementById('dashKpiCardTables') || document.getElementById('kpiCardTables') || document.querySelector('.kpi-card-tables');
  const panelActivity = document.getElementById('dashPanelActivity') || document.querySelector('.sidebar-activity-card');

  // Contenedor Grid para ajustar dinámicamente las columnas de los KPIs
  const kpiGrid = document.getElementById('dashKpiGrid') || document.querySelector('.dashboard-kpi-grid');

  if (!isAdministrator) {
    // Si el rol NO es 'Administrador', oculta por completo (display: none)
    if (cardSales) cardSales.style.display = 'none';
    if (cardCaja) cardCaja.style.display = 'none';
    if (panelStock) panelStock.style.display = 'none';
    if (panelTopProducts) panelTopProducts.style.display = 'none';
    if (heroBtnCaja) heroBtnCaja.style.display = 'none';

    if (kpiGrid) kpiGrid.classList.add('dashboard-kpi-restricted');
  } else {
    // Restaurar Vista Administrativa: todos los paneles financieros y de inventario visibles
    if (cardSales) cardSales.style.display = 'flex';
    if (cardCaja) cardCaja.style.display = 'flex';
    if (panelStock) panelStock.style.display = 'block';
    if (panelTopProducts) panelTopProducts.style.display = 'block';
    if (heroBtnCaja) heroBtnCaja.style.display = 'inline-flex';

    if (kpiGrid) kpiGrid.classList.remove('dashboard-kpi-restricted');
  }

  // Visibilidad Permitida garantizada para los roles operativos (Mesero, Cocina, Repartidor)
  if (cardOrders) cardOrders.style.display = 'flex';
  if (cardTables) cardTables.style.display = 'flex';
  if (panelActivity) panelActivity.style.display = 'block';
}

// =============================================================================
// 7. NOTIFICACIONES TOAST DINÁMICAS
// =============================================================================

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconMap = {
    success: '✅',
    warning: '⚠️',
    danger: '⛔',
    info: 'ℹ️'
  };

  toast.innerHTML = `
    <span>${iconMap[type] || '🔔'}</span>
    <div>${message}</div>
  `;

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'fadeOutRight 0.3s ease-out forwards';
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, 3500);
}

// =============================================================================
// 7.1 GESTIÓN DINÁMICA DE CATEGORÍAS DE INVENTARIO
// =============================================================================

function renderCategorySelectors() {
  const filterSelect = document.getElementById('inventoryCategoryFilter');
  const supplySelect = document.getElementById('supplyCategory');
  const categories = appState.inventoryCategories || DEFAULT_INVENTORY_CATEGORIES;

  // Actualizar selector de filtro en la barra de inventario
  if (filterSelect) {
    const currentVal = filterSelect.value || 'all';
    let html = '<option value="all">Todas las Categorías</option>';
    categories.forEach(cat => {
      html += `<option value="${cat}" ${currentVal === cat ? 'selected' : ''}>${cat}</option>`;
    });
    filterSelect.innerHTML = html;
  }

  // Actualizar selector en el formulario de "Nuevo Insumo"
  if (supplySelect) {
    const currentVal = supplySelect.value;
    let html = '';
    categories.forEach((cat, idx) => {
      const isSelected = currentVal ? (currentVal === cat) : (idx === 0);
      html += `<option value="${cat}" ${isSelected ? 'selected' : ''}>${cat}</option>`;
    });
    supplySelect.innerHTML = html;
  }
}

function openManageCategoriesModal() {
  renderManageCategoriesList();
  const modal = document.getElementById('modalManageCategories');
  if (modal && modal.showModal) {
    modal.showModal();
  }
}

function renderManageCategoriesList() {
  const container = document.getElementById('categoriesListContainer');
  if (!container) return;

  const categories = appState.inventoryCategories || DEFAULT_INVENTORY_CATEGORIES;
  if (categories.length === 0) {
    container.innerHTML = '<p style="text-align: center; color: var(--text-muted); font-size: 0.85rem; padding: 1rem;">No hay categorías registradas.</p>';
    return;
  }

  container.innerHTML = categories.map(cat => {
    const itemCount = (appState.inventory || []).filter(item => item.category === cat).length;
    return `
      <div class="category-manage-item">
        <div class="category-manage-item-info">
          <span>🏷️</span>
          <span>${cat}</span>
          <small style="color: var(--text-muted); font-weight: 500; font-size: 0.8rem;">(${itemCount} insumos)</small>
        </div>
        <button type="button" class="btn-delete-category" onclick="deleteCategoryHandler('${cat}')" title="Eliminar categoría ${cat}">
          <span>🗑️ Eliminar</span>
        </button>
      </div>
    `;
  }).join('');
}

function addCategoryHandler(e) {
  if (e && e.preventDefault) e.preventDefault();
  const input = document.getElementById('newCategoryInput');
  if (!input) return;

  const catName = input.value.trim();
  if (!catName) {
    showToast('Ingresa un nombre para la categoría', 'warning');
    return;
  }

  if (!appState.inventoryCategories) {
    appState.inventoryCategories = [...DEFAULT_INVENTORY_CATEGORIES];
  }

  const exists = appState.inventoryCategories.some(c => c.toLowerCase() === catName.toLowerCase());
  if (exists) {
    showToast(`La categoría "${catName}" ya existe en el sistema`, 'warning');
    return;
  }

  appState.inventoryCategories.push(catName);
  input.value = '';
  saveToLocalStorage();
  renderCategorySelectors();
  renderManageCategoriesList();
  renderInventory();
  playSound('click');
  showToast(`Categoría "${catName}" agregada con éxito`, 'success');
}

window.deleteCategoryHandler = function (categoryName) {
  if (!appState.inventoryCategories) return;

  if (appState.inventoryCategories.length <= 1) {
    showToast('Debe existir al menos una categoría en el sistema', 'warning');
    return;
  }

  // Reasignar insumos que usaban esta categoría a otra disponible para no romper integridad
  const remainingCategories = appState.inventoryCategories.filter(c => c !== categoryName);
  const fallbackCat = remainingCategories[0] || 'Abarrotes';

  let reassignedCount = 0;
  if (Array.isArray(appState.inventory)) {
    appState.inventory.forEach(item => {
      if (item.category === categoryName) {
        item.category = fallbackCat;
        reassignedCount++;
      }
    });
  }

  appState.inventoryCategories = remainingCategories;
  saveToLocalStorage();
  renderCategorySelectors();
  renderManageCategoriesList();
  renderInventory();
  playSound('click');

  if (reassignedCount > 0) {
    showToast(`Categoría "${categoryName}" eliminada. Se reasignaron ${reassignedCount} insumos a "${fallbackCat}".`, 'info');
  } else {
    showToast(`Categoría "${categoryName}" eliminada con éxito.`, 'success');
  }
};

// =============================================================================
// 8. GESTIÓN Y RENDERIZADO DE INVENTARIO (SECCIÓN 1)
// =============================================================================

function renderInventory() {
  const tbody = document.getElementById('inventoryTableBody');
  const emptyState = document.getElementById('inventoryEmptyState');
  const searchVal = (document.getElementById('inventorySearchInput')?.value || '').toLowerCase().trim();
  const catVal = document.getElementById('inventoryCategoryFilter')?.value || 'all';
  const statusVal = document.getElementById('inventoryStatusFilter')?.value || 'all';

  if (!tbody) return;

  const filtered = appState.inventory.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchVal) || item.id.toLowerCase().includes(searchVal);
    const matchesCat = catVal === 'all' || item.category === catVal;

    let matchesStatus = true;
    const isAlert = item.stock <= item.minStock;
    if (statusVal === 'alert') {
      matchesStatus = isAlert;
    } else if (statusVal === 'optimal') {
      matchesStatus = !isAlert;
    }

    return matchesSearch && matchesCat && matchesStatus;
  });

  tbody.innerHTML = '';
  if (filtered.length === 0) {
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';

    filtered.forEach(item => {
      const isCritical = item.stock <= item.minStock * 0.5;
      const isLow = item.stock <= item.minStock && !isCritical;

      let statusClass = 'status-optimal';
      let statusLabel = 'Óptimo';
      let fillClass = 'fill-optimal';

      if (isCritical) {
        statusClass = 'status-danger';
        statusLabel = item.stock === 0 ? 'Agotado' : 'Crítico';
        fillClass = 'fill-danger';
      } else if (isLow) {
        statusClass = 'status-warning';
        statusLabel = 'Stock Bajo';
        fillClass = 'fill-warning';
      }

      const targetStock = item.minStock * 2;
      const percent = Math.min(100, Math.round((item.stock / targetStock) * 100));

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <div class="item-name-cell">
            <span class="item-name">
              ${escapeHtml(item.name)}
              ${item.isForSale ? `<span class="badge-status status-optimal" style="margin-left: 0.35rem; font-size: 0.68rem; padding: 2px 7px; font-weight: 700;" title="Visible en la carta del POS">⭐ Menú: $${Number(item.salePrice || 0).toFixed(2)}</span>` : ''}
            </span>
            <span class="item-id">ID: ${item.id}</span>
          </div>
        </td>
        <td>
          <span class="category-tag">${item.category}</span>
        </td>
        <td>
          <span class="stock-value ${item.stock <= item.minStock ? 'color-warning' : ''}">
            ${item.stock} <small style="color: var(--text-muted); font-size: 0.8rem;">${item.unit}</small>
          </span>
        </td>
        <td>
          <div class="stock-progress-wrap">
            <div class="stock-bar-track">
              <div class="stock-bar-fill ${fillClass}" style="width: ${percent}%;"></div>
            </div>
            <small style="font-size: 0.7rem; color: var(--text-muted);">${percent}% de nivel sugerido</small>
          </div>
        </td>
        <td>
          <span style="font-family: var(--font-mono); color: var(--text-secondary);">${item.minStock} ${item.unit}</span>
        </td>
        <td>
          <span class="badge-status ${statusClass}">${statusLabel}</span>
        </td>
        <td>
          <span style="font-family: var(--font-mono); font-weight: 600;">$${Number(item.cost || 0).toFixed(2)}</span>
        </td>
        <td>
          <div class="action-buttons-group">
            <button class="btn-inc-quick" onclick="quickRestock('${item.id}', 5)" title="Añadir +5 unidades">+5</button>
            <button class="btn-inc-quick" onclick="quickRestock('${item.id}', 10)" title="Añadir +10 unidades">+10</button>
            <button class="btn-icon" onclick="editSupply('${item.id}')" title="Editar insumo">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
            </button>
            <button class="btn-icon btn-delete" onclick="deleteSupply('${item.id}')" title="Eliminar insumo">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  updateInventoryKpisAndBanner();
}

function updateInventoryKpisAndBanner() {
  const total = appState.inventory.length;
  let optimal = 0;
  let low = 0;
  let critical = 0;
  const alertItems = [];

  appState.inventory.forEach(item => {
    if (item.stock <= item.minStock * 0.5) {
      critical++;
      alertItems.push(item);
    } else if (item.stock <= item.minStock) {
      low++;
      alertItems.push(item);
    } else {
      optimal++;
    }
  });

  document.getElementById('kpiTotalInsumos').textContent = total;
  document.getElementById('kpiStockOptimo').textContent = optimal;
  document.getElementById('kpiStockBajo').textContent = low;
  document.getElementById('kpiStockCritico').textContent = critical;

  const totalAlerts = low + critical;
  const headerAlerts = document.getElementById('headerAlertasStat');
  if (headerAlerts) headerAlerts.textContent = `${totalAlerts} alertas`;

  const tabBadgeInv = document.getElementById('tabBadgeInventario');
  if (tabBadgeInv) {
    if (totalAlerts > 0) {
      tabBadgeInv.textContent = totalAlerts;
      tabBadgeInv.style.display = 'inline-block';
    } else {
      tabBadgeInv.style.display = 'none';
    }
  }

  const banner = document.getElementById('stockAlertsBanner');
  const alertTagsList = document.getElementById('alertTagsList');

  if (alertItems.length > 0) {
    banner.style.display = 'block';
    alertTagsList.innerHTML = alertItems.map(item => `
      <div class="alert-pill">
        <span>${item.name}</span>
        <strong>(${item.stock} / min ${item.minStock} ${item.unit})</strong>
        <button class="btn-quick-add" onclick="quickRestock('${item.id}', 10)">+10</button>
      </div>
    `).join('');
  } else {
    banner.style.display = 'none';
    alertTagsList.innerHTML = '';
  }
}

window.quickRestock = function (id, amount) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;

  item.stock = parseFloat((item.stock + amount).toFixed(2));
  saveToLocalStorage();
  renderInventory();
  renderDashboard();
  renderNotifications();
  playSound('click');
  showToast(`Reabastecido: +${amount} ${item.unit} a ${item.name}`, 'success');
};

function restockAllSuggested() {
  let count = 0;
  appState.inventory.forEach(item => {
    if (item.stock <= item.minStock) {
      item.stock = parseFloat((item.stock + 20).toFixed(2));
      count++;
    }
  });

  if (count > 0) {
    saveToLocalStorage();
    renderInventory();
    renderDashboard();
    renderNotifications();
    playSound('click');
    showToast(`Se reabastecieron +20 unidades a ${count} insumos en alerta`, 'success');
  }
}

function openInventoryReportModal() {
  const modal = document.getElementById('modalInventoryReport');
  const tbody = document.getElementById('inventoryReportTableBody');
  const dateEl = document.getElementById('reportDateText');
  const totalCountEl = document.getElementById('reportTotalCount');
  const alertCountEl = document.getElementById('reportAlertCount');

  if (!modal || !tbody) return;

  const now = new Date();
  if (dateEl) {
    dateEl.textContent = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }

  const items = appState.inventory || [];
  let alertCount = 0;

  if (items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align: center; color: var(--text-muted); padding: 2rem;">
          No hay insumos registrados en el inventario.
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = items.map(item => {
      const isCritical = item.stock <= (item.minStock * 0.5);
      const isLow = item.stock <= item.minStock && !isCritical;
      const isAlert = isCritical || isLow;

      if (isAlert) alertCount++;

      let statusClass = 'status-optimal';
      let statusLabel = 'Óptimo';
      let rowClass = '';

      if (isCritical) {
        statusClass = 'status-danger';
        statusLabel = item.stock === 0 ? 'Agotado' : 'Crítico';
        rowClass = 'report-row-danger';
      } else if (isLow) {
        statusClass = 'status-warning';
        statusLabel = 'Stock Bajo';
        rowClass = 'report-row-warning';
      }

      return `
        <tr class="${rowClass}">
          <td>
            <div class="report-item-name">
              <strong>${item.name}</strong>
              <small class="report-item-id">ID: ${item.id}</small>
            </div>
          </td>
          <td>
            <span class="category-tag">${item.category}</span>
          </td>
          <td>
            <span class="stock-value ${isAlert ? 'color-warning' : ''}">
              ${item.stock} <small style="color: var(--text-muted); font-size: 0.8rem;">${item.unit}</small>
            </span>
          </td>
          <td>
            <span class="badge-status ${statusClass}">${statusLabel}</span>
          </td>
        </tr>
      `;
    }).join('');
  }

  if (totalCountEl) totalCountEl.textContent = items.length;
  if (alertCountEl) alertCountEl.textContent = alertCount;

  playSound('click');
  if (modal.showModal) modal.showModal();
}

window.openInventoryReportModal = openInventoryReportModal;

function imprimirReporteInventario() {
  const printZone = document.getElementById('zona-impresion');
  if (!printZone) return;
  const items = appState.inventory || [];
  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  let alertCount = 0;
  const rows = items.map(item => {
    const isCritical = item.stock <= (item.minStock * 0.5);
    const isLow = item.stock <= item.minStock && !isCritical;
    let tag = '';
    if (isCritical) {
      tag = ' [CRÍTICO]';
      alertCount++;
    } else if (isLow) {
      tag = ' [BAJO]';
      alertCount++;
    }
    return `
      <div class="r-item-line">
        <span>${item.name} (${item.category})${tag}</span>
        <strong>${item.stock} ${item.unit}</strong>
      </div>
    `;
  }).join('');

  printZone.innerHTML = `
    <div class="receipt-paper">
      <div class="receipt-header">
        <h2>TERRAZA CONTROL</h2>
        <p>Restaurante & Terraza Bar</p>
        <p>RFC: TCO-920412-HA8</p>
        <div class="receipt-divider">================================</div>
        <h3>REPORTE DE INVENTARIO Y STOCK</h3>
        <div class="receipt-divider">--------------------------------</div>
        <p>Fecha: ${dateFormatted} ${timeFormatted}</p>
        <p>Total ítems: ${items.length} | Alertas: ${alertCount}</p>
        <div class="receipt-divider">--------------------------------</div>
      </div>
      <div class="receipt-body">
        <div class="r-item-line" style="font-weight: 800; border-bottom: 1px dashed #000; padding-bottom: 2px;">
          <span>INSUMO / CATEGORÍA</span>
          <span>STOCK</span>
        </div>
        ${rows}
      </div>
      <div class="receipt-divider">================================</div>
      <div class="receipt-footer">
        <p>Copia de Control Interno / TerrazaControl</p>
      </div>
    </div>
  `;
  window.print();
  printZone.innerHTML = '';
}
window.imprimirReporteInventario = imprimirReporteInventario;

window.editSupply = function (id) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;

  // Los cocineros no tienen permisos para editar ni modificar el inventario general
  if (appState.currentUser && appState.currentUser.role === 'cocina') {
    showToast('Los cocineros solo tienen autorización para reportar consumos o mermas.', 'warning');
    return;
  }

  document.getElementById('modalSupplyTitle').textContent = 'Editar Insumo / Producto';
  document.getElementById('supplyId').value = item.id;
  document.getElementById('supplyName').value = item.name;
  document.getElementById('supplyCategory').value = item.category;
  document.getElementById('supplyStock').value = item.stock;
  document.getElementById('supplyMin').value = item.minStock;

  // Normalizar unidad de medida a una de las 5 opciones estándar: Unidades, Kg, Libras, Litros, Gramos
  const unitMap = {
    'pzas': 'Unidades',
    'piezas': 'Unidades',
    'unidades': 'Unidades',
    'botellas': 'Unidades',
    'paquetes': 'Unidades',
    'kg': 'Kg',
    'kilos': 'Kg',
    'kilogramos': 'Kg',
    'lts': 'Litros',
    'litros': 'Litros',
    'libras': 'Libras',
    'lbs': 'Libras',
    'gramos': 'Gramos',
    'g': 'Gramos'
  };
  const currentUnit = (item.unit || '').toString().toLowerCase().trim();
  const mappedUnit = unitMap[currentUnit] || item.unit || 'Unidades';
  const finalUnit = ['Unidades', 'Kg', 'Libras', 'Litros', 'Gramos'].includes(mappedUnit) ? mappedUnit : 'Unidades';
  document.getElementById('supplyUnit').value = finalUnit;

  document.getElementById('supplyCost').value = item.cost || 0;

  const isForSale = Boolean(item.isForSale);
  const chk = document.getElementById('supplyIsForSale');
  const priceInput = document.getElementById('supplySalePrice');
  const priceBadge = document.getElementById('supplySalePriceBadge');
  const priceHelp = document.getElementById('supplySalePriceHelp');
  const configBox = document.querySelector('.supply-pos-config-box');

  if (chk) chk.checked = isForSale;
  if (priceInput) {
    priceInput.value = isForSale ? (item.salePrice || '') : '';
    priceInput.disabled = !isForSale;
  }
  if (priceBadge) priceBadge.style.display = isForSale ? 'inline' : 'none';
  if (priceHelp) {
    priceHelp.textContent = isForSale 
      ? 'Precio de venta al público asignado en el menú del POS.'
      : 'Se habilitará cuando marques "Es producto para vender".';
  }
  if (configBox) {
    configBox.classList.toggle('active-sale', isForSale);
  }

  const modal = document.getElementById('modalSupply');
  if (modal.showModal) modal.showModal();
};

window.deleteSupply = function (id) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;

  // Restricción: Los cocineros no deben tener permisos para borrar productos
  if (appState.currentUser && appState.currentUser.role === 'cocina') {
    showToast('Los cocineros no tienen permisos para borrar insumos del inventario.', 'danger');
    return;
  }

  if (confirm(`¿Seguro que deseas eliminar "${item.name}" del inventario?`)) {
    appState.inventory = appState.inventory.filter(i => i.id !== id);
    saveToLocalStorage();
    renderInventory();
    renderPosCatalog();
    populateDeliveryDishSelect();
    renderDeliveryDesechablesSelector();
    populateKitchenWasteSelect();
    showToast(`Insumo "${item.name}" eliminado`, 'warning');
  }
};

function saveSupplyHandler(e) {
  e.preventDefault();

  // Restricción: Los cocineros no deben tener permisos para sumar stock ni crear productos
  if (appState.currentUser && appState.currentUser.role === 'cocina') {
    showToast('Los cocineros no tienen permisos para registrar ni modificar insumos.', 'danger');
    return;
  }

  const id = document.getElementById('supplyId').value;
  const name = document.getElementById('supplyName').value.trim();
  const category = document.getElementById('supplyCategory').value;
  const stock = parseFloat(document.getElementById('supplyStock').value) || 0;
  const minStock = parseFloat(document.getElementById('supplyMin').value) || 1;
  const unit = document.getElementById('supplyUnit').value || 'Unidades';
  const cost = parseFloat(document.getElementById('supplyCost').value) || 0;

  const isForSale = Boolean(document.getElementById('supplyIsForSale')?.checked);
  const salePrice = isForSale ? (parseFloat(document.getElementById('supplySalePrice')?.value) || 0) : 0;

  if (!name) return;

  if (isForSale && salePrice <= 0) {
    showToast('Ingresa un precio de venta mayor a $0.00 para mostrar este producto en el menú', 'warning');
    const priceInput = document.getElementById('supplySalePrice');
    if (priceInput) priceInput.focus();
    return;
  }

  if (id) {
    const existing = appState.inventory.find(i => i.id === id);
    if (existing) {
      existing.name = name;
      existing.category = category;
      existing.stock = stock;
      existing.minStock = minStock;
      existing.unit = unit; // Guardado en LocalStorage
      existing.cost = cost;
      existing.isForSale = isForSale;
      existing.salePrice = salePrice;
      showToast(`Producto "${name}" actualizado con éxito`, 'success');
    }
  } else {
    const newId = 'ins_' + Date.now().toString().slice(-6);
    appState.inventory.push({
      id: newId,
      name,
      category,
      stock,
      minStock,
      unit, // Guardado en LocalStorage
      cost,
      isForSale,
      salePrice
    });
    showToast(`Producto "${name}" agregado al inventario`, 'success');
  }

  saveToLocalStorage();
  renderInventory();
  renderPosCatalog();
  populateDeliveryDishSelect();
  renderDeliveryDesechablesSelector();
  closeModal('modalSupply');
}

// =============================================================================
// 8.1 WIDGET EN VIVO DE MENÚ DEL DÍA (MESAS - ALIMENTADO POR INVENTARIO)
// =============================================================================

function renderDailyMenuLiveWidget() {
  const grid = document.getElementById('dailyMenuLiveGrid');
  if (!grid) return;

  const dailyItems = (appState.inventory || []).filter(item => 
    item.category === 'Menú del Día' && (item.isForSale === true || item.isForSale === 'true')
  );

  if (dailyItems.length === 0) {
    grid.innerHTML = `
      <div class="daily-live-empty">
        <span style="font-size: 1.6rem;">👨‍🍳</span>
        <div>
          <strong>No hay platos especiales asignados al Menú del Día</strong>
          <p>Registra o edita productos con categoría "Menú del Día" marcando "Es producto para vender" en el Inventario para visualizarlos aquí en tiempo real con su stock.</p>
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = dailyItems.map(dish => {
    const stock = Number(dish.stock) || 0;
    const isAgotado = stock <= 0;
    const price = Number(dish.salePrice !== undefined && dish.salePrice !== null ? dish.salePrice : (dish.price || 0));
    return `
      <div class="daily-live-card ${isAgotado ? 'card-agotado' : 'card-disponible'}">
        <div class="daily-live-card-header">
          <span class="daily-chip-badge">⭐ Menú del Día</span>
          ${isAgotado 
            ? '<span class="daily-stock-pill pill-agotado">🔴 AGOTADO</span>'
            : `<span class="daily-stock-pill pill-disponible"><strong class="stock-digit">${stock}</strong> ${escapeHtml(dish.unit || 'porciones')} restantes</span>`
          }
        </div>
        <div class="daily-live-card-body">
          <h4 class="daily-live-dish-title">${escapeHtml(dish.name)}</h4>
          <div class="daily-live-dish-meta">
            <span class="daily-live-dish-price">$${price.toFixed(2)}</span>
            ${isAgotado 
              ? '<span class="daily-live-status-text text-danger-bold">🔴 AGOTADO en cocina</span>' 
              : '<span class="daily-live-status-text text-success-bold">🟢 Disponible para salón</span>'
            }
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.renderDailyMenuLiveWidget = renderDailyMenuLiveWidget;

// =============================================================================
// 9. GESTIÓN Y RENDERIZADO DE MESAS Y PEDIDOS (SECCIÓN 2)
// =============================================================================

function renderTables() {
  const container = document.getElementById('mesas-container') || document.getElementById('mesas-grid') || document.getElementById('tablesContainer');
  if (!container) return;

  const zone = appState.zoneFilter || 'all';
  const tables = appState.tables || [];
  const filtered = tables.filter(t => zone === 'all' || t.zone === zone);

  const countAll = document.getElementById('countZoneAll');
  if (countAll) countAll.textContent = tables.length;
  const countTerraza = document.getElementById('countZoneTerraza');
  if (countTerraza) countTerraza.textContent = tables.filter(t => t.zone === 'Terraza').length;
  const countSalon = document.getElementById('countZoneSalon');
  if (countSalon) countSalon.textContent = tables.filter(t => t.zone === 'Salón Principal').length;
  const countBarra = document.getElementById('countZoneBarra');
  if (countBarra) countBarra.textContent = tables.filter(t => t.zone === 'Barra').length;

  const busyCount = tables.filter(t => t.status === 'ocupada' || t.status === 'cuenta').length;
  const headerStat = document.getElementById('headerMesasStat');
  if (headerStat) headerStat.textContent = `${busyCount} / ${tables.length}`;
  const tabBadge = document.getElementById('tabBadgeMesas');
  if (tabBadge) tabBadge.textContent = busyCount;

  // Actualizar también indicadores del Dashboard
  const dashBadgeMesas = document.getElementById('dashModuleBadgeMesas');
  if (dashBadgeMesas) dashBadgeMesas.textContent = `${busyCount} ocupadas`;
  const dashKpiTables = document.getElementById('dashKpiTables');
  if (dashKpiTables) dashKpiTables.textContent = `${busyCount} / ${tables.length}`;
  const dashKpiTablesPct = document.getElementById('dashKpiTablesPct');
  if (dashKpiTablesPct && tables.length > 0) {
    const pct = Math.round((busyCount / tables.length) * 100);
    dashKpiTablesPct.textContent = `${pct}%`;
  }

  container.innerHTML = '';

  filtered.forEach(table => {
    const isFree = table.status === 'libre';
    const isFoodReady = Array.isArray(appState.readyTablesToServe) && appState.readyTablesToServe.includes(table.id);
    const card = document.createElement('div');
    card.className = `table-card ${isFree ? 'state-libre' : 'state-ocupada'} ${isFoodReady ? 'table-food-ready' : ''}`;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('data-table-id', table.id);
    card.style.cursor = 'pointer';

    // Asignación explícita del evento de clic para abrir el modal de pedido
    card.onclick = () => {
      openTableOrderModal(table.id);
    };
    card.addEventListener('click', () => {
      openTableOrderModal(table.id);
    });
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openTableOrderModal(table.id);
      }
    };

    const itemsCount = (table.currentOrder || []).reduce((sum, item) => sum + item.qty, 0);
    const subtotal = (table.currentOrder || []).reduce((sum, item) => sum + (item.price * item.qty), 0);
    const isCard = (table.paymentMethod || 'Efectivo').toLowerCase() === 'tarjeta';
    const total = isCard ? subtotal * 1.16 : subtotal;
    table.total = total;

    const statusBadgeText = isFree ? '🟢 Libre' : '🔴 Ocupada';
    const statusBadgeClass = isFree ? 'status-optimal' : 'status-danger';

    card.innerHTML = `
      ${isFoodReady ? `
        <div class="table-food-ready-banner" role="alert" title="¡Platos listos en cocina! Avisar al mesero para entrega inmediata">
          <span class="food-ready-bell">🔔</span>
          <span class="food-ready-text">¡PLATOS LISTOS EN COCINA!</span>
        </div>
      ` : ''}

      <div class="table-card-top">
        <div class="table-name-wrap">
          <h3>
            ${table.name}
          </h3>
          <span class="table-zone-badge">${table.zone} • ${table.capacity} Personas</span>
        </div>
        <span class="badge-status ${statusBadgeClass}">${statusBadgeText}</span>
      </div>

      <div class="table-card-body">
        ${isFree ? `
          <div class="table-free-info">
            <p style="color: var(--success); font-weight: 700;">Mesa Disponible</p>
            <small style="color: var(--text-muted);">Clic en la mesa para tomar pedido</small>
          </div>
        ` : `
          <div class="table-busy-info">
            <div class="busy-stat-row">
              <span>Platillos activos:</span>
              <strong>${itemsCount} items</strong>
            </div>
            <div class="busy-stat-row">
              <span>Total acumulado:</span>
              <strong style="color: #f87171;">$${total.toFixed(2)}${isCard ? ' (c/IVA)' : ''}</strong>
            </div>
            ${table.specialNotes ? `
              <div style="font-size: 0.75rem; color: #fbbf24; margin-top: 0.2rem;">
                📌 "${table.specialNotes}"
              </div>
            ` : ''}
          </div>
        `}
      </div>

      ${isFoodReady ? `
        <button type="button" class="btn-serve-food" onclick="event.stopPropagation(); window.acknowledgeFoodReady('${table.id}');" title="Confirmar que los platos fueron retirados de cocina y servidos en la mesa">
          <span>🛎️ Platos Recogidos / Servidos</span>
        </button>
      ` : ''}

      <div class="table-card-actions" onclick="event.stopPropagation()">
        ${isFree ? `
          <button type="button" class="btn-primary btn-block btn-sm" onclick="event.stopPropagation(); window.openTableOrderModal('${table.id}')">
            Tomar Pedido
          </button>
        ` : `
          <button type="button" class="btn-secondary btn-sm" style="flex: 1;" onclick="event.stopPropagation(); window.openTableOrderModal('${table.id}')">
            Gestionar Orden (${itemsCount})
          </button>
          <button type="button" class="btn-primary btn-sm" onclick="event.stopPropagation(); window.openTableOrderModal('${table.id}')" title="Cobrar / Pre-cuenta">
            Cerrar Mesa
          </button>
        `}
      </div>
    `;

    container.appendChild(card);
  });

  renderDailyMenuLiveWidget();
}

window.renderTables = renderTables;
window.openTableOrderModal = openTableOrderModal;

window.acknowledgeFoodReady = function (tableId) {
  if (Array.isArray(appState.readyTablesToServe)) {
    appState.readyTablesToServe = appState.readyTablesToServe.filter(id => id !== tableId);
  }

  // Retirar cualquier comanda marcada como 'Listo' de esta mesa de la cocina
  if (Array.isArray(appState.kitchenTickets)) {
    appState.kitchenTickets = appState.kitchenTickets.filter(tk => !(tk.tableId === tableId && tk.status === 'Listo'));
  }

  const table = (appState.tables || []).find(t => t.id === tableId);
  const tableName = table ? table.name : 'Mesa';

  playSound('click');
  showToast(`🛎️ Platos de ${tableName} recogidos y servidos con éxito.`, 'success');

  saveToLocalStorage();
  renderTables();
  renderKitchenKDS();
};

function renderMesas() {
  renderTables();
}
window.renderMesas = renderMesas;
window.renderTables = renderTables;

// =============================================================================
// 10. MODAL DE TOMA DE PEDIDOS (POS COMANDERO DE MESA)
// =============================================================================

let activeCatalogCategory = 'all';

function openTableOrderModal(tableId) {
  const table = appState.tables.find(t => t.id === tableId);
  if (!table) return;

  appState.currentTableIdForOrder = tableId;

  document.getElementById('orderModalTableTitle').textContent = `${table.name} (${table.zone})`;
  document.getElementById('ticketTableRef').textContent = table.name;

  const paymentSelect = document.getElementById('ticketPaymentMethod');
  if (paymentSelect) {
    paymentSelect.value = table.paymentMethod || 'Efectivo';
  }

  const cashInput = document.getElementById('ticketCashReceived');
  if (cashInput) {
    cashInput.value = '';
  }

  const badge = document.getElementById('orderModalStatusBadge');
  const isFree = table.status === 'libre';
  badge.textContent = isFree ? 'LIBRE (VERDE)' : 'OCUPADA (ROJO)';
  badge.className = `badge ${isFree ? 'status-optimal' : 'status-danger'}`;

  renderPosCatalog();
  renderPosTicket();

  const modal = document.getElementById('modalTableOrder');
  if (modal.showModal) modal.showModal();
}

function renderPosCatalog() {
  const grid = document.getElementById('catalogItemsGrid');
  if (!grid) return;

  // 1. Obtener únicamente los productos del inventario con 'isForSale' activado
  const sellableProducts = getSellableMenuProducts();

  // 2. Extraer categorías únicas que tienen productos en venta
  const availableCategories = [];
  sellableProducts.forEach(item => {
    const cat = item.category || 'Otros';
    if (!availableCategories.includes(cat)) {
      availableCategories.push(cat);
    }
  });

  // Asegurar que si la categoría activa ya no existe, vuelva a 'all'
  if (activeCatalogCategory !== 'all' && !availableCategories.includes(activeCatalogCategory)) {
    activeCatalogCategory = 'all';
  }

  // 3. Renderizar dinámicamente las pestañas de categorías en la cabecera del POS
  const tabsContainer = document.getElementById('catalogCategories');
  if (tabsContainer) {
    let tabsHtml = `
      <button type="button" class="cat-pill ${activeCatalogCategory === 'all' ? 'active' : ''}" data-cat="all">
        Todos (${sellableProducts.length})
      </button>
    `;

    availableCategories.forEach(cat => {
      const count = sellableProducts.filter(p => p.category === cat).length;
      const isDaily = cat === 'Menú del Día';
      tabsHtml += `
        <button type="button" class="cat-pill ${isDaily ? 'cat-pill-daily' : ''} ${activeCatalogCategory === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">
          ${isDaily ? '⭐ ' : ''}${escapeHtml(cat)} (${count})
        </button>
      `;
    });

    tabsContainer.innerHTML = tabsHtml;

    // Vincular eventos a las pestañas dinámicas
    tabsContainer.querySelectorAll('.cat-pill').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        activeCatalogCategory = btn.getAttribute('data-cat') || 'all';
        renderPosCatalog();
      });
    });
  }

  // 4. Filtrar productos según la pestaña activa
  let filtered = [];
  if (activeCatalogCategory === 'all') {
    filtered = sellableProducts;
  } else {
    filtered = sellableProducts.filter(dish => dish.category === activeCatalogCategory);
  }

  grid.innerHTML = '';
  if (filtered.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 2.5rem 1rem; text-align: center; color: var(--text-muted); background: var(--bg-card); border-radius: var(--radius-md); border: 1px dashed var(--border-color);">
        <p style="font-weight: 700; font-size: 0.95rem; margin-bottom: 0.35rem; color: var(--text-primary);">No hay productos en esta categoría</p>
        <small>Ve al módulo de Inventario y marca la casilla <strong>"Es producto para vender (Mostrar en Menú)"</strong> en los insumos que desees comercializar.</small>
      </div>
    `;
    return;
  }

  // 5. Agrupación visual por Categorías
  const groups = {};
  if (activeCatalogCategory === 'all') {
    availableCategories.forEach(cat => {
      const itemsInCat = filtered.filter(p => p.category === cat);
      if (itemsInCat.length > 0) {
        groups[cat] = itemsInCat;
      }
    });
  } else {
    groups[activeCatalogCategory] = filtered;
  }

  Object.keys(groups).forEach(cat => {
    const items = groups[cat];
    if (items.length === 0) return;

    // Encabezado visual de grupo si se ven 'Todos' y hay múltiples categorías
    if (activeCatalogCategory === 'all' && Object.keys(groups).length > 1) {
      const headingDiv = document.createElement('div');
      headingDiv.className = 'catalog-category-group';
      let catIcon = '🍽️';
      if (cat === 'Bebidas') catIcon = '🍹';
      else if (cat === 'Menú del Día') catIcon = '⭐';
      else if (cat === 'Desechables') catIcon = '🥡';
      else if (cat === 'Insumos/Cocina') catIcon = '👨‍🍳';

      headingDiv.innerHTML = `
        <div class="catalog-category-heading">
          <div class="catalog-category-heading-left">
            <span>${catIcon}</span>
            <h5>${escapeHtml(cat)}</h5>
          </div>
          <span class="catalog-category-count-badge">${items.length} ${items.length === 1 ? 'producto' : 'productos'}</span>
        </div>
      `;
      grid.appendChild(headingDiv);
    }

    // Renderizar tarjetas de producto
    items.forEach(dish => {
      const stock = Number(dish.stock) || 0;
      const isAgotado = stock <= 0;

      const card = document.createElement('div');
      card.className = `catalog-item-card ${isAgotado ? 'out-of-stock' : ''} ${dish.category === 'Menú del Día' ? 'card-is-daily-special' : ''}`;

      let statusHtml = '';
      if (isAgotado) {
        statusHtml = `<span class="catalog-stock-indicator stock-pill-agotado">🔴 AGOTADO</span>`;
      } else if (stock <= (dish.minStock || 5)) {
        statusHtml = `<span class="catalog-stock-indicator stock-pill-low">⚠️ Stock Bajo: ${stock} ${escapeHtml(dish.unit || 'pzas')}</span>`;
      } else {
        statusHtml = `<span class="catalog-stock-indicator stock-pill-optimal">🟢 Stock: ${stock} ${escapeHtml(dish.unit || 'pzas')}</span>`;
      }

      card.innerHTML = `
        <div class="item-top">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 0.25rem;">
            <span class="catalog-item-name">${escapeHtml(dish.name)}</span>
            ${dish.category === 'Menú del Día' ? '<span class="pill-daily-indicator">Especial</span>' : ''}
          </div>
          <span class="catalog-item-cat">${escapeHtml(dish.category)}</span>
          ${statusHtml}
        </div>
        <div class="item-bottom">
          <span class="catalog-item-price">$${Number(dish.salePrice || 0).toFixed(2)}</span>
          ${isAgotado
            ? `<button type="button" class="catalog-add-btn btn-agotado" disabled aria-disabled="true">AGOTADO</button>`
            : `<button type="button" class="catalog-add-btn btn-add-active">+ Agregar</button>`
          }
        </div>
      `;

      card.onclick = (e) => {
        if (isAgotado) {
          playSound('click');
          showToast(`El producto "${dish.name}" está AGOTADO en inventario`, 'danger');
          return;
        }
        addItemToTableOrder(dish);
      };

      grid.appendChild(card);
    });
  });
}

function renderPosTicket() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  // Inyección segura y exclusiva dentro de .comanda-items-list mediante innerHTML sin tocar el contenedor inferior
  const itemsContainer = document.querySelector('.comanda-items-list') || document.getElementById('ticketItemsContainer');
  if (itemsContainer) {
    if (table.currentOrder.length === 0) {
      itemsContainer.innerHTML = `
        <div class="ticket-empty-notice" id="ticketEmptyNotice" style="display: flex;">
          <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5">
            <circle cx="9" cy="21" r="1"></circle>
            <circle cx="20" cy="21" r="1"></circle>
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
          </svg>
          <p>No hay platillos agregados a esta comanda.</p>
          <small>Haz clic en los productos del menú para añadirlos.</small>
        </div>
      `;
    } else {
      let itemsHtml = '';
      table.currentOrder.forEach((item, index) => {
        const isPendingKitchen = item.status === 'Pendiente de preparación';
        itemsHtml += `
          <div class="pos-ticket-item">
            <div class="ticket-item-left">
              <div style="display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
                <span class="ticket-item-title">${escapeHtml(item.name)}</span>
                <span class="badge-status ${isPendingKitchen ? 'status-warning' : 'status-optimal'}" style="font-size: 0.68rem; padding: 1px 6px;">
                  ${isPendingKitchen ? '🟡 Pendiente' : '🟢 Por enviar'}
                </span>
              </div>
              <span class="ticket-item-sub">$${(item.price * item.qty).toFixed(2)} ($${item.price.toFixed(2)} c/u)</span>
              <input 
                type="text" 
                placeholder="Nota cocina (ej. sin cebolla)" 
                value="${escapeHtml(item.notes || '')}" 
                onchange="updateItemNotes(${index}, this.value)"
                class="ticket-item-note-input"
                style="background: transparent; border: none; border-bottom: 1px dashed rgba(255,255,255,0.2); color: #fbbf24; font-size: 0.75rem; padding: 2px 0; outline: none; margin-top: 2px; width: 100%;"
              >
            </div>
            <div class="ticket-qty-controls">
              <button type="button" class="btn-qty" onclick="changeOrderQty(${index}, -1)" title="Disminuir">-</button>
              <span class="qty-val">${item.qty}</span>
              <button type="button" class="btn-qty" onclick="changeOrderQty(${index}, 1)" title="Aumentar">+</button>
              <button type="button" class="btn-qty btn-remove-item" onclick="removeOrderItem(${index})" title="Eliminar platillo" aria-label="Eliminar platillo">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
              </button>
            </div>
          </div>
        `;
      });
      itemsContainer.innerHTML = itemsHtml;
    }
  }

  // Selección de Método de Pago dinámico
  const paymentSelect = document.getElementById('ticketPaymentMethod');
  const paymentMethod = paymentSelect ? paymentSelect.value : (table.paymentMethod || 'Efectivo');
  table.paymentMethod = paymentMethod;

  const subtotal = table.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const isCard = paymentMethod.toLowerCase() === 'tarjeta';
  const tax = isCard ? subtotal * 0.16 : 0;
  const total = subtotal + tax;

  table.total = total;

  const subtotalEl = document.getElementById('ticketSubtotal');
  if (subtotalEl) subtotalEl.textContent = `$${subtotal.toFixed(2)}`;

  const taxEl = document.getElementById('ticketTax');
  const taxLabelEl = document.getElementById('ticketTaxLabel');
  const taxRowEl = document.getElementById('ticketTaxRow');
  const paymentHintEl = document.getElementById('paymentMethodHint');

  if (taxEl) {
    taxEl.textContent = isCard ? `+$${tax.toFixed(2)}` : '$0.00';
  }
  if (taxLabelEl) {
    taxLabelEl.textContent = isCard ? 'IVA (16% con Tarjeta):' : 'IVA (0% No aplica):';
  }
  if (taxRowEl) {
    taxRowEl.style.color = isCard ? '#fbbf24' : 'var(--text-muted)';
  }
  if (paymentHintEl) {
    paymentHintEl.textContent = isCard ? '(+16% IVA sumado al total)' : '(Sin IVA por defecto)';
    paymentHintEl.style.color = isCard ? '#fbbf24' : 'var(--text-muted)';
  }

  const totalEl = document.getElementById('ticketTotal');
  if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;

  // Control de visibilidad de la Calculadora de Efectivo
  const isCash = paymentMethod === 'Efectivo';
  const cashContainer = document.getElementById('ticketCashContainer');
  if (cashContainer) {
    cashContainer.style.display = isCash ? 'flex' : 'none';
  }
  if (isCash) {
    updateTicketCashChange();
  }
}

// =============================================================================
// CALCULADORA AUTOMÁTICA DE CAMBIO EN EFECTIVO (POS)
// =============================================================================
function updateTicketCashChange() {
  const cashInput = document.getElementById('ticketCashReceived');
  const changeDisplay = document.getElementById('ticketCashChange');
  if (!cashInput || !changeDisplay) return;

  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  let total = 0;
  if (table && typeof table.total === 'number') {
    total = table.total;
  } else {
    const totalEl = document.getElementById('ticketTotal');
    if (totalEl) {
      const parsed = parseFloat(totalEl.textContent.replace(/[^0-9.-]+/g, ''));
      total = isNaN(parsed) ? 0 : parsed;
    }
  }

  const isDark = document.body.classList.contains('dark-theme');
  const normalColor = isDark ? '#34d399' : '#059669';
  const dangerColor = isDark ? '#f87171' : '#ef4444';

  const rawVal = cashInput.value.trim();
  if (rawVal === '') {
    changeDisplay.textContent = 'Cambio a devolver: $0.00';
    changeDisplay.classList.remove('change-danger');
    changeDisplay.style.color = normalColor;
    return;
  }

  const received = parseFloat(rawVal);
  if (isNaN(received)) {
    changeDisplay.textContent = 'Cambio a devolver: $0.00';
    changeDisplay.classList.remove('change-danger');
    changeDisplay.style.color = normalColor;
    return;
  }

  const change = received - total;

  if (change < 0) {
    // Si el monto ingresado es menor al total, muestra el texto en rojo
    changeDisplay.textContent = `Cambio a devolver: -$${Math.abs(change).toFixed(2)}`;
    changeDisplay.classList.add('change-danger');
    changeDisplay.style.color = dangerColor;
  } else {
    // Si es mayor o igual, muéstralo en el color destacado normal
    changeDisplay.textContent = `Cambio a devolver: $${change.toFixed(2)}`;
    changeDisplay.classList.remove('change-danger');
    changeDisplay.style.color = normalColor;
  }
}
window.updateTicketCashChange = updateTicketCashChange;

function addItemToTableOrder(dish) {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  // 1. Verificación estricta de stock disponible en el Inventario en vivo
  const inventoryItem = (appState.inventory || []).find(i => i.id === dish.id || i.name === dish.name);
  const currentStock = inventoryItem ? Number(inventoryItem.stock) : (dish.stock !== undefined ? Number(dish.stock) : 9999);

  if (currentStock <= 0) {
    playSound('click');
    showToast(`El producto "${dish.name}" está AGOTADO en el inventario`, 'danger');
    return;
  }

  const existing = table.currentOrder.find(item => item.dishId === dish.id || item.name === dish.name);
  const currentInCart = existing ? existing.qty : 0;

  if (currentInCart + 1 > currentStock) {
    playSound('click');
    showToast(`Stock insuficiente. Solo quedan ${currentStock} unidad(es) de "${dish.name}"`, 'warning');
    return;
  }

  const price = Number(dish.salePrice !== undefined && dish.salePrice !== null ? dish.salePrice : (dish.price || 0));

  if (existing) {
    existing.qty += 1;
    existing.price = price;
  } else {
    table.currentOrder.push({
      dishId: dish.id,
      name: dish.name,
      price: price,
      qty: 1,
      status: 'Por enviar',
      notes: '',
      isDailyMenu: dish.category === 'Menú del Día' || !!dish.isDailyMenu,
      discounted: false
    });
  }

  playSound('click');
  renderPosTicket();
}

window.changeOrderQty = function (index, delta) {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  const item = table.currentOrder[index];
  if (!item) return;

  if (delta > 0) {
    // Validar contra stock del inventario
    const inventoryItem = (appState.inventory || []).find(i => i.id === item.dishId || i.name === item.name);
    if (inventoryItem) {
      const currentStock = Number(inventoryItem.stock) || 0;
      if (item.qty + delta > currentStock) {
        playSound('click');
        showToast(`Stock insuficiente. Solo quedan ${currentStock} unidad(es) de "${inventoryItem.name}"`, 'warning');
        return;
      }
    }
  }

  item.qty += delta;
  if (item.qty <= 0) {
    table.currentOrder.splice(index, 1);
  }

  playSound('click');
  renderPosTicket();
};

window.updateItemNotes = function (index, text) {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;
  if (table.currentOrder[index]) {
    table.currentOrder[index].notes = text.trim();
  }
};

window.removeOrderItem = function (index) {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table || !table.currentOrder || !table.currentOrder[index]) return;
  const removedName = table.currentOrder[index].name;
  table.currentOrder.splice(index, 1);
  playSound('click');
  showToast(`"${removedName}" eliminado de la comanda`, 'info');
  renderPosTicket();
};

function sendOrderToKitchen() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (table.currentOrder.length === 0) {
    showToast('Agrega al menos un producto a la comanda antes de enviar a cocina', 'warning');
    return;
  }

  const generalNotesEl = document.getElementById('ticketSpecialNotes');
  table.specialNotes = generalNotesEl ? generalNotesEl.value.trim() : '';
  table.status = 'ocupada';

  // Cambiar el estado de los productos seleccionados a 'Pendiente de preparación'
  table.currentOrder.forEach(orderItem => {
    orderItem.status = 'Pendiente de preparación';
  });

  // Generar ticket de cocina indicando: Número de Mesa, los platos pedidos y la hora
  const ticketId = 'TC-' + Math.floor(100 + Math.random() * 900);
  const ticketItems = table.currentOrder.map(item => ({
    name: item.name,
    qty: item.qty,
    notes: item.notes || '',
    status: 'Pendiente de preparación'
  }));

  const newTicket = {
    id: ticketId,
    tableId: table.id,
    tableName: table.name,
    status: 'Pendiente',
    items: ticketItems,
    specialNotes: table.specialNotes,
    createdAt: Date.now()
  };

  appState.kitchenTickets.unshift(newTicket);

  playSound('bell');
  showToast(`¡Comanda enviada a Cocina! Productos en "Pendiente de preparación" y ${table.name} en estado Ocupada (Rojo).`, 'success');

  saveToLocalStorage();
  closeModal('modalTableOrder');
  renderDailyMenuLiveWidget();
  renderAll();
}

function askTableBill() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (table.currentOrder.length === 0) {
    showToast('La mesa no tiene consumos registrados', 'warning');
    return;
  }

  table.status = 'ocupada';
  saveToLocalStorage();
  closeModal('modalTableOrder');
  renderTables();
  showReceiptModal(table.id);
  showToast(`Generando pre-cuenta para ${table.name}`, 'info');
}

function payAndFreeTable() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (!table.currentOrder || table.currentOrder.length === 0) {
    showToast('La mesa no tiene consumos registrados para cobrar', 'warning');
    return;
  }

  // DESCUENTO DE STOCK EN VIVO EN LOCALSTORAGE AL COBRAR:
  // Recorrer los productos del carrito y restarle esa cantidad al stock del Inventario
  let totalUnitsDiscounted = 0;
  const discountedSummary = [];

  table.currentOrder.forEach(orderItem => {
    // Localizar producto en el inventario por ID o nombre
    const supply = (appState.inventory || []).find(i => i.id === orderItem.dishId || i.name === orderItem.name);
    if (supply) {
      const prevStock = Number(supply.stock) || 0;
      const newStock = Math.max(0, parseFloat((prevStock - orderItem.qty).toFixed(2)));
      supply.stock = newStock;
      totalUnitsDiscounted += orderItem.qty;
      discountedSummary.push(`${supply.name} (-${orderItem.qty})`);
    }
  });

  // Registrar venta en Historial de Caja antes de vaciar la cuenta
  const paymentMethod = table.paymentMethod || 'Efectivo';
  const subtotal = table.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const isCard = paymentMethod.toLowerCase() === 'tarjeta';
  const tax = isCard ? subtotal * 0.16 : 0;
  const total = subtotal + tax;

  const itemsSummary = table.currentOrder.map(i => `${i.qty}x ${i.name}`).join(', ');
  const itemsCount = table.currentOrder.reduce((sum, i) => sum + i.qty, 0);

  registerSale({
    folio: `#TC-${table.name.replace(/\s+/g, '')}-${Math.floor(100 + Math.random() * 900)}`,
    type: 'mesa',
    concept: `${table.name} (${table.zone})`,
    itemsSummary,
    itemsCount,
    paymentMethod,
    subtotal,
    tax,
    total,
    timestamp: Date.now()
  });

  // Quitar comandas activas de esta mesa en cocina
  appState.kitchenTickets = appState.kitchenTickets.filter(tk => tk.tableId !== table.id);

  table.currentOrder = [];
  table.specialNotes = '';
  table.status = 'libre';

  saveToLocalStorage();
  closeModal('modalTableOrder');
  closeModal('modalReceipt');
  renderAll();
  playSound('ready');

  if (totalUnitsDiscounted > 0) {
    showToast(`¡${table.name} cobrada y liberada! ${totalUnitsDiscounted} unidad(es) descontadas del Inventario en vivo.`, 'success');
  } else {
    showToast(`¡${table.name} cobrada y liberada! Venta registrada en Caja y mesa libre (Verde).`, 'success');
  }
}

// =============================================================================
// 11. RECIBO / PRE-CUENTA IMPRIMIBLE
// =============================================================================

function showReceiptModal(tableId) {
  const table = appState.tables.find(t => t.id === tableId);
  if (!table || table.currentOrder.length === 0) {
    showToast('No hay consumos en esta mesa para generar recibo', 'warning');
    return;
  }

  appState.activeReceiptTableId = tableId;

  const now = new Date();
  document.getElementById('receiptDate').textContent = `Fecha: ${now.toLocaleDateString()} ${now.toLocaleTimeString()}`;
  document.getElementById('receiptTable').textContent = `Mesa: ${table.name} (${table.zone})`;
  document.getElementById('receiptFolio').textContent = `Folio: #TC-${Math.floor(1000 + Math.random() * 9000)}`;

  const body = document.getElementById('receiptItemsList');
  body.innerHTML = '';

  let subtotal = 0;
  table.currentOrder.forEach(item => {
    const itemTotal = item.price * item.qty;
    subtotal += itemTotal;

    const row = document.createElement('div');
    row.className = 'r-item-line';
    row.innerHTML = `
      <span>${item.qty}x ${item.name}</span>
      <strong>$${itemTotal.toFixed(2)}</strong>
    `;
    body.appendChild(row);
  });

  const isCard = (table.paymentMethod || 'Efectivo').toLowerCase() === 'tarjeta';
  const tax = isCard ? subtotal * 0.16 : 0;
  const grandTotal = subtotal + tax;

  document.getElementById('rSubtotal').textContent = `$${subtotal.toFixed(2)}`;
  document.getElementById('rTax').textContent = isCard ? `$${tax.toFixed(2)}` : '$0.00 (No aplica)';
  document.getElementById('rTotal').textContent = `$${grandTotal.toFixed(2)}`;

  const waiterEl = document.getElementById('receiptWaiter');
  if (waiterEl) {
    waiterEl.textContent = `Atendido por: ${appState.currentUser ? appState.currentUser.name : 'Daniel Medina'}`;
  }

  const paymentEl = document.getElementById('receiptPayment');
  if (paymentEl) {
    paymentEl.textContent = table.paymentMethod || 'Efectivo';
  }

  const modal = document.getElementById('modalReceipt');
  if (modal.showModal) modal.showModal();
}

/**
 * Genera el HTML puro del recibo de mesa (Logo, mesa, productos, subtotales, total),
 * lo inserta dentro del contenedor exclusivo #zona-impresion, ejecuta window.print(),
 * y luego limpia el div para evitar fugas visuales en el DOM.
 */
function imprimirCuenta(targetTableId) {
  const printZone = document.getElementById('zona-impresion');
  if (!printZone) {
    console.error('No se encontró el contenedor #zona-impresion');
    return;
  }

  // Identificar la mesa a imprimir
  let table = null;
  if (targetTableId) {
    table = appState.tables.find(t => t.id === targetTableId);
  }
  if (!table && appState.activeReceiptTableId) {
    table = appState.tables.find(t => t.id === appState.activeReceiptTableId);
  }
  if (!table && appState.currentTableIdForOrder) {
    table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  }
  if (!table) {
    table = (appState.tables || []).find(t => t.currentOrder && t.currentOrder.length > 0) || (appState.tables && appState.tables[0]);
  }

  if (!table || !table.currentOrder || table.currentOrder.length === 0) {
    showToast('No hay consumos en esta mesa para imprimir ticket', 'warning');
    return;
  }

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  const folio = `TC-${Math.floor(1000 + Math.random() * 9000)}`;
  const attendant = appState.currentUser ? `${appState.currentUser.name}` : 'Daniel Medina';
  const paymentMethod = table.paymentMethod || 'Efectivo';

  let subtotal = 0;
  const itemsHtml = table.currentOrder.map(item => {
    const qty = Number(item.qty) || 1;
    const price = Number(item.price) || 0;
    const itemTotal = qty * price;
    subtotal += itemTotal;
    const notesStr = item.notes ? `<div style="font-size: 9px; padding-left: 8px;">* ${item.notes}</div>` : '';
    return `
      <div class="r-item-line">
        <span style="flex: 1; padding-right: 6px;">${qty}x ${item.name}${notesStr}</span>
        <strong>$${itemTotal.toFixed(2)}</strong>
      </div>
    `;
  }).join('');

  const isCard = paymentMethod.toLowerCase() === 'tarjeta';
  const tax = isCard ? subtotal * 0.16 : 0;
  const grandTotal = subtotal + tax;

  const receiptHtml = `
    <div class="receipt-paper">
      <div class="receipt-header">
        <h2>TERRAZA CONTROL</h2>
        <p>Restaurante & Terraza Bar</p>
        <p>RFC: TCO-920412-HA8</p>
        <p>Av. Gastronomía 104, Centro • Tel: (55) 1234-5678</p>
        <div class="receipt-divider">================================</div>
        <p>Fecha: ${dateFormatted} ${timeFormatted}</p>
        <p style="font-weight: 800; font-size: 12px;">Mesa: ${table.name} (${table.zone})</p>
        <p>Ticket: #${folio}</p>
        <p>Atendido por: ${attendant}</p>
        <div class="receipt-divider">--------------------------------</div>
      </div>

      <div class="receipt-body">
        <div class="r-item-line" style="font-weight: 800; border-bottom: 1px dashed #000; padding-bottom: 2px;">
          <span>CANT. DESCRIPCIÓN</span>
          <span>IMPORTE</span>
        </div>
        ${itemsHtml}
      </div>

      <div class="receipt-divider">--------------------------------</div>

      <div class="receipt-totals">
        <div class="r-row">
          <span>Subtotal:</span>
          <strong>$${subtotal.toFixed(2)}</strong>
        </div>
        <div class="r-row">
          <span>IVA (16%):</span>
          <span>${isCard ? '$' + tax.toFixed(2) : '$0.00 (No aplica)'}</span>
        </div>
        <div class="r-row r-grand-total">
          <span>TOTAL A PAGAR:</span>
          <strong>$${grandTotal.toFixed(2)}</strong>
        </div>
        <div class="r-row" style="margin-top: 3px; font-size: 10px;">
          <span>Método de Pago:</span>
          <strong>${paymentMethod}</strong>
        </div>
      </div>

      <div class="receipt-divider">================================</div>

      <div class="receipt-footer">
        <p>¡Muchas gracias por su visita!</p>
        <p>Propina sugerida no incluida (10% - 15%)</p>
        <p>www.terrazacontrol.local</p>
      </div>
    </div>
  `;

  // 1. Insertar HTML puro dentro de #zona-impresion
  printZone.innerHTML = receiptHtml;

  // 2. Ejecutar window.print()
  window.print();

  // 3. Limpiar el div inmediatamente
  printZone.innerHTML = '';
}
window.imprimirCuenta = imprimirCuenta;

// =============================================================================
// 11.1. MODAL DE PAGO CON CÓDIGO QR / TRANSFERENCIA BANCARIA
// =============================================================================

function openQrPaymentModal() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) {
    showToast('Selecciona una mesa para realizar el pago', 'warning');
    return;
  }

  // Total a pagar sin IVA (exactamente el subtotal de los consumos)
  const subtotalSinIva = table.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);

  const modalTableTitle = document.getElementById('qrModalTableTitle');
  if (modalTableTitle) {
    modalTableTitle.textContent = `${table.name} • Total Neto (Sin IVA)`;
  }

  const amountDisplay = document.getElementById('qrModalAmountDisplay');
  if (amountDisplay) {
    amountDisplay.textContent = `$${subtotalSinIva.toFixed(2)}`;
  }

  const qrImage = document.getElementById('qrModalImage');
  const storedQrBase64 = localStorage.getItem('terraza_qr_base64');
  const qrUrl = (appState.settings && appState.settings.qrImageUrl) ? appState.settings.qrImageUrl : (storedQrBase64 || DEFAULT_SETTINGS.qrImageUrl);
  if (qrImage) {
    qrImage.src = qrUrl;
    qrImage.onerror = () => {
      // Evita un bucle infinito si la imagen por defecto tampoco carga (sin internet)
      qrImage.onerror = null;
      if (qrImage.src === DEFAULT_SETTINGS.qrImageUrl) return;
      qrImage.src = DEFAULT_SETTINGS.qrImageUrl;
    };
  }

  const bankNameEl = document.getElementById('qrModalBankName');
  if (bankNameEl) {
    bankNameEl.textContent = (appState.settings && appState.settings.bankName) || 'BBVA Bancomer';
  }

  const accountOwnerEl = document.getElementById('qrModalAccountOwner');
  if (accountOwnerEl) {
    accountOwnerEl.textContent = (appState.settings && appState.settings.accountOwner) || 'Terraza Gastrobar S.A.';
  }

  const clabeEl = document.getElementById('qrModalClabe');
  if (clabeEl) {
    clabeEl.textContent = (appState.settings && appState.settings.bankClabe) || '012180015555555555';
  }

  const modal = document.getElementById('modalQrPayment');
  if (modal && modal.showModal) modal.showModal();
}

// =============================================================================
// 11.2. CONFIGURACIÓN EXCLUSIVA DEL ADMINISTRADOR (CUENTAS Y QR BANCARIO)
// =============================================================================

function renderAdminConfig() {
  const settings = appState.settings || DEFAULT_SETTINGS;
  const storedQrBase64 = localStorage.getItem('terraza_qr_base64');
  const effectiveQr = (appState.settings && appState.settings.qrImageUrl) || storedQrBase64 || DEFAULT_SETTINGS.qrImageUrl;

  const inputUrl = document.getElementById('configQrImageUrl');
  const inputBank = document.getElementById('configBankName');
  const inputOwner = document.getElementById('configAccountOwner');
  const inputClabe = document.getElementById('configBankClabe');

  if (inputUrl) inputUrl.value = effectiveQr || '';
  if (inputBank) inputBank.value = settings.bankName || '';
  if (inputOwner) inputOwner.value = settings.accountOwner || '';
  if (inputClabe) inputClabe.value = settings.bankClabe || '';

  const livePreview = document.getElementById('configQrLivePreview');
  if (livePreview) {
    livePreview.src = effectiveQr;
    livePreview.onerror = () => {
      // Evita un bucle infinito si la imagen por defecto tampoco carga (sin internet)
      livePreview.onerror = null;
      if (livePreview.src === DEFAULT_SETTINGS.qrImageUrl) return;
      livePreview.src = DEFAULT_SETTINGS.qrImageUrl;
    };
  }

  const previewBank = document.getElementById('previewBankName');
  if (previewBank) previewBank.textContent = settings.bankName || 'BBVA Bancomer';

  const previewOwner = document.getElementById('previewAccountOwner');
  if (previewOwner) previewOwner.textContent = settings.accountOwner || 'Terraza Gastrobar S.A.';

  const previewClabe = document.getElementById('previewClabe');
  if (previewClabe) previewClabe.textContent = `CLABE: ${settings.bankClabe || '012180015555555555'}`;

  // Sincronizar estado visual del switch de Modo Oscuro
  const isDark = document.body && document.body.classList ? document.body.classList.contains('dark-theme') : false;
  const themeToggle = document.getElementById('themeToggleCheckbox');
  if (themeToggle) themeToggle.checked = isDark;
  const themePill = document.getElementById('themeStatusPill');
  if (themePill) {
    themePill.textContent = isDark ? 'Modo Oscuro Activo 🌙' : 'Modo Claro Activo ☀️';
  }
}

function saveAdminConfigHandler(e) {
  e.preventDefault();

  const urlInput = document.getElementById('configQrImageUrl');
  const qrUrl = urlInput ? urlInput.value.trim() : '';
  const bankName = document.getElementById('configBankName')?.value.trim() || '';
  const accountOwner = document.getElementById('configAccountOwner')?.value.trim() || '';
  const bankClabe = document.getElementById('configBankClabe')?.value.trim() || '';

  if (!qrUrl) {
    showToast('Por favor sube una imagen o ingresa una URL válida para el código QR', 'warning');
    return;
  }

  appState.settings = {
    qrImageUrl: qrUrl,
    bankName: bankName || 'BBVA Bancomer',
    accountOwner: accountOwner || 'Terraza Gastrobar S.A.',
    bankClabe: bankClabe || '012180015555555555'
  };

  try {
    localStorage.setItem('terraza_qr_base64', qrUrl);
  } catch (err) {
    console.warn('Advertencia al almacenar en LocalStorage:', err);
  }

  saveToLocalStorage();
  renderAdminConfig();
  playSound('ready');
  showToast('¡Configuración guardada en LocalStorage! El código QR se actualizó en todas las mesas.', 'success');
}

function resetDefaultQrHandler() {
  localStorage.removeItem('terraza_qr_base64');
  appState.settings = Object.assign({}, DEFAULT_SETTINGS);
  saveToLocalStorage();
  renderAdminConfig();
  playSound('click');
  showToast('Código QR restaurado al valor de demostración.', 'info');
}

// =============================================================================
// 11.3. GESTIÓN DE TEMA DE APARIENCIA (MODO CLARO / MODO OSCURO CON LOCALSTORAGE)
// =============================================================================
const THEME_STORAGE_KEY = 'terraza_theme';

function initTheme() {
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
  applyTheme(savedTheme, false);

  const themeToggle = document.getElementById('themeToggleCheckbox');
  if (themeToggle) {
    themeToggle.checked = (savedTheme === 'dark');
    themeToggle.addEventListener('change', (e) => {
      const newTheme = e.target.checked ? 'dark' : 'light';
      applyTheme(newTheme, true);
    });
  }
}

function applyTheme(theme, save = true) {
  const isDark = (theme === 'dark');
  if (isDark) {
    document.body.classList.add('dark-theme');
  } else {
    document.body.classList.remove('dark-theme');
  }

  if (save) {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    playSound('click');
    showToast(isDark ? 'Modo Oscuro activado 🌙' : 'Modo Claro activado ☀️', 'info');
  }

  const themeToggle = document.getElementById('themeToggleCheckbox');
  if (themeToggle && themeToggle.checked !== isDark) {
    themeToggle.checked = isDark;
  }

  const themePill = document.getElementById('themeStatusPill');
  if (themePill) {
    themePill.textContent = isDark ? 'Modo Oscuro Activo 🌙' : 'Modo Claro Activo ☀️';
  }
}

// =============================================================================
// 11.4. SUBIDA DE ARCHIVO QR CON FILEREADER & BASE64 EN LOCALSTORAGE
// =============================================================================
const QR_STORAGE_KEY = 'terraza_qr_base64';

function setupQrFileUpload() {
  const fileInput = document.getElementById('configQrFileInput');
  const dropZone = document.getElementById('qrDropZone');
  const previewImg = document.getElementById('configQrLivePreview');
  const urlInput = document.getElementById('configQrImageUrl');
  const statusPill = document.getElementById('qrStatusPill');

  if (!fileInput) return;

  function handleQrFile(file) {
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Por favor selecciona un archivo de imagen válido (PNG, JPG, WEBP)', 'danger');
      return;
    }

    if (file.size > 4 * 1024 * 1024) {
      showToast('La imagen es mayor a 4MB. Te recomendamos una imagen más liviana para fluidez.', 'warning');
    }

    const reader = new FileReader();

    reader.onload = function (event) {
      const base64Data = event.target.result;

      // 1. Guardar Base64 en LocalStorage
      try {
        localStorage.setItem(QR_STORAGE_KEY, base64Data);
      } catch (err) {
        console.warn('Advertencia al guardar QR en LocalStorage:', err);
      }

      // 2. Sincronizar en el estado de configuración global
      if (!appState.settings) {
        appState.settings = Object.assign({}, DEFAULT_SETTINGS);
      }
      appState.settings.qrImageUrl = base64Data;
      saveToLocalStorage();

      // 3. Actualizar vistas previas e inputs
      if (previewImg) previewImg.src = base64Data;
      if (urlInput) urlInput.value = base64Data;
      if (statusPill) {
        statusPill.textContent = 'QR Sincronizado ✅';
        statusPill.className = 'qr-status-pill badge-status status-optimal';
      }

      // Sincronizar imagen en el modal de cobro si estuviera abierto
      const modalQrImg = document.getElementById('qrModalImage');
      if (modalQrImg) modalQrImg.src = base64Data;

      playSound('ready');
      showToast('¡Foto del código QR procesada en Base64 y guardada exitosamente!', 'success');
    };

    reader.onerror = function () {
      showToast('Ocurrió un error al procesar el archivo de imagen', 'danger');
    };

    reader.readAsDataURL(file);
  }

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
      handleQrFile(file);
    }
  });

  if (dropZone) {
    ['dragenter', 'dragover'].forEach(name => {
      dropZone.addEventListener(name, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(name => {
      dropZone.addEventListener(name, (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('dragover');
      });
    });

    dropZone.addEventListener('drop', (e) => {
      const dt = e.dataTransfer;
      const file = dt && dt.files && dt.files[0];
      if (file) {
        handleQrFile(file);
      }
    });
  }

  document.getElementById('btnPreviewQrUrl')?.addEventListener('click', () => {
    const url = urlInput ? urlInput.value.trim() : '';
    if (!url) {
      showToast('Ingresa una URL antes de probar', 'warning');
      return;
    }
    if (previewImg) {
      previewImg.src = url;
      previewImg.onerror = () => {
        // Evita un bucle infinito si la imagen por defecto tampoco carga
        previewImg.onerror = null;
        if (previewImg.src !== DEFAULT_SETTINGS.qrImageUrl) previewImg.src = DEFAULT_SETTINGS.qrImageUrl;
        showToast('No se pudo cargar la imagen desde esa dirección URL', 'warning');
      };
      previewImg.onload = () => {
        showToast('Vista previa cargada correctamente', 'success');
      };
    }
  });
}

// =============================================================================
// 12. GESTIÓN Y PANTALLA EN TIEMPO REAL DE COCINA (KDS - SECCIÓN 3)
// =============================================================================

function renderKitchenKDS() {
  const containerPendiente = document.getElementById('cocina-pendientes') || document.getElementById('kdsCardsPendiente');
  const containerPreparando = document.getElementById('cocina-preparando') || document.getElementById('kdsCardsPreparando');
  const containerListo = document.getElementById('cocina-listos') || document.getElementById('kdsCardsListo');
  const emptyState = document.getElementById('kdsEmptyState');
  const board = document.getElementById('kdsTicketsGrid');

  if (!containerPendiente && !containerPreparando && !containerListo) return;

  const allTickets = appState.kitchenTickets || [];
  const pendientes = allTickets.filter(tk => tk.status === 'Pendiente' || !tk.status);
  const preparando = allTickets.filter(tk => tk.status === 'Preparando');
  const listos = allTickets.filter(tk => tk.status === 'Listo');

  const totalActive = allTickets.length;
  const tabBadgeCocina = document.getElementById('tabBadgeCocina');
  if (tabBadgeCocina) {
    tabBadgeCocina.textContent = totalActive;
    tabBadgeCocina.style.display = totalActive > 0 ? 'inline-block' : 'none';
  }

  // Actualizar contadores de las columnas del Kanban
  const countColPendiente = document.getElementById('kdsCountColPendiente');
  if (countColPendiente) countColPendiente.textContent = pendientes.length;
  const countColPreparando = document.getElementById('kdsCountColPreparando');
  if (countColPreparando) countColPreparando.textContent = preparando.length;
  const countColListo = document.getElementById('kdsCountColListo');
  if (countColListo) countColListo.textContent = listos.length;

  // Actualizar filtros superiores
  const kdsCountAll = document.getElementById('kdsCountAll');
  if (kdsCountAll) kdsCountAll.textContent = totalActive;
  const kdsCountPendiente = document.getElementById('kdsCountPendiente');
  if (kdsCountPendiente) kdsCountPendiente.textContent = pendientes.length;
  const kdsCountPreparando = document.getElementById('kdsCountPreparando');
  if (kdsCountPreparando) kdsCountPreparando.textContent = preparando.length;
  const kdsCountListo = document.getElementById('kdsCountListo');
  if (kdsCountListo) kdsCountListo.textContent = listos.length;

  const headerCocinaStat = document.getElementById('headerCocinaStat');
  if (headerCocinaStat) headerCocinaStat.textContent = `${totalActive} comandas`;

  if (totalActive === 0) {
    if (emptyState) emptyState.style.display = 'flex';
  } else {
    if (emptyState) emptyState.style.display = 'none';
  }

  // Filtrado visual por pestañas si el usuario selecciona una pestaña específica
  const filter = appState.kdsFilter || 'all';
  const colPendienteEl = document.getElementById('kdsColPendiente');
  const colPreparandoEl = document.getElementById('kdsColPreparando');
  const colListoEl = document.getElementById('kdsColListo');

  if (colPendienteEl) colPendienteEl.style.display = (filter === 'all' || filter === 'Pendiente') ? 'flex' : 'none';
  if (colPreparandoEl) colPreparandoEl.style.display = (filter === 'all' || filter === 'Preparando') ? 'flex' : 'none';
  if (colListoEl) colListoEl.style.display = (filter === 'all' || filter === 'Listo') ? 'flex' : 'none';

  // Renderizar tarjetas en cada columna con verificación individual de nulidad
  if (containerPendiente) renderTicketColumn(containerPendiente, pendientes, 'Pendiente');
  if (containerPreparando) renderTicketColumn(containerPreparando, preparando, 'Preparando');
  if (containerListo) renderTicketColumn(containerListo, listos, 'Listo');
}

function renderTicketColumn(container, tickets, columnStatus) {
  if (!container) return;
  container.innerHTML = '';
  if (tickets.length === 0) {
    let emptyMsg = 'Sin comandas pendientes';
    let emptyIcon = '⏳';
    if (columnStatus === 'Preparando') {
      emptyMsg = 'Ningún platillo en preparación';
      emptyIcon = '🍳';
    } else if (columnStatus === 'Listo') {
      emptyMsg = 'No hay pedidos listos por recoger';
      emptyIcon = '🛎️';
    }
    container.innerHTML = `
      <div class="kds-col-empty">
        <span class="kds-col-empty-icon">${emptyIcon}</span>
        <span>${emptyMsg}</span>
      </div>
    `;
    return;
  }

  tickets.forEach(ticket => {
    const card = document.createElement('div');
    const statusClass = columnStatus === 'Preparando'
      ? 'ticket-preparando'
      : (columnStatus === 'Listo' ? 'ticket-listo' : 'ticket-pendiente');
    card.className = `kds-ticket-card ${statusClass}`;
    card.setAttribute('data-ticket-id', ticket.id);

    const orderTime = new Date(ticket.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const elapsedMins = Math.floor((Date.now() - ticket.createdAt) / 60000);
    const elapsedSecs = Math.floor(((Date.now() - ticket.createdAt) % 60000) / 1000);
    const timerStr = `${String(elapsedMins).padStart(2, '0')}:${String(elapsedSecs).padStart(2, '0')}`;

    // Semáforo de tiempo de espera en cocina
    let timerClass = 'timer-normal';
    let timerBadgeIcon = '⏱️';
    let timerPrefix = 'Hace';
    if (elapsedMins >= 15) {
      timerClass = 'timer-urgent';
      timerBadgeIcon = '🚨';
      timerPrefix = '¡URGENTE!';
    } else if (elapsedMins >= 8) {
      timerClass = 'timer-warn';
      timerBadgeIcon = '⚠️';
      timerPrefix = 'Atención:';
    }

    const hasEmoji = /^\p{Extended_Pictographic}/u.test(ticket.tableName);
    const tableIcon = hasEmoji ? '' : '🍽️ ';

    let actionButtonHtml = '';
    if (columnStatus === 'Pendiente') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-prepare" onclick="advanceTicketStatus('${ticket.id}', 'Preparando')" title="Comenzar preparación en cocina">
          <span>👨‍🍳 Empezar a preparar</span>
          <span>→</span>
        </button>
      `;
    } else if (columnStatus === 'Preparando') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-ready" onclick="advanceTicketStatus('${ticket.id}', 'Listo')" title="Marcar comanda lista y notificar a sala">
          <span>✅ Marcar como Listo</span>
          <span>🛎️</span>
        </button>
      `;
    } else if (columnStatus === 'Listo') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-dismiss" onclick="dismissKitchenTicket('${ticket.id}')" title="Retirar comanda de cocina (platos recogidos por mesero)">
          <span>🚀 Despachado / Retirar de Cocina</span>
        </button>
      `;
    }

    card.innerHTML = `
      <div class="kds-ticket-header">
        <div class="ticket-number-box">
          <span class="ticket-table">
            ${tableIcon}${ticket.tableName}
          </span>
          <span class="ticket-number">
            Comanda #${ticket.id}
          </span>
        </div>
        <div class="ticket-time-box">
          <div class="ticket-order-time">
            🕒 ${orderTime}
          </div>
          <div class="ticket-timer-badge ${timerClass}" title="Tiempo transcurrido desde el pedido">
            <span>${timerBadgeIcon}</span>
            <span>${timerPrefix} ${timerStr} (${elapsedMins}m)</span>
          </div>
        </div>
      </div>

      <div class="kds-ticket-items">
        <div class="kds-items-heading">
          📋 PLATOS PEDIDOS:
        </div>
        ${ticket.items.map(item => `
          <div class="kds-item-row">
            <span class="kds-item-qty" title="Cantidad">${item.qty}x</span>
            <div class="kds-item-details">
              <span class="kds-item-name">${item.name}</span>
              ${item.notes ? `
                <div class="kds-item-notes" role="alert" title="Instrucción especial del cliente">
                  <span class="kds-notes-badge">⚠️ EXCLUSIÓN / NOTA:</span>
                  <span class="kds-notes-text">${item.notes}</span>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      ${ticket.specialNotes ? `
        <div class="kds-ticket-notes" role="alert" title="Nota general de la comanda">
          <span class="kds-ticket-notes-badge">⚠️ NOTA GENERAL:</span>
          <span class="kds-ticket-notes-content">${ticket.specialNotes}</span>
        </div>
      ` : ''}

      ${columnStatus === 'Listo' ? `
        <div class="ticket-ready-notice">
          <span>🔔</span>
          <span>¡LISTO! Notificación enviada a la mesa en sala</span>
        </div>
      ` : ''}

      <div class="kds-ticket-footer">
        ${actionButtonHtml}
      </div>
    `;

    container.appendChild(card);
  });
}

window.advanceTicketStatus = function (ticketId, newStatus) {
  const ticket = appState.kitchenTickets.find(t => t.id === ticketId);
  if (!ticket) return;

  ticket.status = newStatus;

  if (newStatus === 'Preparando') {
    playSound('click');
    showToast(`🔥 Comanda #${ticket.id} (${ticket.tableName}) ahora en PREPARACIÓN.`, 'info');
  } else if (newStatus === 'Listo') {
    // Si la orden pertenece a una mesa física de sala, alertar a los meseros
    if (ticket.tableId && ticket.tableId !== 'delivery') {
      if (!Array.isArray(appState.readyTablesToServe)) {
        appState.readyTablesToServe = [];
      }
      if (!appState.readyTablesToServe.includes(ticket.tableId)) {
        appState.readyTablesToServe.push(ticket.tableId);
      }
    }

    playSound('ready');
    showToast(`🛎️ ¡Comanda #${ticket.id} de ${ticket.tableName} marcada como LISTA! Notificación enviada a Mesas.`, 'success');

    // Desaparece de cocina tras permitir ver la confirmación visual en la columna Listo
    setTimeout(() => {
      const stillReady = appState.kitchenTickets.find(t => t.id === ticketId && t.status === 'Listo');
      if (stillReady) {
        appState.kitchenTickets = appState.kitchenTickets.filter(t => t.id !== ticketId);
        saveToLocalStorage();
        renderKitchenKDS();
      }
    }, 4500);
  }

  saveToLocalStorage();
  renderKitchenKDS();
  renderTables();
};

window.dismissKitchenTicket = function (ticketId) {
  const ticket = appState.kitchenTickets.find(t => t.id === ticketId);
  if (ticket) {
    if (ticket.tableId && ticket.tableId !== 'delivery') {
      if (!Array.isArray(appState.readyTablesToServe)) appState.readyTablesToServe = [];
      if (!appState.readyTablesToServe.includes(ticket.tableId)) {
        appState.readyTablesToServe.push(ticket.tableId);
      }
    }
  }
  appState.kitchenTickets = appState.kitchenTickets.filter(t => t.id !== ticketId);
  playSound('ready');
  showToast(`Comanda #${ticketId} retirada de la cocina.`, 'success');
  saveToLocalStorage();
  renderKitchenKDS();
  renderTables();
};

window.markTicketReady = function (ticketId) {
  window.advanceTicketStatus(ticketId, 'Listo');
};

window.updateTicketStatus = function (ticketId, newStatus) {
  window.advanceTicketStatus(ticketId, newStatus);
};

function renderCocina() {
  renderKitchenKDS();
}
window.renderCocina = renderCocina;
window.renderKitchenKDS = renderKitchenKDS;

// =============================================================================
// 12.1. CONTROL DE MERMAS Y CONSUMO DIRECTO EN COCINA (SOLO RESTAR)
// =============================================================================

function populateKitchenWasteSelect() {
  const select = document.getElementById('wasteSupplySelect');
  if (!select) return;

  // Filtrar ÚNICAMENTE productos categorizados como 'Insumos/Cocina' o materia prima
  const kitchenSupplies = (appState.inventory || []).filter(item => {
    const cat = (item.category || '').toLowerCase().trim();
    return cat === 'insumos/cocina' || cat.includes('cocina') || cat.includes('materia prima');
  });

  if (kitchenSupplies.length === 0) {
    select.innerHTML = '<option value="">(No hay insumos registrados en categoría Insumos/Cocina)</option>';
    updateWasteModalStockDisplay(null);
    return;
  }

  select.innerHTML = kitchenSupplies.map(sup => {
    const stock = Number(sup.stock) || 0;
    const unit = sup.unit || 'Unidades';
    const isAgotado = stock <= 0;
    return `
      <option value="${sup.id}" data-stock="${stock}" data-unit="${escapeHtml(unit)}" ${isAgotado ? 'class="option-agotado"' : ''}>
        ${escapeHtml(sup.name)} — Existencia: ${stock} ${escapeHtml(unit)} ${isAgotado ? '🔴 (AGOTADO)' : ''}
      </option>
    `;
  }).join('');

  // Seleccionar por defecto el primer insumo disponible
  const currentVal = select.value;
  const initialSupply = kitchenSupplies.find(s => s.id === currentVal) || kitchenSupplies[0];
  if (initialSupply) {
    select.value = initialSupply.id;
    updateWasteModalStockDisplay(initialSupply);
  } else {
    updateWasteModalStockDisplay(null);
  }
}
window.populateKitchenWasteSelect = populateKitchenWasteSelect;

function updateWasteModalStockDisplay(supply) {
  const stockValEl = document.getElementById('wasteCurrentStockVal');
  const badgeEl = document.getElementById('wasteStockBadge');
  const unitTagEl = document.getElementById('wasteInputUnitTag');
  const qtyInput = document.getElementById('wasteQtyInput');

  if (!supply) {
    if (stockValEl) stockValEl.textContent = '0 Unidades';
    if (badgeEl) {
      badgeEl.textContent = 'Sin Insumos';
      badgeEl.className = 'waste-badge-status status-empty';
    }
    if (unitTagEl) unitTagEl.textContent = 'Unidades';
    if (qtyInput) {
      qtyInput.max = 0;
      qtyInput.value = '';
    }
    updateWastePreviewCalculation();
    return;
  }

  const stock = Number(supply.stock) || 0;
  const unit = supply.unit || 'Unidades';
  const minStock = Number(supply.minStock) || 1;

  if (stockValEl) {
    stockValEl.textContent = `${stock} ${unit}`;
  }

  if (badgeEl) {
    if (stock <= 0) {
      badgeEl.textContent = '🔴 Agotado';
      badgeEl.className = 'waste-badge-status status-empty';
    } else if (stock <= minStock) {
      badgeEl.textContent = '⚠️ Stock Bajo';
      badgeEl.className = 'waste-badge-status status-low';
    } else {
      badgeEl.textContent = '🟢 Disponible';
      badgeEl.className = 'waste-badge-status status-optimal';
    }
  }

  if (unitTagEl) {
    unitTagEl.textContent = unit;
  }

  if (qtyInput) {
    qtyInput.max = stock;
  }

  updateWastePreviewCalculation();
}

function updateWastePreviewCalculation() {
  const select = document.getElementById('wasteSupplySelect');
  const qtyInput = document.getElementById('wasteQtyInput');
  const previewEl = document.getElementById('wasteNewStockPreview');
  if (!select || !previewEl) return;

  const supplyId = select.value;
  const supply = (appState.inventory || []).find(i => i.id === supplyId);
  if (!supply) {
    previewEl.textContent = '0 Unidades';
    return;
  }

  const stock = Number(supply.stock) || 0;
  const unit = supply.unit || 'Unidades';
  const qty = parseFloat(qtyInput ? qtyInput.value : 0) || 0;

  if (qty > stock) {
    previewEl.innerHTML = `<span style="color: #ef4444; font-weight: 700;">⚠️ Excede existencia (${stock} ${unit})</span>`;
  } else if (qty <= 0) {
    previewEl.textContent = `${stock} ${unit} (Sin cambios)`;
  } else {
    const remaining = Math.max(0, parseFloat((stock - qty).toFixed(2)));
    previewEl.textContent = `${remaining} ${unit} restantes`;
  }
}

function openKitchenWasteModal() {
  const form = document.getElementById('formKitchenWaste');
  if (form) form.reset();

  populateKitchenWasteSelect();

  const modal = document.getElementById('modalKitchenWaste');
  if (modal && modal.showModal) {
    modal.showModal();
    playSound('click');
  }
}
window.openKitchenWasteModal = openKitchenWasteModal;

function submitKitchenWasteHandler(e) {
  e.preventDefault();

  const select = document.getElementById('wasteSupplySelect');
  const qtyInput = document.getElementById('wasteQtyInput');
  const reasonSelect = document.getElementById('wasteReasonSelect');
  const notesInput = document.getElementById('wasteNotesInput');

  const supplyId = select ? select.value : '';
  const wasteQty = parseFloat(qtyInput ? qtyInput.value : 0) || 0;
  const reason = reasonSelect ? reasonSelect.value : 'Preparación diaria';
  const notes = notesInput ? notesInput.value.trim() : '';

  if (!supplyId) {
    showToast('Selecciona un insumo de cocina de la lista', 'warning');
    return;
  }

  const supply = (appState.inventory || []).find(i => i.id === supplyId);
  if (!supply) {
    showToast('Insumo no encontrado en el inventario', 'danger');
    return;
  }

  if (wasteQty <= 0) {
    showToast('Ingresa una cantidad mayor a 0 para registrar la salida', 'warning');
    if (qtyInput) qtyInput.focus();
    return;
  }

  const currentStock = Number(supply.stock) || 0;
  if (currentStock <= 0) {
    playSound('click');
    showToast(`El insumo "${supply.name}" se encuentra AGOTADO en inventario`, 'danger');
    return;
  }

  if (wasteQty > currentStock) {
    playSound('click');
    showToast(`Stock insuficiente. Solo quedan ${currentStock} ${supply.unit || 'Unidades'} de "${supply.name}"`, 'warning');
    return;
  }

  // Lógica de Descuento (Solo Restar de existencias en LocalStorage)
  const prevStock = currentStock;
  const newStock = Math.max(0, parseFloat((prevStock - wasteQty).toFixed(2)));
  supply.stock = newStock;

  // Registrar en bitácora de mermas y consumos de cocina
  if (!Array.isArray(appState.wasteLogs)) {
    appState.wasteLogs = [];
  }

  const reporterName = appState.currentUser ? appState.currentUser.name : 'Personal de Cocina';
  const logEntry = {
    id: 'WST-' + Date.now().toString().slice(-6),
    supplyId: supply.id,
    supplyName: supply.name,
    category: supply.category,
    qty: wasteQty,
    unit: supply.unit || 'Unidades',
    prevStock,
    newStock,
    reason,
    notes,
    reportedBy: reporterName,
    timestamp: Date.now()
  };
  appState.wasteLogs.unshift(logEntry);

  // Guardar en LocalStorage
  saveToLocalStorage();

  // Actualizar vistas del sistema en tiempo real
  renderInventory();
  renderPosCatalog();
  renderDailyMenuLiveWidget();
  renderNotifications();
  renderDashboard();

  closeModal('modalKitchenWaste');
  playSound('click');

  showToast(`¡Stock actualizado! Se descontaron ${wasteQty} ${supply.unit || 'Unidades'} de "${supply.name}" (${reason}).`, 'success');
}
window.submitKitchenWasteHandler = submitKitchenWasteHandler;

// =============================================================================
// 13. GESTIÓN Y RENDERIZADO DE PEDIDOS A DOMICILIO (DELIVERY - SECCIÓN 4)
// =============================================================================

function renderDeliveries() {
  const grid = document.getElementById('domicilios-lista') || document.getElementById('deliveryOrdersGrid');
  const emptyState = document.getElementById('deliveryEmptyState');
  if (!grid) return;

  const filter = appState.deliveryFilter;
  const filtered = appState.deliveries.filter(deliv => {
    return filter === 'all' || deliv.status === filter;
  });

  // KPIs
  const totalActivos = appState.deliveries.filter(d => d.status !== 'Entregado').length;
  const enCaminoCount = appState.deliveries.filter(d => d.status === 'En Camino').length;
  const listosCount = appState.deliveries.filter(d => d.status === 'Listo').length;
  const entregadosCount = appState.deliveries.filter(d => d.status === 'Entregado').length;

  const cashTotal = appState.deliveries
    .filter(d => d.status !== 'Entregado' && d.paymentMethod === 'Efectivo')
    .reduce((sum, d) => sum + d.total, 0);

  const elActivos = document.getElementById('kpiDeliveryActivos');
  if (elActivos) elActivos.textContent = totalActivos;
  const elCamino = document.getElementById('kpiDeliveryEnCamino');
  if (elCamino) elCamino.textContent = enCaminoCount;
  const elEntregados = document.getElementById('kpiDeliveryEntregados');
  if (elEntregados) elEntregados.textContent = entregadosCount;
  const elCashTotal = document.getElementById('kpiDeliveryCashTotal');
  if (elCashTotal) elCashTotal.textContent = `$${cashTotal.toFixed(2)}`;

  // Header metric & Tab badge
  const headerDeliv = document.getElementById('headerDeliveryStat');
  if (headerDeliv) headerDeliv.textContent = `${totalActivos} act.`;
  const tabBadgeDeliv = document.getElementById('tabBadgeDelivery');
  if (tabBadgeDeliv) {
    tabBadgeDeliv.textContent = totalActivos;
  }

  // Filtros pills count
  const elCountAll = document.getElementById('dCountAll');
  if (elCountAll) elCountAll.textContent = appState.deliveries.length;
  const elCountListo = document.getElementById('dCountListo');
  if (elCountListo) elCountListo.textContent = listosCount;
  const elCountCamino = document.getElementById('dCountCamino');
  if (elCountCamino) elCountCamino.textContent = enCaminoCount;
  const elCountEntregado = document.getElementById('dCountEntregado');
  if (elCountEntregado) elCountEntregado.textContent = entregadosCount;

  grid.innerHTML = '';
  if (filtered.length === 0) {
    if (emptyState) emptyState.style.display = 'flex';
  } else {
    if (emptyState) emptyState.style.display = 'none';

    filtered.forEach(deliv => {
      const card = document.createElement('div');
      const statusSlug = deliv.status.toLowerCase().replace(/\s+/g, '-');
      card.className = `delivery-card deliv-${statusSlug}`;

      let statusBadge = '';
      if (deliv.status === 'Listo') {
        statusBadge = '<span class="badge-status status-warning">Listo para Salir</span>';
      } else if (deliv.status === 'En Camino') {
        statusBadge = '<span class="badge-status" style="background: rgba(14,165,233,0.15); color: #38bdf8; border: 1px solid rgba(14,165,233,0.3);">🛵 En Camino</span>';
      } else {
        statusBadge = '<span class="badge-status status-optimal">✅ Entregado</span>';
      }

      card.innerHTML = `
        <div class="delivery-card-header">
          <div class="delivery-client-wrap">
            <span class="delivery-id-tag">#${deliv.id}</span>
            <h3>${deliv.client}</h3>
          </div>
          ${statusBadge}
        </div>

        <div class="delivery-address-box">
          <div class="address-row">
            <span>📍</span>
            <strong>${deliv.address}</strong>
          </div>
          <div class="phone-row">
            <span>📞</span>
            <a href="tel:${deliv.phone}" style="color: inherit; text-decoration: none;">${deliv.phone}</a>
          </div>
          ${deliv.notes ? `<div style="font-size: 0.775rem; color: #fbbf24; margin-top: 0.2rem;">📌 "${deliv.notes}"</div>` : ''}
        </div>

        <div class="delivery-items-summary">
          ${deliv.items.map(i => `
            <div class="delivery-item-line">
              <span>${i.qty}x ${i.name}</span>
              <strong style="font-family: var(--font-mono);">$${(i.price * i.qty).toFixed(2)}</strong>
            </div>
          `).join('')}
        </div>

        <div class="delivery-payment-box">
          <div>
            <span class="payment-method-badge">${deliv.paymentMethod}</span>
            ${deliv.cashChangeNote ? `<small style="display:block; color: #94a3b8; font-size: 0.72rem; margin-top: 2px;">${deliv.cashChangeNote}</small>` : ''}
          </div>
          <div class="delivery-total">
            $${deliv.total.toFixed(2)}
          </div>
        </div>

        <div class="delivery-actions-bar" style="display: flex; flex-direction: column; gap: 0.5rem;">
          <button class="btn-whatsapp" onclick="sendDeliveryWhatsApp('${deliv.id}')" title="Enviar resumen por WhatsApp">
            <span>📱 Enviar WhatsApp</span>
          </button>
          ${deliv.status === 'Listo' ? `
            <button class="btn-delivery-start" onclick="updateDeliveryStatus('${deliv.id}', 'En Camino')">
              <span>🛵 Salir a Reparto</span>
            </button>
          ` : deliv.status === 'En Camino' ? `
            <button class="btn-delivery-finish" onclick="updateDeliveryStatus('${deliv.id}', 'Entregado')">
              <span>✅ Marcar como Entregado</span>
            </button>
          ` : `
            <button class="btn-secondary btn-block btn-sm" disabled style="opacity: 0.6;">
              <span>Pedido Finalizado</span>
            </button>
          `}
        </div>
      `;

      grid.appendChild(card);
    });
  }
}

function renderDomicilios() {
  renderDeliveries();
}
window.renderDomicilios = renderDomicilios;
window.renderDeliveries = renderDeliveries;

window.sendDeliveryWhatsApp = function (deliveryId) {
  const deliv = appState.deliveries.find(d => d.id === deliveryId);
  if (!deliv) return;

  let cleanPhone = deliv.phone.replace(/[^0-9]/g, '');
  if (cleanPhone.length === 10) {
    cleanPhone = '52' + cleanPhone;
  }

  const itemsList = deliv.items.map(i => `• ${i.qty}x ${i.name} ($${(i.price * i.qty).toFixed(2)})`).join('\n');

  const msg = `🛵 *TERRAZACONTROL - DETALLE DE TU PEDIDO*\n\n` +
    `¡Hola *${deliv.client}*! Tu pedido *#${deliv.id}* está en proceso:\n\n` +
    `📋 *Resumen de la Orden:*\n${itemsList}\n\n` +
    `💰 *Total a Cobrar:* $${deliv.total.toFixed(2)}\n` +
    `💳 *Método de Pago:* ${deliv.paymentMethod}${deliv.cashChangeNote ? ` (${deliv.cashChangeNote})` : ''}\n\n` +
    `📍 *Dirección de Entrega:*\n${deliv.address}\n` +
    (deliv.notes ? `📌 *Notas:* ${deliv.notes}\n\n` : '\n') +
    `¡Gracias por tu preferencia! En breve te informamos sobre tu entrega.`;

  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
  window.open(waUrl, '_blank');
  showToast(`Abriendo WhatsApp para pedido #${deliv.id}...`, 'info');
};

window.updateDeliveryStatus = function (deliveryId, newStatus) {
  const deliv = appState.deliveries.find(d => d.id === deliveryId);
  if (!deliv) return;

  const prevStatus = deliv.status;
  deliv.status = newStatus;

  if (newStatus === 'En Camino') {
    playSound('delivery');
    showToast(`Pedido #${deliveryId} en camino para entrega`, 'info');
  } else if (newStatus === 'Entregado') {
    // Si no estaba registrado previamente como entregado, registrar en Historial de Ventas
    if (prevStatus !== 'Entregado') {
      const itemsSummary = deliv.items.map(i => `${i.qty}x ${i.name}`).join(', ');
      const itemsCount = deliv.items.reduce((sum, i) => sum + i.qty, 0);

      registerSale({
        folio: `#${deliv.id}`,
        type: 'delivery',
        concept: `Domicilio: ${deliv.client} (${deliv.phone})`,
        itemsSummary,
        itemsCount,
        paymentMethod: deliv.paymentMethod || 'Efectivo',
        subtotal: deliv.total,
        tax: 0,
        total: deliv.total,
        timestamp: Date.now()
      });
    }

    playSound('ready');
    showToast(`¡Pedido #${deliveryId} entregado con éxito! Cobro liquidado y guardado en Caja.`, 'success');
  }

  saveToLocalStorage();
  renderDeliveries();
  renderCajaReportes();
};

function populateDeliveryDishSelect() {
  const select = document.getElementById('delivDishSelect');
  if (!select) return;

  const sellable = getSellableMenuProducts();
  if (sellable.length === 0) {
    select.innerHTML = '<option value="">(No hay productos configurados para venta en Menú)</option>';
    return;
  }

  select.innerHTML = sellable.map(d => {
    const stock = Number(d.stock) || 0;
    const isAgotado = stock <= 0;
    const price = Number(d.salePrice !== undefined && d.salePrice !== null ? d.salePrice : (d.price || 0)).toFixed(2);
    return `
      <option value="${d.id}" ${isAgotado ? 'disabled' : ''}>
        ${d.name} - $${price} ${isAgotado ? '🔴 [AGOTADO]' : `[Stock: ${stock}]`}
      </option>
    `;
  }).join('');
}

function renderDeliveryDesechablesSelector() {
  const grid = document.getElementById('deliveryDesechablesGrid');
  if (!grid) return;

  const desechables = (appState.inventory || []).filter(item => item.category === 'Desechables');

  if (desechables.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 1.25rem 1rem; text-align: center; color: var(--text-muted); font-size: 0.84rem; border: 1px dashed var(--border-color); border-radius: var(--radius-sm); background: rgba(0,0,0,0.15);">
        <p style="margin-bottom: 0.25rem; font-weight: 600; color: var(--text-primary);">No hay insumos registrados en la categoría "Desechables"</p>
        <small>Registra cajas térmicas, vasos, cubiertos o bolsas en el módulo de Inventario para descontarlos en cada entrega.</small>
      </div>
    `;
    return;
  }

  // Preservar valores ingresados previamente si el cajero ya había seleccionado cantidades
  const currentValues = {};
  grid.querySelectorAll('.desechable-qty-input').forEach(inp => {
    const sId = inp.getAttribute('data-supply-id');
    if (sId) currentValues[sId] = parseInt(inp.value, 10) || 0;
  });

  grid.innerHTML = desechables.map(sup => {
    const stock = Number(sup.stock) || 0;
    const isAgotado = stock <= 0;
    const savedQty = currentValues[sup.id] !== undefined ? currentValues[sup.id] : 0;
    const initialQty = isAgotado ? 0 : Math.min(stock, savedQty);

    let icon = '📦';
    const lower = sup.name.toLowerCase();
    if (lower.includes('cubierto') || lower.includes('tenedor') || lower.includes('cuchara')) icon = '🍴';
    else if (lower.includes('vaso') || lower.includes('copa')) icon = '🥤';
    else if (lower.includes('bolsa')) icon = '🛍️';
    else if (lower.includes('servilleta')) icon = '🧻';
    else if (lower.includes('caja') || lower.includes('envase') || lower.includes('almeja') || lower.includes('contenedor')) icon = '🥡';

    return `
      <div class="desechable-card ${isAgotado ? 'desechable-card-agotado' : ''}" data-supply-id="${sup.id}">
        <div class="desechable-card-info">
          <span class="desechable-icon">${icon}</span>
          <div class="desechable-meta">
            <span class="desechable-name" title="${escapeHtml(sup.name)}">${escapeHtml(sup.name)}</span>
            <span class="desechable-stock ${isAgotado ? 'stock-empty' : ''}">
              ${isAgotado ? '🔴 Agotado (0 disp.)' : `Stock: ${stock} ${escapeHtml(sup.unit || 'pzas')}`}
            </span>
          </div>
        </div>
        <div class="desechable-stepper">
          <button type="button" class="btn-stepper" onclick="stepDesechableQty('${sup.id}', -1)" ${isAgotado ? 'disabled' : ''} aria-label="Restar">−</button>
          <input 
            type="number" 
            class="desechable-qty-input" 
            id="desechable_qty_${sup.id}" 
            data-supply-id="${sup.id}" 
            data-max="${stock}"
            min="0" 
            max="${stock}" 
            value="${initialQty}" 
            ${isAgotado ? 'disabled' : ''}
            onchange="validateDesechableQty(this)"
            aria-label="Cantidad de ${escapeHtml(sup.name)}"
          >
          <button type="button" class="btn-stepper" onclick="stepDesechableQty('${sup.id}', 1)" ${isAgotado ? 'disabled' : ''} aria-label="Sumar">+</button>
        </div>
      </div>
    `;
  }).join('');
}

window.stepDesechableQty = function (supplyId, delta) {
  const input = document.getElementById(`desechable_qty_${supplyId}`);
  if (!input || input.disabled) return;

  const current = parseInt(input.value, 10) || 0;
  const max = parseInt(input.getAttribute('data-max'), 10) || 9999;
  const nextVal = Math.max(0, Math.min(max, current + delta));

  if (current + delta > max) {
    playSound('click');
    showToast(`Stock máximo de empaques alcanzado (${max})`, 'warning');
  }

  input.value = nextVal;
  playSound('click');
};

window.validateDesechableQty = function (input) {
  const max = parseInt(input.getAttribute('data-max'), 10) || 9999;
  let val = parseInt(input.value, 10) || 0;
  if (val < 0) val = 0;
  if (val > max) {
    val = max;
    showToast(`Stock máximo disponible en inventario: ${max}`, 'warning');
  }
  input.value = val;
};

window.autoSuggestDesechables = function () {
  const totalDishes = (appState.newDeliveryTempItems || []).reduce((sum, item) => sum + item.qty, 0);
  const desechables = (appState.inventory || []).filter(item => item.category === 'Desechables');

  if (desechables.length === 0) {
    showToast('No hay insumos en categoría "Desechables" en el inventario', 'warning');
    return;
  }

  let totalSuggested = 0;

  desechables.forEach(sup => {
    const input = document.getElementById(`desechable_qty_${sup.id}`);
    if (!input || input.disabled) return;

    const stock = Number(sup.stock) || 0;
    if (stock <= 0) {
      input.value = 0;
      return;
    }

    const lower = sup.name.toLowerCase();
    let suggested = 0;

    if (totalDishes === 0) {
      suggested = 1;
    } else if (lower.includes('caja') || lower.includes('envase') || lower.includes('empaque') || lower.includes('plato') || lower.includes('almeja') || lower.includes('contenedor')) {
      suggested = totalDishes;
    } else if (lower.includes('cubierto') || lower.includes('tenedor') || lower.includes('cuchara') || lower.includes('servilleta')) {
      suggested = totalDishes;
    } else if (lower.includes('vaso') || lower.includes('copa')) {
      const drinksCount = (appState.newDeliveryTempItems || [])
        .filter(item => {
          const inv = appState.inventory.find(i => i.id === item.dishId || i.name === item.name);
          return inv && inv.category === 'Bebidas';
        })
        .reduce((sum, i) => sum + i.qty, 0);
      suggested = drinksCount > 0 ? drinksCount : 0;
    } else if (lower.includes('bolsa')) {
      suggested = Math.max(1, Math.ceil(totalDishes / 4));
    } else {
      suggested = 1;
    }

    const finalQty = Math.max(0, Math.min(stock, suggested));
    input.value = finalQty;
    totalSuggested += finalQty;
  });

  playSound('click');
  showToast(`Sugerencia automática calculada: ${totalSuggested} empaque(s) para ${totalDishes} platillo(s)`, 'info');
};

function addDishToDeliveryHandler() {
  const select = document.getElementById('delivDishSelect');
  const qtyInput = document.getElementById('delivDishQty');
  const dishId = select ? select.value : '';
  const qty = parseInt(qtyInput ? qtyInput.value : 1, 10) || 1;

  if (!dishId) {
    showToast('Selecciona un platillo o bebida de la lista', 'warning');
    return;
  }

  const sellable = getSellableMenuProducts();
  const dish = sellable.find(d => d.id === dishId) || appState.inventory.find(i => i.id === dishId);
  if (!dish) return;

  const currentStock = Number(dish.stock) || 0;
  if (currentStock <= 0) {
    playSound('click');
    showToast(`El producto "${dish.name}" está AGOTADO en inventario`, 'danger');
    return;
  }

  const existing = appState.newDeliveryTempItems.find(i => i.dishId === dish.id);
  const currentInCart = existing ? existing.qty : 0;

  if (currentInCart + qty > currentStock) {
    playSound('click');
    showToast(`Stock insuficiente. Solo quedan ${currentStock} unidad(es) de "${dish.name}"`, 'warning');
    return;
  }

  const price = Number(dish.salePrice !== undefined && dish.salePrice !== null ? dish.salePrice : (dish.price || 0));

  if (existing) {
    existing.qty += qty;
    existing.price = price;
  } else {
    appState.newDeliveryTempItems.push({
      dishId: dish.id,
      name: dish.name,
      price: price,
      qty
    });
  }

  updateDeliverySummaryDisplay();
  playSound('click');

  // Sugerir automáticamente desechables si aún no se ha seleccionado ninguno
  const anyDesechableSelected = Array.from(document.querySelectorAll('#deliveryDesechablesGrid .desechable-qty-input'))
    .some(inp => (parseInt(inp.value, 10) || 0) > 0);
  if (!anyDesechableSelected) {
    autoSuggestDesechables();
  }
}

function updateDeliverySummaryDisplay() {
  const container = document.getElementById('deliveryItemsSummary');
  const totalDisplay = document.getElementById('delivCalculatedTotal');

  if (appState.newDeliveryTempItems.length === 0) {
    container.innerHTML = '<p style="color: var(--text-muted); font-size: 0.85rem;">No se han agregado platillos.</p>';
    totalDisplay.textContent = '$0.00';
    return;
  }

  let total = 0;
  container.innerHTML = appState.newDeliveryTempItems.map((item, idx) => {
    const sub = item.price * item.qty;
    total += sub;
    return `
      <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.825rem; margin-bottom: 4px; padding: 2px 4px; border-radius: 4px; background: rgba(255,255,255,0.03);">
        <span><strong>${item.qty}x</strong> ${escapeHtml(item.name)}</span>
        <div style="display: flex; align-items: center; gap: 6px;">
          <strong style="color: var(--primary);">$${sub.toFixed(2)}</strong>
          <button type="button" onclick="removeTempDeliveryItem(${idx})" style="background: none; border: none; color: #f87171; cursor: pointer; font-size: 1.1rem; line-height: 1;" title="Quitar platillo">&times;</button>
        </div>
      </div>
    `;
  }).join('');

  totalDisplay.textContent = `$${total.toFixed(2)}`;
}

window.removeTempDeliveryItem = function (index) {
  appState.newDeliveryTempItems.splice(index, 1);
  updateDeliverySummaryDisplay();
  playSound('click');
};

// =============================================================================
// 13.0. DIRECTORIO AUTOMÁTICO DE CLIENTES (CRM) - LOCALSTORAGE & DOMICILIOS
// =============================================================================

const CRM_STORAGE_KEY = 'clientesDomicilio';

function getClientesDomicilio() {
  try {
    const raw = localStorage.getItem(CRM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Error al leer clientesDomicilio de LocalStorage:', err);
  }

  // Semilla inicial basada en clientes recurrentes predeterminados
  const seed = [
    {
      nombre: 'Andrea Morales',
      telefono: '55-4123-9876',
      direccion: 'Av. Insurgentes Sur 1425, Depto 402, Col. Mixcoac'
    },
    {
      nombre: 'Roberto Hernández',
      telefono: '55-8910-3321',
      direccion: 'Calle Durango 88, Casa 3, Col. Roma Norte'
    },
    {
      nombre: 'Valeria Sotomayor',
      telefono: '55-2244-6688',
      direccion: 'Paseo de la Reforma 222, Torre A, Piso 12'
    }
  ];
  saveClientesDomicilio(seed);
  return seed;
}

function saveClientesDomicilio(clientes) {
  try {
    localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(clientes || []));
  } catch (err) {
    console.error('Error al guardar clientesDomicilio en LocalStorage:', err);
  }
}

function normalizePhoneForCrm(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function findClienteByPhone(phoneQuery) {
  if (!phoneQuery) return null;
  const rawQuery = String(phoneQuery).trim().toLowerCase();
  const digitsQuery = normalizePhoneForCrm(phoneQuery);
  const clientes = getClientesDomicilio();

  // 1. Coincidencia exacta de texto
  let match = clientes.find(c => (c.telefono || '').trim().toLowerCase() === rawQuery);
  if (match) return match;

  // 2. Coincidencia por dígitos si hay al menos 7 dígitos ingresados
  if (digitsQuery.length >= 7) {
    match = clientes.find(c => {
      const cDigits = normalizePhoneForCrm(c.telefono);
      return cDigits === digitsQuery || (cDigits.length >= 10 && digitsQuery.length >= 10 && cDigits.slice(-10) === digitsQuery.slice(-10));
    });
    if (match) return match;
  }

  return null;
}

function guardarOActualizarClienteDomicilio(datosCliente) {
  if (!datosCliente) return;
  const nombre = (datosCliente.nombre || '').trim();
  const telefono = (datosCliente.telefono || '').trim();
  const direccion = (datosCliente.direccion || '').trim();

  if (!nombre || !telefono) return;

  const clientes = getClientesDomicilio();
  const digits = normalizePhoneForCrm(telefono);

  // Buscar coincidencia por teléfono como identificador único para evitar duplicados
  const existingIndex = clientes.findIndex(c => {
    if (!c.telefono) return false;
    const cTrim = c.telefono.trim().toLowerCase();
    if (cTrim === telefono.toLowerCase()) return true;
    const cDigits = normalizePhoneForCrm(c.telefono);
    if (digits.length >= 7 && cDigits === digits) return true;
    if (digits.length >= 10 && cDigits.length >= 10 && cDigits.slice(-10) === digits.slice(-10)) return true;
    return false;
  });

  if (existingIndex >= 0) {
    // Actualizar datos del cliente existente (si cambió de dirección o corrigió nombre)
    clientes[existingIndex] = {
      ...clientes[existingIndex],
      nombre,
      telefono,
      direccion
    };
    // Reordenar para posicionar al cliente más recientemente atendido al principio
    const [updated] = clientes.splice(existingIndex, 1);
    clientes.unshift(updated);
  } else {
    // Registrar nuevo perfil de cliente en el directorio
    clientes.unshift({
      nombre,
      telefono,
      direccion
    });
  }

  saveClientesDomicilio(clientes);
  updateCrmBadgeCount();
}

function checkPhoneAutocomplete() {
  const phoneInput = document.getElementById('delivPhone');
  if (!phoneInput) return;

  const val = phoneInput.value.trim();
  const badge = document.getElementById('delivPhoneMatchBadge');
  const clientInput = document.getElementById('delivClient');
  const addressInput = document.getElementById('delivAddress');

  if (!val) {
    if (badge) badge.style.display = 'none';
    return;
  }

  const match = findClienteByPhone(val);
  if (match) {
    let filled = false;
    if (clientInput && clientInput.value !== match.nombre) {
      clientInput.value = match.nombre || '';
      triggerFieldHighlight(clientInput);
      filled = true;
    }
    if (addressInput && addressInput.value !== match.direccion) {
      addressInput.value = match.direccion || '';
      triggerFieldHighlight(addressInput);
      filled = true;
    }

    if (badge) {
      badge.textContent = `✨ ${match.nombre}`;
      badge.style.display = 'inline-flex';
    }

    if (filled) {
      playSound('click');
    }
  } else {
    if (badge) badge.style.display = 'none';
  }
}

function triggerFieldHighlight(el) {
  if (!el) return;
  el.classList.remove('crm-field-highlight');
  void el.offsetWidth; // Forzar reflow para reiniciar la animación CSS
  el.classList.add('crm-field-highlight');
}

function toggleCrmClientsDropdown() {
  const dropdown = document.getElementById('dropdownClientesDomicilio');
  if (!dropdown) return;
  if (dropdown.style.display === 'none' || !dropdown.style.display) {
    openCrmClientsDropdown();
  } else {
    closeCrmClientsDropdown();
  }
}

function openCrmClientsDropdown() {
  const dropdown = document.getElementById('dropdownClientesDomicilio');
  if (!dropdown) return;

  renderCrmClientsList();
  dropdown.style.display = 'flex';

  const searchInput = document.getElementById('crmSearchInput');
  if (searchInput) {
    searchInput.value = '';
    const clearBtn = document.getElementById('crmClearSearchBtn');
    if (clearBtn) clearBtn.style.display = 'none';
    setTimeout(() => searchInput.focus(), 60);
  }
}

function closeCrmClientsDropdown() {
  const dropdown = document.getElementById('dropdownClientesDomicilio');
  if (dropdown) dropdown.style.display = 'none';
}

function updateCrmBadgeCount() {
  const clientes = getClientesDomicilio();
  const badge = document.getElementById('crmClientsCountBadge');
  if (badge) {
    badge.textContent = clientes.length;
    badge.style.display = clientes.length > 0 ? 'inline-flex' : 'none';
  }
  const subtitle = document.getElementById('crmDropdownSubtitle');
  if (subtitle) {
    subtitle.textContent = `${clientes.length} perfil${clientes.length === 1 ? '' : 'es'} guardado${clientes.length === 1 ? '' : 's'}`;
  }
}

function renderCrmClientsList(filterTerm = '') {
  const container = document.getElementById('crmDropdownList');
  if (!container) return;

  const clientes = getClientesDomicilio();
  updateCrmBadgeCount();

  const term = (filterTerm || '').trim().toLowerCase();
  const filtered = clientes.filter(c => {
    if (!term) return true;
    const n = (c.nombre || '').toLowerCase();
    const t = (c.telefono || '').toLowerCase();
    const d = (c.direccion || '').toLowerCase();
    return n.includes(term) || t.includes(term) || d.includes(term);
  });

  if (filtered.length === 0) {
    if (clientes.length === 0) {
      container.innerHTML = `
        <div class="crm-empty-state">
          <div class="crm-empty-icon">📭</div>
          <p class="crm-empty-title">Sin clientes registrados aún</p>
          <small class="crm-empty-desc">Los clientes se guardarán automáticamente aquí cuando tomes pedidos de delivery.</small>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="crm-empty-state">
          <div class="crm-empty-icon">🔍</div>
          <p class="crm-empty-title">Sin resultados para "${escapeHtml(filterTerm)}"</p>
          <small class="crm-empty-desc">Prueba buscando con otro término o número.</small>
        </div>
      `;
    }
    return;
  }

  container.innerHTML = filtered.map(c => `
    <div class="crm-client-card" onclick="seleccionarClienteCrm('${escapeHtml(c.telefono)}')" title="Tocar para autocompletar este cliente">
      <div class="crm-client-info">
        <div class="crm-client-header">
          <span class="crm-client-name">${escapeHtml(c.nombre)}</span>
          <span class="crm-client-phone">📞 ${escapeHtml(c.telefono)}</span>
        </div>
        <div class="crm-client-address" title="${escapeHtml(c.direccion)}">
          <span>📍</span>
          <span>${escapeHtml(c.direccion || 'Sin dirección registrada')}</span>
        </div>
      </div>
      <button type="button" class="crm-btn-delete-client" title="Eliminar de guardados" onclick="eliminarClienteCrm(event, '${escapeHtml(c.telefono)}')">
        🗑️
      </button>
    </div>
  `).join('');
}

window.seleccionarClienteCrm = function(telefono) {
  const clientes = getClientesDomicilio();
  const cliente = clientes.find(c => c.telefono === telefono);
  if (!cliente) return;

  const phoneInput = document.getElementById('delivPhone');
  const clientInput = document.getElementById('delivClient');
  const addressInput = document.getElementById('delivAddress');

  if (phoneInput) {
    phoneInput.value = cliente.telefono || '';
    triggerFieldHighlight(phoneInput);
  }
  if (clientInput) {
    clientInput.value = cliente.nombre || '';
    triggerFieldHighlight(clientInput);
  }
  if (addressInput) {
    addressInput.value = cliente.direccion || '';
    triggerFieldHighlight(addressInput);
  }

  const badge = document.getElementById('delivPhoneMatchBadge');
  if (badge) {
    badge.textContent = `✨ ${cliente.nombre}`;
    badge.style.display = 'inline-flex';
  }

  closeCrmClientsDropdown();
  playSound('bell');
  showToast(`Cliente "${cliente.nombre}" cargado correctamente`, 'info');
};

window.eliminarClienteCrm = function(e, telefono) {
  e.stopPropagation();
  if (!confirm(`¿Eliminar al cliente con teléfono ${telefono} del directorio de guardados?`)) return;

  let clientes = getClientesDomicilio();
  clientes = clientes.filter(c => c.telefono !== telefono);
  saveClientesDomicilio(clientes);

  const searchInput = document.getElementById('crmSearchInput');
  renderCrmClientsList(searchInput ? searchInput.value : '');
  updateCrmBadgeCount();
  showToast('Cliente eliminado del directorio', 'warning');
};

window.getClientesDomicilio = getClientesDomicilio;
window.saveClientesDomicilio = saveClientesDomicilio;
window.findClienteByPhone = findClienteByPhone;
window.guardarOActualizarClienteDomicilio = guardarOActualizarClienteDomicilio;
window.toggleCrmClientsDropdown = toggleCrmClientsDropdown;
window.openCrmClientsDropdown = openCrmClientsDropdown;
window.closeCrmClientsDropdown = closeCrmClientsDropdown;
window.renderCrmClientsList = renderCrmClientsList;

function saveNewDeliveryHandler(e) {
  e.preventDefault();

  if (appState.newDeliveryTempItems.length === 0) {
    showToast('Añade al menos un platillo al pedido de delivery', 'warning');
    return;
  }

  const client = document.getElementById('delivClient').value.trim();
  const phone = document.getElementById('delivPhone').value.trim();
  const address = document.getElementById('delivAddress').value.trim();
  const paymentMethod = document.getElementById('delivPayment').value;
  const cashChangeNote = document.getElementById('delivCashChange').value.trim();
  const notes = document.getElementById('delivNotes').value.trim();

  // GUARDADO AUTOMÁTICO EN EL DIRECTORIO DE CLIENTES (CRM LOCALSTORAGE)
  // Guarda el perfil o lo actualiza (ej. nueva dirección) sin requerir confirmación manual
  guardarOActualizarClienteDomicilio({
    nombre: client,
    telefono: phone,
    direccion: address
  });

  const total = appState.newDeliveryTempItems.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const delivId = 'DEL-' + Math.floor(200 + Math.random() * 800);

  // 1. DESCUENTO DE STOCK EN VIVO: Descontar los platillos y bebidas del inventario
  let totalDishesDiscounted = 0;
  appState.newDeliveryTempItems.forEach(item => {
    const supply = (appState.inventory || []).find(s => s.id === item.dishId || s.name === item.name);
    if (supply) {
      const prevStock = Number(supply.stock) || 0;
      supply.stock = Math.max(0, parseFloat((prevStock - item.qty).toFixed(2)));
      totalDishesDiscounted += item.qty;
    }
  });

  // 2. DESCUENTO DE DESECHABLES SELECCIONADOS POR EL CAJERO
  const selectedDesechables = [];
  let totalDesechablesDiscounted = 0;
  const desechableInputs = document.querySelectorAll('#deliveryDesechablesGrid .desechable-qty-input');

  desechableInputs.forEach(input => {
    const qty = parseInt(input.value, 10) || 0;
    const supplyId = input.getAttribute('data-supply-id');
    if (qty > 0 && supplyId) {
      const supply = (appState.inventory || []).find(s => s.id === supplyId);
      if (supply) {
        const prevStock = Number(supply.stock) || 0;
        supply.stock = Math.max(0, parseFloat((prevStock - qty).toFixed(2)));
        totalDesechablesDiscounted += qty;
        selectedDesechables.push({
          supplyId: supply.id,
          name: supply.name,
          qty
        });
      }
    }
  });

  const newDelivery = {
    id: delivId,
    client,
    phone,
    address,
    items: [...appState.newDeliveryTempItems],
    desechables: selectedDesechables,
    paymentMethod,
    cashChangeNote,
    notes,
    status: 'Listo',
    createdAt: Date.now(),
    total
  };

  appState.deliveries.unshift(newDelivery);

  // Comandero de cocina para preparar empaque
  const desechablesSummaryNote = selectedDesechables.length > 0 
    ? ' | Empaques: ' + selectedDesechables.map(d => `${d.qty}x ${d.name}`).join(', ')
    : '';

  const kitchenTicket = {
    id: 'TC-D' + delivId.slice(-3),
    tableId: 'delivery',
    tableName: `🛵 Delivery #${delivId} (${client})`,
    status: 'Pendiente',
    items: newDelivery.items.map(i => ({ name: i.name, qty: i.qty, notes: 'Para llevar' })),
    specialNotes: `Dirección: ${address}${desechablesSummaryNote}`,
    createdAt: Date.now()
  };
  appState.kitchenTickets.unshift(kitchenTicket);

  appState.newDeliveryTempItems = [];
  document.getElementById('formNewDelivery').reset();
  updateDeliverySummaryDisplay();
  closeCrmClientsDropdown();
  updateCrmBadgeCount();
  const phoneMatchBadge = document.getElementById('delivPhoneMatchBadge');
  if (phoneMatchBadge) phoneMatchBadge.style.display = 'none';

  saveToLocalStorage();
  closeModal('modalNewDelivery');
  renderAll();

  playSound('bell');
  let successMsg = `¡Pedido #${delivId} registrado!`;
  if (totalDesechablesDiscounted > 0) {
    successMsg += ` Se descontaron ${totalDishesDiscounted} platillo(s) y ${totalDesechablesDiscounted} desechable(s) del stock en vivo.`;
  } else {
    successMsg += ` Se descontaron ${totalDishesDiscounted} platillo(s) del inventario en vivo.`;
  }
  showToast(successMsg, 'success');
}

// =============================================================================
// 13.1. MÓDULO DE CAJA, GASTOS DIARIOS Y BALANCE FINANCIERO (3 SECCIONES)
// =============================================================================

function registerSale(saleData) {
  if (!appState.salesHistory) {
    appState.salesHistory = [];
  }

  const newSale = {
    id: 'SALE-' + Math.floor(1000 + Math.random() * 9000),
    folio: saleData.folio || `#TC-${Math.floor(1000 + Math.random() * 9000)}`,
    type: saleData.type || 'mesa', // 'mesa' | 'delivery'
    concept: saleData.concept || 'Consumo en Sala',
    itemsSummary: saleData.itemsSummary || '',
    itemsCount: saleData.itemsCount || 1,
    paymentMethod: saleData.paymentMethod || 'Efectivo',
    subtotal: Number(saleData.subtotal || saleData.total || 0),
    tax: Number(saleData.tax || 0),
    total: Number(saleData.total || 0),
    timestamp: saleData.timestamp || Date.now(),
    closedBy: appState.currentUser ? appState.currentUser.name : 'Administrador'
  };

  appState.salesHistory.unshift(newSale);
  saveToLocalStorage();
  renderCajaReportes();
}

function handleRegistrarGasto(e) {
  if (e) e.preventDefault();
  const conceptoInput = document.getElementById('gastoConcepto');
  const categoriaSelect = document.getElementById('gastoCategoria');
  const montoInput = document.getElementById('gastoMonto');

  if (!conceptoInput || !categoriaSelect || !montoInput) return;

  const concept = conceptoInput.value.trim();
  const category = categoriaSelect.value;
  const amount = parseFloat(montoInput.value);

  if (!concept) {
    showToast('Por favor ingresa el concepto o descripción del gasto', 'warning');
    conceptoInput.focus();
    return;
  }

  if (isNaN(amount) || amount <= 0) {
    showToast('Ingresa un monto de gasto válido mayor a $0.00', 'warning');
    montoInput.focus();
    return;
  }

  if (!appState.dailyExpenses) {
    appState.dailyExpenses = [];
  }

  const newExpense = {
    id: 'EXP-' + Date.now(),
    concept,
    category,
    amount,
    timestamp: Date.now(),
    registeredBy: appState.currentUser ? appState.currentUser.name : 'Administrador'
  };

  appState.dailyExpenses.unshift(newExpense);
  saveToLocalStorage();
  renderCajaReportes();

  conceptoInput.value = '';
  montoInput.value = '';
  categoriaSelect.value = 'Carnes';

  playSound('ready');
  showToast(`Gasto "${concept}" por $${amount.toFixed(2)} registrado correctamente`, 'success');
}

window.deleteGasto = function (gastoId) {
  if (!confirm('¿Deseas eliminar este registro de compra / gasto?')) return;

  appState.dailyExpenses = (appState.dailyExpenses || []).filter(e => e.id !== gastoId);
  saveToLocalStorage();
  renderCajaReportes();
  showToast('Gasto eliminado del registro diario', 'info');
};

function renderCajaReportes() {
  const sales = appState.salesHistory || [];
  const expenses = appState.dailyExpenses || [];
  const closures = appState.monthlyClosuresHistory || [];

  // =========================================================================
  // CÁLCULOS GENERALES: VENTAS, GASTOS Y BALANCE NETO
  // =========================================================================
  const totalVendido = sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalEfectivo = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'efectivo')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTarjeta = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'tarjeta')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTransferencia = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'transferencia')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);

  const totalGastos = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const gananciaNeta = totalVendido - totalGastos;
  const margenPct = totalVendido > 0 ? (gananciaNeta / totalVendido) * 100 : 0;

  // =========================================================================
  // SECCIÓN 1: HISTORIAL DE VENTAS (INGRESOS)
  // =========================================================================
  const kpiTotalEl = document.getElementById('kpiCajaTotalVendido');
  const kpiEfectivoEl = document.getElementById('kpiCajaEfectivo');
  const kpiTarjetaEl = document.getElementById('kpiCajaTarjeta');
  const kpiTransferenciaEl = document.getElementById('kpiCajaTransferencia');
  const ticketsCountEl = document.getElementById('kpiCajaTicketsCount');
  const summaryVentasPill = document.getElementById('cajaSummaryVentasPill');

  if (kpiTotalEl) kpiTotalEl.textContent = `$${totalVendido.toFixed(2)}`;
  if (kpiEfectivoEl) kpiEfectivoEl.textContent = `$${totalEfectivo.toFixed(2)}`;
  if (kpiTarjetaEl) kpiTarjetaEl.textContent = `$${totalTarjeta.toFixed(2)}`;
  if (kpiTransferenciaEl) kpiTransferenciaEl.textContent = `$${totalTransferencia.toFixed(2)}`;
  if (summaryVentasPill) summaryVentasPill.textContent = `Ingresos: $${totalVendido.toFixed(2)}`;

  const currentFilter = appState.cajaFilterMethod || 'all';
  const searchTerm = (appState.cajaSearchTerm || '').toLowerCase().trim();

  const filteredSales = sales.filter(s => {
    const matchFilter = currentFilter === 'all' || (s.paymentMethod || '').toLowerCase() === currentFilter.toLowerCase();
    const matchSearch = !searchTerm ||
      (s.folio && s.folio.toLowerCase().includes(searchTerm)) ||
      (s.concept && s.concept.toLowerCase().includes(searchTerm)) ||
      (s.itemsSummary && s.itemsSummary.toLowerCase().includes(searchTerm)) ||
      (s.paymentMethod && s.paymentMethod.toLowerCase().includes(searchTerm)) ||
      (s.closedBy && s.closedBy.toLowerCase().includes(searchTerm));
    return matchFilter && matchSearch;
  });

  if (ticketsCountEl) {
    ticketsCountEl.textContent = `${filteredSales.length} ticket(s) registrado(s)`;
  }

  const tableBody = document.getElementById('cajaSalesTableBody');
  const emptyState = document.getElementById('cajaEmptyState');

  if (tableBody) {
    tableBody.innerHTML = '';
    if (filteredSales.length === 0) {
      if (emptyState) emptyState.style.display = 'flex';
    } else {
      if (emptyState) emptyState.style.display = 'none';

      filteredSales.forEach(sale => {
        const row = document.createElement('tr');
        const isDelivery = sale.type === 'delivery';
        const saleDate = new Date(sale.timestamp || Date.now());
        const timeStr = saleDate.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        const dateStr = saleDate.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });

        let paymentSlug = (sale.paymentMethod || 'Efectivo').toLowerCase();
        let paymentIcon = '💵';
        if (paymentSlug.includes('tarjeta')) {
          paymentSlug = 'tarjeta';
          paymentIcon = '💳';
        } else if (paymentSlug.includes('transferencia')) {
          paymentSlug = 'transferencia';
          paymentIcon = '📱';
        } else {
          paymentSlug = 'efectivo';
          paymentIcon = '💵';
        }

        row.innerHTML = `
          <td>
            <span class="sale-folio-tag">${sale.folio}</span>
            <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 3px;">
              ${timeStr} • ${dateStr}
            </div>
          </td>
          <td>
            <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
              <span class="badge-type ${isDelivery ? 'type-delivery' : 'type-mesa'}">
                ${isDelivery ? '🛵 Domicilio' : '🍽️ Mesa'}
              </span>
              <span style="font-weight: 600; color: #fff;">${sale.concept}</span>
            </div>
          </td>
          <td>
            <div class="sale-items-preview" title="${sale.itemsSummary}">${sale.itemsSummary || 'Consumo general'}</div>
            <small style="color: var(--text-muted); font-size: 0.72rem;">${sale.itemsCount || 1} producto(s)</small>
          </td>
          <td>
            <span class="sale-payment-badge badge-${paymentSlug}">
              ${paymentIcon} ${sale.paymentMethod}
            </span>
            ${sale.tax > 0 ? `<small style="display: block; color: #fbbf24; font-size: 0.7rem; margin-top: 2px;">(IVA $${sale.tax.toFixed(2)})</small>` : ''}
          </td>
          <td class="text-right">
            <span class="sale-amount">$${Number(sale.total).toFixed(2)}</span>
          </td>
          <td>
            <span style="font-size: 0.8rem; color: var(--text-secondary); font-weight: 500;">
              ${sale.closedBy || 'Admin'}
            </span>
          </td>
        `;

        tableBody.appendChild(row);
      });
    }
  }

  // =========================================================================
  // SECCIÓN 2: REGISTRO DE GASTOS DIARIOS (EGRESOS)
  // =========================================================================
  const summaryGastosPill = document.getElementById('cajaSummaryGastosPill');
  const kpiTotalGastosEl = document.getElementById('kpiCajaTotalGastos');
  const kpiGastosCountBadge = document.getElementById('kpiGastosCountBadge');
  const gastosLegend = document.getElementById('cajaGastosListLegend');

  if (summaryGastosPill) summaryGastosPill.textContent = `Gastos: $${totalGastos.toFixed(2)}`;
  if (kpiTotalGastosEl) kpiTotalGastosEl.textContent = `$${totalGastos.toFixed(2)}`;
  if (kpiGastosCountBadge) kpiGastosCountBadge.textContent = `${expenses.length} compra${expenses.length !== 1 ? 's' : ''}`;
  if (gastosLegend) gastosLegend.textContent = `${expenses.length} compra${expenses.length !== 1 ? 's' : ''} registrada${expenses.length !== 1 ? 's' : ''} hoy`;

  // Desglose por categoría
  const carnesTotal = expenses.filter(e => e.category === 'Carnes').reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const verdurasTotal = expenses.filter(e => e.category === 'Verduras').reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const abarrotesTotal = expenses.filter(e => e.category === 'Abarrotes').reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const otrosTotal = expenses.filter(e => e.category === 'Otros').reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const chipCarnes = document.getElementById('chipGastoCarnes');
  const chipVerduras = document.getElementById('chipGastoVerduras');
  const chipAbarrotes = document.getElementById('chipGastoAbarrotes');
  const chipOtros = document.getElementById('chipGastoOtros');

  if (chipCarnes) chipCarnes.textContent = `🥩 Carnes: $${carnesTotal.toFixed(2)}`;
  if (chipVerduras) chipVerduras.textContent = `🥬 Verduras: $${verdurasTotal.toFixed(2)}`;
  if (chipAbarrotes) chipAbarrotes.textContent = `🥫 Abarrotes: $${abarrotesTotal.toFixed(2)}`;
  if (chipOtros) chipOtros.textContent = `📦 Otros: $${otrosTotal.toFixed(2)}`;

  // Tabla de gastos
  const gastosTableBody = document.getElementById('cajaGastosTableBody');
  const gastosEmptyState = document.getElementById('cajaGastosEmptyState');

  if (gastosTableBody) {
    gastosTableBody.innerHTML = '';
    if (expenses.length === 0) {
      if (gastosEmptyState) gastosEmptyState.style.display = 'flex';
    } else {
      if (gastosEmptyState) gastosEmptyState.style.display = 'none';

      expenses.forEach(exp => {
        const row = document.createElement('tr');
        const expDate = new Date(exp.timestamp || Date.now());
        const timeStr = expDate.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        const dateStr = expDate.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });

        let catClass = 'cat-otros';
        let catEmoji = '📦';
        const cat = exp.category || 'Otros';
        if (cat === 'Carnes') {
          catClass = 'cat-carnes';
          catEmoji = '🥩';
        } else if (cat === 'Verduras') {
          catClass = 'cat-verduras';
          catEmoji = '🥬';
        } else if (cat === 'Abarrotes') {
          catClass = 'cat-abarrotes';
          catEmoji = '🥫';
        }

        row.innerHTML = `
          <td>
            <span style="font-weight: 600; color: #fff;">${timeStr}</span>
            <div style="font-size: 0.72rem; color: var(--text-muted);">${dateStr}</div>
          </td>
          <td>
            <strong style="color: var(--text-primary); font-size: 0.92rem;">${exp.concept}</strong>
          </td>
          <td>
            <span class="gasto-subchip ${catClass}">
              ${catEmoji} ${cat}
            </span>
          </td>
          <td>
            <span style="font-size: 0.8rem; color: var(--text-secondary);">${exp.registeredBy || 'Admin'}</span>
          </td>
          <td class="text-right">
            <span style="font-family: var(--font-mono); font-weight: 800; color: #ef4444; font-size: 1rem;">
              $${Number(exp.amount).toFixed(2)}
            </span>
          </td>
          <td class="text-center">
            <button type="button" class="btn-icon-danger" onclick="deleteGasto('${exp.id}')" title="Eliminar este gasto">
              🗑️
            </button>
          </td>
        `;

        gastosTableBody.appendChild(row);
      });
    }
  }

  // =========================================================================
  // SECCIÓN 3: BALANCE DEL DÍA (GANANCIA NETA)
  // =========================================================================
  const summaryBalancePill = document.getElementById('cajaSummaryBalancePill');
  const balanceVentasEl = document.getElementById('balanceTotalVentas');
  const balanceVentasSub = document.getElementById('balanceVentasSub');
  const balanceGastosEl = document.getElementById('balanceTotalGastos');
  const balanceGastosSub = document.getElementById('balanceGastosSub');
  const balanceNetoEl = document.getElementById('balanceGananciaNeta');
  const balanceNetoSub = document.getElementById('balanceNetoSub');
  const balanceMargenPct = document.getElementById('balanceMargenPct');
  const balanceCashInHand = document.getElementById('balanceCashInHand');
  const balanceBankInHand = document.getElementById('balanceBankInHand');
  const balanceHealthBadge = document.getElementById('balanceHealthBadge');

  if (summaryBalancePill) {
    summaryBalancePill.textContent = `Ganancia: $${gananciaNeta.toFixed(2)}`;
  }
  if (balanceVentasEl) balanceVentasEl.textContent = `$${totalVendido.toFixed(2)}`;
  if (balanceVentasSub) balanceVentasSub.textContent = `${sales.length} ticket${sales.length !== 1 ? 's' : ''} cobrado${sales.length !== 1 ? 's' : ''} hoy`;
  if (balanceGastosEl) balanceGastosEl.textContent = `$${totalGastos.toFixed(2)}`;
  if (balanceGastosSub) balanceGastosSub.textContent = `${expenses.length} compra${expenses.length !== 1 ? 's' : ''} operativa${expenses.length !== 1 ? 's' : ''}`;

  if (balanceNetoEl) {
    balanceNetoEl.textContent = `$${gananciaNeta.toFixed(2)}`;
    if (gananciaNeta >= 0) {
      balanceNetoEl.className = 'balance-large-metric text-emerald';
      if (balanceNetoSub) balanceNetoSub.textContent = 'Utilidad operativa neta positiva';
      if (balanceHealthBadge) {
        balanceHealthBadge.textContent = 'Superávit Activo';
        balanceHealthBadge.className = 'badge-status status-optimal';
      }
    } else {
      balanceNetoEl.className = 'balance-large-metric text-rose';
      if (balanceNetoSub) balanceNetoSub.textContent = 'Déficit / Salidas superan ingresos';
      if (balanceHealthBadge) {
        balanceHealthBadge.textContent = 'Déficit Temporal';
        balanceHealthBadge.className = 'badge-status status-danger';
      }
    }
  }

  if (balanceMargenPct) balanceMargenPct.textContent = `${margenPct.toFixed(1)}%`;
  if (balanceCashInHand) balanceCashInHand.textContent = `$${totalEfectivo.toFixed(2)}`;
  if (balanceBankInHand) balanceBankInHand.textContent = `$${(totalTarjeta + totalTransferencia).toFixed(2)}`;

  // =========================================================================
  // REGISTRO HISTÓRICO OCULTO DE MESES
  // =========================================================================
  const closuresTableBody = document.getElementById('closuresHistoryTableBody');
  const closuresCountBadge = document.getElementById('closuresHistoryCountBadge');

  if (closuresCountBadge) {
    closuresCountBadge.textContent = `${closures.length} cierre${closures.length !== 1 ? 's' : ''} archivado${closures.length !== 1 ? 's' : ''}`;
  }

  if (closuresTableBody) {
    closuresTableBody.innerHTML = '';
    if (closures.length === 0) {
      closuresTableBody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 1.5rem;">
            No hay cierres archivados en el registro histórico todavía. Al realizar un "Cierre de Caja / Turno", se guardarán aquí.
          </td>
        </tr>
      `;
    } else {
      closures.forEach(cl => {
        const row = document.createElement('tr');
        row.innerHTML = `
          <td>
            <span class="sale-folio-tag">${cl.folio || cl.id}</span>
          </td>
          <td>
            <strong style="color: var(--text-primary); font-size: 0.85rem;">${cl.closedAt || cl.date}</strong>
          </td>
          <td>
            <span style="font-size: 0.8rem; color: var(--text-secondary);">${cl.closedBy || 'Admin'}</span>
          </td>
          <td class="text-right" style="color: #34d399; font-family: var(--font-mono); font-weight: 700;">
            $${Number(cl.totalSales || 0).toFixed(2)}
          </td>
          <td class="text-right" style="color: #f87171; font-family: var(--font-mono); font-weight: 700;">
            $${Number(cl.totalExpenses || 0).toFixed(2)}
          </td>
          <td class="text-right" style="color: #fbbf24; font-family: var(--font-mono); font-weight: 800;">
            $${Number(cl.netProfit || 0).toFixed(2)}
          </td>
          <td class="text-center">
            <span class="badge-type type-mesa">
              ${cl.ticketsCount || 0} tickets • ${cl.expensesCount || 0} gastos
            </span>
          </td>
        `;
        closuresTableBody.appendChild(row);
      });
    }
  }
}

function closeCajaTurnoHandler() {
  const sales = appState.salesHistory || [];
  const expenses = appState.dailyExpenses || [];

  if (sales.length === 0 && expenses.length === 0) {
    showToast('No hay transacciones o gastos registrados hoy para realizar el cierre de caja', 'warning');
    return;
  }

  const totalVendido = sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalEfectivo = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'efectivo')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTarjeta = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'tarjeta')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTransferencia = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'transferencia')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);

  const totalGastos = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const gananciaNeta = totalVendido - totalGastos;

  const confirmMsg =
    `🔒 CIERRE OFICIAL DE CAJA / TURNO\n` +
    `--------------------------------------------------\n` +
    `• Total Ventas (Ingresos): $${totalVendido.toFixed(2)} (${sales.length} tickets)\n` +
    `  - Efectivo: $${totalEfectivo.toFixed(2)}\n` +
    `  - Tarjeta: $${totalTarjeta.toFixed(2)}\n` +
    `  - Transferencia: $${totalTransferencia.toFixed(2)}\n\n` +
    `• Total Gastos (Egresos): $${totalGastos.toFixed(2)} (${expenses.length} compras)\n` +
    `--------------------------------------------------\n` +
    `= GANANCIA NETA DEL DÍA: $${gananciaNeta.toFixed(2)}\n` +
    `--------------------------------------------------\n\n` +
    `¿Deseas confirmar el Cierre de Caja / Turno?\n\n` +
    `⚠️ Esta acción archivará el balance del día en el registro histórico oculto de meses y limpiará las ventas y gastos de hoy para comenzar en ceros ($0.00) el próximo turno.`;

  if (confirm(confirmMsg)) {
    const now = new Date();
    const dateFormatted = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
    const timeFormatted = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    const closureRecord = {
      id: 'CIERRE-' + Date.now(),
      folio: `#CIERRE-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(100 + Math.random() * 900)}`,
      date: now.toISOString().split('T')[0],
      monthKey: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      closedAt: `${dateFormatted} ${timeFormatted}`,
      timestamp: Date.now(),
      closedBy: appState.currentUser ? appState.currentUser.name : 'Administrador',
      totalSales: totalVendido,
      totalExpenses: totalGastos,
      netProfit: gananciaNeta,
      totalCash: totalEfectivo,
      totalCard: totalTarjeta,
      totalTransfer: totalTransferencia,
      ticketsCount: sales.length,
      expensesCount: expenses.length,
      salesSnapshot: JSON.parse(JSON.stringify(sales)),
      expensesSnapshot: JSON.parse(JSON.stringify(expenses))
    };

    if (!Array.isArray(appState.monthlyClosuresHistory)) {
      appState.monthlyClosuresHistory = [];
    }
    appState.monthlyClosuresHistory.unshift(closureRecord);

    // Guardar en almacenamiento oculto de meses
    try {
      localStorage.setItem('terraza_control_monthly_closures', JSON.stringify(appState.monthlyClosuresHistory));
    } catch (e) {
      console.warn('Error al guardar registro oculto de meses:', e);
    }

    // Limpiar registros del día actual para empezar desde cero
    appState.salesHistory = [];
    appState.dailyExpenses = [];

    saveToLocalStorage();
    renderAll();

    playSound('bell');
    showToast('✅ ¡Cierre de turno completado! Registros guardados en el archivo histórico y caja reiniciada en ceros.', 'success');
  }
}

function closeCajaDayHandler() {
  closeCajaTurnoHandler();
}

function openCajaReceiptModal() {
  const sales = appState.salesHistory || [];
  const expenses = appState.dailyExpenses || [];

  const totalVendido = sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalEfectivo = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'efectivo')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTarjeta = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'tarjeta')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTransferencia = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'transferencia')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);

  const totalGastos = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const gananciaNeta = totalVendido - totalGastos;
  const initialFondo = 1500.0;
  const efectivoEnCaja = initialFondo + totalEfectivo - totalGastos;

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

  const dateEl = document.getElementById('cajaReceiptDate');
  if (dateEl) dateEl.textContent = `Fecha: ${dateFormatted} ${timeFormatted}`;

  const folioEl = document.getElementById('cajaReceiptFolio');
  if (folioEl) folioEl.textContent = `Folio Corte: #CC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(100 + Math.random() * 900)}`;

  const userEl = document.getElementById('cajaReceiptUser');
  const signerEl = document.getElementById('cajaReceiptSigner');
  const currentUserName = appState.currentUser ? `${appState.currentUser.name} (${appState.currentUser.title})` : 'Daniel Medina (Administrador)';
  if (userEl) userEl.textContent = `Responsable: ${currentUserName}`;
  if (signerEl) signerEl.textContent = currentUserName;

  const efEl = document.getElementById('cajaReceiptEfectivo');
  if (efEl) efEl.textContent = `$${totalEfectivo.toFixed(2)}`;

  const tjEl = document.getElementById('cajaReceiptTarjeta');
  if (tjEl) tjEl.textContent = `$${totalTarjeta.toFixed(2)}`;

  const qrEl = document.getElementById('cajaReceiptQr');
  if (qrEl) qrEl.textContent = `$${totalTransferencia.toFixed(2)}`;

  const countEl = document.getElementById('cajaReceiptTicketsCount');
  if (countEl) countEl.textContent = sales.length;

  const tvEl = document.getElementById('cajaReceiptTotalVentas');
  if (tvEl) tvEl.textContent = `$${totalVendido.toFixed(2)}`;

  const tgEl = document.getElementById('cajaReceiptTotalGastos');
  if (tgEl) tgEl.textContent = `$${totalGastos.toFixed(2)}`;

  const fondoEl = document.getElementById('cajaReceiptFondo');
  if (fondoEl) fondoEl.textContent = `$${initialFondo.toFixed(2)}`;

  const netoEl = document.getElementById('cajaReceiptBalanceNeto');
  if (netoEl) netoEl.textContent = `$${gananciaNeta.toFixed(2)}`;

  const drawerEl = document.getElementById('cajaReceiptEfectivoEnCaja');
  if (drawerEl) drawerEl.textContent = `$${Math.max(0, efectivoEnCaja).toFixed(2)}`;

  const modal = document.getElementById('modalCajaReceipt');
  if (modal && modal.showModal) modal.showModal();
}

/**
 * Genera el HTML puro del comprobante de corte de caja / turno,
 * lo inserta dentro del contenedor exclusivo #zona-impresion, ejecuta window.print(),
 * y luego limpia el div para evitar interferencias visuales.
 */
function imprimirCierreCaja() {
  const printZone = document.getElementById('zona-impresion');
  if (!printZone) {
    console.error('No se encontró el contenedor #zona-impresion');
    return;
  }

  const sales = appState.salesHistory || [];
  const expenses = appState.dailyExpenses || [];

  const totalVendido = sales.reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalEfectivo = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'efectivo')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTarjeta = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'tarjeta')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);
  const totalTransferencia = sales
    .filter(s => (s.paymentMethod || '').toLowerCase() === 'transferencia')
    .reduce((sum, s) => sum + (Number(s.total) || 0), 0);

  const totalGastos = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const gananciaNeta = totalVendido - totalGastos;
  const initialFondo = 1500.0;
  const efectivoEnCaja = initialFondo + totalEfectivo - totalGastos;

  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  const folio = `CC-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(100 + Math.random() * 900)}`;
  const signerName = appState.currentUser ? `${appState.currentUser.name} (${appState.currentUser.title})` : 'Daniel Medina (Administrador)';

  const receiptHtml = `
    <div class="receipt-paper">
      <div class="receipt-header">
        <h2>TERRAZA CONTROL</h2>
        <p>Restaurante & Terraza Bar</p>
        <p>RFC: TCO-920412-HA8</p>
        <div class="receipt-divider">================================</div>
        <h3>CORTE DE CAJA / TURNO</h3>
        <div class="receipt-divider">--------------------------------</div>
        <p>Fecha: ${dateFormatted} ${timeFormatted}</p>
        <p>Folio Corte: #${folio}</p>
        <p>Responsable: ${signerName}</p>
        <div class="receipt-divider">--------------------------------</div>
      </div>

      <div class="receipt-body">
        <div style="font-size: 10px; font-weight: 800; text-align: center; margin: 4px 0 2px 0;">--- DESGLOSE DE INGRESOS ---</div>
        <div class="r-item-line">
          <span>Ventas en Efectivo:</span>
          <strong>$${totalEfectivo.toFixed(2)}</strong>
        </div>
        <div class="r-item-line">
          <span>Ventas con Tarjeta:</span>
          <strong>$${totalTarjeta.toFixed(2)}</strong>
        </div>
        <div class="r-item-line">
          <span>Ventas con QR / Transf.:</span>
          <strong>$${totalTransferencia.toFixed(2)}</strong>
        </div>
        <div class="r-item-line" style="margin-top: 4px; border-top: 1px dashed #000; padding-top: 3px; font-weight: 800;">
          <span>Total Ventas (${sales.length} tickets):</span>
          <strong>$${totalVendido.toFixed(2)}</strong>
        </div>

        <div class="receipt-divider">--------------------------------</div>
        <div style="font-size: 10px; font-weight: 800; text-align: center; margin: 4px 0 2px 0;">--- EGRESOS Y SALIDAS ---</div>
        <div class="r-item-line">
          <span>Gastos del Día:</span>
          <strong>$${totalGastos.toFixed(2)}</strong>
        </div>

        <div class="receipt-divider">--------------------------------</div>
        <div style="font-size: 10px; font-weight: 800; text-align: center; margin: 4px 0 2px 0;">--- BALANCE CONSOLIDADO ---</div>
        <div class="r-item-line">
          <span>Fondo Inicial de Caja:</span>
          <strong>$${initialFondo.toFixed(2)}</strong>
        </div>
        <div class="r-item-line r-grand-total">
          <span>BALANCE NETO DEL TURNO:</span>
          <strong>$${gananciaNeta.toFixed(2)}</strong>
        </div>
        <div class="r-item-line" style="margin-top: 4px;">
          <span>Efectivo Total en Caja:</span>
          <strong>$${Math.max(0, efectivoEnCaja).toFixed(2)}</strong>
        </div>
      </div>

      <div class="receipt-divider">================================</div>

      <div class="caja-receipt-signature">
        <p>Firma del Responsable de Turno:</p>
        <div style="margin: 18px 0 4px 0;">___________________________</div>
        <p style="font-weight: bold;">${signerName}</p>
        <p style="margin: 8px 0 2px 0; font-size: 9px;">Copia de Control / Archivo Fiscal</p>
      </div>
    </div>
  `;

  // 1. Insertar HTML puro dentro de #zona-impresion
  printZone.innerHTML = receiptHtml;

  // 2. Ejecutar window.print()
  window.print();

  // 3. Limpiar el div inmediatamente
  printZone.innerHTML = '';
}
window.imprimirCierreCaja = imprimirCierreCaja;

// =============================================================================
// 14. MODAL NUEVA MESA
// =============================================================================

function saveNewTableHandler(e) {
  e.preventDefault();

  const name = document.getElementById('newTableName').value.trim();
  const zone = document.getElementById('newTableZone').value;
  const capacity = parseInt(document.getElementById('newTableCapacity').value, 10) || 4;

  if (!name) return;

  const newTable = {
    id: 'tbl_' + Date.now().toString().slice(-5),
    name,
    zone,
    capacity,
    status: 'libre',
    currentOrder: [],
    specialNotes: ''
  };

  appState.tables.push(newTable);
  saveToLocalStorage();
  renderTables();
  closeModal('modalNewTable');
  showToast(`Mesa "${name}" agregada con éxito`, 'success');
}

// =============================================================================
// 15. GESTIÓN DE MODALES Y PESTAÑAS (TABS)
// =============================================================================

window.switchTab = function (tabId) {
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabPanes = document.querySelectorAll('.tab-pane');

  // Si hay usuario autenticado, validar permisos de acceso RBAC
  if (appState.currentUser) {
    const user = appState.currentUser;
    if (Array.isArray(user.allowedTabs) && !user.allowedTabs.includes(tabId)) {
      showToast(`Módulo restringido para tu perfil (${user.title})`, 'warning');
      return;
    }
  }

  // Alternar clases activas en los botones de navegación
  tabButtons.forEach(btn => {
    if (btn.getAttribute('data-tab') === tabId) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  // Alternar paneles de contenido
  tabPanes.forEach(pane => {
    if (pane.id === tabId) {
      pane.classList.add('active');
    } else {
      pane.classList.remove('active');
    }
  });

  // Ejecutar repintado específico para la pestaña activada
  if (tabId === 'tab-dashboard') {
    renderDashboard();
    renderNotifications();
  } else if (tabId === 'tab-mesas') {
    renderMesas();
  } else if (tabId === 'tab-cocina') {
    renderCocina();
  } else if (tabId === 'tab-delivery') {
    renderDomicilios();
  } else if (tabId === 'tab-inventario') {
    renderCategorySelectors();
    renderInventory();
  } else if (tabId === 'tab-caja') {
    renderCajaReportes();
  } else if (tabId === 'tab-configuracion') {
    renderAdminConfig();
  }

  playSound('click');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

function setupTabs() {
  const tabButtons = document.querySelectorAll('.tab-button');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');
      if (targetId) {
        window.switchTab(targetId);
      }
    });
  });
}

function setupModals() {
  // Modal Insumo / Producto
  document.getElementById('btnOpenNewSupplyModal')?.addEventListener('click', () => {
    document.getElementById('modalSupplyTitle').textContent = 'Registrar Nuevo Insumo / Producto';
    document.getElementById('formSupply').reset();
    document.getElementById('supplyId').value = '';
    
    // Resetear configuración de venta en menú
    const isForSaleCheck = document.getElementById('supplyIsForSale');
    const priceInput = document.getElementById('supplySalePrice');
    const priceBadge = document.getElementById('supplySalePriceBadge');
    const priceHelp = document.getElementById('supplySalePriceHelp');
    const configBox = document.querySelector('.supply-pos-config-box');

    if (isForSaleCheck) isForSaleCheck.checked = false;
    if (priceInput) {
      priceInput.value = '';
      priceInput.disabled = true;
    }
    if (priceBadge) priceBadge.style.display = 'none';
    if (priceHelp) priceHelp.textContent = 'Se habilitará cuando marques "Es producto para vender".';
    if (configBox) configBox.classList.remove('active-sale');

    const modal = document.getElementById('modalSupply');
    if (modal.showModal) modal.showModal();
  });

  // Toggle reactivo: habilitar/deshabilitar precio de venta según el checkbox
  document.getElementById('supplyIsForSale')?.addEventListener('change', (e) => {
    const isChecked = e.target.checked;
    const priceInput = document.getElementById('supplySalePrice');
    const priceBadge = document.getElementById('supplySalePriceBadge');
    const priceHelp = document.getElementById('supplySalePriceHelp');
    const configBox = document.querySelector('.supply-pos-config-box');

    if (priceInput) {
      priceInput.disabled = !isChecked;
      if (isChecked) {
        priceInput.focus();
      } else {
        priceInput.value = '';
      }
    }
    if (priceBadge) priceBadge.style.display = isChecked ? 'inline-block' : 'none';
    if (priceHelp) {
      priceHelp.textContent = isChecked 
        ? 'Precio al que se venderá este producto en la carta del POS y delivery.' 
        : 'Se habilitará cuando marques "Es producto para vender".';
    }
    if (configBox) configBox.classList.toggle('active-sale', isChecked);
  });

  document.getElementById('btnCloseSupplyModal')?.addEventListener('click', () => closeModal('modalSupply'));
  document.getElementById('btnCancelSupplyModal')?.addEventListener('click', () => closeModal('modalSupply'));
  document.getElementById('formSupply')?.addEventListener('submit', saveSupplyHandler);

  // Modal Gestión Dinámica de Categorías
  document.getElementById('btnManageCategories')?.addEventListener('click', openManageCategoriesModal);
  document.getElementById('btnCloseManageCategoriesModal')?.addEventListener('click', () => closeModal('modalManageCategories'));
  document.getElementById('btnDoneManageCategories')?.addEventListener('click', () => closeModal('modalManageCategories'));
  document.getElementById('formAddCategory')?.addEventListener('submit', addCategoryHandler);

  // Modal Reporte de Inventario
  document.getElementById('btnOpenInventoryReportModal')?.addEventListener('click', openInventoryReportModal);
  document.getElementById('btnCloseReportModal')?.addEventListener('click', () => closeModal('modalInventoryReport'));
  document.getElementById('btnCancelReportModal')?.addEventListener('click', () => closeModal('modalInventoryReport'));
  document.getElementById('btnPrintReport')?.addEventListener('click', () => {
    playSound('click');
    imprimirReporteInventario();
  });

  // Modal Pedido / POS
  document.getElementById('btnCloseOrderModal')?.addEventListener('click', () => closeModal('modalTableOrder'));
  document.getElementById('btnSendToKitchen')?.addEventListener('click', sendOrderToKitchen);
  document.getElementById('btnAskBill')?.addEventListener('click', askTableBill);
  document.getElementById('btnCloseAndPayTable')?.addEventListener('click', payAndFreeTable);

  // Modal Pago QR / Transferencia
  document.getElementById('btnOpenQrPaymentModal')?.addEventListener('click', openQrPaymentModal);
  document.getElementById('btnCloseQrModal')?.addEventListener('click', () => closeModal('modalQrPayment'));
  document.getElementById('btnCancelQrModal')?.addEventListener('click', () => closeModal('modalQrPayment'));

  // Configuración de Administrador
  document.getElementById('formAdminConfig')?.addEventListener('submit', saveAdminConfigHandler);
  document.getElementById('btnResetDefaultQr')?.addEventListener('click', resetDefaultQrHandler);
  document.getElementById('btnPreviewQrUrl')?.addEventListener('click', () => {
    const url = document.getElementById('configQrImageUrl')?.value.trim();
    const liveImg = document.getElementById('configQrLivePreview');
    if (url && liveImg) {
      liveImg.src = url;
      showToast('Actualizando vista previa del QR...', 'info');
    }
  });

  // Selector de Método de Pago dinámico y Visibilidad de Efectivo
  document.getElementById('ticketPaymentMethod')?.addEventListener('change', (e) => {
    const cashContainer = document.getElementById('ticketCashContainer');
    if (cashContainer) {
      cashContainer.style.display = (e.target.value === 'Efectivo') ? 'flex' : 'none';
    }
    renderPosTicket();
  });

  // Calculadora en Vivo: Eventos input y keyup en 'Efectivo Recibido'
  const cashInput = document.getElementById('ticketCashReceived');
  if (cashInput) {
    cashInput.addEventListener('input', updateTicketCashChange);
    cashInput.addEventListener('keyup', updateTicketCashChange);
  }

  // Modal Nueva Mesa
  document.getElementById('btnOpenNewTableModal')?.addEventListener('click', () => {
    document.getElementById('formNewTable').reset();
    const modal = document.getElementById('modalNewTable');
    if (modal.showModal) modal.showModal();
  });
  document.getElementById('btnCloseTableModal')?.addEventListener('click', () => closeModal('modalNewTable'));
  document.getElementById('btnCancelNewTable')?.addEventListener('click', () => closeModal('modalNewTable'));
  document.getElementById('formNewTable')?.addEventListener('submit', saveNewTableHandler);

  // Modal Delivery y Desechables con CRM Inteligente
  document.getElementById('btnOpenNewDeliveryModal')?.addEventListener('click', () => {
    document.getElementById('formNewDelivery').reset();
    appState.newDeliveryTempItems = [];
    populateDeliveryDishSelect();
    renderDeliveryDesechablesSelector();
    updateDeliverySummaryDisplay();
    closeCrmClientsDropdown();
    updateCrmBadgeCount();
    const phoneBadge = document.getElementById('delivPhoneMatchBadge');
    if (phoneBadge) phoneBadge.style.display = 'none';
    const modal = document.getElementById('modalNewDelivery');
    if (modal.showModal) modal.showModal();
  });
  document.getElementById('btnCloseDeliveryModal')?.addEventListener('click', () => {
    closeCrmClientsDropdown();
    closeModal('modalNewDelivery');
  });
  document.getElementById('btnCancelDeliveryModal')?.addEventListener('click', () => {
    closeCrmClientsDropdown();
    closeModal('modalNewDelivery');
  });
  document.getElementById('btnAddDishToDelivery')?.addEventListener('click', addDishToDeliveryHandler);
  document.getElementById('btnAutoSuggestDesechables')?.addEventListener('click', () => autoSuggestDesechables());
  document.getElementById('formNewDelivery')?.addEventListener('submit', saveNewDeliveryHandler);

  // CRM: Autocompletado Mágico en Teléfono (input y keyup)
  const delivPhoneInput = document.getElementById('delivPhone');
  if (delivPhoneInput) {
    delivPhoneInput.addEventListener('input', checkPhoneAutocomplete);
    delivPhoneInput.addEventListener('keyup', checkPhoneAutocomplete);
  }

  // CRM: Botón Buscador de Perfiles Guardados y Dropdown
  document.getElementById('btnBuscarClientesDomicilio')?.addEventListener('click', (e) => {
    e.preventDefault();
    toggleCrmClientsDropdown();
  });

  document.getElementById('btnCloseCrmDropdown')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeCrmClientsDropdown();
  });

  document.getElementById('crmSearchInput')?.addEventListener('input', (e) => {
    const val = e.target.value;
    const clearBtn = document.getElementById('crmClearSearchBtn');
    if (clearBtn) clearBtn.style.display = val ? 'block' : 'none';
    renderCrmClientsList(val);
  });

  document.getElementById('crmClearSearchBtn')?.addEventListener('click', () => {
    const searchInput = document.getElementById('crmSearchInput');
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
    const clearBtn = document.getElementById('crmClearSearchBtn');
    if (clearBtn) clearBtn.style.display = 'none';
    renderCrmClientsList('');
  });

  // Cerrar desplegable CRM al hacer clic fuera de él
  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('dropdownClientesDomicilio');
    const btnSearch = document.getElementById('btnBuscarClientesDomicilio');
    if (dropdown && dropdown.style.display !== 'none') {
      if (!dropdown.contains(e.target) && (!btnSearch || !btnSearch.contains(e.target))) {
        closeCrmClientsDropdown();
      }
    }
  });

  // Cerrar desplegable CRM al presionar tecla Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeCrmClientsDropdown();
    }
  });

  // Modal Control de Mermas y Consumo en Cocina (KDS)
  document.getElementById('btnOpenKitchenWasteModal')?.addEventListener('click', openKitchenWasteModal);
  document.getElementById('btnCloseKitchenWasteModal')?.addEventListener('click', () => closeModal('modalKitchenWaste'));
  document.getElementById('btnCancelKitchenWasteModal')?.addEventListener('click', () => closeModal('modalKitchenWaste'));
  document.getElementById('formKitchenWaste')?.addEventListener('submit', submitKitchenWasteHandler);

  // Eventos reactivos dentro del modal de consumo/merma
  document.getElementById('wasteSupplySelect')?.addEventListener('change', (e) => {
    const supplyId = e.target.value;
    const supply = (appState.inventory || []).find(i => i.id === supplyId);
    updateWasteModalStockDisplay(supply);
  });

  document.getElementById('wasteQtyInput')?.addEventListener('input', () => {
    updateWastePreviewCalculation();
  });

  // Modal Recibo Pre-cuenta Mesa
  document.getElementById('btnCloseReceipt')?.addEventListener('click', () => closeModal('modalReceipt'));
  document.getElementById('btnPrintReceipt')?.addEventListener('click', () => {
    imprimirCuenta();
  });

  // Modal Recibo Térmico Corte de Caja
  document.getElementById('btnCloseCajaReceipt')?.addEventListener('click', () => closeModal('modalCajaReceipt'));
  document.getElementById('btnPrintCajaThermalBtn')?.addEventListener('click', () => {
    imprimirCierreCaja();
  });

  // Módulo de Caja / Reportes y Balance
  document.getElementById('btnPrintCajaReport')?.addEventListener('click', () => {
    playSound('click');
    openCajaReceiptModal();
  });
  document.getElementById('btnCloseCajaDay')?.addEventListener('click', closeCajaTurnoHandler);
  document.getElementById('btnCloseCajaTurno')?.addEventListener('click', closeCajaTurnoHandler);

  // Cerrar al hacer clic en el backdrop
  document.querySelectorAll('dialog.app-modal').forEach(dialog => {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
  });
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal && modal.close) modal.close();
}

// =============================================================================
// 16. FILTROS Y EVENT LISTENERS
// =============================================================================

function setupFiltersAndEvents() {
  // Autenticación por Roles y PIN
  document.getElementById('formLogin')?.addEventListener('submit', handleFormLogin);
  document.getElementById('btnLogout')?.addEventListener('click', logout);

  // Sincronizar selector de roles en la pantalla de inicio
  const roleSelect = document.getElementById('loginRoleSelect');
  if (roleSelect) {
    roleSelect.addEventListener('change', (e) => {
      selectRoleQuick(e.target.value);
    });
  }

  // Toggle para ver/ocultar PIN numérico
  const btnPinEye = document.getElementById('btnTogglePinVisibility');
  if (btnPinEye) {
    btnPinEye.addEventListener('click', () => {
      const passInput = document.getElementById('loginPassword');
      if (!passInput) return;
      if (passInput.type === 'password') {
        passInput.type = 'text';
        btnPinEye.textContent = '🙈';
        btnPinEye.title = 'Ocultar PIN';
      } else {
        passInput.type = 'password';
        btnPinEye.textContent = '👁️';
        btnPinEye.title = 'Mostrar PIN';
      }
    });
  }

  // Filtros de Inventario
  document.getElementById('inventorySearchInput')?.addEventListener('input', renderInventory);
  document.getElementById('inventoryCategoryFilter')?.addEventListener('change', renderInventory);
  document.getElementById('inventoryStatusFilter')?.addEventListener('change', renderInventory);
  document.getElementById('btnRestockAllSuggested')?.addEventListener('click', restockAllSuggested);

  // Filtros de Mesas por Zona
  const zoneButtons = document.querySelectorAll('.zone-pill');
  zoneButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      zoneButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      appState.zoneFilter = btn.getAttribute('data-zone');
      renderTables();
    });
  });

  // Categorías en POS
  const catButtons = document.querySelectorAll('.cat-pill');
  catButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      catButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeCatalogCategory = btn.getAttribute('data-cat');
      renderPosCatalog();
    });
  });

  // Filtros en Pantalla KDS de Cocina
  const kdsButtons = document.querySelectorAll('.btn-filter-kds');
  kdsButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      kdsButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      appState.kdsFilter = btn.getAttribute('data-kds-filter');
      renderKitchenKDS();
    });
  });

  // Filtros en Pantalla de Delivery
  const delivButtons = document.querySelectorAll('.delivery-pill');
  delivButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      delivButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      appState.deliveryFilter = btn.getAttribute('data-delivery-filter');
      renderDeliveries();
    });
  });

  // Filtros y Búsqueda en Caja / Reportes
  document.getElementById('cajaSearchInput')?.addEventListener('input', (e) => {
    appState.cajaSearchTerm = e.target.value;
    renderCajaReportes();
  });

  const cajaPills = document.querySelectorAll('#cajaFilterGroup button, .caja-pill');
  cajaPills.forEach(pill => {
    pill.addEventListener('click', () => {
      cajaPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      const method = pill.getAttribute('data-caja-method') || pill.getAttribute('data-caja-filter') || 'all';
      appState.cajaFilterMethod = method;
      renderCajaReportes();
      playSound('click');
    });
  });

  // Registro de Gastos Diarios
  document.getElementById('formRegistrarGasto')?.addEventListener('submit', handleRegistrarGasto);

  // Toggle de Registro Oculto de Cierres de Meses
  document.getElementById('btnToggleHistoricalClosures')?.addEventListener('click', () => {
    const container = document.getElementById('historicalClosuresContainer');
    const icon = document.getElementById('toggleClosuresIcon');
    if (!container) return;
    const isHidden = container.style.display === 'none';
    container.style.display = isHidden ? 'block' : 'none';
    if (icon) icon.textContent = isHidden ? '▲' : '▼';
    playSound('click');
  });

  // Toggle de Sonido
  const btnSound = document.getElementById('btnSoundToggle');
  btnSound?.addEventListener('click', () => {
    appState.soundEnabled = !appState.soundEnabled;
    const soundText = btnSound.querySelector('.sound-text');
    if (appState.soundEnabled) {
      btnSound.classList.remove('sound-muted');
      if (soundText) soundText.textContent = 'Sonido ON';
      playSound('click');
      showToast('Alertas sonoras activadas', 'info');
    } else {
      btnSound.classList.add('sound-muted');
      if (soundText) soundText.textContent = 'Sonido Muted';
      showToast('Alertas sonoras silenciadas', 'info');
    }
    saveToLocalStorage();
  });

  // Botón Reiniciar Demo en footer
  document.getElementById('btnFooterResetDemo')?.addEventListener('click', () => {
    if (confirm('¿Deseas restablecer todos los datos de prueba a los valores iniciales de demostración?')) {
      resetToDefaultDemo(true);
    }
  });

  // Clic en chips del encabezado para navegar a pestañas autorizadas
  document.getElementById('metricMesas')?.addEventListener('click', () => {
    window.switchTab('tab-mesas');
  });
  document.getElementById('metricCocina')?.addEventListener('click', () => {
    window.switchTab('tab-cocina');
  });
  document.getElementById('metricDelivery')?.addEventListener('click', () => {
    window.switchTab('tab-delivery');
  });
  document.getElementById('metricAlertas')?.addEventListener('click', () => {
    window.switchTab('tab-inventario');
  });

  // Notificaciones flotantes
  document.getElementById('btnNotificationsToggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const dd = document.getElementById('notificationsDropdown');
    if (dd) {
      const isVisible = dd.style.display === 'block';
      dd.style.display = isVisible ? 'none' : 'block';
      playSound('click');
    }
  });

  // Cerrar menús desplegables al hacer clic fuera
  document.addEventListener('click', (e) => {
    const notifDropdown = document.getElementById('notificationsDropdown');
    const notifBtn = document.getElementById('btnNotificationsToggle');
    if (notifDropdown && notifDropdown.style.display === 'block') {
      if (!notifDropdown.contains(e.target) && !notifBtn?.contains(e.target)) {
        notifDropdown.style.display = 'none';
      }
    }

    const searchDropdown = document.getElementById('globalSearchResults');
    const searchInput = document.getElementById('globalSearchInput');
    if (searchDropdown && searchDropdown.style.display === 'block') {
      if (!searchDropdown.contains(e.target) && e.target !== searchInput) {
        searchDropdown.style.display = 'none';
      }
    }
  });

  // Inicializar Búsqueda Global
  setupGlobalSearch();
}

// =============================================================================
// 17. DASHBOARD DEL ADMINISTRADOR, BARRA SUPERIOR Y NOTIFICACIONES
// =============================================================================

function updateTopbarDate() {
  const dateEl = document.getElementById('topbarCurrentDate');
  if (!dateEl) return;
  const options = { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' };
  const dateStr = new Date().toLocaleDateString('es-MX', options);
  dateEl.textContent = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
}

function renderNotifications() {
  const badge = document.getElementById('topbarNotifBadge');
  const dropdownCount = document.getElementById('notifDropdownCount');
  const itemsList = document.getElementById('notifItemsList');
  if (!itemsList) return;

  const notifs = [];

  // 1. Alertas de stock bajo
  (appState.inventory || []).forEach(item => {
    if (item.stock <= item.minStock) {
      notifs.push({
        icon: '⚠️',
        title: `Stock bajo: ${item.name}`,
        detail: `Quedan ${item.stock} ${item.unit} (mínimo sugerido: ${item.minStock})`,
        tab: 'tab-inventario'
      });
    }
  });

  // 2. Comandas en cocina pendientes o en espera (>10 min)
  (appState.kitchenTickets || []).forEach(ticket => {
    if (ticket.status !== 'Listo') {
      const elapsedMins = Math.floor((Date.now() - ticket.createdAt) / 60000);
      if (elapsedMins >= 10) {
        notifs.push({
          icon: '⏱️',
          title: `Demora en Cocina: ${ticket.tableName}`,
          detail: `Comanda en curso (${ticket.items.length} platos) hace ${elapsedMins} minutos`,
          tab: 'tab-cocina'
        });
      }
    }
  });

  // 3. Pedidos a domicilio listos para despacho
  (appState.deliveries || []).forEach(delivery => {
    if (delivery.status === 'Listo') {
      notifs.push({
        icon: '🛵',
        title: `Delivery listo: ${delivery.id}`,
        detail: `${delivery.client} • Destino: ${delivery.address.split(',')[0]}`,
        tab: 'tab-delivery'
      });
    }
  });

  const total = notifs.length;
  if (badge) {
    badge.textContent = total;
    badge.style.display = total > 0 ? 'flex' : 'none';
  }
  if (dropdownCount) {
    dropdownCount.textContent = `${total} alerta${total !== 1 ? 's' : ''}`;
  }

  if (total === 0) {
    itemsList.innerHTML = `<div class="notif-empty">No hay alertas críticas en este momento.</div>`;
  } else {
    itemsList.innerHTML = notifs.map(n => `
      <div class="notif-item-row" onclick="window.switchTab('${n.tab}'); closeNotifDropdown();">
        <div class="notif-icon-circle">${n.icon}</div>
        <div style="flex: 1;">
          <strong style="display: block; font-size: 0.825rem; color: #0f172a;">${n.title}</strong>
          <small style="font-size: 0.75rem; color: #64748b;">${n.detail}</small>
        </div>
      </div>
    `).join('');
  }
}

function closeNotifDropdown() {
  const dd = document.getElementById('notificationsDropdown');
  if (dd) dd.style.display = 'none';
}

function setupGlobalSearch() {
  const input = document.getElementById('globalSearchInput');
  const dropdown = document.getElementById('globalSearchResults');
  if (!input || !dropdown) return;

  // Atajo rápido de teclado: ⌘K / Ctrl+K y Escape
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
      input.select();
    }
    if (e.key === 'Escape') {
      dropdown.style.display = 'none';
    }
  });

  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (!q) {
      dropdown.style.display = 'none';
      dropdown.innerHTML = '';
      return;
    }

    // Filtrar en Insumos
    const foundSupplies = (appState.inventory || []).filter(i =>
      i.name.toLowerCase().includes(q) || i.category.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)
    ).slice(0, 3);

    // Filtrar en Platos del Menú (productos para vender en Inventario)
    const allDishes = (appState.inventory || []).filter(i => i.isForSale || i.isForSale === 'true');
    const foundDishes = allDishes.filter(d =>
      d.name.toLowerCase().includes(q) || (d.category && d.category.toLowerCase().includes(q))
    ).slice(0, 3);

    // Filtrar en Mesas
    const foundTables = (appState.tables || []).filter(t =>
      t.name.toLowerCase().includes(q) || t.zone.toLowerCase().includes(q)
    ).slice(0, 2);

    // Filtrar en Domicilios
    const foundDeliveries = (appState.deliveries || []).filter(d =>
      d.client.toLowerCase().includes(q) || d.id.toLowerCase().includes(q) || d.address.toLowerCase().includes(q)
    ).slice(0, 2);

    const totalFound = foundSupplies.length + foundDishes.length + foundTables.length + foundDeliveries.length;

    if (totalFound === 0) {
      dropdown.innerHTML = `
        <div style="padding: 1.25rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">
          No se encontraron coincidencias para "${q}"
        </div>
      `;
      dropdown.style.display = 'block';
      return;
    }

    let html = '';

    if (foundSupplies.length > 0) {
      html += `<div class="search-result-group-title">Insumos de Inventario</div>`;
      foundSupplies.forEach(s => {
        html += `
          <div class="search-result-item" onclick="selectSearchResult('tab-inventario', '${s.id}')">
            <div>
              <strong style="color: #0f172a;">${s.name}</strong>
              <small style="display: block; color: var(--text-muted);">Stock: ${s.stock} ${s.unit} • ${s.category}</small>
            </div>
            <span class="badge-status ${s.stock <= s.minStock ? 'status-warning' : 'status-optimal'}">
              ${s.stock <= s.minStock ? 'Stock Bajo' : 'Óptimo'}
            </span>
          </div>
        `;
      });
    }

    if (foundDishes.length > 0) {
      html += `<div class="search-result-group-title">Carta & Menú</div>`;
      foundDishes.forEach(d => {
        html += `
          <div class="search-result-item" onclick="selectSearchResult('tab-mesas', '')">
            <div>
              <strong style="color: #0f172a;">${d.name}</strong>
              <small style="display: block; color: var(--text-muted);">${d.category}</small>
            </div>
            <strong style="color: var(--primary-dark); font-family: var(--font-mono);">$${d.price.toFixed(2)}</strong>
          </div>
        `;
      });
    }

    if (foundTables.length > 0) {
      html += `<div class="search-result-group-title">Mesas del Salón</div>`;
      foundTables.forEach(t => {
        html += `
          <div class="search-result-item" onclick="selectSearchResult('tab-mesas', '${t.id}')">
            <div>
              <strong style="color: #0f172a;">${t.name}</strong>
              <small style="display: block; color: var(--text-muted);">${t.zone} • ${t.capacity} personas</small>
            </div>
            <span class="badge-status ${t.status === 'busy' ? 'status-danger' : 'status-optimal'}">
              ${t.status === 'busy' ? 'Ocupada' : 'Libre'}
            </span>
          </div>
        `;
      });
    }

    if (foundDeliveries.length > 0) {
      html += `<div class="search-result-group-title">Pedidos Delivery</div>`;
      foundDeliveries.forEach(d => {
        html += `
          <div class="search-result-item" onclick="selectSearchResult('tab-delivery', '${d.id}')">
            <div>
              <strong style="color: #0f172a;">${d.client} (${d.id})</strong>
              <small style="display: block; color: var(--text-muted);">${d.address}</small>
            </div>
            <span class="badge-status status-info">${d.status}</span>
          </div>
        `;
      });
    }

    dropdown.innerHTML = html;
    dropdown.style.display = 'block';
  });
}

window.selectSearchResult = function (tabId, targetId) {
  const dropdown = document.getElementById('globalSearchResults');
  const input = document.getElementById('globalSearchInput');
  if (dropdown) dropdown.style.display = 'none';
  if (input) input.value = '';

  window.switchTab(tabId);

  if (tabId === 'tab-mesas' && targetId) {
    setTimeout(() => {
      if (typeof openOrderModal === 'function') {
        openOrderModal(targetId);
      }
    }, 250);
  } else if (tabId === 'tab-inventario' && targetId) {
    const invInput = document.getElementById('inventorySearchInput');
    if (invInput) {
      invInput.value = targetId;
      renderInventory();
    }
  }
};

function renderDashboard() {
  const user = appState.currentUser;
  const userName = user ? user.name : 'Administrador';

  // 1. Saludo dinámico según la hora actual
  const hour = new Date().getHours();
  let greetingWord = '¡Buenas tardes';
  let greetingIcon = '👋';
  if (hour >= 5 && hour < 12) {
    greetingWord = '¡Buenos días';
    greetingIcon = '☀️';
  } else if (hour >= 12 && hour < 19) {
    greetingWord = '¡Buenas tardes';
    greetingIcon = '👋';
  } else {
    greetingWord = '¡Buenas noches';
    greetingIcon = '🌙';
  }

  const titleEl = document.getElementById('dashboardGreetingTitle');
  if (titleEl) {
    titleEl.textContent = `${greetingWord}, ${userName}! ${greetingIcon}`;
  }

  // 2. Cálculos para los 4 KPIs
  const today = new Date();
  const todaySales = (appState.salesHistory || []).filter(s => {
    const d = new Date(s.timestamp);
    return d.getDate() === today.getDate() &&
      d.getMonth() === today.getMonth() &&
      d.getFullYear() === today.getFullYear();
  });
  const totalSalesVal = todaySales.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
  const salesCount = todaySales.length;

  const salesEl = document.getElementById('dashKpiSales');
  if (salesEl) {
    salesEl.textContent = `$${totalSalesVal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  const salesDescEl = document.getElementById('dashKpiSalesDesc');
  if (salesDescEl) {
    salesDescEl.textContent = `${salesCount} ticket${salesCount !== 1 ? 's' : ''} cobrado${salesCount !== 1 ? 's' : ''} hoy`;
  }

  // Pedidos activos (Cocina + Delivery)
  const kitchenPending = (appState.kitchenTickets || []).filter(k => k.status !== 'Listo').length;
  const deliveryActive = (appState.deliveries || []).filter(d => d.status !== 'Entregado').length;
  const totalActiveOrders = kitchenPending + deliveryActive;

  const ordersEl = document.getElementById('dashKpiOrders');
  if (ordersEl) ordersEl.textContent = totalActiveOrders;

  const ordersDescEl = document.getElementById('dashKpiOrdersDesc');
  if (ordersDescEl) {
    ordersDescEl.textContent = `${kitchenPending} en cocina • ${deliveryActive} en delivery`;
  }

  // Mesas ocupadas
  const totalTables = (appState.tables || []).length;
  const busyTables = (appState.tables || []).filter(t => t.status === 'busy').length;
  const occupiedPct = totalTables > 0 ? Math.round((busyTables / totalTables) * 100) : 0;

  const tablesEl = document.getElementById('dashKpiTables');
  if (tablesEl) tablesEl.textContent = `${busyTables} / ${totalTables}`;

  const tablesPctEl = document.getElementById('dashKpiTablesPct');
  if (tablesPctEl) tablesPctEl.textContent = `${occupiedPct}%`;

  const tablesDescEl = document.getElementById('dashKpiTablesDesc');
  if (tablesDescEl) {
    tablesDescEl.textContent = `${busyTables} mesas atendiendo comensales`;
  }

  // Caja actual (Arqueo)
  const cashVal = todaySales
    .filter(s => s.paymentMethod === 'Efectivo')
    .reduce((acc, s) => acc + (Number(s.total) || 0), 0);

  const cajaEl = document.getElementById('dashKpiCaja');
  if (cajaEl) {
    cajaEl.textContent = `$${totalSalesVal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  const cajaDescEl = document.getElementById('dashKpiCajaDesc');
  if (cajaDescEl) {
    cajaDescEl.textContent = `Efectivo en caja: $${cashVal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  // Subtítulo descriptivo de bienvenida (respetando privacidad de roles operativos)
  const subEl = document.getElementById('dashboardGreetingSubtitle');
  if (subEl) {
    if (user && user.role !== 'admin' && user.role !== 'Administrador') {
      subEl.textContent = `Resumen operativo de TerrazaControl. Tienes ${totalActiveOrders} pedidos en curso y ${busyTables} mesas ocupadas en el turno.`;
    } else {
      subEl.textContent = `Resumen operativo de TerrazaControl. Tienes ${totalActiveOrders} pedidos en curso, ${busyTables} mesas ocupadas y $${totalSalesVal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} en ventas del turno.`;
    }
  }

  // 3. Badges en las 6 Tarjetas de Módulos (Grid)
  const alertItems = (appState.inventory || []).filter(i => i.stock <= i.minStock);
  const badgeInv = document.getElementById('dashModuleBadgeInventario');
  if (badgeInv) {
    if (alertItems.length > 0) {
      badgeInv.textContent = `${alertItems.length} alertas`;
      badgeInv.className = 'mod-status-badge badge-warning';
    } else {
      badgeInv.textContent = 'Stock al día';
      badgeInv.className = 'mod-status-badge badge-green';
    }
  }

  const badgeMesas = document.getElementById('dashModuleBadgeMesas');
  if (badgeMesas) {
    badgeMesas.textContent = `${busyTables} ocupadas`;
  }

  const badgeCocina = document.getElementById('dashModuleBadgeCocina');
  if (badgeCocina) {
    badgeCocina.textContent = `${kitchenPending} pend.`;
    if (kitchenPending > 0) {
      badgeCocina.classList.add('pulse');
    } else {
      badgeCocina.classList.remove('pulse');
    }
  }

  const badgeDelivery = document.getElementById('dashModuleBadgeDelivery');
  if (badgeDelivery) {
    badgeDelivery.textContent = `${deliveryActive} activos`;
  }

  // 4. Renderizar Alertas de Stock (Sidebar derecho)
  renderDashboardAlerts(alertItems);

  // 5. Renderizar Actividad Reciente (Sidebar derecho)
  renderDashboardActivity();

  // 6. Renderizar Productos Más Vendidos (Sección inferior)
  renderTopProducts();

  // 7. Reforzar permisos visuales y de privacidad del Dashboard según el rol
  updateDashboardPrivacy(user ? user.role : 'admin');
}

function renderDashboardAlerts(alertItems) {
  const countEl = document.getElementById('dashAlertsCount');
  const listEl = document.getElementById('dashAlertsList');
  if (!listEl) return;

  if (countEl) countEl.textContent = `${alertItems.length} alertas`;

  if (alertItems.length === 0) {
    listEl.innerHTML = `
      <div style="padding: 1.25rem 0.5rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">
        <span style="font-size: 1.6rem; display: block; margin-bottom: 0.35rem;">✨</span>
        ¡Excelente! Todos los insumos tienen stock por encima del nivel mínimo.
      </div>
    `;
    return;
  }

  listEl.innerHTML = alertItems.slice(0, 5).map(item => `
    <div class="sidebar-alert-item">
      <div class="alert-info-left">
        <span class="alert-item-name">${item.name}</span>
        <span class="alert-item-stock">Stock actual: <strong>${item.stock}</strong> / Mín: ${item.minStock} ${item.unit}</span>
      </div>
      <button class="btn-alert-restock" onclick="quickRestock('${item.id}', 10)" title="Añadir +10 ${item.unit}">
        +10 Stock
      </button>
    </div>
  `).join('');
}

function renderDashboardActivity() {
  const container = document.getElementById('dashActivityTimeline');
  if (!container) return;

  const events = [];

  // Actividades de Ventas
  (appState.salesHistory || []).forEach(s => {
    events.push({
      type: 'sale',
      iconClass: 'timeline-sale',
      iconEmoji: '💰',
      title: `Venta cobrada ${s.folio || ''}`,
      desc: `${s.concept || 'Servicio'} • $${Number(s.total).toFixed(2)} (${s.paymentMethod || 'Efectivo'})`,
      timestamp: s.timestamp || (Date.now() - 3600000)
    });
  });

  // Actividades de Cocina
  (appState.kitchenTickets || []).forEach(k => {
    events.push({
      type: 'kitchen',
      iconClass: 'timeline-order',
      iconEmoji: '👨‍🍳',
      title: `Comanda ${k.id} (${k.tableName})`,
      desc: `${k.items.map(i => `${i.qty}x ${i.name}`).slice(0, 2).join(', ')}${k.items.length > 2 ? '...' : ''} • Estado: ${k.status}`,
      timestamp: k.createdAt || (Date.now() - 1800000)
    });
  });

  // Actividades de Delivery
  (appState.deliveries || []).forEach(d => {
    events.push({
      type: 'delivery',
      iconClass: 'timeline-delivery',
      iconEmoji: '🛵',
      title: `Pedido Delivery ${d.id}`,
      desc: `${d.client} • $${Number(d.total).toFixed(2)} • Estado: ${d.status}`,
      timestamp: d.createdAt || (Date.now() - 2400000)
    });
  });

  // Ordenar por fecha cronológica descendente
  events.sort((a, b) => b.timestamp - a.timestamp);

  const topEvents = events.slice(0, 6);

  if (topEvents.length === 0) {
    container.innerHTML = `
      <div style="padding: 1rem 0.5rem; text-align: center; color: var(--text-muted); font-size: 0.85rem;">
        No hay registros recientes en la sesión.
      </div>
    `;
    return;
  }

  container.innerHTML = topEvents.map(evt => {
    const timeAgo = formatTimeAgo(evt.timestamp);
    return `
      <div class="timeline-item">
        <div class="timeline-icon-dot ${evt.iconClass}">${evt.iconEmoji}</div>
        <div class="timeline-body">
          <span class="timeline-title">${evt.title}</span>
          <span class="timeline-desc">${evt.desc}</span>
          <span class="timeline-time">${timeAgo}</span>
        </div>
      </div>
    `;
  }).join('');
}

function formatTimeAgo(timestamp) {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Hace unos segundos';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `Hace ${diffHour} hora${diffHour > 1 ? 's' : ''}`;
  const diffDays = Math.floor(diffHour / 24);
  return `Hace ${diffDays} día${diffDays > 1 ? 's' : ''}`;
}

function renderTopProducts() {
  const container = document.getElementById('topProductsContainer');
  if (!container) return;

  const productStats = {};

  MENU_CATALOG.forEach(dish => {
    productStats[dish.name] = {
      name: dish.name,
      category: dish.category,
      price: dish.price,
      units: 0,
      revenue: 0
    };
  });

  // Calcular ventas desde el historial registrado
  (appState.salesHistory || []).forEach(sale => {
    if (sale.itemsSummary) {
      MENU_CATALOG.forEach(dish => {
        if (sale.itemsSummary.includes(dish.name)) {
          const match = sale.itemsSummary.match(new RegExp(`(\\d+)x\\s*${dish.name}`));
          const qty = match ? parseInt(match[1], 10) : 1;
          if (productStats[dish.name]) {
            productStats[dish.name].units += qty;
            productStats[dish.name].revenue += qty * dish.price;
          }
        }
      });
    }
  });

  // Semilla representativa para garantizar gráficos ricos desde el inicio
  const demoSeed = [
    { name: 'Hamburguesa Clásica Angus', baseUnits: 28 },
    { name: 'Cerveza Corona Extra Fría', baseUnits: 36 },
    { name: 'Burger Doble Tocino & Cheddar', baseUnits: 22 },
    { name: 'Tacos de Ribeye Angus (3 pzas)', baseUnits: 17 },
    { name: 'Margarita Clásica de Tequila', baseUnits: 13 },
    { name: 'Guacamole Tradicional con Totopos', baseUnits: 9 }
  ];

  demoSeed.forEach(seed => {
    if (productStats[seed.name]) {
      productStats[seed.name].units += seed.baseUnits;
      productStats[seed.name].revenue += seed.baseUnits * productStats[seed.name].price;
    }
  });

  const sortedList = Object.values(productStats).sort((a, b) => b.units - a.units).slice(0, 5);
  const maxUnits = sortedList.length > 0 ? sortedList[0].units : 1;

  const fillClasses = ['fill-amber', 'fill-blue', 'fill-purple', 'fill-amber', 'fill-blue'];

  container.innerHTML = sortedList.map((item, index) => {
    const rank = index + 1;
    const rankClass = rank <= 3 ? `rank-${rank}` : '';
    const percent = Math.max(12, Math.min(100, Math.round((item.units / maxUnits) * 100)));
    const fillClass = fillClasses[index % fillClasses.length];

    return `
      <div class="product-progress-item">
        <div class="product-progress-row">
          <div class="product-rank-wrap">
            <span class="product-rank-badge ${rankClass}">${rank}</span>
            <span class="product-name-bold">${item.name}</span>
            <span class="product-category-chip">${item.category}</span>
          </div>
          <div class="product-stats-right">
            <span class="product-units">${item.units} uds.</span>
            <span class="product-revenue">$${item.revenue.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        </div>
        <div class="progress-bar-track">
          <div class="progress-bar-fill ${fillClass}" style="width: ${percent}%;"></div>
        </div>
      </div>
    `;
  }).join('');
}

// =============================================================================
// 18. RELOJ EN VIVO Y ACTUALIZADOR DE TIEMPOS DE COCINA
// =============================================================================

function startLiveTimers() {
  const clockEl = document.getElementById('liveClock');

  setInterval(() => {
    if (clockEl) {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString('es-MX', { hour12: false });
    }

    const kdsPane = document.getElementById('tab-cocina');
    if (kdsPane && kdsPane.classList.contains('active')) {
      renderKitchenKDS();
    }
  }, 1000);
}

// =============================================================================
// 19. RENDERIZADO GLOBAL E INICIALIZACIÓN
// =============================================================================

function renderAll() {
  renderCategorySelectors();
  renderInventory();
  renderTables();
  renderDailyMenuLiveWidget();
  renderKitchenKDS();
  renderDeliveries();
  renderCajaReportes();
  renderAdminConfig();
  renderDashboard();
  renderNotifications();
  updateTopbarDate();
  updateCrmBadgeCount();
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadState();
  setupTabs();
  setupModals();
  setupFiltersAndEvents();
  setupQrFileUpload();
  applyUserSession();
  startLiveTimers();
  updateTopbarDate();
  console.log('🍽️ TerrazaControl v2 (Dashboard & Modern UI) inicializado correctamente.');
});

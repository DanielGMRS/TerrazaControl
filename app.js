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
    name: 'Daniel Medina',
    role: 'admin',
    title: 'Administrador General',
    avatar: '👑',
    allowedTabs: ['tab-inventario', 'tab-mesas', 'tab-cocina', 'tab-delivery'],
    badgeClass: 'role-badge-admin',
    systemSubtitle: 'Control Total de Operaciones Gastronómicas'
  },
  cocina: {
    username: 'cocina',
    password: 'cocina123',
    name: 'Chef Mateo',
    role: 'cocina',
    title: 'Jefe de Cocina',
    avatar: '👨‍🍳',
    allowedTabs: ['tab-cocina'],
    badgeClass: 'role-badge-cocina',
    systemSubtitle: 'Monitor de Producción & Comandero KDS'
  },
  mesero: {
    username: 'mesero',
    password: 'mesero123',
    name: 'Sofía Gómez',
    role: 'mesero',
    title: 'Mesera de Piso',
    avatar: '🤵',
    allowedTabs: ['tab-mesas'],
    badgeClass: 'role-badge-mesero',
    systemSubtitle: 'Servicio de Sala, Mesas y Toma de Pedidos'
  },
  repartidor: {
    username: 'repartidor',
    password: 'delivery123',
    name: 'Carlos Ruiz',
    role: 'repartidor',
    title: 'Repartidor Delivery',
    avatar: '🛵',
    allowedTabs: ['tab-delivery'],
    badgeClass: 'role-badge-repartidor',
    systemSubtitle: 'Despacho de Pedidos y Rutas a Domicilio'
  }
};

// =============================================================================
// 2. DATOS INICIALES DE DEMOSTRACIÓN
// =============================================================================

const INITIAL_INVENTORY = [
  { id: 'ins_1', name: 'Carne Angus 200g (Patties)', category: 'Carnes', stock: 18, minStock: 25, unit: 'pzas', cost: 42.0 },
  { id: 'ins_2', name: 'Pan Brioche Artesanal', category: 'Panadería', stock: 30, minStock: 20, unit: 'pzas', cost: 12.5 },
  { id: 'ins_3', name: 'Queso Cheddar Añejo', category: 'Lácteos', stock: 3.5, minStock: 2.0, unit: 'kg', cost: 180.0 },
  { id: 'ins_4', name: 'Papas Francesas Corte Delgado', category: 'Abarrotes', stock: 4.0, minStock: 8.0, unit: 'kg', cost: 45.0 },
  { id: 'ins_5', name: 'Tocino Ahumado Grueso', category: 'Carnes', stock: 1.2, minStock: 3.0, unit: 'kg', cost: 160.0 },
  { id: 'ins_6', name: 'Tortillas de Maíz Nixtamal', category: 'Panadería', stock: 80, minStock: 50, unit: 'pzas', cost: 0.5 },
  { id: 'ins_7', name: 'Aguacate Hass de Michoacán', category: 'Vegetales', stock: 2.5, minStock: 5.0, unit: 'kg', cost: 65.0 },
  { id: 'ins_8', name: 'Cerveza Corona Extra 355ml', category: 'Bebidas', stock: 48, minStock: 30, unit: 'botellas', cost: 24.0 },
  { id: 'ins_9', name: 'Refresco Cola Vidrio 355ml', category: 'Bebidas', stock: 12, minStock: 24, unit: 'botellas', cost: 16.0 },
  { id: 'ins_10', name: 'Tequila Reposado 750ml', category: 'Bar', stock: 3, minStock: 2, unit: 'botellas', cost: 380.0 },
  { id: 'ins_11', name: 'Limón Colima Fresco', category: 'Vegetales', stock: 5.0, minStock: 3.0, unit: 'kg', cost: 35.0 },
  { id: 'ins_12', name: 'Mezcal Espadín Artesanal', category: 'Bar', stock: 2, minStock: 2, unit: 'botellas', cost: 450.0 }
];

const MENU_CATALOG = [
  {
    id: 'dish_1',
    name: 'Hamburguesa Clásica Angus',
    category: 'Hamburguesas',
    price: 175.0,
    ingredients: [
      { supplyId: 'ins_1', qty: 1 },
      { supplyId: 'ins_2', qty: 1 },
      { supplyId: 'ins_3', qty: 0.05 },
      { supplyId: 'ins_4', qty: 0.25 }
    ]
  },
  {
    id: 'dish_2',
    name: 'Burger Doble Tocino & Cheddar',
    category: 'Hamburguesas',
    price: 225.0,
    ingredients: [
      { supplyId: 'ins_1', qty: 2 },
      { supplyId: 'ins_2', qty: 1 },
      { supplyId: 'ins_3', qty: 0.1 },
      { supplyId: 'ins_5', qty: 0.1 },
      { supplyId: 'ins_4', qty: 0.25 }
    ]
  },
  {
    id: 'dish_3',
    name: 'Tacos de Ribeye Angus (3 pzas)',
    category: 'Tacos',
    price: 195.0,
    ingredients: [
      { supplyId: 'ins_1', qty: 1 },
      { supplyId: 'ins_6', qty: 3 },
      { supplyId: 'ins_7', qty: 0.15 }
    ]
  },
  {
    id: 'dish_4',
    name: 'Guacamole Tradicional con Totopos',
    category: 'Tacos',
    price: 110.0,
    ingredients: [
      { supplyId: 'ins_7', qty: 0.3 },
      { supplyId: 'ins_11', qty: 0.05 }
    ]
  },
  {
    id: 'dish_5',
    name: 'Cerveza Corona Extra Fría',
    category: 'Bebidas',
    price: 55.0,
    ingredients: [
      { supplyId: 'ins_8', qty: 1 },
      { supplyId: 'ins_11', qty: 0.02 }
    ]
  },
  {
    id: 'dish_6',
    name: 'Refresco Cola en Botella',
    category: 'Bebidas',
    price: 45.0,
    ingredients: [
      { supplyId: 'ins_9', qty: 1 }
    ]
  },
  {
    id: 'dish_7',
    name: 'Margarita Clásica de Tequila',
    category: 'Coctelería',
    price: 130.0,
    ingredients: [
      { supplyId: 'ins_10', qty: 0.1 },
      { supplyId: 'ins_11', qty: 0.08 }
    ]
  },
  {
    id: 'dish_8',
    name: 'Mezcalina de la Casa con Cítricos',
    category: 'Coctelería',
    price: 145.0,
    ingredients: [
      { supplyId: 'ins_12', qty: 0.1 },
      { supplyId: 'ins_11', qty: 0.08 }
    ]
  }
];

const INITIAL_TABLES = [
  {
    id: 'tbl_1', name: 'Terraza 01', zone: 'Terraza', capacity: 4, status: 'ocupada', currentOrder: [
      { dishId: 'dish_1', name: 'Hamburguesa Clásica Angus', price: 175.0, qty: 2, notes: 'Término medio' },
      { dishId: 'dish_5', name: 'Cerveza Corona Extra Fría', price: 55.0, qty: 2, notes: 'Bien frías con limón' }
    ], specialNotes: 'Mesa celebrando aniversario'
  },
  {
    id: 'tbl_2', name: 'Terraza 02', zone: 'Terraza', capacity: 2, status: 'cuenta', currentOrder: [
      { dishId: 'dish_4', name: 'Guacamole Tradicional con Totopos', price: 110.0, qty: 1, notes: '' },
      { dishId: 'dish_7', name: 'Margarita Clásica de Tequila', price: 130.0, qty: 2, notes: 'Escarchada con tajín' }
    ], specialNotes: 'Pidieron cuenta dividida'
  },
  { id: 'tbl_3', name: 'Terraza 03', zone: 'Terraza', capacity: 6, status: 'libre', currentOrder: [], specialNotes: '' },
  {
    id: 'tbl_4', name: 'Mesa 01', zone: 'Salón Principal', capacity: 4, status: 'ocupada', currentOrder: [
      { dishId: 'dish_2', name: 'Burger Doble Tocino & Cheddar', price: 225.0, qty: 1, notes: 'Sin cebolla' },
      { dishId: 'dish_3', name: 'Tacos de Ribeye Angus (3 pzas)', price: 195.0, qty: 1, notes: 'Salsa aparte' },
      { dishId: 'dish_6', name: 'Refresco Cola en Botella', price: 45.0, qty: 2, notes: '' }
    ], specialNotes: ''
  },
  { id: 'tbl_5', name: 'Mesa 02', zone: 'Salón Principal', capacity: 4, status: 'libre', currentOrder: [], specialNotes: '' },
  { id: 'tbl_6', name: 'Mesa 03', zone: 'Salón Principal', capacity: 8, status: 'libre', currentOrder: [], specialNotes: '' },
  {
    id: 'tbl_7', name: 'Barra 01', zone: 'Barra', capacity: 2, status: 'ocupada', currentOrder: [
      { dishId: 'dish_8', name: 'Mezcalina de la Casa con Cítricos', price: 145.0, qty: 2, notes: 'Poco hielo' }
    ], specialNotes: ''
  },
  { id: 'tbl_8', name: 'Barra 02', zone: 'Barra', capacity: 2, status: 'libre', currentOrder: [], specialNotes: '' }
];

const INITIAL_KITCHEN_TICKETS = [
  {
    id: 'TC-101',
    tableId: 'tbl_1',
    tableName: 'Terraza 01',
    status: 'Preparando',
    items: [
      { name: 'Hamburguesa Clásica Angus', qty: 2, notes: 'Término medio' },
      { name: 'Cerveza Corona Extra Fría', qty: 2, notes: 'Bien frías con limón' }
    ],
    specialNotes: 'Mesa celebrando aniversario',
    createdAt: Date.now() - 8 * 60 * 1000
  },
  {
    id: 'TC-102',
    tableId: 'tbl_4',
    tableName: 'Mesa 01 (Salón)',
    status: 'Pendiente',
    items: [
      { name: 'Burger Doble Tocino & Cheddar', qty: 1, notes: 'Sin cebolla' },
      { name: 'Tacos de Ribeye Angus (3 pzas)', qty: 1, notes: 'Salsa aparte' },
      { name: 'Refresco Cola en Botella', qty: 2, notes: '' }
    ],
    specialNotes: 'Cliente con prisa',
    createdAt: Date.now() - 3 * 60 * 1000
  },
  {
    id: 'TC-103',
    tableId: 'tbl_7',
    tableName: 'Barra 01',
    status: 'Listo',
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

// =============================================================================
// 3. ESTADO GLOBAL DE LA APLICACIÓN
// =============================================================================

const STORAGE_KEY = 'terraza_control_v2_store';

let appState = {
  currentUser: null, // Objeto de SYSTEM_ROLES o null si no hay sesión
  inventory: [],
  tables: [],
  kitchenTickets: [],
  deliveries: [],
  soundEnabled: true,
  currentTableIdForOrder: null,
  kdsFilter: 'all',
  zoneFilter: 'all',
  deliveryFilter: 'all',
  newDeliveryTempItems: []
};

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

    if (type === 'new-order') {
      const freqs = [523.25, 659.25, 783.99];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.1);
        gain.gain.setValueAtTime(0.2, now + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 0.4);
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
      soundEnabled: appState.soundEnabled
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.error('Error al guardar en LocalStorage:', e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      appState.currentUser = parsed.currentUser || null;
      appState.inventory = parsed.inventory || INITIAL_INVENTORY;
      appState.tables = parsed.tables || INITIAL_TABLES;
      appState.kitchenTickets = parsed.kitchenTickets || INITIAL_KITCHEN_TICKETS;
      appState.deliveries = parsed.deliveries || INITIAL_DELIVERIES;
      appState.soundEnabled = parsed.soundEnabled !== undefined ? parsed.soundEnabled : true;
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

window.loginAsRole = function (roleKey) {
  const roleData = SYSTEM_ROLES[roleKey];
  if (!roleData) return;

  appState.currentUser = roleData;
  saveToLocalStorage();
  applyUserSession();
  playSound('ready');
  showToast(`Sesión iniciada: ${roleData.name} (${roleData.title})`, 'success');
};

function handleFormLogin(e) {
  e.preventDefault();

  const userField = document.getElementById('loginUsername').value.trim().toLowerCase();
  const passField = document.getElementById('loginPassword').value.trim();

  const matchedRole = Object.values(SYSTEM_ROLES).find(
    r => r.username.toLowerCase() === userField && r.password === passField
  );

  if (matchedRole) {
    appState.currentUser = matchedRole;
    saveToLocalStorage();
    document.getElementById('formLogin').reset();
    applyUserSession();
    playSound('ready');
    showToast(`Bienvenido ${matchedRole.name} (${matchedRole.title})`, 'success');
  } else {
    showToast('Credenciales incorrectas. Revisa el usuario y contraseña', 'danger');
  }
}

function logout() {
  appState.currentUser = null;
  saveToLocalStorage();
  applyUserSession();
  playSound('click');
  showToast('Has cerrado sesión correctamente', 'info');
}

function applyUserSession() {
  const loginScreen = document.getElementById('loginScreen');
  const appShell = document.getElementById('appShell');

  if (!appState.currentUser) {
    // Modo Login
    loginScreen.style.display = 'flex';
    appShell.style.display = 'none';
    return;
  }

  // Modo Usuario Autenticado
  loginScreen.style.display = 'none';
  appShell.style.display = 'flex';

  const user = appState.currentUser;

  // Actualizar Header
  document.getElementById('headerUserAvatar').textContent = user.avatar;
  document.getElementById('headerUserName').textContent = user.name;

  const roleBadge = document.getElementById('headerUserRoleBadge');
  roleBadge.textContent = user.title;
  roleBadge.className = `user-role-badge ${user.badgeClass}`;

  document.getElementById('headerSystemSubtitle').textContent = user.systemSubtitle;
  document.getElementById('footerUserRoleLabel').textContent = `${user.name} • ${user.title}`;

  // Filtrar Pestañas según el rol
  const tabButtons = document.querySelectorAll('.tab-button');
  let firstAvailableTab = null;

  tabButtons.forEach(btn => {
    const allowed = (btn.getAttribute('data-allowed-roles') || '').split(',');
    if (allowed.includes(user.role)) {
      btn.style.display = 'inline-flex';
      if (!firstAvailableTab) firstAvailableTab = btn;
    } else {
      btn.style.display = 'none';
      btn.classList.remove('active');
    }
  });

  // Ocultar paneles que no correspondan y activar la primera pestaña permitida
  const allPanes = document.querySelectorAll('.tab-pane');
  allPanes.forEach(pane => pane.classList.remove('active'));

  if (firstAvailableTab) {
    firstAvailableTab.classList.add('active');
    const targetId = firstAvailableTab.getAttribute('data-tab');
    const targetPane = document.getElementById(targetId);
    if (targetPane) targetPane.classList.add('active');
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
    chipMesas.style.display = 'none';
    chipAlertas.style.display = 'none';
    chipDelivery.style.display = 'none';
    chipCocina.style.display = 'flex';
  } else if (role === 'mesero') {
    chipCocina.style.display = 'none';
    chipAlertas.style.display = 'none';
    chipDelivery.style.display = 'none';
    chipMesas.style.display = 'flex';
  } else if (role === 'repartidor') {
    chipMesas.style.display = 'none';
    chipAlertas.style.display = 'none';
    chipCocina.style.display = 'none';
    chipDelivery.style.display = 'flex';
  } else {
    // Admin ve todas
    chipMesas.style.display = 'flex';
    chipCocina.style.display = 'flex';
    chipDelivery.style.display = 'flex';
    chipAlertas.style.display = 'flex';
  }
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
            <span class="item-name">${item.name}</span>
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
    playSound('click');
    showToast(`Se reabastecieron +20 unidades a ${count} insumos en alerta`, 'success');
  }
}

window.editSupply = function (id) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;

  document.getElementById('modalSupplyTitle').textContent = 'Editar Insumo';
  document.getElementById('supplyId').value = item.id;
  document.getElementById('supplyName').value = item.name;
  document.getElementById('supplyCategory').value = item.category;
  document.getElementById('supplyStock').value = item.stock;
  document.getElementById('supplyMin').value = item.minStock;
  document.getElementById('supplyUnit').value = item.unit;
  document.getElementById('supplyCost').value = item.cost || 0;

  const modal = document.getElementById('modalSupply');
  if (modal.showModal) modal.showModal();
};

window.deleteSupply = function (id) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;

  if (confirm(`¿Seguro que deseas eliminar "${item.name}" del inventario?`)) {
    appState.inventory = appState.inventory.filter(i => i.id !== id);
    saveToLocalStorage();
    renderInventory();
    showToast(`Insumo "${item.name}" eliminado`, 'warning');
  }
};

function saveSupplyHandler(e) {
  e.preventDefault();

  const id = document.getElementById('supplyId').value;
  const name = document.getElementById('supplyName').value.trim();
  const category = document.getElementById('supplyCategory').value;
  const stock = parseFloat(document.getElementById('supplyStock').value) || 0;
  const minStock = parseFloat(document.getElementById('supplyMin').value) || 1;
  const unit = document.getElementById('supplyUnit').value;
  const cost = parseFloat(document.getElementById('supplyCost').value) || 0;

  if (!name) return;

  if (id) {
    const existing = appState.inventory.find(i => i.id === id);
    if (existing) {
      existing.name = name;
      existing.category = category;
      existing.stock = stock;
      existing.minStock = minStock;
      existing.unit = unit;
      existing.cost = cost;
      showToast(`Insumo "${name}" actualizado`, 'success');
    }
  } else {
    const newId = 'ins_' + Date.now().toString().slice(-6);
    appState.inventory.push({
      id: newId,
      name,
      category,
      stock,
      minStock,
      unit,
      cost
    });
    showToast(`Insumo "${name}" agregado al inventario`, 'success');
  }

  saveToLocalStorage();
  renderInventory();
  closeModal('modalSupply');
}

// =============================================================================
// 9. GESTIÓN Y RENDERIZADO DE MESAS Y PEDIDOS (SECCIÓN 2)
// =============================================================================

function renderTables() {
  const container = document.getElementById('tablesContainer');
  if (!container) return;

  const zone = appState.zoneFilter;
  const filtered = appState.tables.filter(t => zone === 'all' || t.zone === zone);

  document.getElementById('countZoneAll').textContent = appState.tables.length;
  document.getElementById('countZoneTerraza').textContent = appState.tables.filter(t => t.zone === 'Terraza').length;
  document.getElementById('countZoneSalon').textContent = appState.tables.filter(t => t.zone === 'Salón Principal').length;
  document.getElementById('countZoneBarra').textContent = appState.tables.filter(t => t.zone === 'Barra').length;

  const busyCount = appState.tables.filter(t => t.status === 'ocupada' || t.status === 'cuenta').length;
  document.getElementById('headerMesasStat').textContent = `${busyCount} / ${appState.tables.length}`;
  document.getElementById('tabBadgeMesas').textContent = busyCount;

  container.innerHTML = '';

  filtered.forEach(table => {
    const card = document.createElement('div');
    card.className = `table-card state-${table.status}`;
    card.onclick = () => openTableOrderModal(table.id);

    const itemsCount = table.currentOrder.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = table.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
    const total = subtotal * 1.16;

    let statusBadgeText = 'Libre';
    let statusBadgeClass = 'status-optimal';

    if (table.status === 'ocupada') {
      statusBadgeText = 'Ocupada';
      statusBadgeClass = 'status-warning';
    } else if (table.status === 'cuenta') {
      statusBadgeText = 'En Cuenta';
      statusBadgeClass = 'status-info';
    }

    card.innerHTML = `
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
        ${table.status === 'libre' ? `
          <div class="table-free-info">
            <p>Mesa disponible</p>
            <small style="color: var(--text-muted);">Clic para abrir comanda</small>
          </div>
        ` : `
          <div class="table-busy-info">
            <div class="busy-stat-row">
              <span>Platillos activos:</span>
              <strong>${itemsCount} items</strong>
            </div>
            <div class="busy-stat-row">
              <span>Total acumulado:</span>
              <strong style="color: var(--primary-light);">$${total.toFixed(2)}</strong>
            </div>
            ${table.specialNotes ? `
              <div style="font-size: 0.75rem; color: #fbbf24; margin-top: 0.2rem;">
                📌 "${table.specialNotes}"
              </div>
            ` : ''}
          </div>
        `}
      </div>

      <div class="table-card-actions" onclick="event.stopPropagation()">
        ${table.status === 'libre' ? `
          <button class="btn-primary btn-block btn-sm" onclick="openTableOrderModal('${table.id}')">
            Abrir Mesa / Pedir
          </button>
        ` : `
          <button class="btn-secondary btn-sm" style="flex: 1;" onclick="openTableOrderModal('${table.id}')">
            Ver Pedido (${itemsCount})
          </button>
          <button class="btn-primary btn-sm" onclick="showReceiptModal('${table.id}')" title="Cobrar / Pre-cuenta">
            Cobrar
          </button>
        `}
      </div>
    `;

    container.appendChild(card);
  });
}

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
  document.getElementById('ticketSpecialNotes').value = table.specialNotes || '';

  const badge = document.getElementById('orderModalStatusBadge');
  badge.textContent = table.status.toUpperCase();
  badge.className = `badge status-${table.status === 'libre' ? 'optimal' : table.status === 'ocupada' ? 'warning' : 'info'}`;

  renderPosCatalog();
  renderPosTicket();

  const modal = document.getElementById('modalTableOrder');
  if (modal.showModal) modal.showModal();
}

function renderPosCatalog() {
  const grid = document.getElementById('catalogItemsGrid');
  if (!grid) return;

  const filtered = MENU_CATALOG.filter(dish => {
    return activeCatalogCategory === 'all' || dish.category === activeCatalogCategory;
  });

  grid.innerHTML = '';
  filtered.forEach(dish => {
    let canCook = true;
    let missingItem = null;

    if (dish.ingredients && dish.ingredients.length > 0) {
      for (const ing of dish.ingredients) {
        const supply = appState.inventory.find(i => i.id === ing.supplyId);
        if (!supply || supply.stock < ing.qty) {
          canCook = false;
          missingItem = supply ? supply.name : 'Insumo no encontrado';
          break;
        }
      }
    }

    const card = document.createElement('div');
    card.className = `catalog-item-card ${!canCook ? 'out-of-stock' : ''}`;
    card.onclick = () => {
      if (canCook) {
        addItemToTableOrder(dish);
      } else {
        showToast(`Stock insuficiente en inventario: ${missingItem}`, 'danger');
      }
    };

    card.innerHTML = `
      <div class="item-top">
        <span class="catalog-item-name">${dish.name}</span>
        <span class="catalog-item-cat">${dish.category}</span>
        ${!canCook ? `<span style="font-size: 0.7rem; color: #f87171; font-weight: 700; margin-top: 0.2rem;">Sin stock: ${missingItem}</span>` : ''}
      </div>
      <div class="item-bottom">
        <span class="catalog-item-price">$${dish.price.toFixed(2)}</span>
        <span class="catalog-add-btn">+</span>
      </div>
    `;

    grid.appendChild(card);
  });
}

function renderPosTicket() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  const container = document.getElementById('ticketItemsContainer');
  const emptyNotice = document.getElementById('ticketEmptyNotice');

  if (table.currentOrder.length === 0) {
    container.innerHTML = '';
    emptyNotice.style.display = 'flex';
  } else {
    emptyNotice.style.display = 'none';
    container.innerHTML = '';

    table.currentOrder.forEach((item, index) => {
      const itemRow = document.createElement('div');
      itemRow.className = 'pos-ticket-item';
      itemRow.innerHTML = `
        <div class="ticket-item-left">
          <span class="ticket-item-title">${item.name}</span>
          <span class="ticket-item-sub">$${(item.price * item.qty).toFixed(2)} ($${item.price.toFixed(2)} c/u)</span>
          <input 
            type="text" 
            placeholder="Nota cocina (ej. sin cebolla)" 
            value="${item.notes || ''}" 
            onchange="updateItemNotes(${index}, this.value)"
            style="background: transparent; border: none; border-bottom: 1px dashed rgba(255,255,255,0.2); color: #fbbf24; font-size: 0.75rem; padding: 2px 0; outline: none; margin-top: 2px;"
          >
        </div>
        <div class="ticket-qty-controls">
          <button class="btn-qty" onclick="changeOrderQty(${index}, -1)">-</button>
          <span class="qty-val">${item.qty}</span>
          <button class="btn-qty" onclick="changeOrderQty(${index}, 1)">+</button>
        </div>
      `;
      container.appendChild(itemRow);
    });
  }

  const subtotal = table.currentOrder.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const tax = subtotal * 0.16;
  const total = subtotal + tax;

  document.getElementById('ticketSubtotal').textContent = `$${subtotal.toFixed(2)}`;
  document.getElementById('ticketTax').textContent = `$${tax.toFixed(2)}`;
  document.getElementById('ticketTotal').textContent = `$${total.toFixed(2)}`;
}

function addItemToTableOrder(dish) {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  const existing = table.currentOrder.find(item => item.dishId === dish.id);
  if (existing) {
    existing.qty += 1;
  } else {
    table.currentOrder.push({
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      qty: 1,
      notes: ''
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

function sendOrderToKitchen() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (table.currentOrder.length === 0) {
    showToast('Agrega al menos un platillo o bebida a la comanda', 'warning');
    return;
  }

  table.specialNotes = document.getElementById('ticketSpecialNotes').value.trim();
  table.status = 'ocupada';

  // Descontar insumos automáticamente
  table.currentOrder.forEach(orderItem => {
    const dish = MENU_CATALOG.find(d => d.id === orderItem.dishId);
    if (dish && dish.ingredients) {
      dish.ingredients.forEach(ing => {
        const supply = appState.inventory.find(s => s.id === ing.supplyId);
        if (supply) {
          const needed = ing.qty * orderItem.qty;
          supply.stock = Math.max(0, parseFloat((supply.stock - needed).toFixed(2)));
        }
      });
    }
  });

  // Generar ticket de cocina
  const ticketId = 'TC-' + Math.floor(100 + Math.random() * 900);
  const ticketItems = table.currentOrder.map(item => ({
    name: item.name,
    qty: item.qty,
    notes: item.notes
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

  playSound('new-order');
  showToast(`¡Comanda ${ticketId} enviada a Cocina! Insumos descontados.`, 'success');

  saveToLocalStorage();
  closeModal('modalTableOrder');
  renderAll();
}

function askTableBill() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (table.currentOrder.length === 0) {
    showToast('La mesa no tiene consumos registrados', 'warning');
    return;
  }

  table.status = 'cuenta';
  saveToLocalStorage();
  closeModal('modalTableOrder');
  renderTables();
  showReceiptModal(table.id);
  showToast(`Mesa ${table.name} en estado "En Cuenta"`, 'info');
}

function payAndFreeTable() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (confirm(`¿Confirmas el cobro y liberación de ${table.name}?`)) {
    appState.kitchenTickets = appState.kitchenTickets.filter(tk => tk.tableId !== table.id || tk.status !== 'Listo');

    table.currentOrder = [];
    table.specialNotes = '';
    table.status = 'libre';

    saveToLocalStorage();
    closeModal('modalTableOrder');
    closeModal('modalReceipt');
    renderAll();
    playSound('ready');
    showToast(`Mesa ${table.name} cobrada y liberada con éxito`, 'success');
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

  const tax = subtotal * 0.16;
  const grandTotal = subtotal + tax;

  document.getElementById('rSubtotal').textContent = `$${subtotal.toFixed(2)}`;
  document.getElementById('rTax').textContent = `$${tax.toFixed(2)}`;
  document.getElementById('rTotal').textContent = `$${grandTotal.toFixed(2)}`;

  const modal = document.getElementById('modalReceipt');
  if (modal.showModal) modal.showModal();
}

// =============================================================================
// 12. GESTIÓN Y PANTALLA EN TIEMPO REAL DE COCINA (KDS - SECCIÓN 3)
// =============================================================================

function renderKitchenKDS() {
  const board = document.getElementById('kdsTicketsGrid');
  const emptyState = document.getElementById('kdsEmptyState');
  if (!board) return;

  const filter = appState.kdsFilter;
  const filtered = appState.kitchenTickets.filter(tk => {
    if (tk.status === 'Entregado') return false;
    return filter === 'all' || tk.status === filter;
  });

  const totalActive = appState.kitchenTickets.filter(t => t.status !== 'Entregado').length;
  const pendientes = appState.kitchenTickets.filter(t => t.status === 'Pendiente').length;
  const preparando = appState.kitchenTickets.filter(t => t.status === 'Preparando').length;
  const listos = appState.kitchenTickets.filter(t => t.status === 'Listo').length;

  document.getElementById('kdsCountAll').textContent = totalActive;
  document.getElementById('kdsCountPendiente').textContent = pendientes;
  document.getElementById('kdsCountPreparando').textContent = preparando;
  document.getElementById('kdsCountListo').textContent = listos;

  document.getElementById('headerCocinaStat').textContent = `${pendientes + preparando} activos`;
  const tabBadgeCocina = document.getElementById('tabBadgeCocina');
  if (tabBadgeCocina) {
    tabBadgeCocina.textContent = pendientes + preparando;
    tabBadgeCocina.style.display = (pendientes + preparando > 0) ? 'inline-block' : 'none';
  }

  board.innerHTML = '';
  if (filtered.length === 0) {
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';

    filtered.forEach(ticket => {
      const card = document.createElement('div');
      const statusLower = ticket.status.toLowerCase();
      card.className = `kds-ticket-card ticket-${statusLower}`;

      const elapsedMins = Math.floor((Date.now() - ticket.createdAt) / 60000);
      const elapsedSecs = Math.floor(((Date.now() - ticket.createdAt) % 60000) / 1000);
      const timeStr = `${String(elapsedMins).padStart(2, '0')}:${String(elapsedSecs).padStart(2, '0')}`;

      let timerClass = 'timer-normal';
      if (elapsedMins >= 15) {
        timerClass = 'timer-urgent';
      } else if (elapsedMins >= 10) {
        timerClass = 'timer-warn';
      }

      card.innerHTML = `
        <div class="kds-ticket-header">
          <div class="ticket-number-box">
            <span class="ticket-number">Ticket ${ticket.id}</span>
            <span class="ticket-table">${ticket.tableName}</span>
          </div>
          <div class="ticket-timer-wrap ${timerClass}" title="Tiempo transcurrido en cocina">
            <span>⏱️</span>
            <span>${timeStr}</span>
          </div>
        </div>

        <div class="kds-ticket-items">
          ${ticket.items.map(item => `
            <div class="kds-item-row">
              <span class="kds-item-qty">${item.qty}x</span>
              <div class="kds-item-details">
                <span class="kds-item-name">${item.name}</span>
                ${item.notes ? `<div class="kds-item-notes">📝 ${item.notes}</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>

        ${ticket.specialNotes ? `
          <div class="kds-ticket-notes">
            ⚠️ Nota: "${ticket.specialNotes}"
          </div>
        ` : ''}

        <div class="kds-ticket-footer">
          ${ticket.status === 'Pendiente' ? `
            <button class="btn-kds-action btn-kds-prepare" onclick="updateTicketStatus('${ticket.id}', 'Preparando')">
              <span>🔥 Preparando</span>
            </button>
          ` : ticket.status === 'Preparando' ? `
            <button class="btn-kds-action btn-kds-ready" onclick="updateTicketStatus('${ticket.id}', 'Listo')">
              <span>✅ Marcar como Listo</span>
            </button>
          ` : `
            <button class="btn-kds-action btn-kds-delivered" onclick="updateTicketStatus('${ticket.id}', 'Entregado')">
              <span>🍽️ Entregado al Cliente</span>
            </button>
          `}
        </div>
      `;

      board.appendChild(card);
    });
  }
}

window.updateTicketStatus = function (ticketId, newStatus) {
  const ticket = appState.kitchenTickets.find(t => t.id === ticketId);
  if (!ticket) return;

  ticket.status = newStatus;

  if (newStatus === 'Preparando') {
    playSound('click');
    showToast(`Comanda ${ticketId} puesta en preparación`, 'info');
  } else if (newStatus === 'Listo') {
    playSound('ready');
    showToast(`¡Comanda ${ticketId} lista para servir!`, 'success');
  } else if (newStatus === 'Entregado') {
    playSound('click');
    showToast(`Comanda ${ticketId} entregada y archivada`, 'info');
  }

  saveToLocalStorage();
  renderKitchenKDS();
};

// =============================================================================
// 13. GESTIÓN Y RENDERIZADO DE PEDIDOS A DOMICILIO (DELIVERY - SECCIÓN 4)
// =============================================================================

function renderDeliveries() {
  const grid = document.getElementById('deliveryOrdersGrid');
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

  document.getElementById('kpiDeliveryActivos').textContent = totalActivos;
  document.getElementById('kpiDeliveryEnCamino').textContent = enCaminoCount;
  document.getElementById('kpiDeliveryEntregados').textContent = entregadosCount;
  document.getElementById('kpiDeliveryCashTotal').textContent = `$${cashTotal.toFixed(2)}`;

  // Header metric & Tab badge
  document.getElementById('headerDeliveryStat').textContent = `${totalActivos} act.`;
  const tabBadgeDeliv = document.getElementById('tabBadgeDelivery');
  if (tabBadgeDeliv) {
    tabBadgeDeliv.textContent = totalActivos;
  }

  // Filtros pills count
  document.getElementById('dCountAll').textContent = appState.deliveries.length;
  document.getElementById('dCountListo').textContent = listosCount;
  document.getElementById('dCountCamino').textContent = enCaminoCount;
  document.getElementById('dCountEntregado').textContent = entregadosCount;

  grid.innerHTML = '';
  if (filtered.length === 0) {
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';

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

        <div class="delivery-actions-bar">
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

window.updateDeliveryStatus = function (deliveryId, newStatus) {
  const deliv = appState.deliveries.find(d => d.id === deliveryId);
  if (!deliv) return;

  deliv.status = newStatus;

  if (newStatus === 'En Camino') {
    playSound('delivery');
    showToast(`Pedido ${deliveryId} puesto en camino para entrega`, 'info');
  } else if (newStatus === 'Entregado') {
    playSound('ready');
    showToast(`¡Pedido ${deliveryId} entregado con éxito! Cobro liquidado.`, 'success');
  }

  saveToLocalStorage();
  renderDeliveries();
};

function populateDeliveryDishSelect() {
  const select = document.getElementById('delivDishSelect');
  if (!select) return;

  select.innerHTML = MENU_CATALOG.map(d => `
    <option value="${d.id}">${d.name} - $${d.price.toFixed(2)}</option>
  `).join('');
}

function addDishToDeliveryHandler() {
  const select = document.getElementById('delivDishSelect');
  const qtyInput = document.getElementById('delivDishQty');
  const dishId = select.value;
  const qty = parseInt(qtyInput.value, 10) || 1;

  const dish = MENU_CATALOG.find(d => d.id === dishId);
  if (!dish) return;

  const existing = appState.newDeliveryTempItems.find(i => i.dishId === dish.id);
  if (existing) {
    existing.qty += qty;
  } else {
    appState.newDeliveryTempItems.push({
      dishId: dish.id,
      name: dish.name,
      price: dish.price,
      qty
    });
  }

  updateDeliverySummaryDisplay();
  playSound('click');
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
      <div style="display: flex; justify-content: space-between; align-items: center; font-size: 0.825rem; margin-bottom: 4px;">
        <span>${item.qty}x ${item.name}</span>
        <div>
          <strong style="margin-right: 8px;">$${sub.toFixed(2)}</strong>
          <button type="button" onclick="removeTempDeliveryItem(${idx})" style="background: none; border: none; color: #f87171; cursor: pointer;">&times;</button>
        </div>
      </div>
    `;
  }).join('');

  totalDisplay.textContent = `$${total.toFixed(2)}`;
}

window.removeTempDeliveryItem = function (index) {
  appState.newDeliveryTempItems.splice(index, 1);
  updateDeliverySummaryDisplay();
};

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

  const total = appState.newDeliveryTempItems.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const delivId = 'DEL-' + Math.floor(200 + Math.random() * 800);

  // Descontar inventario
  appState.newDeliveryTempItems.forEach(item => {
    const dish = MENU_CATALOG.find(d => d.id === item.dishId);
    if (dish && dish.ingredients) {
      dish.ingredients.forEach(ing => {
        const supply = appState.inventory.find(s => s.id === ing.supplyId);
        if (supply) {
          supply.stock = Math.max(0, parseFloat((supply.stock - ing.qty * item.qty).toFixed(2)));
        }
      });
    }
  });

  const newDelivery = {
    id: delivId,
    client,
    phone,
    address,
    items: [...appState.newDeliveryTempItems],
    paymentMethod,
    cashChangeNote,
    notes,
    status: 'Listo',
    createdAt: Date.now(),
    total
  };

  appState.deliveries.unshift(newDelivery);

  // También agregarlo al comendero de cocina como ticket para llevar
  const kitchenTicket = {
    id: 'TC-D' + delivId.slice(-3),
    tableId: 'delivery',
    tableName: `🛵 Delivery #${delivId} (${client})`,
    status: 'Pendiente',
    items: newDelivery.items.map(i => ({ name: i.name, qty: i.qty, notes: 'Para llevar' })),
    specialNotes: `Dirección: ${address}`,
    createdAt: Date.now()
  };
  appState.kitchenTickets.unshift(kitchenTicket);

  appState.newDeliveryTempItems = [];
  document.getElementById('formNewDelivery').reset();
  updateDeliverySummaryDisplay();

  saveToLocalStorage();
  closeModal('modalNewDelivery');
  renderAll();

  playSound('new-order');
  showToast(`Pedido a domicilio ${delivId} registrado y enviado a cocina`, 'success');
}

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

function setupTabs() {
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabPanes = document.querySelectorAll('.tab-pane');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-tab');

      tabButtons.forEach(b => b.classList.remove('active'));
      tabPanes.forEach(p => p.classList.remove('active'));

      btn.classList.add('active');
      const targetPane = document.getElementById(targetId);
      if (targetPane) targetPane.classList.add('active');

      playSound('click');
    });
  });
}

function setupModals() {
  // Modal Insumo
  document.getElementById('btnOpenNewSupplyModal')?.addEventListener('click', () => {
    document.getElementById('modalSupplyTitle').textContent = 'Registrar Nuevo Insumo';
    document.getElementById('formSupply').reset();
    document.getElementById('supplyId').value = '';
    const modal = document.getElementById('modalSupply');
    if (modal.showModal) modal.showModal();
  });

  document.getElementById('btnCloseSupplyModal')?.addEventListener('click', () => closeModal('modalSupply'));
  document.getElementById('btnCancelSupplyModal')?.addEventListener('click', () => closeModal('modalSupply'));
  document.getElementById('formSupply')?.addEventListener('submit', saveSupplyHandler);

  // Modal Pedido / POS
  document.getElementById('btnCloseOrderModal')?.addEventListener('click', () => closeModal('modalTableOrder'));
  document.getElementById('btnSendToKitchen')?.addEventListener('click', sendOrderToKitchen);
  document.getElementById('btnAskBill')?.addEventListener('click', askTableBill);
  document.getElementById('btnCloseAndPayTable')?.addEventListener('click', payAndFreeTable);

  // Modal Nueva Mesa
  document.getElementById('btnOpenNewTableModal')?.addEventListener('click', () => {
    document.getElementById('formNewTable').reset();
    const modal = document.getElementById('modalNewTable');
    if (modal.showModal) modal.showModal();
  });
  document.getElementById('btnCloseTableModal')?.addEventListener('click', () => closeModal('modalNewTable'));
  document.getElementById('btnCancelNewTable')?.addEventListener('click', () => closeModal('modalNewTable'));
  document.getElementById('formNewTable')?.addEventListener('submit', saveNewTableHandler);

  // Modal Delivery
  document.getElementById('btnOpenNewDeliveryModal')?.addEventListener('click', () => {
    document.getElementById('formNewDelivery').reset();
    appState.newDeliveryTempItems = [];
    populateDeliveryDishSelect();
    updateDeliverySummaryDisplay();
    const modal = document.getElementById('modalNewDelivery');
    if (modal.showModal) modal.showModal();
  });
  document.getElementById('btnCloseDeliveryModal')?.addEventListener('click', () => closeModal('modalNewDelivery'));
  document.getElementById('btnCancelDeliveryModal')?.addEventListener('click', () => closeModal('modalNewDelivery'));
  document.getElementById('btnAddDishToDelivery')?.addEventListener('click', addDishToDeliveryHandler);
  document.getElementById('formNewDelivery')?.addEventListener('submit', saveNewDeliveryHandler);

  // Modal Recibo
  document.getElementById('btnCloseReceipt')?.addEventListener('click', () => closeModal('modalReceipt'));
  document.getElementById('btnPrintReceipt')?.addEventListener('click', () => {
    window.print();
  });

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
  // Autenticación
  document.getElementById('formLogin')?.addEventListener('submit', handleFormLogin);
  document.getElementById('btnLogout')?.addEventListener('click', logout);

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
    document.getElementById('tabBtnMesas')?.click();
  });
  document.getElementById('metricCocina')?.addEventListener('click', () => {
    document.getElementById('tabBtnCocina')?.click();
  });
  document.getElementById('metricDelivery')?.addEventListener('click', () => {
    document.getElementById('tabBtnDelivery')?.click();
  });
  document.getElementById('metricAlertas')?.addEventListener('click', () => {
    document.getElementById('tabBtnInventario')?.click();
  });
}

// =============================================================================
// 17. RELOJ EN VIVO Y ACTUALIZADOR DE TIEMPOS DE COCINA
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
// 18. RENDERIZADO GLOBAL E INICIALIZACIÓN
// =============================================================================

function renderAll() {
  renderInventory();
  renderTables();
  renderKitchenKDS();
  renderDeliveries();
}

document.addEventListener('DOMContentLoaded', () => {
  loadState();
  setupTabs();
  setupModals();
  setupFiltersAndEvents();
  applyUserSession();
  startLiveTimers();
  console.log('🍽️ TerrazaControl v2 (Roles & Delivery) inicializado correctamente.');
});

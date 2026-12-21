/**
 * TERRAZACONTROL - SISTEMA DE GESTIÓN GASTRONÓMICA & ROLES
 * Lógica de negocio, autenticación por perfiles, control de acceso RBAC,
 * módulo de pedidos a domicilio (Delivery), inventario, POS y KDS de cocina.
 */

// =============================================================================
// ALMACENAMIENTO SEGURO Y CONFIRMACIONES DENTRO DE LA PÁGINA
// Algunos navegadores o marcos (como una página de Claude) bloquean localStorage
// o los cuadros confirm(). Aquí se usa un respaldo en memoria y un diálogo propio.
// =============================================================================

(function ensureSafeStorage() {
  try {
    const testKey = '__terraza_storage_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
  } catch (err) {
    const memory = {};
    const fallback = {
      getItem: k => (Object.prototype.hasOwnProperty.call(memory, k) ? memory[k] : null),
      setItem: (k, v) => { memory[k] = String(v); },
      removeItem: k => { delete memory[k]; },
      clear: () => { Object.keys(memory).forEach(k => delete memory[k]); },
      key: i => Object.keys(memory)[i] ?? null,
      get length() { return Object.keys(memory).length; }
    };
    try {
      Object.defineProperty(window, 'localStorage', { value: fallback, configurable: true });
    } catch (e2) {
      console.warn('No se pudo activar el almacenamiento de respaldo:', e2);
    }
    console.warn('localStorage no disponible: los datos se guardarán solo mientras la página esté abierta.');
  }
})();

function askChoice(message, choices, title = 'Confirmar') {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-modal';
    dialog.innerHTML = `
      <div class="modal-card" style="max-width: 460px;">
        <div class="modal-header"><h3 class="choice-title"></h3></div>
        <p class="confirm-message" style="white-space: pre-line; margin: 1rem 1.5rem; line-height: 1.5;"></p>
        <div class="modal-footer" style="flex-wrap: wrap; gap: 0.5rem;"></div>
      </div>
    `;
    dialog.querySelector('.choice-title').textContent = title;
    dialog.querySelector('.confirm-message').textContent = message;
    const footer = dialog.querySelector('.modal-footer');
    choices.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = c.primary ? 'btn-primary' : 'btn-secondary';
      btn.dataset.answer = String(i);
      btn.textContent = c.label;
      footer.appendChild(btn);
    });
    const cancelValue = choices.find(c => c.cancel)?.value ?? null;
    let answered = false;
    const finish = value => {
      if (answered) return;
      answered = true;
      if (dialog.open && dialog.close) dialog.close();
      releaseToastContainer(dialog);
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('click', e => {
      const btn = e.target.closest('[data-answer]');
      if (btn) finish(choices[Number(btn.dataset.answer)].value);
    });
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(cancelValue); });
    document.body.appendChild(dialog);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    (footer.querySelector('.btn-primary') || footer.querySelector('button'))?.focus();
  });
}
window.askChoice = askChoice;

function askConfirm(message, acceptLabel = 'Aceptar') {
  return askChoice(message, [
    { value: false, label: 'Cancelar', cancel: true },
    { value: true, label: acceptLabel, primary: true }
  ]);
}
window.askConfirm = askConfirm;

// =============================================================================
// 1. CONFIGURACIÓN DE ROLES Y CREDENCIALES DEL SISTEMA
// =============================================================================

const SYSTEM_ROLES = {
  admin: {
    pin: '1234',
    name: 'Administrador',
    role: 'admin',
    title: 'Administrador',
    avatar: '👑',
    allowedTabs: ['tab-dashboard', 'tab-inventario', 'tab-mesas', 'tab-cocina', 'tab-delivery', 'tab-caja', 'tab-configuracion'],
    homeTab: 'tab-dashboard',
    badgeClass: 'role-badge-admin'
  },
  mesero: {
    pin: '1111',
    name: 'Mesero',
    role: 'mesero',
    title: 'Mesero',
    avatar: '🤵',
    allowedTabs: ['tab-mesas'],
    homeTab: 'tab-mesas',
    badgeClass: 'role-badge-mesero'
  },
  cocina: {
    pin: '2222',
    name: 'Cocina',
    role: 'cocina',
    title: 'Cocina',
    avatar: '👨‍🍳',
    allowedTabs: ['tab-cocina'],
    homeTab: 'tab-cocina',
    badgeClass: 'role-badge-cocina'
  },
  repartidor: {
    pin: '3333',
    name: 'Repartidor',
    role: 'repartidor',
    title: 'Repartidor',
    avatar: '🛵',
    allowedTabs: ['tab-delivery'],
    homeTab: 'tab-delivery',
    badgeClass: 'role-badge-repartidor'
  }
};

// =============================================================================
// 2. CATEGORÍAS INICIALES Y HUELLAS DE LOS DATOS DE EJEMPLO
// =============================================================================

const DEFAULT_INVENTORY_CATEGORIES = [
  'Bebidas',
  'Menú del Día',
  'Desechables',
  'Insumos/Cocina'
];

// Versiones anteriores de la app cargaban datos de ejemplo. Ya no se cargan, pero pueden seguir
// guardados en algún equipo. Estas huellas (código + nombre exacto) sirven para reconocerlos y
// quitarlos sin tocar nada real: si el código coincide pero el nombre no, el registro es tuyo.
const SAMPLE_DATA = {
  inventory: {
    ins_1: 'Cerveza Corona Extra 355ml', ins_2: 'Refresco Cola Vidrio 355ml', ins_3: 'Agua Mineral Manantial 500ml',
    ins_4: 'Limonada Natural Mineral', ins_5: 'Mezcalina Artesanal con Cítricos', ins_6: 'Margarita Clásica de Tequila',
    ins_7: 'Hamburguesa Clásica Angus con Papas', ins_8: 'Burger Doble Tocino & Cheddar', ins_9: 'Tacos de Ribeye Angus (3 pzas)',
    ins_10: 'Filete de Salmón al Eneldo con Puré', ins_11: 'Crema Poblana y Medallón de Res', ins_12: 'Guacamole Tradicional con Totopos',
    ins_13: 'Caja Térmica para Alimentos', ins_14: 'Bolsa Kraft con Asas para Reparto', ins_15: 'Set de Cubiertos Biodegradables y Servilleta',
    ins_16: 'Vaso Térmico con Tapa para Bebidas', ins_17: 'Pimentón Dulce en Polvo', ins_18: 'Carne Angus Patties 200g (Patties Crudos)',
    ins_19: 'Pan Brioche Artesanal (Paquete)', ins_20: 'Queso Cheddar Madurado', ins_21: 'Aguacate Hass de Michoacán',
    ins_22: 'Pechuga de Pollo Fresca', ins_23: 'Aceite de Oliva Extra Virgen', ins_24: 'Sal Marina Fina'
  },
  kitchenTickets: { 'TC-101': 'tbl_1', 'TC-102': 'tbl_5', 'TC-103': 'tbl_9' },
  deliveries: { 'DEL-201': 'Andrea Morales', 'DEL-202': 'Roberto Hernández', 'DEL-203': 'Valeria Sotomayor' },
  salesHistory: { 'SALE-1001': '#TC-Mesa3-812', 'SALE-1002': '#DEL-203', 'SALE-1003': '#TC-Mesa5-341' },
  dailyExpenses: {
    'EXP-101': 'Compra de Jitomate, Cebolla y Aguacate Hass',
    'EXP-102': 'Corte de Ribeye Angus Fresco (3 kg)',
    'EXP-103': 'Bolsas para empaque delivery y servilletas'
  },
  tableNotes: ['Mesa celebrando aniversario', 'Pidieron cuenta dividida', 'Cliente con prisa'],
  clients: { '55-4123-9876': 'Andrea Morales', '55-8910-3321': 'Roberto Hernández', '55-2244-6688': 'Valeria Sotomayor' }
};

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

// =============================================================================
// 3. ESTADO GLOBAL DE LA APLICACIÓN
// =============================================================================

const STORAGE_KEY = 'terraza_control_v2_store';

const DEFAULT_SETTINGS = {
  businessName: 'TerrazaControl',
  businessTagline: '',
  businessTaxId: '',
  businessAddress: '',
  businessPhone: '',
  businessCity: '',
  receiptFooter: '¡Muchas gracias por su visita!',
  taxRate: 19, // IVA en Colombia
  taxAppliesTo: 'card', // 'card' (solo tarjeta) | 'all' (todos los pagos) | 'none'
  cashFloat: 0, // Base de caja: efectivo con el que se abre el turno
  qrImageUrl: '', // enlace a una imagen del QR (la foto subida se guarda aparte)
  bankName: '',
  accountOwner: '',
  bankClabe: ''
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
  dailyMenu: [], // Platos especiales del Menú del Día con control de porciones en tiempo real
  wasteLogs: [], // Bitácora de mermas y consumos de cocina
  stockMovements: [], // Historial de movimientos de inventario (entradas, salidas, ajustes)
  rolePins: {}, // PIN personalizados por rol (si no hay, se usa el PIN de fábrica)
  folioCounters: {}, // Último número usado por tipo de folio (TC, DEL, COM)
  suppliers: [], // Proveedores: { id, name, phone, notes }
  drivers: [], // Repartidores: { id, name }
  purchases: [], // Compras recibidas: { id, folio, supplierId, supplierName, timestamp, items, total, ... }
  plannedPurchases: {}, // Lo que el pronóstico agregó a la lista de compras: { idProducto: cantidad }
  dataReset: { at: 0 }, // Última vez que se empezó de cero: { at, kind }
  employees: [] // Cuentas del equipo: { id, name, role, pin, active, createdAt }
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
// PIN DE ACCESO POR ROL (EDITABLES POR EL ADMINISTRADOR)
// =============================================================================

const PIN_PATTERN = /^\d{4,8}$/;
// El administrador entra con su PIN; el resto del equipo, cada uno con su propia cuenta
const PIN_FIELDS = [
  { role: 'admin', input: 'pinNewAdmin', state: 'pinStateAdmin' }
];

function getRolePin(roleKey) {
  const custom = appState.rolePins ? appState.rolePins[roleKey] : null;
  if (typeof custom === 'string' && PIN_PATTERN.test(custom)) return custom;
  return SYSTEM_ROLES[roleKey] ? SYSTEM_ROLES[roleKey].pin : null;
}

function isUsingFactoryPin(roleKey) {
  return getRolePin(roleKey) === (SYSTEM_ROLES[roleKey] && SYSTEM_ROLES[roleKey].pin);
}

function renderRolePinsConfig() {
  let factoryCount = 0;
  PIN_FIELDS.forEach(f => {
    const factory = isUsingFactoryPin(f.role);
    if (factory) factoryCount++;
    const stateEl = document.getElementById(f.state);
    if (stateEl) { stateEl.textContent = factory ? '⚠️ PIN de fábrica' : '✓ personalizado'; stateEl.className = 'field-hint ' + (factory ? 'pin-state-factory' : 'pin-state-ok'); }
  });
  const alertBox = document.getElementById('configPinAlert');
  if (alertBox) {
    alertBox.hidden = factoryCount === 0;
    const txt = document.getElementById('configPinAlertText');
    if (txt) txt.textContent = factoryCount
      ? 'Tu cuenta de administrador sigue con el PIN que trae la app. Cualquiera que lo conozca puede entrar. Cámbialo por uno tuyo.'
      : '';
  }
  const active = activeEmployees().length;
  const pill = document.getElementById('pinsStatusPill');
  if (pill) {
    pill.textContent = factoryCount > 0 ? 'PIN de fábrica' : `${active} ${active === 1 ? 'empleado' : 'empleados'}`;
    pill.classList.toggle('status-warning', factoryCount > 0);
    pill.classList.toggle('status-optimal', factoryCount === 0);
  }
  renderEmployeesConfig();
}

// ---------------------------------------------------------------- Cuentas de empleados
const EMPLOYEE_ROLES = ['mesero', 'cocina', 'repartidor', 'admin'];

// Las cuentas borradas se guardan como borradas (sin PIN) para que el otro equipo no las devuelva
function getEmployees() {
  return (Array.isArray(appState.employees) ? appState.employees : []).filter(e => e && !e.deletedAt);
}

function activeEmployees() {
  return getEmployees().filter(e => e.active !== false && SYSTEM_ROLES[e.role]);
}

function getEmployee(id) {
  return getEmployees().find(e => e.id === id) || null;
}

// La sesión de un empleado: los permisos de su rol con su nombre
function employeeUser(emp) {
  return Object.assign({}, SYSTEM_ROLES[emp.role], { name: emp.name, employeeId: emp.id });
}

// 'admin' es la cuenta del administrador; 'emp:<id>' la de un empleado
function userFromSessionKey(key) {
  if (key === 'admin') return SYSTEM_ROLES.admin;
  if (typeof key === 'string' && key.startsWith('emp:')) {
    const emp = getEmployee(key.slice(4));
    if (emp && emp.active !== false && SYSTEM_ROLES[emp.role]) return employeeUser(emp);
  }
  return null;
}

function sessionKeyOf(user) {
  return user && user.employeeId ? 'emp:' + user.employeeId : 'admin';
}

// Quién hizo algo, para guardarlo en ventas, pedidos, domicilios y gastos
function currentUserRef() {
  const u = appState.currentUser;
  return u ? { id: u.employeeId || 'admin', name: u.name } : { id: 'admin', name: 'Administrador' };
}

function userLabel(u) {
  if (!u) return 'Administrador';
  return u.name && u.name !== u.title ? `${u.name} (${u.title})` : (u.title || u.name);
}

function renderEmployeesConfig() {
  const list = document.getElementById('employeesList');
  if (!list) return;
  const emps = getEmployees().slice().sort((a, b) => (a.active === false) - (b.active === false) || EMPLOYEE_ROLES.indexOf(a.role) - EMPLOYEE_ROLES.indexOf(b.role) || String(a.name).localeCompare(String(b.name), 'es'));
  if (!emps.length) {
    list.innerHTML = '<p class="employees-empty">Todavía no hay cuentas. Mientras tanto, solo tú puedes entrar.</p>';
    return;
  }
  list.innerHTML = emps.map(e => {
    const role = SYSTEM_ROLES[e.role] || {};
    const off = e.active === false;
    return `
      <div class="employee-row${off ? ' is-off' : ''}">
        <span class="employee-avatar" aria-hidden="true">${role.avatar || '👤'}</span>
        <span class="employee-info">
          <strong>${escapeHtml(e.name)}</strong>
          <small>${escapeHtml(role.title || e.role)}${off ? ' · desactivado' : ''}</small>
        </span>
        <span class="employee-actions">
          <button type="button" class="btn-secondary btn-sm" data-emp-edit="${escapeHtml(e.id)}" aria-label="Editar a ${escapeHtml(e.name)}">Editar</button>
          <button type="button" class="btn-secondary btn-sm" data-emp-toggle="${escapeHtml(e.id)}">${off ? 'Activar' : 'Desactivar'}</button>
          <button type="button" class="btn-danger-outline btn-sm" data-emp-delete="${escapeHtml(e.id)}" aria-label="Borrar a ${escapeHtml(e.name)}">Borrar</button>
        </span>
      </div>`;
  }).join('');
}

function employeeFormError(msg, fieldId) {
  const el = document.getElementById('empFormError');
  if (el) { el.textContent = msg || ''; el.hidden = !msg; }
  if (fieldId) document.getElementById(fieldId)?.focus();
}

function resetEmployeeForm() {
  const form = document.getElementById('formEmployee');
  if (form) form.reset();
  const idEl = document.getElementById('empEditId');
  if (idEl) idEl.value = '';
  const submit = document.getElementById('btnSaveEmployee');
  if (submit) submit.textContent = 'Agregar empleado';
  const cancel = document.getElementById('btnCancelEmployeeEdit');
  if (cancel) cancel.hidden = true;
  const pinLabel = document.getElementById('empPinLabel');
  if (pinLabel) pinLabel.textContent = 'PIN (4 a 8 números)';
  const title = document.getElementById('employeeFormTitle');
  if (title) title.textContent = 'Agregar un empleado';
  employeeFormError('');
}

function saveEmployeeHandler(e) {
  if (e) e.preventDefault();
  if (!isAdminUser()) { showToast('Solo el administrador puede crear cuentas.', 'warning'); return; }
  const editId = (document.getElementById('empEditId')?.value || '').trim();
  const name = (document.getElementById('empName')?.value || '').trim().replace(/\s+/g, ' ');
  const role = document.getElementById('empRole')?.value || 'mesero';
  const pin = (document.getElementById('empPin')?.value || '').trim();
  if (!name) { employeeFormError('Escribe el nombre del empleado.', 'empName'); return; }
  if (name.length > 40) { employeeFormError('El nombre puede tener hasta 40 letras.', 'empName'); return; }
  if (!EMPLOYEE_ROLES.includes(role)) { employeeFormError('Elige el rol.', 'empRole'); return; }
  const clash = getEmployees().find(x => x.id !== editId && x.active !== false && String(x.name).toLowerCase() === name.toLowerCase());
  if (clash || name.toLowerCase() === 'administrador') { employeeFormError('Ya hay una cuenta con ese nombre. Agrega el apellido o una inicial.', 'empName'); return; }
  if (!editId && !PIN_PATTERN.test(pin)) { employeeFormError('El PIN debe tener de 4 a 8 números.', 'empPin'); return; }
  if (editId && pin && !PIN_PATTERN.test(pin)) { employeeFormError('El PIN debe tener de 4 a 8 números, o déjalo vacío para no cambiarlo.', 'empPin'); return; }

  if (!Array.isArray(appState.employees)) appState.employees = [];
  if (editId) {
    const emp = getEmployee(editId);
    if (!emp) { employeeFormError('Esa cuenta ya no existe.'); return; }
    emp.name = name;
    emp.role = role;
    if (pin) emp.pin = pin;
    emp.updatedAt = Date.now();
    showToast(`Guardé los cambios de ${(name)}.`, 'success');
  } else {
    appState.employees.push({ id: 'emp_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, role, pin, active: true, createdAt: Date.now() });
    showToast(`Listo: ${(name)} ya puede entrar con su PIN.`, 'success');
  }
  saveToLocalStorage();
  resetEmployeeForm();
  renderRolePinsConfig();
  renderLoginAccounts();
}
window.saveEmployeeHandler = saveEmployeeHandler;

function startEditEmployee(id) {
  const emp = getEmployee(id);
  if (!emp) return;
  document.getElementById('empEditId').value = emp.id;
  document.getElementById('empName').value = emp.name;
  document.getElementById('empRole').value = emp.role;
  document.getElementById('empPin').value = '';
  document.getElementById('empPinLabel').textContent = 'PIN nuevo (vacío = no cambia)';
  document.getElementById('btnSaveEmployee').textContent = 'Guardar cambios';
  document.getElementById('btnCancelEmployeeEdit').hidden = false;
  const title = document.getElementById('employeeFormTitle');
  if (title) title.textContent = `Editar a ${emp.name}`;
  employeeFormError('');
  document.getElementById('formEmployee')?.scrollIntoView({ block: 'center' });
  document.getElementById('empName').focus();
}

async function toggleEmployee(id) {
  const emp = getEmployee(id);
  if (!emp || !isAdminUser()) return;
  if (emp.active !== false) {
    const okOff = await askConfirm(`¿Desactivar a ${emp.name}? Ya no podrá entrar. Sus ventas y su historial se quedan.`, 'Desactivar');
    if (!okOff) return;
    emp.active = false;
  } else {
    emp.active = true;
  }
  emp.updatedAt = Date.now();
  saveToLocalStorage();
  renderRolePinsConfig();
  renderLoginAccounts();
  showToast(emp.active ? `${(emp.name)} puede entrar otra vez.` : `${(emp.name)} ya no puede entrar.`, 'info');
}

async function deleteEmployee(id) {
  const emp = getEmployee(id);
  if (!emp || !isAdminUser()) return;
  const okDel = await askConfirm(`¿Borrar la cuenta de ${emp.name}? Ya no podrá entrar. Sus ventas se quedan con su nombre. Si solo es por un tiempo, mejor desactívala.`, 'Borrar cuenta');
  if (!okDel) return;
  emp.deletedAt = Date.now();
  emp.updatedAt = emp.deletedAt;
  emp.active = false;
  emp.pin = '';
  if (document.getElementById('empEditId')?.value === id) resetEmployeeForm();
  saveToLocalStorage();
  renderRolePinsConfig();
  renderLoginAccounts();
  showToast(`Borré la cuenta de ${(emp.name)}.`, 'info');
}

function setupEmployeeControls() {
  document.getElementById('formEmployee')?.addEventListener('submit', saveEmployeeHandler);
  document.getElementById('btnCancelEmployeeEdit')?.addEventListener('click', resetEmployeeForm);
  document.getElementById('employeesList')?.addEventListener('click', ev => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.empEdit) startEditEmployee(b.dataset.empEdit);
    else if (b.dataset.empToggle) toggleEmployee(b.dataset.empToggle);
    else if (b.dataset.empDelete) deleteEmployee(b.dataset.empDelete);
  });
  ['empName', 'empPin', 'empRole'].forEach(id => document.getElementById(id)?.addEventListener('input', () => employeeFormError('')));
}

function saveRolePinsHandler(e) {
  if (e) e.preventDefault();
  if (!appState.currentUser || appState.currentUser.role !== 'admin') {
    showToast('Solo el administrador puede cambiar los PIN.', 'danger');
    return;
  }

  const currentInput = document.getElementById('pinCurrentAdmin');
  const currentPin = currentInput ? currentInput.value.trim() : '';
  if (currentPin !== getRolePin('admin')) {
    showToast('Tu PIN actual de administrador no es correcto.', 'danger');
    if (currentInput) { currentInput.focus(); currentInput.select(); }
    return;
  }

  const changes = {};
  for (const f of PIN_FIELDS) {
    const input = document.getElementById(f.input);
    const value = input ? input.value.trim() : '';
    if (!value) continue;
    if (!PIN_PATTERN.test(value)) {
      showToast(`El PIN de ${SYSTEM_ROLES[f.role].title} debe tener de 4 a 8 números.`, 'warning');
      if (input) input.focus();
      return;
    }
    changes[f.role] = value;
  }

  if (Object.keys(changes).length === 0) {
    showToast('Escribe al menos un PIN nuevo para guardar.', 'warning');
    return;
  }

  appState.rolePins = Object.assign({}, appState.rolePins || {}, changes);
  saveToLocalStorage();

  PIN_FIELDS.forEach(f => { const el = document.getElementById(f.input); if (el) el.value = ''; });
  if (currentInput) currentInput.value = '';
  renderRolePinsConfig();

  const names = Object.keys(changes).map(r => SYSTEM_ROLES[r].title).join(', ');
  playSound('ready');
  showToast(`PIN actualizado: ${names}. Úsalo la próxima vez que entres.`, 'success');
}
window.saveRolePinsHandler = saveRolePinsHandler;

// =============================================================================
// SINCRONIZACIÓN ENTRE EQUIPOS (BASE DE DATOS DE LA PÁGINA DE CLAUDE)
// Los datos siguen guardándose en este navegador y, si la página tiene base de
// datos, se suben a la nube y se bajan los cambios hechos en tus otros equipos.
// =============================================================================

const CLOUD_COLLECTION = 'terraza';
const CLOUD_FIELDS = ['inventory', 'tables', 'kitchenTickets', 'deliveries', 'salesHistory', 'dailyExpenses',
  'monthlyClosuresHistory', 'soundEnabled', 'settings', 'inventoryCategories', 'readyTablesToServe', 'dailyMenu',
  'wasteLogs', 'stockMovements', 'rolePins', 'folioCounters', 'suppliers', 'purchases', 'plannedPurchases', 'drivers', 'dataReset', 'employees'];
const CLOUD_CHUNK = 180000; // caracteres por documento (cada documento admite hasta 256 KiB)
const CLOUD_SYNCED_KEY = 'terraza_cloud_synced_hashes';
const DEVICE_ID_KEY = 'terraza_device_id';

const cloudSync = {
  db: null,
  status: 'connecting', // connecting | online | offline | local | paused
  ready: false,
  pushing: false,
  pushQueued: false,
  lastSync: null,
  synced: {},          // clave -> hash de lo último que coincidió con la nube
  remote: {},          // clave -> { hash, json, device, updatedAt }
  pendingRemote: null, // cambios remotos esperando a que se cierre un diálogo
  deviceId: null,
  timer: null
};

function cloudHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + ':' + str.length;
}

function getDeviceId() {
  let id = null;
  try { id = localStorage.getItem(DEVICE_ID_KEY); } catch (e) {}
  if (!id) {
    id = 'dev-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try { localStorage.setItem(DEVICE_ID_KEY, id); } catch (e) {}
  }
  return id;
}

function loadSyncedHashes() {
  try { return JSON.parse(localStorage.getItem(CLOUD_SYNCED_KEY) || '{}') || {}; } catch (e) { return {}; }
}

function saveSyncedHashes() {
  try { localStorage.setItem(CLOUD_SYNCED_KEY, JSON.stringify(cloudSync.synced)); } catch (e) {}
}

// Valores locales que se comparten, cada uno como texto JSON
function collectLocalCloudValues() {
  const out = {};
  let store = {};
  try { store = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) { store = {}; }
  CLOUD_FIELDS.forEach(f => {
    if (Object.prototype.hasOwnProperty.call(store, f)) out['store.' + f] = JSON.stringify(store[f]);
  });
  const crm = localStorage.getItem('clientesDomicilio');
  out.crm = crm === null ? 'null' : crm;
  out.qr = JSON.stringify(localStorage.getItem('terraza_qr_base64'));
  return out;
}

function applyCloudValuesLocally(values) {
  let store = {};
  try { store = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) { store = {}; }
  Object.keys(values).forEach(key => {
    let parsed;
    try { parsed = JSON.parse(values[key]); } catch (e) { return; }
    if (key.startsWith('store.')) {
      store[key.slice(6)] = parsed;
    } else if (key === 'crm') {
      if (parsed === null) localStorage.removeItem('clientesDomicilio');
      else localStorage.setItem('clientesDomicilio', values[key]);
    } else if (key === 'qr') {
      if (parsed === null) localStorage.removeItem('terraza_qr_base64');
      else localStorage.setItem('terraza_qr_base64', String(parsed));
    }
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  loadState();
  applyUserSession();
  renderAll();
}

function updateSyncStatusUI() {
  const map = {
    connecting: ['Conectando…', 'status-warning', 'Buscando la base de datos de la página.'],
    online: ['Sincronizado', 'status-optimal', 'Tus datos se comparten entre los equipos donde abras esta página.'],
    offline: ['Sin conexión', 'status-warning', 'No se pudo llegar a la nube. Los cambios quedan en este equipo y se suben al volver la conexión.'],
    local: ['Solo este equipo', 'status-danger', 'Aquí no hay base de datos disponible: los datos se guardan solo en este navegador.'],
    paused: ['En pausa', 'status-warning', 'Elegiste decidir después. Los datos de este equipo no se comparten hasta que sincronices.']
  };
  const [label, cls, desc] = map[cloudSync.status] || map.connecting;
  const pill = document.getElementById('syncStatusPill');
  if (pill) {
    pill.textContent = label;
    pill.classList.remove('status-optimal', 'status-warning', 'status-danger');
    pill.classList.add(cls);
  }
  const text = document.getElementById('syncStatusText');
  if (text) {
    const when = cloudSync.lastSync ? ` Última sincronización: ${new Date(cloudSync.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` : '';
    text.textContent = desc + when;
  }
  const btnNow = document.getElementById('btnSyncNow');
  if (btnNow) btnNow.disabled = !cloudSync.db;
}

function readCloudSnapshot(snap) {
  const docs = {};
  snap.docs.forEach(d => { docs[d.id] = d.data() || {}; });
  const values = {};
  Object.keys(docs).forEach(id => {
    if (id.includes('~p')) return;
    const head = docs[id];
    let json = null;
    if (head.parts > 0) {
      let s = '';
      for (let i = 0; i < head.parts; i++) {
        const part = docs[`${id}~p${i}`];
        if (!part || part.hash !== head.hash || typeof part.s !== 'string') { s = null; break; }
        s += part.s;
      }
      json = s;
    } else if (typeof head.json === 'string') {
      json = head.json;
    }
    if (json === null || cloudHash(json) !== head.hash) return; // escritura a medias: esperar
    values[id] = { hash: head.hash, json, device: head.device, updatedAt: head.updatedAt, parts: head.parts || 0, epoch: Number(head.epoch) || 0 };
  });
  return values;
}

async function writeCloudValue(key, json) {
  const col = cloudSync.db.collection(CLOUD_COLLECTION);
  const hash = cloudHash(json);
  const prev = cloudSync.remote[key];
  const prevParts = prev && prev.parts ? prev.parts : 0;
  let parts = 0;
  if (json.length > CLOUD_CHUNK) {
    parts = Math.ceil(json.length / CLOUD_CHUNK);
    for (let i = 0; i < parts; i++) {
      await col.doc(`${key}~p${i}`).set({ s: json.slice(i * CLOUD_CHUNK, (i + 1) * CLOUD_CHUNK), hash });
    }
  }
  const head = { parts, hash, device: cloudSync.deviceId, updatedAt: Date.now(), epoch: getDataResetAt() };
  if (!parts) head.json = json;
  await col.doc(key).set(head);
  for (let i = parts; i < prevParts; i++) {
    try { await col.doc(`${key}~p${i}`).delete(); } catch (e) {}
  }
  cloudSync.remote[key] = { hash, json, device: cloudSync.deviceId, updatedAt: head.updatedAt, parts, epoch: head.epoch };
  cloudSync.synced[key] = hash;
}

async function pushLocalChanges(force = false) {
  if (!cloudSync.db || !cloudSync.ready || cloudSync.status === 'paused') return;
  if (cloudSync.pushing) { cloudSync.pushQueued = true; return; }
  cloudSync.pushing = true;
  try {
    adoptRemoteResetIfNewer();
    const local = collectLocalCloudValues();
    const localAt = getDataResetAt();
    let wrote = 0;
    // Primero la marca de "empezar de cero", para que el otro equipo la vea antes que los datos
    const orderedKeys = Object.keys(local).sort((a, b) => (b === 'store.dataReset') - (a === 'store.dataReset'));
    for (const key of orderedKeys) {
      const hash = cloudHash(local[key]);
      // Si en la nube ya hay datos de después de empezar de cero y este equipo aún no lo sabe, no se pisan
      if (cloudSync.remote[key] && (cloudSync.remote[key].epoch || 0) > localAt) continue;
      if (!force && cloudSync.remote[key] && cloudSync.remote[key].hash === hash) {
        cloudSync.synced[key] = hash;
        continue;
      }
      await writeCloudValue(key, local[key]);
      wrote++;
    }
    saveSyncedHashes();
    cloudSync.lastSync = Date.now();
    if (cloudSync.status !== 'online') cloudSync.status = 'online';
    updateSyncStatusUI();
    return wrote;
  } catch (err) {
    console.warn('No se pudieron subir los cambios:', err);
    if (err && err.code === 'quota_exceeded') {
      showToast('La base de datos de la página está llena. Haz una copia y cierra caja para liberar espacio.', 'danger');
    }
    cloudSync.status = 'offline';
    updateSyncStatusUI();
  } finally {
    cloudSync.pushing = false;
    if (cloudSync.pushQueued) {
      cloudSync.pushQueued = false;
      setTimeout(() => pushLocalChanges(), 300);
    }
  }
}

function scheduleCloudPush() {
  if (!cloudSync.db || !cloudSync.ready) return;
  clearTimeout(cloudSync.timer);
  cloudSync.timer = setTimeout(() => pushLocalChanges(), 1200);
}

// Listas que se juntan entre equipos en vez de reemplazarse (el orden importa: cierres y compras primero)
const MERGE_ORDER = ['store.monthlyClosuresHistory', 'store.purchases', 'store.deliveries', 'store.salesHistory', 'store.dailyExpenses', 'store.stockMovements', 'store.employees'];
const DELIVERY_RANK = { 'En cocina': 1, 'Listo': 2, 'En Camino': 3, 'Entregado': 4, 'Cancelado': 4 };

function recordKey(x) {
  if (!x || typeof x !== 'object') return String(x);
  return x.id || `${x.folio || ''}|${x.timestamp || x.createdAt || ''}|${x.concept || x.itemName || ''}`;
}

// Si las dos versiones de un registro difieren, gana la que anuló, borró o avanzó más
function pickVersion(key, local, remote) {
  const flagged = x => !!(x && (x.voided || x.deletedAt || x.cancelled));
  if (flagged(local) && !flagged(remote)) return local;
  if (flagged(remote)) return remote;
  // Cuentas de empleados: gana el último cambio (nombre, rol, PIN, activar o desactivar)
  if (key === 'store.employees') {
    const tl = Number(local.updatedAt || local.createdAt) || 0;
    const tr = Number(remote.updatedAt || remote.createdAt) || 0;
    return tl > tr ? local : remote;
  }
  if (key === 'store.deliveries') {
    const rl = DELIVERY_RANK[local.status] || 0;
    const rr = DELIVERY_RANK[remote.status] || 0;
    if (rl > rr) return local;
    if (rl === rr && local.driverId && !remote.driverId) return local;
  }
  return remote;
}

function sortCanonical(list) {
  return list.sort((a, b) => {
    const ta = Number(a.timestamp || a.createdAt) || 0;
    const tb = Number(b.timestamp || b.createdAt) || 0;
    if (tb !== ta) return tb - ta;
    const ka = String(recordKey(a)), kb = String(recordKey(b));
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

function mergeLists(key, localList, remoteList) {
  const map = new Map();
  localList.forEach(x => map.set(recordKey(x), x));
  remoteList.forEach(x => {
    const k = recordKey(x);
    map.set(k, map.has(k) ? pickVersion(key, map.get(k), x) : x);
  });
  return [...map.values()];
}

// Recibe los valores de la nube y devuelve lo que debe quedar en este equipo
function mergeSyncedValues(localValues, remoteJsonByKey) {
  const out = {};
  const parseList = j => { try { const v = JSON.parse(j); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const keys = Object.keys(remoteJsonByKey).sort((a, b) => {
    const ia = MERGE_ORDER.indexOf(a), ib = MERGE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  let closures = appState.monthlyClosuresHistory || [];
  let purchases = appState.purchases || [];
  keys.forEach(k => {
    const rj = remoteJsonByKey[k];
    if (!MERGE_ORDER.includes(k) || localValues[k] === undefined) { out[k] = rj; return; }
    const L = parseList(localValues[k]);
    const Rm = parseList(rj);
    if (!L || !Rm) { out[k] = rj; return; }
    let merged = mergeLists(k, L, Rm);
    if (k === 'store.monthlyClosuresHistory') closures = merged;
    if (k === 'store.purchases') purchases = merged;
    if (k === 'store.salesHistory') {
      // Lo que ya quedó guardado en un cierre de caja no vuelve a la caja abierta
      const archived = new Set();
      closures.forEach(c => (c.salesSnapshot || []).forEach(x => archived.add(recordKey(x))));
      merged = merged.filter(x => !archived.has(recordKey(x)));
    }
    if (k === 'store.dailyExpenses') {
      const gone = new Set();
      closures.forEach(c => (c.expensesSnapshot || []).forEach(x => gone.add(recordKey(x))));
      purchases.forEach(pu => { if (pu.cancelled && pu.expenseId) gone.add(pu.expenseId); });
      merged = merged.filter(x => !gone.has(recordKey(x)));
    }
    sortCanonical(merged);
    if (k === 'store.stockMovements' && typeof MAX_STOCK_MOVEMENTS === 'number') merged = merged.slice(0, MAX_STOCK_MOVEMENTS);
    out[k] = JSON.stringify(merged);
  });
  return out;
}
window.mergeSyncedValues = mergeSyncedValues;

function applyRemoteChanges(remoteValues) {
  if (document.querySelector('dialog[open]')) {
    cloudSync.pendingRemote = Object.assign(cloudSync.pendingRemote || {}, remoteValues);
    return;
  }
  // Si en otro equipo se empezó de cero, este equipo hace lo mismo antes de juntar nada
  const adopted = adoptRemoteResetIfNewer();
  const localAt = getDataResetAt();
  const local = collectLocalCloudValues();
  const toApply = {};
  let stale = false;
  Object.keys(remoteValues).forEach(key => {
    const r = remoteValues[key];
    // Datos de un equipo que todavía no sabe que se empezó de cero: no se juntan; se vuelve a subir lo de aquí
    if ((r.epoch || 0) < localAt && key !== 'store.dataReset') { stale = true; return; }
    if (local[key] !== undefined && cloudHash(local[key]) === r.hash) {
      cloudSync.synced[key] = r.hash;
      return;
    }
    toApply[key] = r.json;
    cloudSync.synced[key] = r.hash;
  });
  saveSyncedHashes();
  if (Object.keys(toApply).length) {
    const before = serviceSnapshot();
    const merged = mergeSyncedValues(local, toApply);
    applyCloudValuesLocally(merged);
    if (!announceServiceChanges(before)) showToast('Datos actualizados desde tu otro equipo.', 'info');
    // Si este equipo tenía registros que la nube no, se suben para que el otro equipo también los tenga
    if (Object.keys(merged).some(k => cloudHash(merged[k]) !== remoteValues[k].hash)) scheduleCloudPush();
  } else if (adopted) {
    applyUserSession();
    renderAll();
  }
  if (stale || adopted) scheduleCloudPush();
  cloudSync.lastSync = Date.now();
  updateSyncStatusUI();
}

// Lo que cada equipo necesita oír cuando el cambio viene de otro equipo
function serviceSnapshot() {
  return {
    tickets: new Set((appState.kitchenTickets || []).map(t => t.id)),
    ready: new Set(appState.readyTablesToServe || []),
    delivReady: new Set((appState.deliveries || []).filter(d => d.status === 'Listo').map(d => d.id))
  };
}

function announceServiceChanges(before) {
  const role = appState.currentUser ? appState.currentUser.role : '';
  let announced = false;
  const newTickets = (appState.kitchenTickets || []).filter(t => !before.tickets.has(t.id) && (t.status === 'Pendiente' || !t.status));
  if (newTickets.length && (role === 'cocina' || role === 'admin')) {
    const units = newTickets.reduce((a, t) => a + (t.items || []).reduce((b, i) => b + (Number(i.qty) || 0), 0), 0);
    const who = newTickets.length === 1 ? escapeHtml(newTickets[0].tableName) : `${newTickets.length} pedidos`;
    playSound('bell');
    showToast(`🔔 Nueva comanda: ${who} (${units} ${units === 1 ? 'producto' : 'productos'}).`, 'warning', 8000);
    announced = true;
  }
  const newReady = (appState.readyTablesToServe || []).filter(id => !before.ready.has(id));
  if (newReady.length && (role === 'mesero' || role === 'admin')) {
    const names = newReady.map(id => ((appState.tables || []).find(t => t.id === id) || {}).name).filter(Boolean).map(escapeHtml);
    playSound('ready');
    showToast(`🛎️ Platos listos en cocina: ${names.join(', ') || 'una mesa'}.`, 'success', 8000);
    announced = true;
  }
  const delivReady = (appState.deliveries || []).filter(d => d.status === 'Listo' && !before.delivReady.has(d.id));
  if (delivReady.length && (role === 'repartidor' || role === 'admin')) {
    playSound('delivery');
    showToast(`🛵 Domicilio listo para salir: ${delivReady.map(d => '#' + (d.id)).join(', ')}.`, 'success', 8000);
    announced = true;
  }
  return announced;
}

async function reconcileFirstSync(remote) {
  // Un equipo que ya compartía datos hace lo mismo que se hizo en otro equipo (quitar ejemplo, borrar todo, restaurar).
  // Un equipo que nunca se ha conectado no se toca sin preguntar: abajo se le pregunta qué datos usar.
  if (Object.keys(cloudSync.synced).length > 0) adoptRemoteResetIfNewer(remote);
  const local = collectLocalCloudValues();
  const remoteKeys = Object.keys(remote);

  if (remoteKeys.length === 0) {
    // Primer equipo en conectarse: sube lo que tiene este equipo
    cloudSync.ready = true;
    cloudSync.status = 'online';
    await pushLocalChanges(true);
    showToast('Listo: tus datos ya se comparten con tus otros equipos.', 'success');
    return;
  }

  const synced = cloudSync.synced;
  const neverSynced = Object.keys(synced).length === 0;
  const differs = remoteKeys.some(k => local[k] === undefined || cloudHash(local[k]) !== remote[k].hash);

  // Equipo nuevo sin nada guardado: toma lo de la nube sin preguntar
  if (neverSynced && differs && localHasNoData()) {
    const values = {};
    remoteKeys.forEach(k => { values[k] = remote[k].json; cloudSync.synced[k] = remote[k].hash; });
    saveSyncedHashes();
    applyCloudValuesLocally(values);
    cloudSync.ready = true;
    cloudSync.status = 'online';
    cloudSync.lastSync = Date.now();
    updateSyncStatusUI();
    showToast('Este equipo ya tiene los datos de tu otro equipo.', 'success');
    return;
  }

  if (neverSynced && differs) {
    const lastRemote = Math.max(...remoteKeys.map(k => remote[k].updatedAt || 0));
    const when = lastRemote ? new Date(lastRemote).toLocaleString() : 'antes';
    const choice = await askChoice(
      `En la nube ya hay datos de otro equipo (último cambio: ${when}).\n\n` +
      `• Usar los de la nube: este equipo queda igual al otro. Lo que haya aquí se reemplaza.\n` +
      `• Subir los de este equipo: tus otros equipos pasan a ver lo que hay aquí.\n\n` +
      `Si no estás seguro, elige "Decidir después" y saca antes una copia en Configuración.`,
      [
        { value: 'later', label: 'Decidir después', cancel: true },
        { value: 'local', label: 'Subir los de este equipo' },
        { value: 'cloud', label: 'Usar los de la nube', primary: true }
      ],
      '¿Qué datos quieres usar?'
    );
    if (choice === 'later') {
      cloudSync.status = 'paused';
      updateSyncStatusUI();
      return;
    }
    cloudSync.ready = true;
    cloudSync.status = 'online';
    if (choice === 'local') {
      // Lo de este equipo pasa a ser lo vigente: tus otros equipos lo toman tal cual.
      // Si en la nube ya se habían quitado los datos de ejemplo, aquí también se quitan antes de subir.
      const remoteReset = remote['store.dataReset'] ? safeParse(remote['store.dataReset'].json) : null;
      if (remoteReset && Number(remoteReset.at) > getDataResetAt()) applyDataReset('sample');
      appState.dataReset = { at: Date.now(), kind: 'restore' };
      saveToLocalStorage();
      await pushLocalChanges(true);
      showToast('Subí los datos de este equipo a la nube.', 'success');
    } else {
      const values = {};
      remoteKeys.forEach(k => { values[k] = remote[k].json; cloudSync.synced[k] = remote[k].hash; });
      saveSyncedHashes();
      applyCloudValuesLocally(values);
      showToast('Este equipo ya tiene los datos de la nube.', 'success');
    }
    cloudSync.lastSync = Date.now();
    updateSyncStatusUI();
    return;
  }

  // Ya sincronizado antes: lo que cambió aquí sin conexión se sube; lo demás se baja
  const toApply = {};
  const localAtNow = getDataResetAt();
  remoteKeys.forEach(k => {
    if ((remote[k].epoch || 0) < localAtNow && k !== 'store.dataReset') return; // de antes de empezar de cero: se sube lo de aquí
    const localHash = local[k] !== undefined ? cloudHash(local[k]) : null;
    if (localHash === remote[k].hash) { synced[k] = remote[k].hash; return; }
    const localChanged = localHash !== null && localHash !== synced[k];
    const remoteChanged = remote[k].hash !== synced[k];
    if (localChanged && !remoteChanged) return; // se sube abajo
    toApply[k] = remote[k].json;
    synced[k] = remote[k].hash;
  });
  saveSyncedHashes();
  // Si los dos equipos cambiaron sin conexión, las ventas, gastos y demás listas se juntan
  if (Object.keys(toApply).length) applyCloudValuesLocally(mergeSyncedValues(local, toApply));
  cloudSync.ready = true;
  cloudSync.status = 'online';
  await pushLocalChanges();
  cloudSync.lastSync = Date.now();
  updateSyncStatusUI();
}

function safeParse(json) {
  try { return JSON.parse(json); } catch (e) { return null; }
}

function getDataResetAt() {
  return Number(appState.dataReset && appState.dataReset.at) || 0;
}

// ¿Este equipo no tiene nada propio todavía? (recién abierto, sin productos, mesas ni ventas)
function localHasNoData() {
  let store = {};
  try { store = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch (e) { return false; }
  const lists = ['inventory', 'tables', 'salesHistory', 'dailyExpenses', 'deliveries', 'monthlyClosuresHistory', 'purchases', 'kitchenTickets'];
  return lists.every(k => !Array.isArray(store[k]) || store[k].length === 0);
}

// Si otro equipo empezó de cero después que este, aquí se hace lo mismo (y con la misma regla)
function adoptRemoteResetIfNewer(remoteValues) {
  const src = remoteValues || cloudSync.remote;
  const r = src && src['store.dataReset'];
  if (!r) return false;
  const remoteReset = safeParse(r.json);
  if (!remoteReset || !(Number(remoteReset.at) > getDataResetAt())) return false;
  const at = Number(remoteReset.at);
  applyDataReset(remoteReset.kind === 'sample' ? 'sample' : 'all', remoteReset);
  // Lo que el otro equipo ya subió después de empezar de cero se toma tal cual
  const values = {};
  Object.keys(src).forEach(k => {
    if ((Number(src[k].epoch) || 0) >= at && typeof src[k].json === 'string') {
      values[k] = src[k].json;
      cloudSync.synced[k] = src[k].hash;
    }
  });
  saveSyncedHashes();
  // Se juntan con lo de aquí (ya limpio con la misma regla), para no perder lo que se registró en este equipo mientras tanto
  if (Object.keys(values).length) applyCloudValuesLocally(mergeSyncedValues(collectLocalCloudValues(), values));
  showToast(remoteReset.kind === 'sample' ? 'En tu otro equipo quitaron los datos de ejemplo; aquí también.' : (remoteReset.kind === 'restore' ? 'En tu otro equipo restauraron una copia; este equipo ya la tiene.' : 'En tu otro equipo empezaron de cero; este equipo también.'), 'info', 7000);
  return true;
}

// =============================================================================
// EMPEZAR DE CERO: quitar los datos de ejemplo o borrar todo (solo administrador)
// =============================================================================

function isSampleInventoryItem(item) {
  return !!(item && SAMPLE_DATA.inventory[item.id] && SAMPLE_DATA.inventory[item.id] === item.name);
}

// Cuenta lo que queda de los datos de ejemplo de versiones anteriores
function countSampleData() {
  const usedInRecipes = new Set();
  (appState.inventory || []).forEach(it => {
    if (!isSampleInventoryItem(it) && Array.isArray(it.recipe)) it.recipe.forEach(r => usedInRecipes.add(r.itemId || r.id));
  });
  const inv = (appState.inventory || []).filter(it => isSampleInventoryItem(it) && !usedInRecipes.has(it.id)).length;
  const sales = (appState.salesHistory || []).filter(x => SAMPLE_DATA.salesHistory[x.id] === x.folio).length;
  const exp = (appState.dailyExpenses || []).filter(x => SAMPLE_DATA.dailyExpenses[x.id] === x.concept).length;
  const deliv = (appState.deliveries || []).filter(x => SAMPLE_DATA.deliveries[x.id] === x.client).length;
  const tickets = (appState.kitchenTickets || []).filter(x => SAMPLE_DATA.kitchenTickets[x.id] === x.tableId).length;
  const orders = (appState.tables || []).filter(t => (t.currentOrder || []).some(i => /^dish_\d+$/.test(String(i.dishId || '')))).length;
  let clients = 0;
  try { clients = (JSON.parse(localStorage.getItem('clientesDomicilio') || '[]') || []).filter(c => SAMPLE_DATA.clients[c.telefono] === c.nombre).length; } catch (e) {}
  return { inv, sales, exp, deliv, tickets, orders, clients, total: inv + sales + exp + deliv + tickets + orders + clients };
}

// Hace el cambio en este equipo. kind: 'sample' (solo ejemplo) o 'all' (todo menos negocio, pagos y PIN)
function applyDataReset(kind, record) {
  if (kind === 'all') {
    appState.inventory = [];
    appState.tables = [];
    appState.kitchenTickets = [];
    appState.deliveries = [];
    appState.salesHistory = [];
    appState.dailyExpenses = [];
    appState.monthlyClosuresHistory = [];
    appState.dailyMenu = [];
    appState.readyTablesToServe = [];
    appState.wasteLogs = [];
    appState.stockMovements = [];
    appState.suppliers = [];
    appState.purchases = [];
    appState.plannedPurchases = {};
    appState.drivers = [];
    appState.folioCounters = {};
    appState.inventoryCategories = [...DEFAULT_INVENTORY_CATEGORIES];
    try { localStorage.setItem('clientesDomicilio', '[]'); } catch (e) {}
    try { localStorage.removeItem('terraza_control_monthly_closures'); } catch (e) {}
  } else if (kind === 'sample') {
    const usedInRecipes = new Set();
    (appState.inventory || []).forEach(it => {
      if (!isSampleInventoryItem(it) && Array.isArray(it.recipe)) it.recipe.forEach(r => usedInRecipes.add(r.itemId || r.id));
    });
    const removedIds = new Set();
    appState.inventory = (appState.inventory || []).filter(it => {
      const drop = isSampleInventoryItem(it) && !usedInRecipes.has(it.id);
      if (drop) removedIds.add(it.id);
      return !drop;
    });
    appState.dailyMenu = (appState.dailyMenu || []).filter(m => !removedIds.has(m.id || m.itemId || m));
    appState.salesHistory = (appState.salesHistory || []).filter(x => SAMPLE_DATA.salesHistory[x.id] !== x.folio);
    appState.dailyExpenses = (appState.dailyExpenses || []).filter(x => SAMPLE_DATA.dailyExpenses[x.id] !== x.concept);
    appState.deliveries = (appState.deliveries || []).filter(x => SAMPLE_DATA.deliveries[x.id] !== x.client);
    const sampleTickets = new Set((appState.kitchenTickets || []).filter(x => SAMPLE_DATA.kitchenTickets[x.id] === x.tableId).map(x => x.id));
    appState.kitchenTickets = (appState.kitchenTickets || []).filter(x => !sampleTickets.has(x.id));
    (appState.tables || []).forEach(t => {
      const before = (t.currentOrder || []).length;
      t.currentOrder = (t.currentOrder || []).filter(i => !/^dish_\d+$/.test(String(i.dishId || '')));
      if (SAMPLE_DATA.tableNotes.includes(t.specialNotes)) t.specialNotes = '';
      if (before && !t.currentOrder.length) {
        t.status = 'libre';
        appState.readyTablesToServe = (appState.readyTablesToServe || []).filter(id => id !== t.id);
      }
    });
    try {
      const list = JSON.parse(localStorage.getItem('clientesDomicilio') || '[]');
      if (Array.isArray(list)) localStorage.setItem('clientesDomicilio', JSON.stringify(list.filter(c => SAMPLE_DATA.clients[c.telefono] !== c.nombre)));
    } catch (e) {}
  }
  appState.dataReset = Object.assign({ at: Date.now(), kind }, record || {});
  saveToLocalStorage();
}

function renderStartOverPanel() {
  const box = document.getElementById('startOverSampleInfo');
  const btnSample = document.getElementById('btnRemoveSampleData');
  if (!box || !btnSample) return;
  const c = countSampleData();
  if (!c.total) {
    box.textContent = 'No quedan datos de ejemplo en este equipo.';
    btnSample.hidden = true;
    return;
  }
  const parts = [];
  if (c.inv) parts.push(`${c.inv} ${c.inv === 1 ? 'producto' : 'productos'}`);
  if (c.orders) parts.push(`${c.orders} ${c.orders === 1 ? 'pedido en mesa' : 'pedidos en mesas'}`);
  if (c.tickets) parts.push(`${c.tickets} ${c.tickets === 1 ? 'comanda' : 'comandas'}`);
  if (c.deliv) parts.push(`${c.deliv} ${c.deliv === 1 ? 'domicilio' : 'domicilios'}`);
  if (c.sales) parts.push(`${c.sales} ${c.sales === 1 ? 'venta' : 'ventas'}`);
  if (c.exp) parts.push(`${c.exp} ${c.exp === 1 ? 'gasto' : 'gastos'}`);
  if (c.clients) parts.push(`${c.clients} ${c.clients === 1 ? 'cliente' : 'clientes'}`);
  box.textContent = `Todavía hay datos de ejemplo: ${parts.join(', ')}.`;
  btnSample.hidden = false;
}

// Pide escribir una palabra para confirmar (no basta con un solo toque)
function askTypedConfirm(message, word, acceptLabel, title) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-modal';
    dialog.innerHTML = `
      <form class="modal-card ask-text-card" method="dialog" style="max-width: 440px;">
        <div class="modal-header"><h3 class="choice-title"></h3></div>
        <div class="ask-text-body">
          <p class="confirm-message typed-confirm-message"></p>
          <label class="ask-text-label"></label>
          <input type="text" class="ask-text-input" autocomplete="off" autocapitalize="characters" spellcheck="false">
        </div>
        <div class="modal-footer" style="gap: 0.5rem;">
          <button type="button" class="btn-secondary" data-ask="cancel">Cancelar</button>
          <button type="submit" class="btn-danger" data-ask="ok" disabled></button>
        </div>
      </form>
    `;
    dialog.querySelector('.choice-title').textContent = title;
    dialog.querySelector('.typed-confirm-message').textContent = message;
    const label = dialog.querySelector('.ask-text-label');
    label.textContent = `Para confirmar, escribe ${word}`;
    const input = dialog.querySelector('.ask-text-input');
    input.id = 'askTyped' + Date.now();
    label.htmlFor = input.id;
    const ok = dialog.querySelector('[data-ask="ok"]');
    ok.textContent = acceptLabel;
    const matches = () => input.value.trim().toUpperCase() === word;
    input.addEventListener('input', () => { ok.disabled = !matches(); });
    let answered = false;
    const finish = value => {
      if (answered) return;
      answered = true;
      if (dialog.open && dialog.close) dialog.close();
      releaseToastContainer(dialog);
      dialog.remove();
      resolve(value);
    };
    dialog.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      if (!matches()) { input.focus(); return; }
      finish(true);
    });
    dialog.querySelector('[data-ask="cancel"]').addEventListener('click', () => finish(false));
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(false); });
    document.body.appendChild(dialog);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    setTimeout(() => input.focus(), 50);
  });
}

async function startOverHandler(kind) {
  if (!isAdminUser()) {
    showToast('Solo el administrador puede hacer esto.', 'warning');
    return;
  }
  const isAll = kind === 'all';
  if (!isAll && !countSampleData().total) {
    showToast('No quedan datos de ejemplo.', 'info');
    renderStartOverPanel();
    return;
  }
  const msg = isAll
    ? 'Se borran productos, mesas, pedidos, comandas, domicilios, ventas, gastos, cierres de caja, compras, proveedores, repartidores y clientes, en este equipo y en tus otros equipos. Se quedan los datos del negocio, los datos de pago, el QR, los PIN y las cuentas de los empleados. No se puede deshacer: descarga antes una copia.'
    : 'Se quitan solo los productos, pedidos, comandas, domicilios, ventas, gastos y clientes de ejemplo, en este equipo y en tus otros equipos. Lo que tú creaste se queda, también los productos de ejemplo que uses en una receta. Los cierres de caja no se tocan.';
  const word = isAll ? 'BORRAR' : 'QUITAR';
  const confirmed = await askTypedConfirm(msg, word, isAll ? 'Borrar todo' : 'Quitar ejemplo', isAll ? '¿Borrar todo y empezar de cero?' : '¿Quitar los datos de ejemplo?');
  if (!confirmed) return;
  applyDataReset(isAll ? 'all' : 'sample');
  // Se sube todo de una vez para que el otro equipo haga lo mismo
  if (cloudSync.db && cloudSync.ready && cloudSync.status !== 'paused') pushLocalChanges(true);
  applyUserSession();
  renderAll();
  playSound('click');
  showToast(isAll ? 'Listo: la app quedó vacía para empezar con tus datos.' : 'Listo: quité los datos de ejemplo.', 'success', 6000);
}
window.startOverHandler = startOverHandler;

function startCloudSync() {
  setTimeout(() => { shrinkStoredQrIfLarge(); }, 1500);
  if (cloudSync.started) return;
  cloudSync.started = true;
  cloudSync.deviceId = getDeviceId();
  cloudSync.synced = loadSyncedHashes();
  updateSyncStatusUI();

  if (!window.claude || typeof window.claude.use !== 'function') {
    cloudSync.status = 'local';
    updateSyncStatusUI();
    return;
  }

  window.claude.use('db').then(db => {
    if (!db) {
      cloudSync.status = 'local';
      updateSyncStatusUI();
      return;
    }
    cloudSync.db = db;
    let first = true;
    const slowTimer = setTimeout(() => {
      if (first) { cloudSync.status = 'offline'; updateSyncStatusUI(); }
    }, 10000);

    db.collection(CLOUD_COLLECTION).onSnapshot(snap => {
      if (snap.metadata.fromCache) return; // esperar la respuesta real de la nube
      const values = readCloudSnapshot(snap);
      if (first) {
        first = false;
        clearTimeout(slowTimer);
        Object.keys(values).forEach(k => { cloudSync.remote[k] = values[k]; });
        setTimeout(() => reconcileFirstSync(values), 0);
        return;
      }
      const incoming = {};
      Object.keys(values).forEach(k => {
        const prev = cloudSync.remote[k];
        cloudSync.remote[k] = values[k];
        if (values[k].device !== cloudSync.deviceId && (!prev || prev.hash !== values[k].hash)) incoming[k] = values[k];
      });
      if (cloudSync.status === 'offline') cloudSync.status = 'online';
      if (cloudSync.ready && cloudSync.status !== 'paused' && Object.keys(incoming).length) {
        setTimeout(() => applyRemoteChanges(incoming), 0);
      } else {
        updateSyncStatusUI();
      }
    }, err => {
      clearTimeout(slowTimer);
      console.warn('Sincronización detenida:', err);
      cloudSync.status = err && (err.code === 'not_granted' || err.code === 'capability_disabled' || err.code === 'revoked') ? 'local' : 'offline';
      updateSyncStatusUI();
    });

    // Revisa cada pocos segundos si hay cambios locales sin subir o remotos sin aplicar
    setInterval(() => {
      if (cloudSync.pendingRemote && !document.querySelector('dialog[open]')) {
        const pending = cloudSync.pendingRemote;
        cloudSync.pendingRemote = null;
        applyRemoteChanges(pending);
      }
      if (cloudSync.ready) pushLocalChanges();
    }, 5000);
  }).catch(() => {
    cloudSync.status = 'local';
    updateSyncStatusUI();
  });

  document.getElementById('btnSyncNow')?.addEventListener('click', async () => {
    if (!cloudSync.db) return;
    if (cloudSync.status === 'paused') {
      cloudSync.status = 'connecting';
      await reconcileFirstSync(Object.assign({}, ...Object.keys(cloudSync.remote).map(k => ({ [k]: cloudSync.remote[k] }))));
      return;
    }
    const wrote = await pushLocalChanges();
    showToast(wrote ? 'Cambios subidos a la nube.' : 'Todo está al día.', 'success');
  });
}
window.cloudSync = cloudSync;

// =============================================================================
// COPIA DE SEGURIDAD: EXPORTAR E IMPORTAR TODOS LOS DATOS
// =============================================================================

const BACKUP_FORMAT = 'terrazacontrol-copia';
const BACKUP_VERSION = 1;

// Claves de localStorage que forman parte de la copia (la sesión activa no se copia)
function getBackupKeys() {
  return [STORAGE_KEY, 'terraza_control_monthly_closures', 'terraza_qr_base64', 'terraza_theme', 'clientesDomicilio'];
}

function buildBackupText() {
  saveToLocalStorage();
  const keys = {};
  getBackupKeys().forEach(k => {
    const value = localStorage.getItem(k);
    if (value !== null) keys[k] = value;
  });
  return JSON.stringify({
    formato: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    creada: new Date().toISOString(),
    datos: keys
  });
}

function backupFileName() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `terrazacontrol-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

function parseBackupText(text) {
  let parsed;
  try {
    parsed = JSON.parse(String(text || '').trim());
  } catch (e) {
    throw new Error('El texto no es una copia válida. Revisa que lo pegaste completo.');
  }
  if (!parsed || parsed.formato !== BACKUP_FORMAT || !parsed.datos || typeof parsed.datos !== 'object') {
    throw new Error('Esto no parece una copia de TerrazaControl.');
  }
  const allowed = getBackupKeys();
  const data = {};
  Object.keys(parsed.datos).forEach(k => {
    if (allowed.includes(k) && typeof parsed.datos[k] === 'string') data[k] = parsed.datos[k];
  });
  if (!data[STORAGE_KEY]) {
    throw new Error('La copia no trae los datos principales del sistema.');
  }
  let store;
  try {
    store = JSON.parse(data[STORAGE_KEY]);
  } catch (e) {
    throw new Error('Los datos principales de la copia están dañados.');
  }
  if (!store || !Array.isArray(store.inventory)) {
    throw new Error('La copia no trae el inventario.');
  }
  return { data, store, created: parsed.creada };
}

async function restoreBackupFromText(text) {
  let backup;
  try {
    backup = parseBackupText(text);
  } catch (err) {
    showToast(err.message, 'danger');
    return false;
  }

  const createdText = backup.created ? new Date(backup.created).toLocaleString() : 'fecha desconocida';
  const summary =
    `Copia del ${createdText}\n` +
    `• ${backup.store.inventory.length} productos en inventario\n` +
    `• ${(backup.store.salesHistory || []).length} ventas registradas\n\n` +
    `Esto reemplaza TODOS los datos de este equipo. ¿Quieres continuar?` +
    (backup.store.rolePins && Object.keys(backup.store.rolePins).length ? `\n\nOjo: la copia trae sus propios PIN; después entrarás con esos.` : '');

  if (!(await askConfirm(summary, 'Reemplazar datos'))) return false;

  getBackupKeys().forEach(k => {
    if (Object.prototype.hasOwnProperty.call(backup.data, k)) {
      localStorage.setItem(k, backup.data[k]);
    } else {
      localStorage.removeItem(k);
    }
  });

  loadState();
  // La copia pasa a ser lo vigente: tus otros equipos la toman tal cual, sin juntarla con lo que tenían
  appState.dataReset = { at: Date.now(), kind: 'restore' };
  saveToLocalStorage();
  if (cloudSync.db && cloudSync.ready && cloudSync.status !== 'paused') pushLocalChanges(true);
  const theme = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
  applyTheme(theme, false);
  const themeToggle = document.getElementById('themeToggleCheckbox');
  if (themeToggle) themeToggle.checked = theme === 'dark';
  applyUserSession();
  renderAll();
  playSound('ready');
  showToast('Copia restaurada. Si la sincronización está activa, también llegará a tus otros equipos.', 'success');
  return true;
}

function setupBackupControls() {
  const btnDownload = document.getElementById('btnBackupDownload');
  const btnCopy = document.getElementById('btnBackupCopy');
  const exportText = document.getElementById('backupExportText');
  const fileInput = document.getElementById('backupImportFile');
  const importText = document.getElementById('backupImportText');
  const btnRestore = document.getElementById('btnBackupRestore');
  let downloads = null;

  // Descargas: solo si la página de Claude las permite (si no, queda el botón de copiar texto)
  if (window.claude && typeof window.claude.use === 'function') {
    window.claude.use('downloads').then(ns => {
      downloads = ns;
      if (ns && btnDownload) btnDownload.hidden = false;
    }).catch(() => {});
  }

  btnDownload?.addEventListener('click', async () => {
    if (!downloads) return;
    try {
      await downloads.save({ filename: backupFileName(), data: buildBackupText() });
      showToast('Copia descargada. Guárdala en un lugar seguro.', 'success');
    } catch (err) {
      const code = err && err.code;
      if (code === 'declined') return;
      if (code === 'rate_limited') { showToast('Espera un momento e inténtalo de nuevo.', 'warning'); return; }
      btnDownload.hidden = true;
      showToast('Aquí no se puede descargar. Usa "Copiar copia como texto".', 'warning');
    }
  });

  btnCopy?.addEventListener('click', async () => {
    const text = buildBackupText();
    if (exportText) {
      exportText.value = text;
      exportText.hidden = false;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copia copiada. Pégala en el otro equipo, en "Restaurar una copia".', 'success');
    } catch (err) {
      if (exportText) { exportText.focus(); exportText.select(); }
      showToast('No pude copiar solo. Selecciona el texto de abajo y cópialo.', 'warning');
    }
  });

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const ok = await restoreBackupFromText(reader.result);
      fileInput.value = '';
      if (ok && importText) importText.value = '';
    };
    reader.onerror = () => showToast('No pude leer el archivo.', 'danger');
    reader.readAsText(file);
  });

  btnRestore?.addEventListener('click', async () => {
    const text = importText ? importText.value : '';
    if (!text.trim()) {
      showToast('Pega primero el texto de la copia o elige el archivo.', 'warning');
      if (importText) importText.focus();
      return;
    }
    const ok = await restoreBackupFromText(text);
    if (ok && importText) importText.value = '';
  });
}
window.restoreBackupFromText = restoreBackupFromText;
window.buildBackupText = buildBackupText;

// =============================================================================
// DATOS DEL NEGOCIO E IVA (Configuración > Sección 6)
// =============================================================================

function getTaxConfig() {
  const s = appState.settings || {};
  const rate = Number(s.taxRate);
  const appliesTo = ['card', 'all', 'none'].includes(s.taxAppliesTo) ? s.taxAppliesTo : 'card';
  return { rate: isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 19, appliesTo };
}

function isTaxed(paymentMethod) {
  const { appliesTo } = getTaxConfig();
  if (appliesTo === 'all') return true;
  if (appliesTo === 'none') return false;
  return String(paymentMethod || '').toLowerCase() === 'tarjeta';
}

function formatRate(rate) {
  return `${Number.isInteger(rate) ? rate : rate.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}%`;
}

function businessHeaderHtml() {
  const s = appState.settings || {};
  const lines = [];
  lines.push(`<h2>${escapeHtml((s.businessName || 'TerrazaControl').toUpperCase())}</h2>`);
  if (s.businessTagline) lines.push(`<p>${escapeHtml(s.businessTagline)}</p>`);
  if (s.businessTaxId) lines.push(`<p>NIT: ${escapeHtml(s.businessTaxId)}</p>`);
  const contact = [s.businessAddress, s.businessPhone ? `Tel: ${s.businessPhone}` : ''].filter(Boolean).map(escapeHtml).join(' • ');
  if (contact) lines.push(`<p>${contact}</p>`);
  return lines.join('\n');
}

function businessFooterHtml() {
  const s = appState.settings || {};
  return s.receiptFooter ? `<p>${escapeHtml(s.receiptFooter)}</p>` : '';
}

// Rellena los encabezados de recibos y las etiquetas de IVA con la configuración actual
function renderBusinessInfo() {
  document.querySelectorAll('.biz-header').forEach(el => { el.innerHTML = businessHeaderHtml(); });
  document.querySelectorAll('.biz-footer').forEach(el => { el.innerHTML = businessFooterHtml(); });

  const { rate, appliesTo } = getTaxConfig();
  const label = formatRate(rate);
  const select = document.getElementById('ticketPaymentMethod');
  if (select) {
    const names = { Efectivo: '💵 Efectivo', Transferencia: '📱 Transferencia', Tarjeta: '💳 Tarjeta' };
    [...select.options].forEach(opt => {
      const taxed = isTaxed(opt.value);
      opt.textContent = `${names[opt.value] || opt.value}${taxed && rate > 0 ? ` (+${label} IVA)` : ''}`;
    });
  }
  const pill = document.getElementById('taxStatusPill');
  if (pill) {
    pill.textContent = appliesTo === 'none' || rate === 0 ? 'Sin IVA' : `IVA ${label}${appliesTo === 'card' ? ' con tarjeta' : ''}`;
  }
}

function fillBusinessForm() {
  const form = document.getElementById('formBusiness');
  if (form && form.contains(document.activeElement)) return; // no pisar lo que se está escribiendo
  const s = appState.settings || {};
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
  set('bizName', s.businessName || '');
  set('bizTagline', s.businessTagline || '');
  set('bizTaxId', s.businessTaxId || '');
  set('bizPhone', s.businessPhone || '');
  set('bizAddress', s.businessAddress || '');
  set('bizCity', s.businessCity || '');
  set('bizFooter', s.receiptFooter || '');
  set('bizCashFloat', s.cashFloat ? numberForInput(s.cashFloat) : '');
  const { rate, appliesTo } = getTaxConfig();
  set('bizTaxRate', numberForInput(rate));
  set('bizTaxAppliesTo', appliesTo);
  updateTaxExample();
}

function updateTaxExample() {
  const el = document.getElementById('bizTaxExample');
  if (!el) return;
  const rate = parseQtyInput(document.getElementById('bizTaxRate')?.value);
  const appliesTo = document.getElementById('bizTaxAppliesTo')?.value || 'card';
  if (!(rate > 0) || appliesTo === 'none') { el.textContent = 'Ejemplo: una cuenta de $100.000 se cobra $100.000.'; return; }
  const total = 100000 * (1 + rate / 100);
  const where = appliesTo === 'card' ? ' si pagan con tarjeta' : '';
  el.textContent = `Ejemplo: una cuenta de $100.000 se cobra $${total.toLocaleString('es-CO', { maximumFractionDigits: 2 })}${where}.`;
}

function saveBusinessHandler(e) {
  if (e) e.preventDefault();
  if (!appState.currentUser || appState.currentUser.role !== 'admin') {
    showToast('Solo el administrador puede cambiar estos datos.', 'danger');
    return;
  }
  const val = id => (document.getElementById(id)?.value || '').trim();
  const rate = parseQtyInput(val('bizTaxRate'));
  const cashFloatRaw = val('bizCashFloat');
  const cashFloat = cashFloatRaw === '' ? 0 : parseMoneyInput(cashFloatRaw);
  if (isNaN(cashFloat) || cashFloat < 0) {
    showToast('Escribe la base de caja con números, por ejemplo 150.000.', 'warning');
    document.getElementById('bizCashFloat')?.focus();
    return;
  }
  if (!(rate >= 0 && rate <= 100) || val('bizTaxRate') === '' || isNaN(parseFloat(val('bizTaxRate').replace(',', '.')))) {
    showToast('Escribe un IVA entre 0 y 100.', 'warning');
    document.getElementById('bizTaxRate')?.focus();
    return;
  }
  appState.settings = Object.assign({}, appState.settings, {
    businessName: val('bizName') || 'TerrazaControl',
    businessTagline: val('bizTagline'),
    businessTaxId: val('bizTaxId'),
    businessPhone: val('bizPhone'),
    businessAddress: val('bizAddress'),
    businessCity: val('bizCity'),
    receiptFooter: val('bizFooter'),
    taxRate: Math.round(rate * 100) / 100,
    taxAppliesTo: val('bizTaxAppliesTo') || 'card',
    cashFloat: Math.round(cashFloat * 100) / 100
  });
  saveToLocalStorage();
  renderBusinessInfo();
  if (typeof renderCajaReportes === 'function') renderCajaReportes();
  if (getOrderTable()) renderPosTicket();
  playSound('ready');
  showToast('Datos del negocio, IVA y base de caja guardados.', 'success');
}
window.saveBusinessHandler = saveBusinessHandler;

// =============================================================================
// RECETAS, STOCK DISPONIBLE Y RESERVAS ENTRE MESAS
// Un plato con receta no lleva stock propio: su stock se calcula con los
// ingredientes, y al venderlo se descuentan esos ingredientes.
// Lo que ya está en la comanda de otra mesa queda apartado hasta que se cobra.
// =============================================================================

function getRecipe(dish) {
  if (!dish || !Array.isArray(dish.recipe)) return [];
  return dish.recipe.filter(r => r && r.itemId && r.itemId !== dish.id && Number(r.qty) > 0);
}

function hasRecipe(dish) {
  return getRecipe(dish).length > 0;
}

function getInventoryItem(id) {
  return (appState.inventory || []).find(i => i.id === id) || null;
}

// Cuánto inventario consume vender `units` de un plato: { idDelProducto: cantidad }
function addConsumption(map, dish, units) {
  if (!dish || !(units > 0)) return map;
  if (hasRecipe(dish)) {
    getRecipe(dish).forEach(r => { map[r.itemId] = (map[r.itemId] || 0) + Number(r.qty) * units; });
  } else {
    map[dish.id] = (map[dish.id] || 0) + units;
  }
  return map;
}

function orderConsumption(order, map = {}) {
  (order || []).forEach(item => {
    const dish = findInventoryForOrderItem(item);
    if (dish) addConsumption(map, dish, Number(item.qty) || 0);
  });
  return map;
}

// Lo apartado por las comandas abiertas de las mesas (menos la mesa indicada)
function reservedByOpenTables(excludeTableId) {
  const map = {};
  (appState.tables || []).forEach(t => {
    if (t.id !== excludeTableId && Array.isArray(t.currentOrder) && t.currentOrder.length) orderConsumption(t.currentOrder, map);
  });
  return map;
}

// Cuántas unidades más se pueden vender de un plato, dado lo que ya está apartado
function availableUnits(dish, usage = {}) {
  const need = addConsumption({}, dish, 1);
  let units = Infinity;
  let limiting = null;
  Object.keys(need).forEach(id => {
    const item = getInventoryItem(id);
    const stock = item ? Number(item.stock) || 0 : 0;
    const can = Math.floor((stock - (usage[id] || 0)) / need[id] + 1e-9);
    if (can < units) { units = can; limiting = item; }
  });
  if (units === Infinity) units = 0;
  return { units: Math.max(0, units), limiting };
}

function mergeUsage(...maps) {
  const out = {};
  maps.forEach(m => Object.keys(m || {}).forEach(k => { out[k] = (out[k] || 0) + m[k]; }));
  return out;
}

// Mensaje claro cuando no alcanza: dice qué falta y si otra mesa ya lo apartó
function notEnoughMessage(dish, limiting, reservedOthers) {
  if (!limiting) return `"${dish.name}" está agotado.`;
  const byOthers = (reservedOthers[limiting.id] || 0) > 0 ? ' (otras mesas ya lo tienen en su comanda)' : '';
  if (limiting.id === dish.id) return `No quedan más "${dish.name}"${byOthers}.`;
  return `No alcanza "${limiting.name}" para otro "${dish.name}"${byOthers}.`;
}

// El stock de un plato con receta = cuántos se pueden preparar con los ingredientes
function refreshRecipeStocks() {
  (appState.inventory || []).forEach(dish => {
    if (hasRecipe(dish)) dish.stock = availableUnits(dish, {}).units;
  });
}

// Descuenta del inventario lo vendido (platos o ingredientes) y lo anota en el historial
function applySaleConsumption(order, reason) {
  const consumption = {};
  const sources = {};
  (order || []).forEach(item => {
    const dish = findInventoryForOrderItem(item);
    if (!dish) return;
    const single = addConsumption({}, dish, Number(item.qty) || 0);
    Object.keys(single).forEach(id => {
      consumption[id] = (consumption[id] || 0) + single[id];
      if (id !== dish.id) (sources[id] = sources[id] || new Set()).add(dish.name);
    });
  });
  Object.keys(consumption).forEach(id => {
    const supply = getInventoryItem(id);
    if (!supply) return;
    const prevStock = Number(supply.stock) || 0;
    const newStock = Math.max(0, parseFloat((prevStock - consumption[id]).toFixed(3)));
    supply.stock = newStock;
    const why = sources[id] ? `${reason} · receta de ${[...sources[id]].join(', ')}` : reason;
    logStockMovement({ item: supply, type: 'venta', prevStock, newStock, reason: why });
  });
  refreshRecipeStocks();
  return consumption;
}

// -----------------------------------------------------------------------------
// Folios consecutivos que no se repiten (se guardan y se comparten entre equipos)
// -----------------------------------------------------------------------------
function nextFolio(prefix) {
  if (!appState.folioCounters || typeof appState.folioCounters !== 'object') appState.folioCounters = {};
  const used = new Set((appState.salesHistory || []).map(s => String(s.folio || '').replace(/^#/, '')));
  let n = Number(appState.folioCounters[prefix]) || 0;
  if (!n) {
    // Primera vez: empezar después del número más alto ya usado con ese prefijo
    used.forEach(f => {
      const m = f.match(new RegExp('^' + prefix + '-(\\d+)$'));
      if (m) n = Math.max(n, Number(m[1]));
    });
  }
  let folio;
  do {
    n += 1;
    folio = `${prefix}-${String(n).padStart(5, '0')}`;
  } while (used.has(folio));
  appState.folioCounters[prefix] = n;
  return folio;
}

function timeStampFolio(prefix, date = new Date()) {
  const p = v => String(v).padStart(2, '0');
  return `${prefix}-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

// =============================================================================
// IMPRIMIR O COMPARTIR (dentro de la página de Claude no se puede imprimir)
// =============================================================================

let downloadsPromise = null;
function getDownloadsNamespace(timeoutMs = 2000) {
  if (!downloadsPromise) {
    downloadsPromise = (window.claude && typeof window.claude.use === 'function')
      ? window.claude.use('downloads').catch(() => null)
      : Promise.resolve(null);
  }
  return Promise.race([downloadsPromise, new Promise(r => setTimeout(() => r(null), timeoutMs))]);
}

function localDateStamp() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function isInsideFrame() {
  try { return window.self !== window.top; } catch (e) { return true; }
}

const PRINT_DOC_STYLES = `
  body { margin: 0; background: #f1f5f9; font-family: 'Courier New', Courier, monospace; color: #000; }
  .papel { max-width: 80mm; margin: 12px auto; padding: 4mm; background: #fff; font-size: 12px; line-height: 1.4; }
  h2 { font-size: 16px; text-align: center; margin: 0 0 2px; text-transform: uppercase; }
  h3 { font-size: 13px; margin: 3px 0; text-transform: uppercase; }
  p { margin: 1px 0; font-size: 11px; }
  .receipt-header, .receipt-footer, .caja-receipt-signature, .receipt-divider { text-align: center; }
  .r-item-line, .r-row { display: flex; justify-content: space-between; gap: 6px; }
  @media print { body { background: #fff; } .papel { margin: 0 auto; } }
`;

function htmlToPlainText(html) {
  const tmp = document.createElement('div');
  tmp.style.cssText = 'position:fixed;left:-9999px;top:0;width:320px;white-space:normal;font-family:monospace;';
  tmp.innerHTML = html;
  // Cada fila del recibo (producto ... precio) queda en una sola línea
  tmp.querySelectorAll('.r-item-line, .r-row, .r-header-line').forEach(row => {
    if (row.children.length > 1) row.textContent = [...row.children].map(c => c.textContent.trim()).filter(Boolean).join('  ');
  });
  document.body.appendChild(tmp);
  const text = String(tmp.innerText ?? tmp.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
  tmp.remove();
  return text;
}

// Imprime fuera de la página de Claude; dentro, ofrece descargar el recibo o copiarlo como texto
function printOrShare(printZone, title, filename) {
  const html = printZone ? printZone.innerHTML : '';
  if (!html) return;
  if (!isInsideFrame()) {
    window.print();
    return;
  }
  const text = htmlToPlainText(html);
  (async () => {
    const downloads = await getDownloadsNamespace();
    const choices = [{ value: 'close', label: 'Cerrar', cancel: true }, { value: 'copy', label: 'Copiar como texto', primary: !downloads }];
    if (downloads) choices.push({ value: 'download', label: 'Descargar para imprimir', primary: true });
    const choice = await askChoice(
      'Dentro de la página de Claude no se puede imprimir directamente.\n\n' +
      (downloads ? '• Descargar: guarda el documento; ábrelo y desde ahí lo imprimes o lo compartes.\n' : '') +
      '• Copiar como texto: para pegarlo en WhatsApp, correo o una nota.',
      choices,
      title
    );
    if (choice === 'copy') {
      try {
        await navigator.clipboard.writeText(text);
        showToast('Copiado. Ya lo puedes pegar donde quieras.', 'success');
      } catch (e) {
        showToast('No pude copiar automáticamente en este equipo.', 'warning');
      }
    } else if (choice === 'download' && downloads) {
      const doc = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${PRINT_DOC_STYLES}</style></head><body><div class="papel">${html}</div></body></html>`;
      try {
        await downloads.save({ filename, data: doc });
        showToast('Documento descargado. Ábrelo para imprimirlo o compartirlo.', 'success');
      } catch (err) {
        if (err && err.code === 'declined') return;
        showToast('No se pudo descargar aquí. Usa "Copiar como texto".', 'warning');
      }
    }
  })();
}
window.printOrShare = printOrShare;

// =============================================================================
// HISTORIAL DE MOVIMIENTOS DE INVENTARIO
// Cada cambio de stock queda registrado con fecha, usuario, cantidad y motivo.
// =============================================================================

const MAX_STOCK_MOVEMENTS = 1000;

const STOCK_MOVEMENT_TYPES = {
  alta: 'Alta de producto',
  entrada: 'Entrada',
  ajuste: 'Ajuste manual',
  venta: 'Venta',
  merma: 'Merma / consumo'
};

function logStockMovement({ item, type, prevStock, newStock, reason }) {
  if (!item) return;
  const before = Number(prevStock) || 0;
  const after = Number(newStock) || 0;
  const change = parseFloat((after - before).toFixed(2));
  if (change === 0) return;
  noteLowStockCrossing(item, before, after);

  if (!Array.isArray(appState.stockMovements)) {
    appState.stockMovements = [];
  }

  appState.stockMovements.unshift({
    id: 'MOV-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    itemId: item.id,
    itemName: item.name,
    unit: item.unit || 'Unidades',
    type: STOCK_MOVEMENT_TYPES[type] ? type : 'ajuste',
    qty: change,
    prevStock: before,
    newStock: after,
    reason: reason || '',
    user: appState.currentUser ? appState.currentUser.name : 'Sistema',
    timestamp: Date.now()
  });

  if (appState.stockMovements.length > MAX_STOCK_MOVEMENTS) {
    appState.stockMovements.length = MAX_STOCK_MOVEMENTS;
  }
}
window.logStockMovement = logStockMovement;

function renderStockMovements() {
  const tbody = document.getElementById('stockMovementsTableBody');
  const countEl = document.getElementById('stockMovementsCount');
  if (!tbody) return;

  const typeFilter = document.getElementById('stockMovementsTypeFilter')?.value || 'all';
  const search = (document.getElementById('stockMovementsSearch')?.value || '').trim().toLowerCase();

  const rows = (appState.stockMovements || []).filter(mov => {
    if (typeFilter !== 'all' && mov.type !== typeFilter) return false;
    if (search && !String(mov.itemName || '').toLowerCase().includes(search)) return false;
    return true;
  });

  if (countEl) countEl.textContent = rows.length;

  if (rows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--text-muted); padding: 2rem;">
          Todavía no hay movimientos registrados con estos filtros.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = rows.map(mov => {
    const dateText = escapeHtml(dateTimeCO(mov.timestamp));
    const isIn = mov.qty > 0;
    const qtyText = `${isIn ? '+' : ''}${escapeHtml(formatQty(mov.qty))} ${escapeHtml(mov.unit)}`;
    const badgeClass = isIn ? 'status-optimal' : (mov.type === 'merma' ? 'status-danger' : 'status-warning');
    return `
      <tr>
        <td class="mv-c-date" data-label="Fecha" style="white-space: nowrap;">${dateText}</td>
        <td class="mv-c-name">${escapeHtml(mov.itemName)}</td>
        <td class="mv-c-type" data-label="Tipo"><span class="badge-status ${badgeClass}">${escapeHtml(STOCK_MOVEMENT_TYPES[mov.type] || mov.type)}</span></td>
        <td class="mv-c-qty ${isIn ? '' : 'color-warning'}" data-label="Cantidad" style="font-family: var(--font-mono); white-space: nowrap;">${qtyText}</td>
        <td class="mv-c-stock" data-label="Stock" style="font-family: var(--font-mono); white-space: nowrap;">${escapeHtml(formatQty(mov.prevStock))} → ${escapeHtml(formatQty(mov.newStock))}</td>
        <td class="mv-c-reason" data-label="Motivo">${escapeHtml(mov.reason)}</td>
        <td class="mv-c-user" data-label="Usuario">${escapeHtml(mov.user)}</td>
      </tr>
    `;
  }).join('');
}

function openStockMovementsModal() {
  const modal = document.getElementById('modalStockMovements');
  if (!modal) return;
  renderStockMovements();
  playSound('click');
  if (modal.showModal) modal.showModal();
}
window.openStockMovementsModal = openStockMovementsModal;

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

// Si el navegador se queda sin espacio, el administrador tiene que saberlo (antes se perdían datos sin aviso)
let lastStorageWarn = 0;
function warnStorageFull(err) {
  const name = err && (err.name || '');
  const isQuota = /quota/i.test(name) || /quota/i.test(String(err && err.message)) || (err && (err.code === 22 || err.code === 1014));
  if (!isQuota || Date.now() - lastStorageWarn < 60000) return;
  lastStorageWarn = Date.now();
  if (typeof showToast === 'function') showToast('No se pudo guardar: el espacio del navegador está lleno. Descarga una copia de seguridad en Configuración.', 'danger', 9000);
}

// Cuánto espacio del navegador usa la app (los navegadores dan unos 5 millones de caracteres)
const STORAGE_BUDGET_CHARS = 5000000;
function storageUsage() {
  let chars = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const v = localStorage.getItem(k) || '';
      chars += k.length + v.length;
    }
  } catch (e) { return { chars: 0, pct: 0 }; }
  return { chars, pct: Math.min(100, Math.round(chars / STORAGE_BUDGET_CHARS * 100)) };
}

// Una venta guardada en un cierre: sin el texto repetido de platos cuando ya trae el detalle
function compactArchivedSale(sale) {
  const out = Object.assign({}, sale);
  if (Array.isArray(out.items) && out.items.length && out.itemsSummary) delete out.itemsSummary;
  return out;
}

function compactClosures(closures) {
  (closures || []).forEach(cl => {
    if (Array.isArray(cl.salesSnapshot)) cl.salesSnapshot = cl.salesSnapshot.map(compactArchivedSale);
  });
  return closures;
}

function saleSummaryText(sale) {
  if (sale.itemsSummary) return sale.itemsSummary;
  return saleItems(sale).map(i => `${formatQty(i.qty)}x ${i.name}`).join(', ');
}

// Datos de pago de la demostración (banco mexicano y cuenta inventada) que no deben verse al cliente
const DEMO_QR_URL = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=TERRAZACONTROL-PAGO-MESA-TRANSFERENCIA';
const DEMO_CLABE = '012180015555555555';
const DEMO_OWNERS = ['TerrazaControl Gastrobar S.A.', 'Terraza Gastrobar S.A.'];
const QR_KEY = 'terraza_qr_base64';

function cleanPaymentSettings(settings) {
  if (!settings) return settings;
  if (settings.qrImageUrl === DEMO_QR_URL) settings.qrImageUrl = '';
  if (settings.bankClabe === DEMO_CLABE) {
    settings.bankClabe = '';
    if (settings.bankName === 'BBVA Bancomer') settings.bankName = '';
    if (DEMO_OWNERS.includes(settings.accountOwner)) settings.accountOwner = '';
  }
  // La foto subida vive solo en su propia clave; antes también se copiaba aquí y ocupaba el doble
  if (typeof settings.qrImageUrl === 'string' && settings.qrImageUrl.startsWith('data:')) {
    try {
      const stored = localStorage.getItem(QR_KEY);
      if (!stored) localStorage.setItem(QR_KEY, settings.qrImageUrl);
      settings.qrImageUrl = '';
      // Quitar también la copia del almacén ya guardado, para liberar espacio de una vez
      const st = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (st && st.settings && typeof st.settings.qrImageUrl === 'string' && st.settings.qrImageUrl.startsWith('data:')) {
        st.settings.qrImageUrl = '';
        localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
      }
    } catch (e) { /* si no hay espacio, se deja donde estaba */ }
  }
  return settings;
}

// El QR que se muestra al cobrar: el enlace guardado o la foto subida
function getPaymentQr() {
  const url = appState.settings && appState.settings.qrImageUrl;
  if (url && url !== DEMO_QR_URL) return url;
  let stored = null;
  try { stored = localStorage.getItem(QR_KEY); } catch (e) { stored = null; }
  return stored || '';
}

// Reduce la foto del QR a un tamaño que se lee bien y pesa poco
function shrinkQrImage(dataUrl, maxSide = 640) {
  return new Promise(resolve => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext && canvas.getContext('2d');
          if (!ctx) { resolve(dataUrl); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/png');
          if (!out || out.length > 350000) out = canvas.toDataURL('image/jpeg', 0.88);
          resolve(out && out.startsWith('data:image') && out.length < dataUrl.length ? out : dataUrl);
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch (e) { resolve(dataUrl); }
  });
}

// Una foto vieja muy pesada se reduce una vez al abrir la app
async function shrinkStoredQrIfLarge() {
  let stored = null;
  try { stored = localStorage.getItem(QR_KEY); } catch (e) { return; }
  if (!stored || stored.length < 400000) return;
  const smaller = await shrinkQrImage(stored);
  if (smaller.length < stored.length) {
    try { localStorage.setItem(QR_KEY, smaller); if (typeof scheduleCloudPush === 'function') scheduleCloudPush(); } catch (e) { /* se queda la original */ }
  }
}

function saveToLocalStorage() {
  if (typeof refreshRecipeStocks === 'function') refreshRecipeStocks();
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
      dailyMenu: appState.dailyMenu,
      wasteLogs: appState.wasteLogs || [],
      stockMovements: appState.stockMovements || [],
      rolePins: appState.rolePins || {},
      folioCounters: appState.folioCounters || {},
      suppliers: appState.suppliers || [],
      purchases: appState.purchases || [],
      plannedPurchases: appState.plannedPurchases || {},
      drivers: appState.drivers || [],
      dataReset: appState.dataReset || { at: 0 },
      employees: appState.employees || []
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {
    console.error('Error al guardar en LocalStorage:', e);
    warnStorageFull(e);
  }
  if (typeof scheduleCloudPush === 'function') scheduleCloudPush();
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Cuentas del equipo y sesión activa ('admin' o 'emp:<id>'); las sesiones por rol de antes ya no valen
      appState.employees = Array.isArray(parsed.employees) ? parsed.employees.filter(e => e && e.id && e.name) : [];
      appState.currentUser = userFromSessionKey(localStorage.getItem('terraza_session_active'));
      // Lo que no esté guardado empieza vacío: la app ya no carga datos de ejemplo
      appState.inventory = Array.isArray(parsed.inventory) ? parsed.inventory : [];
      appState.tables = Array.isArray(parsed.tables) ? parsed.tables : [];
      appState.kitchenTickets = Array.isArray(parsed.kitchenTickets) ? parsed.kitchenTickets : [];
      appState.deliveries = Array.isArray(parsed.deliveries) ? parsed.deliveries : [];
      appState.salesHistory = Array.isArray(parsed.salesHistory) ? parsed.salesHistory : [];
      appState.dailyExpenses = Array.isArray(parsed.dailyExpenses) ? parsed.dailyExpenses : [];
      appState.dataReset = parsed.dataReset && typeof parsed.dataReset === 'object' ? parsed.dataReset : { at: 0 };

      // Cargar Menú del Día
      if (Array.isArray(parsed.dailyMenu)) {
        appState.dailyMenu = parsed.dailyMenu;
      } else {
        appState.dailyMenu = [];
      }

      // Categorías: las tuyas; las cuatro iniciales solo si no hay ninguna
      appState.inventoryCategories = Array.isArray(parsed.inventoryCategories) && parsed.inventoryCategories.length > 0
        ? parsed.inventoryCategories
        : [...DEFAULT_INVENTORY_CATEGORIES];

      appState.readyTablesToServe = Array.isArray(parsed.readyTablesToServe) ? parsed.readyTablesToServe : [];

      // Cierres de caja: antes se guardaban dos veces (en el almacén y en una copia aparte).
      // Se juntan las dos listas sin perder ningún cierre y se deja una sola copia.
      const hiddenClosuresRaw = localStorage.getItem('terraza_control_monthly_closures');
      let hiddenClosures = [];
      if (hiddenClosuresRaw) {
        try { const h = JSON.parse(hiddenClosuresRaw); if (Array.isArray(h)) hiddenClosures = h; } catch (e) { hiddenClosures = []; }
      }
      const storeClosures = Array.isArray(parsed.monthlyClosuresHistory) ? parsed.monthlyClosuresHistory : [];
      const closureKey = cl => cl && (cl.id || `${cl.folio}|${cl.timestamp || cl.closedAt}`);
      const mergedClosures = [];
      const seenClosures = new Set();
      storeClosures.concat(hiddenClosures).forEach(cl => {
        const k = closureKey(cl);
        if (!cl || seenClosures.has(k)) return;
        seenClosures.add(k);
        mergedClosures.push(cl);
      });
      mergedClosures.sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
      appState.monthlyClosuresHistory = compactClosures(mergedClosures);
      if (hiddenClosuresRaw !== null) {
        try {
          const storeNow = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
          storeNow.monthlyClosuresHistory = appState.monthlyClosuresHistory;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(storeNow));
          // Solo se quita la copia aparte cuando la lista completa ya quedó guardada
          const check = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
          if (Array.isArray(check.monthlyClosuresHistory) && check.monthlyClosuresHistory.length === appState.monthlyClosuresHistory.length) {
            localStorage.removeItem('terraza_control_monthly_closures');
          }
        } catch (e) {
          warnStorageFull(e);
        }
      }

      // Cargar bitácora de mermas y consumos de cocina
      appState.wasteLogs = Array.isArray(parsed.wasteLogs) ? parsed.wasteLogs : [];

      // Cargar historial de movimientos de inventario
      appState.stockMovements = Array.isArray(parsed.stockMovements) ? parsed.stockMovements : [];

      // Cargar PIN personalizados por rol
      appState.rolePins = parsed.rolePins && typeof parsed.rolePins === 'object' ? parsed.rolePins : {};
      appState.folioCounters = parsed.folioCounters && typeof parsed.folioCounters === 'object' ? parsed.folioCounters : {};
      appState.suppliers = Array.isArray(parsed.suppliers) ? parsed.suppliers : [];
      appState.drivers = Array.isArray(parsed.drivers) ? parsed.drivers : [];
      appState.purchases = Array.isArray(parsed.purchases) ? parsed.purchases : [];
      appState.plannedPurchases = parsed.plannedPurchases && typeof parsed.plannedPurchases === 'object' ? parsed.plannedPurchases : {};

      appState.soundEnabled = parsed.soundEnabled !== undefined ? parsed.soundEnabled : true;
      appState.settings = Object.assign({}, DEFAULT_SETTINGS, parsed.settings || {});
      cleanPaymentSettings(appState.settings);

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
      }

      // Las mesas son las que tú creaste: no se renombran ni se completan con mesas de ejemplo
      appState.tables = appState.tables.filter(t => t && typeof t === 'object' && t.id);

      return;
    }
  } catch (e) {
    // Si lo guardado no se puede leer, se aparta una copia intacta antes de seguir
    console.warn('No se pudieron leer los datos guardados:', e);
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw && !localStorage.getItem(STORAGE_KEY + '_ilegible')) localStorage.setItem(STORAGE_KEY + '_ilegible', raw);
    } catch (err) {}
    appState.unreadableData = true;
  }

  // Primera vez en este equipo (o datos ilegibles): la app empieza vacía, sin datos de ejemplo
  startEmptyState();
}

function startEmptyState() {
  const currentSavedUser = appState.currentUser;
  appState.inventory = [];
  appState.tables = [];
  appState.kitchenTickets = [];
  appState.deliveries = [];
  appState.salesHistory = [];
  appState.dailyExpenses = [];
  appState.monthlyClosuresHistory = appState.monthlyClosuresHistory || [];
  appState.dailyMenu = [];
  appState.inventoryCategories = [...DEFAULT_INVENTORY_CATEGORIES];
  appState.readyTablesToServe = [];
  appState.wasteLogs = [];
  appState.stockMovements = [];
  appState.purchases = [];
  appState.plannedPurchases = {};
  appState.suppliers = appState.suppliers || [];
  appState.drivers = appState.drivers || [];
  appState.rolePins = appState.rolePins || {};
  appState.folioCounters = appState.folioCounters || {};
  appState.dataReset = appState.dataReset || { at: 0 };
  appState.employees = appState.employees || [];
  appState.settings = Object.assign({}, DEFAULT_SETTINGS, appState.settings || {});
  appState.soundEnabled = appState.soundEnabled !== false;
  appState.currentUser = currentSavedUser;
}

// =============================================================================
// 6. SISTEMA DE AUTENTICACIÓN Y CONTROL DE ACCESO POR ROLES (RBAC)
// =============================================================================

// Tarjetas de la entrada: el administrador y cada empleado activo
function renderLoginAccounts() {
  const grid = document.getElementById('loginRolesCardsGrid');
  if (!grid) return;
  const current = document.getElementById('loginRoleSelect')?.value || 'admin';
  const order = r => EMPLOYEE_ROLES.indexOf(r);
  const emps = activeEmployees().slice().sort((a, b) => order(a.role) - order(b.role) || String(a.name).localeCompare(String(b.name), 'es'));
  const cards = [{ key: 'admin', role: 'admin', name: 'Administrador', sub: 'Todo: ventas, caja e inventario', avatar: '👑' }]
    .concat(emps.map(e => ({ key: 'emp:' + e.id, role: e.role, name: e.name, sub: SYSTEM_ROLES[e.role].title, avatar: SYSTEM_ROLES[e.role].avatar })));
  grid.innerHTML = cards.map(c => `
    <button type="button" class="role-card role-${c.role}" data-role="${escapeHtml(c.key)}" role="radio" aria-checked="false">
      <div class="role-icon" aria-hidden="true">${c.avatar}</div>
      <div class="role-info">
        <strong>${escapeHtml(c.name)}</strong>
        <span>${escapeHtml(c.sub)}</span>
      </div>
    </button>`).join('');
  const hint = document.getElementById('loginNoEmployeesHint');
  if (hint) hint.hidden = emps.length > 0;
  selectRoleQuick(cards.some(c => c.key === current) ? current : 'admin', { keepFocus: true });
}

function accountForKey(key) {
  if (key === 'admin') return { key, name: 'Administrador', pin: getRolePin('admin') };
  if (typeof key === 'string' && key.startsWith('emp:')) {
    const emp = getEmployee(key.slice(4));
    if (emp && emp.active !== false && SYSTEM_ROLES[emp.role]) return { key, name: emp.name, pin: emp.pin };
  }
  return null;
}

window.selectRoleQuick = function (roleKey, opts = {}) {
  const account = accountForKey(roleKey);
  if (!account) return;
  const roleSelect = document.getElementById('loginRoleSelect');
  if (roleSelect) roleSelect.value = roleKey;

  document.querySelectorAll('#loginRolesCardsGrid .role-card').forEach(card => {
    const on = card.getAttribute('data-role') === roleKey;
    card.classList.toggle('active', on);
    card.setAttribute('aria-checked', on ? 'true' : 'false');
    card.tabIndex = on ? 0 : -1;
  });

  const pinLabel = document.getElementById('loginPinLabel');
  if (pinLabel) pinLabel.textContent = `PIN de ${account.name}`;

  const errorBox = document.getElementById('loginErrorMessage');
  if (errorBox) errorBox.style.display = 'none';
  updateLoginLockUI();

  const passInput = document.getElementById('loginPassword');
  if (passInput) {
    passInput.value = '';
    if (!opts.keepFocus) passInput.focus();
  }
};

// Después de 5 PIN equivocados seguidos, la entrada se bloquea 30 segundos (también si recargas la página)
const LOGIN_LOCK_KEY = 'terraza_login_lock';
const LOGIN_MAX_TRIES = 5;
const LOGIN_LOCK_MS = 30000;

function getLoginLock() {
  try { return JSON.parse(localStorage.getItem(LOGIN_LOCK_KEY) || '{}') || {}; } catch (e) { return {}; }
}

function setLoginLock(lock) {
  try { localStorage.setItem(LOGIN_LOCK_KEY, JSON.stringify(lock)); } catch (e) {}
}

function loginLockedForMs() {
  const until = Number(getLoginLock().until) || 0;
  return Math.max(0, until - Date.now());
}

let loginLockTimer = null;
function updateLoginLockUI() {
  const btn = document.getElementById('btnLoginSubmit');
  const errorBox = document.getElementById('loginErrorMessage');
  const errorText = document.getElementById('loginErrorText');
  const ms = loginLockedForMs();
  clearTimeout(loginLockTimer);
  if (ms > 0) {
    if (btn) btn.disabled = true;
    if (errorBox && errorText) {
      errorText.textContent = `Demasiados PIN equivocados. Espera ${Math.ceil(ms / 1000)} segundos para intentar de nuevo.`;
      errorBox.style.display = 'flex';
    }
    loginLockTimer = setTimeout(updateLoginLockUI, 1000);
  } else {
    if (btn) btn.disabled = false;
    if (getLoginLock().until) {
      setLoginLock({ fails: 0 });
      if (errorBox) errorBox.style.display = 'none';
    }
  }
}

// Abre la sesión de una cuenta ya comprobada ('admin' o 'emp:<id>')
function startSession(key) {
  const user = userFromSessionKey(key);
  if (!user) return;
  appState.currentUser = user;
  localStorage.setItem('terraza_session_active', key);
  saveToLocalStorage();
  applyUserSession();
}

function handleFormLogin(e) {
  if (e) e.preventDefault();

  const roleSelect = document.getElementById('loginRoleSelect');
  const passInput = document.getElementById('loginPassword');
  const errorBox = document.getElementById('loginErrorMessage');
  const errorText = document.getElementById('loginErrorText');

  if (loginLockedForMs() > 0) { updateLoginLockUI(); return; }

  const key = roleSelect ? roleSelect.value : 'admin';
  const enteredPin = passInput ? passInput.value.trim() : '';
  const account = accountForKey(key);

  if (!account) {
    if (errorBox && errorText) {
      errorText.textContent = 'Esa cuenta ya no está activa. Elige otra.';
      errorBox.style.display = 'flex';
    }
    renderLoginAccounts();
    return;
  }

  if (account.pin && enteredPin === account.pin) {
    setLoginLock({ fails: 0 });
    if (errorBox) errorBox.style.display = 'none';
    if (passInput) passInput.value = '';
    startSession(key);
    playSound('ready');
    showToast(`Hola, ${(account.name)}.`, 'success');
    return;
  }

  const lock = getLoginLock();
  const fails = (Number(lock.fails) || 0) + 1;
  if (fails >= LOGIN_MAX_TRIES) {
    setLoginLock({ fails: 0, until: Date.now() + LOGIN_LOCK_MS });
    updateLoginLockUI();
  } else {
    setLoginLock({ fails });
    const left = LOGIN_MAX_TRIES - fails;
    if (errorBox && errorText) {
      errorText.textContent = `PIN equivocado para ${account.name}. ${left === 1 ? 'Te queda 1 intento' : `Te quedan ${left} intentos`} antes de esperar 30 segundos.`;
      errorBox.style.display = 'flex';
    }
  }
  if (passInput) {
    passInput.focus();
    passInput.select();
  }
}

function logout() {
  appState.currentUser = null;
  localStorage.removeItem('terraza_session_active');
  saveToLocalStorage();

  // Limpiar campos de entrada y avisos
  const passInput = document.getElementById('loginPassword');
  if (passInput) passInput.value = '';
  const errorBox = document.getElementById('loginErrorMessage');
  if (errorBox) errorBox.style.display = 'none';
  closeNotifDropdown();

  applyUserSession();
  renderLoginAccounts();
  updateLoginLockUI();
  playSound('click');
}

// Pantalla con la que empieza cada rol
function homeTabFor(user) {
  return (user && user.homeTab) || 'tab-dashboard';
}

function applyUserSession() {
  const loginScreen = document.getElementById('loginScreen');
  const appShell = document.getElementById('appShell');

  // Si la cuenta se desactivó o se borró (también desde otro equipo), se cierra la sesión
  if (appState.currentUser && appState.currentUser.employeeId) {
    const fresh = userFromSessionKey('emp:' + appState.currentUser.employeeId);
    if (!fresh) {
      appState.currentUser = null;
      localStorage.removeItem('terraza_session_active');
      showToast('Tu cuenta ya no está activa. Habla con el administrador.', 'warning', 6000);
    } else {
      appState.currentUser = fresh; // nombre o rol actualizados
    }
  }

  if (!appState.currentUser) {
    if (loginScreen) loginScreen.style.display = 'flex';
    if (appShell) appShell.style.display = 'none';
    renderLoginAccounts();
    return;
  }

  if (loginScreen) loginScreen.style.display = 'none';
  if (appShell) appShell.style.display = 'flex';

  const user = appState.currentUser;

  const avatarEl = document.getElementById('headerUserAvatar');
  if (avatarEl) avatarEl.textContent = user.avatar;
  const nameEl = document.getElementById('headerUserName');
  if (nameEl) nameEl.textContent = user.name;

  const roleBadge = document.getElementById('headerUserRoleBadge');
  if (roleBadge) {
    roleBadge.textContent = user.title;
    roleBadge.className = `user-role-badge ${user.badgeClass}`;
    roleBadge.hidden = user.name === user.title;
  }

  // Debajo del nombre de la app va el nombre de tu negocio, si lo escribiste
  const subtitleEl = document.getElementById('headerSystemSubtitle');
  if (subtitleEl) {
    const biz = ((appState.settings && appState.settings.businessName) || '').trim();
    subtitleEl.textContent = biz && biz !== 'TerrazaControl' ? biz : '';
    subtitleEl.hidden = !subtitleEl.textContent;
  }

  const footerLabel = document.getElementById('footerUserRoleLabel');
  if (footerLabel) footerLabel.textContent = userLabel(user);

  const initialTab = homeTabFor(user);

  // Cada rol ve solo sus secciones
  document.querySelectorAll('.tab-button').forEach(btn => {
    const targetTab = btn.getAttribute('data-tab');
    const allowed = (user.allowedTabs || []).includes(targetTab);
    btn.style.display = allowed ? 'inline-flex' : 'none';
    btn.classList.toggle('active', allowed && targetTab === initialTab);
    if (allowed && targetTab === initialTab) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
  });
  // Con una sola sección no hace falta la barra
  const nav = document.getElementById('mainTabsNav');
  if (nav) nav.classList.toggle('single-tab', (user.allowedTabs || []).length <= 1);

  document.querySelectorAll('.dashboard-modules-grid .module-action-card').forEach(card => {
    const modTab = card.getAttribute('data-module-tab');
    card.style.display = !modTab || (user.allowedTabs || []).includes(modTab) ? 'flex' : 'none';
  });

  document.querySelectorAll('.btn-breadcrumb-back').forEach(btn => {
    btn.style.display = (user.allowedTabs || []).includes('tab-dashboard') ? 'inline-flex' : 'none';
  });

  document.querySelectorAll('.tab-pane').forEach(pane => pane.classList.toggle('active', pane.id === initialTab));

  enforceRoleUIConstraints(user.role);
  renderAll();
}

function enforceRoleUIConstraints(role) {
  const isAdmin = role === 'admin';
  const btnNewSupply = document.getElementById('btnOpenNewSupplyModal');
  const btnPurchases = document.getElementById('btnOpenPurchases');
  const btnNewTable = document.getElementById('btnOpenNewTableModal');
  const btnNewDelivery = document.getElementById('btnOpenNewDeliveryModal');
  const btnDrivers = document.getElementById('btnManageDrivers');
  if (btnPurchases) btnPurchases.hidden = !isAdmin;
  if (btnNewSupply) btnNewSupply.style.display = isAdmin ? 'inline-flex' : 'none';
  if (btnNewTable) btnNewTable.style.display = isAdmin ? 'inline-flex' : 'none';
  // El administrador y el repartidor pueden crear domicilios
  if (btnNewDelivery) btnNewDelivery.style.display = (isAdmin || role === 'repartidor') ? 'inline-flex' : 'none';
  if (btnDrivers) btnDrivers.hidden = !isAdmin;
}

// =============================================================================
// 7. NOTIFICACIONES TOAST DINÁMICAS
// =============================================================================

// Devuelve los avisos a la página cuando se cierra la ventana que los tenía
function releaseToastContainer(dialog) {
  const container = document.getElementById('toastContainer');
  if (container && dialog && dialog.contains(container)) document.body.appendChild(container);
}
document.addEventListener('close', e => releaseToastContainer(e.target), true);

function showToast(message, type = 'info', durationMs = 3500) {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.className = 'toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  // Con una ventana abierta, el aviso va dentro de ella para que se vea encima
  const openDialogs = [...document.querySelectorAll('dialog[open]')];
  const host = openDialogs.length ? openDialogs[openDialogs.length - 1] : document.body;
  if (container.parentElement !== host) host.appendChild(container);

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const iconMap = {
    success: '✅',
    warning: '⚠️',
    danger: '⛔',
    info: 'ℹ️'
  };

  // El mensaje se muestra como texto: así un nombre con código HTML no se ejecuta
  const iconEl = document.createElement('span');
  iconEl.textContent = iconMap[type] || '🔔';
  const msgEl = document.createElement('div');
  msgEl.textContent = String(message ?? '');
  toast.append(iconEl, msgEl);

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'fadeOutRight 0.3s ease-out forwards';
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, durationMs);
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
      html += `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`;
    });
    filterSelect.innerHTML = html;
    filterSelect.value = categories.includes(currentVal) ? currentVal : 'all';
  }

  // Actualizar selector en el formulario de "Nuevo Insumo"
  if (supplySelect) {
    const currentVal = supplySelect.value;
    let html = '';
    categories.forEach(cat => {
      html += `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`;
    });
    supplySelect.innerHTML = html;
    supplySelect.value = categories.includes(currentVal) ? currentVal : (categories[0] || '');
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
          <span>${escapeHtml(cat)}</span>
          <small class="category-count">(${itemCount} ${itemCount === 1 ? 'producto' : 'productos'})</small>
        </div>
        <button type="button" class="btn-delete-category" data-cat-delete="${escapeHtml(cat)}" aria-label="Eliminar categoría ${escapeHtml(cat)}">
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

  const catName = input.value.trim().replace(/\s+/g, ' ').slice(0, 40);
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

window.deleteCategoryHandler = async function (categoryName) {
  if (!appState.inventoryCategories) return;

  if (appState.inventoryCategories.length <= 1) {
    showToast('Debe existir al menos una categoría en el sistema', 'warning');
    return;
  }

  // Reasignar insumos que usaban esta categoría a otra disponible para no romper integridad
  const remainingCategories = appState.inventoryCategories.filter(c => c !== categoryName);
  const fallbackCat = remainingCategories[0] || 'Abarrotes';
  const affected = (appState.inventory || []).filter(item => item.category === categoryName).length;
  const question = affected > 0
    ? `¿Eliminar la categoría "${categoryName}"? Sus ${affected} ${affected === 1 ? 'producto pasa' : 'productos pasan'} a "${fallbackCat}".`
    : `¿Eliminar la categoría "${categoryName}"? No tiene productos.`;
  if (!(await askConfirm(question, 'Eliminar'))) return;
  if (!(appState.inventoryCategories || []).includes(categoryName)) return;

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

function canEditInventory() {
  return !(appState.currentUser && appState.currentUser.role === 'cocina');
}

function renderInventory() {
  const tbody = document.getElementById('inventoryTableBody');
  const emptyState = document.getElementById('inventoryEmptyState');
  const searchVal = (document.getElementById('inventorySearchInput')?.value || '').toLowerCase().trim();
  const catVal = document.getElementById('inventoryCategoryFilter')?.value || 'all';
  const statusVal = document.getElementById('inventoryStatusFilter')?.value || 'all';

  if (!tbody) return;

  const filtered = appState.inventory.filter(item => {
    const matchesSearch = String(item.name || '').toLowerCase().includes(searchVal) || String(item.id || '').toLowerCase().includes(searchVal);
    const matchesCat = catVal === 'all' || item.category === catVal;
    const st = invStatus(item);
    let matchesStatus = true;
    if (statusVal === 'alert') matchesStatus = st.alert;
    else if (statusVal === 'optimal') matchesStatus = !st.alert;
    else if (statusVal === 'agotado') matchesStatus = st.level === 'agotado';
    return matchesSearch && matchesCat && matchesStatus;
  });

  tbody.innerHTML = '';
  if (filtered.length === 0) {
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';
    const canEdit = canEditInventory();

    filtered.forEach(item => {
      const st = invStatus(item);
      const stock = Number(item.stock) || 0;
      const min = Number(item.minStock) || 0;
      // Nivel sugerido: el doble del mínimo. Sin mínimo, lleno si hay algo
      const percent = min > 0 ? Math.max(0, Math.min(100, Math.round((stock / (min * 2)) * 100))) : (stock > 0 ? 100 : 0);
      const unit = escapeHtml(item.unit || '');
      const recipe = hasRecipe(item);
      const id = escapeHtml(item.id);

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="inv-c-name">
          <div class="item-name-cell">
            <span class="item-name">
              ${escapeHtml(item.name)}
              ${item.isForSale ? `<span class="badge-status status-optimal inv-menu-badge" title="Visible en la carta">⭐ Menú: ${escapeHtml(repMoney(item.salePrice))}</span>` : ''}
            </span>
            <span class="item-id">ID: ${id}${recipe ? ' · con receta' : ''}</span>
          </div>
        </td>
        <td class="inv-c-cat" data-label="Categoría">
          <span class="category-tag">${escapeHtml(item.category || '')}</span>
        </td>
        <td class="inv-c-stock" data-label="Stock">
          <span class="stock-value ${st.alert ? 'color-warning' : ''}">
            ${escapeHtml(formatQty(stock))} <small class="inv-unit">${unit}</small>
          </span>
        </td>
        <td class="inv-c-level" data-label="Nivel">
          <div class="stock-progress-wrap">
            <div class="stock-bar-track">
              <div class="stock-bar-fill ${st.fill}" style="width: ${percent}%;"></div>
            </div>
            <small class="inv-level-text">${min > 0 ? `${percent}% de nivel sugerido` : 'Sin mínimo de alerta'}</small>
          </div>
        </td>
        <td class="inv-c-min" data-label="Mínimo">
          <span class="inv-mono">${escapeHtml(formatQty(min))} ${unit}</span>
        </td>
        <td class="inv-c-status" data-label="Estado">
          <span class="badge-status ${st.cls}">${st.label}</span>
        </td>
        <td class="inv-c-cost" data-label="Costo unit.">
          <span class="inv-mono inv-strong">${escapeHtml(repMoney(item.cost))}</span>
        </td>
        <td class="inv-c-actions">
          <div class="action-buttons-group">
            ${!canEdit ? '' : recipe
              ? '<span class="inv-recipe-note" title="El stock de este plato sale de sus ingredientes">Stock según receta</span>'
              : `<button type="button" class="btn-secondary btn-sm inv-entry-btn" data-inv-entry="${id}" title="Sumar lo que llegó">＋ Entrada</button>`}
            ${canEdit ? `
            <button type="button" class="btn-icon" data-inv-edit="${id}" title="Editar" aria-label="Editar ${escapeHtml(item.name)}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
            </button>
            <button type="button" class="btn-icon btn-delete" data-inv-delete="${id}" title="Eliminar" aria-label="Eliminar ${escapeHtml(item.name)}">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
              </svg>
            </button>` : ''}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  updateInventoryKpisAndBanner();
}

// Registrar lo que llegó de un producto, con la cantidad exacta
function openStockEntry(id) {
  const item = getInventoryItem(id);
  if (!item) return;
  if (!canEditInventory()) { showToast('Los cocineros solo pueden reportar consumos o mermas.', 'warning'); return; }
  if (hasRecipe(item)) { showToast(`El stock de "${item.name}" sale de los ingredientes de su receta.`, 'info'); return; }
  const dialog = document.createElement('dialog');
  dialog.className = 'app-modal';
  dialog.innerHTML = `
    <form class="modal-card stock-entry-card" style="max-width: 440px;">
      <div class="modal-header"><h3>＋ Registrar entrada</h3><button type="button" class="btn-close-modal" data-entry="cancel" aria-label="Cerrar">&times;</button></div>
      <div class="stock-entry-body">
        <p class="stock-entry-item"><strong></strong><span></span></p>
        <label for="stockEntryQty">¿Cuánto llegó?</label>
        <div class="stock-entry-row">
          <input type="text" id="stockEntryQty" inputmode="decimal" autocomplete="off" placeholder="Ej: 2,5">
          <span class="stock-entry-unit"></span>
        </div>
        <label for="stockEntryNote">Nota (opcional)</label>
        <input type="text" id="stockEntryNote" maxlength="80" autocomplete="off" placeholder="Ej: Devolución, regalo del proveedor">
        <p class="inv-form-error" role="alert" hidden></p>
        <p class="stock-entry-hint" hidden>¿La compraste? En <button type="button" class="btn-link" data-entry="purchase">Registrar como compra</button> se guarda el precio y el proveedor.</p>
      </div>
      <div class="modal-footer" style="gap: 0.5rem;">
        <button type="button" class="btn-secondary" data-entry="cancel">Cancelar</button>
        <button type="submit" class="btn-primary">Sumar al stock</button>
      </div>
    </form>
  `;
  dialog.querySelector('.stock-entry-item strong').textContent = item.name;
  dialog.querySelector('.stock-entry-item span').textContent = ` · hay ${formatQty(item.stock)} ${item.unit || ''}`;
  dialog.querySelector('.stock-entry-unit').textContent = item.unit || '';
  if (typeof canReceivePurchases === 'function' && canReceivePurchases()) dialog.querySelector('.stock-entry-hint').hidden = false;
  const qtyInput = dialog.querySelector('#stockEntryQty');
  const errEl = dialog.querySelector('.inv-form-error');
  const close = () => { if (dialog.open && dialog.close) dialog.close(); releaseToastContainer(dialog); dialog.remove(); };
  dialog.addEventListener('click', e => {
    const b = e.target.closest('[data-entry]');
    if (!b) return;
    if (b.dataset.entry === 'cancel') close();
    if (b.dataset.entry === 'purchase') {
      const qty = parseQtyInput(qtyInput.value);
      close();
      openPurchaseForm([{ itemId: item.id, qty: qty > 0 ? qty : 0 }]);
    }
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  dialog.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    const qty = parseQtyInput(qtyInput.value);
    if (!(qty > 0)) { errEl.textContent = 'Escribe una cantidad mayor que 0.'; errEl.hidden = false; qtyInput.focus(); return; }
    const current = getInventoryItem(item.id);
    if (!current) { close(); return; }
    const note = dialog.querySelector('#stockEntryNote').value.trim();
    const prevStock = Number(current.stock) || 0;
    current.stock = Math.round((prevStock + qty) * 1000) / 1000;
    logStockMovement({ item: current, type: 'entrada', prevStock, newStock: current.stock, reason: note ? `Entrada: ${note}` : 'Entrada registrada' });
    saveToLocalStorage();
    close();
    renderInventory();
    renderDashboard();
    renderNotifications();
    playSound('click');
    showToast(`Se sumaron ${formatQty(qty)} ${current.unit || ''} a ${current.name}.`, 'success');
  });
  document.body.appendChild(dialog);
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
  setTimeout(() => qtyInput.focus(), 50);
}
window.openStockEntry = openStockEntry;

function updateInventoryKpisAndBanner() {
  const total = appState.inventory.length;
  let optimal = 0;
  let low = 0;
  let critical = 0;
  const alertItems = [];

  appState.inventory.forEach(item => {
    const st = invStatus(item);
    if (st.level === 'agotado' || st.level === 'critico') {
      critical++;
      alertItems.push(item);
    } else if (st.level === 'bajo') {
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
        <span>${escapeHtml(item.name)}</span>
        <strong>(${escapeHtml(formatQty(item.stock))} / mín ${escapeHtml(formatQty(item.minStock))} ${escapeHtml(item.unit)})</strong>
        ${hasRecipe(item) ? '<small>según su receta</small>' : (canEditInventory() ? `<button type="button" class="btn-quick-add" data-inv-entry="${escapeHtml(item.id)}">＋ Entrada</button>` : '')}
      </div>
    `).join('');
  } else {
    banner.style.display = 'none';
    alertTagsList.innerHTML = '';
  }
  updateShoppingListBadge();
}

window.quickRestock = function (id, amount) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item || hasRecipe(item) || !(amount > 0)) return;

  const prevStock = Number(item.stock) || 0;
  item.stock = parseFloat((prevStock + amount).toFixed(2));
  logStockMovement({ item, type: 'entrada', prevStock, newStock: item.stock, reason: 'Reabastecimiento rápido' });
  saveToLocalStorage();
  renderInventory();
  renderDashboard();
  renderNotifications();
  playSound('click');
  showToast(`Reabastecido: +${amount} ${item.unit} a ${item.name}`, 'success');
};

// =============================================================================
// ALERTAS DE STOCK BAJO Y LISTA DE COMPRAS
// Un producto entra a la lista cuando su stock llega al mínimo. La cantidad
// sugerida lo lleva al doble del mínimo (el "nivel sugerido" del inventario),
// más lo que ya está apartado en mesas abiertas. Los platos con receta no se
// compran: entran sus ingredientes.
// =============================================================================
const SHOPPING_LEVELS = {
  agotado: { label: 'Agotado', icon: '⛔', order: 0 },
  critico: { label: 'Crítico', icon: '🔴', order: 1 },
  bajo: { label: 'Bajo', icon: '🟠', order: 2 },
  plan: { label: 'Pronóstico', icon: '📈', order: 3 }
};
const WHOLE_UNITS = ['unidades', 'unidad', 'gramos', 'g', 'ml', 'mililitros', 'piezas', 'pzas'];
let shoppingQtyOverrides = {};

function formatQty(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return v.toLocaleString('es-CO', { maximumFractionDigits: 2 });
}

function roundBuyQty(qty, unit) {
  if (!(qty > 0)) return 0;
  if (WHOLE_UNITS.includes(String(unit || '').trim().toLowerCase())) return Math.ceil(qty - 1e-9);
  return Math.ceil(qty * 2 - 1e-9) / 2; // Kg, litros, libras: de medio en medio
}

function stockLevel(item) {
  const stock = Number(item.stock) || 0;
  const min = Number(item.minStock) || 0;
  if (stock <= 0) return 'agotado';
  if (stock <= min * 0.5) return 'critico';
  if (stock <= min) return 'bajo';
  return null;
}

function getShoppingList() {
  const reserved = reservedByOpenTables();
  const planned = appState.plannedPurchases || {};
  return (appState.inventory || [])
    .filter(item => !hasRecipe(item) && (stockLevel(item) || Number(planned[item.id]) > 0))
    .map(item => {
      const stock = Number(item.stock) || 0;
      const min = Number(item.minStock) || 0;
      const held = reserved[item.id] || 0;
      const forLow = stockLevel(item) ? roundBuyQty(Math.max(min * 2 - (stock - held), min || 1), item.unit) : 0;
      const forPlan = Number(planned[item.id]) || 0;
      const suggested = Math.max(forLow, forPlan);
      const override = shoppingQtyOverrides[item.id];
      const qty = override !== undefined ? override : suggested;
      return {
        item,
        level: stockLevel(item) || 'plan',
        planned: forPlan,
        stock,
        min,
        held,
        suggested,
        qty,
        cost: (Number(item.cost) || 0) * qty
      };
    })
    // Agrupado por categoría (como se compra); dentro de cada una, lo más urgente primero
    .sort((a, b) => String(a.item.category || '').localeCompare(String(b.item.category || ''))
      || SHOPPING_LEVELS[a.level].order - SHOPPING_LEVELS[b.level].order
      || a.item.name.localeCompare(b.item.name));
}

function updateShoppingListBadge() {
  const badge = document.getElementById('shoppingListCountBadge');
  if (!badge) return;
  const n = getShoppingList().length;
  badge.textContent = n;
  badge.hidden = n === 0;
  // Si la lista está abierta (y no la están editando), se actualiza con los cambios del otro equipo
  const modal = document.getElementById('modalShoppingList');
  const editing = document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-shop-qty');
  if (modal && modal.open && !editing) renderShoppingList();
}

function canReceivePurchases() {
  return !appState.currentUser || appState.currentUser.role === 'admin';
}

function renderShoppingList() {
  const body = document.getElementById('shoppingListBody');
  if (!body) return;
  const list = getShoppingList();
  const subtitle = document.getElementById('shoppingListSubtitle');
  const total = list.reduce((acc, l) => acc + l.cost, 0);
  const canReceive = canReceivePurchases();
  ['btnShoppingCopy', 'btnShoppingDownload'].forEach(id => { const b = document.getElementById(id); if (b) b.disabled = !list.length; });
  const all = document.getElementById('btnShoppingReceiveAll');
  if (all) { all.disabled = !list.length; all.hidden = !canReceive; }
  document.querySelectorAll('#modalShoppingList .shop-footer [data-open-forecast]').forEach(b => { b.hidden = !canReceive; });

  if (!list.length) {
    if (subtitle) subtitle.textContent = 'Todo está por encima del mínimo';
    body.innerHTML = '<p class="rep-empty">No hay nada por comprar ahora. Cuando algo llegue a su mínimo aparecerá aquí.</p>'
      + (canReceive ? '<button type="button" class="btn-secondary fc-open" data-open-forecast>📈 Ver qué comprar según el pronóstico</button>' : '');
    return;
  }
  if (subtitle) subtitle.textContent = `${list.length} ${list.length === 1 ? 'producto' : 'productos'} · costo estimado ${repMoney(total)}`;

  let lastCat = null;
  body.innerHTML = `<ul class="shop-list">${list.map(l => {
    const cat = l.item.category || 'Sin categoría';
    const head = cat !== lastCat ? `<li class="shop-cat">${escapeHtml(cat)}</li>` : '';
    lastCat = cat;
    const lvl = SHOPPING_LEVELS[l.level];
    const step = WHOLE_UNITS.includes(String(l.item.unit || '').toLowerCase()) ? '1' : '0.5';
    return `${head}
      <li class="shop-row" data-shop-id="${escapeHtml(l.item.id)}">
        <div class="shop-info">
          <span class="shop-name">${escapeHtml(l.item.name)}</span>
          <span class="shop-meta"><span class="shop-level shop-level-${l.level}">${lvl.icon} ${lvl.label}</span>
            Quedan ${escapeHtml(formatQty(l.stock))} · mínimo ${escapeHtml(formatQty(l.min))} ${escapeHtml(l.item.unit)}${l.held > 0 ? ` · ${escapeHtml(formatQty(l.held))} apartado en mesas` : ''}${l.planned > 0 ? ` · El pronóstico pide ${escapeHtml(formatQty(l.planned))}` : ''}${getSupplier(l.item.supplierId) ? ` · Proveedor: ${escapeHtml(getSupplier(l.item.supplierId).name)}` : ''}</span>
        </div>
        <div class="shop-buy">
          <label class="shop-qty">
            <span class="sr-only">Cantidad a comprar de ${escapeHtml(l.item.name)}</span>
            <input type="number" inputmode="decimal" min="0" step="${step}" value="${l.qty}" data-shop-qty="${escapeHtml(l.item.id)}">
            <span class="shop-unit">${escapeHtml(l.item.unit)}</span>
          </label>
          <span class="shop-cost">${l.cost > 0 ? escapeHtml(repMoney(l.cost)) : ''}</span>
          ${canReceive ? `<button type="button" class="btn-secondary btn-sm shop-receive" data-shop-receive="${escapeHtml(l.item.id)}">Recibido</button>` : ''}
        </div>
      </li>`;
  }).join('')}</ul>`;
}

function openShoppingList() {
  shoppingQtyOverrides = {};
  renderShoppingList();
  const modal = document.getElementById('modalShoppingList');
  if (modal && !modal.open && modal.showModal) modal.showModal();
}
window.openShoppingList = openShoppingList;

function shoppingListText() {
  const list = getShoppingList().filter(l => l.qty > 0);
  const biz = (appState.settings && appState.settings.businessName) || 'TerrazaControl';
  const lines = [`Lista de compras · ${biz} · ${new Date().toLocaleDateString('es-CO')}`];
  let lastCat = null;
  list.forEach(l => {
    const cat = l.item.category || 'Sin categoría';
    if (cat !== lastCat) { lines.push('', cat); lastCat = cat; }
    const sup = getSupplier(l.item.supplierId);
    lines.push(`- ${l.item.name}: ${formatQty(l.qty)} ${l.item.unit}${sup ? ` (${sup.name})` : ''}`);
  });
  const total = list.reduce((acc, l) => acc + l.cost, 0);
  if (total > 0) lines.push('', `Costo estimado: ${repMoney(total)}`);
  return lines.join('\n');
}

let shoppingEventsReady = false;
function setupShoppingListEvents() {
  if (shoppingEventsReady) return;
  shoppingEventsReady = true;
  document.addEventListener('click', e => {
    if (!e.target.closest) return;
    if (e.target.closest('[data-open-shopping-list]')) { openShoppingList(); return; }
    if (e.target.closest('[data-close-shopping-list]')) { closeModal('modalShoppingList'); return; }
    const recv = e.target.closest('[data-shop-receive]');
    if (recv) {
      const line = getShoppingList().find(l => l.item.id === recv.getAttribute('data-shop-receive'));
      if (line) openPurchaseForm([{ itemId: line.item.id, qty: line.qty }]);
    }
  });
  document.addEventListener('input', e => {
    const id = e.target.getAttribute && e.target.getAttribute('data-shop-qty');
    if (!id) return;
    const v = parseFloat(String(e.target.value).replace(',', '.'));
    shoppingQtyOverrides[id] = isNaN(v) || v < 0 ? 0 : v;
    const line = getShoppingList().find(l => l.item.id === id);
    const row = e.target.closest('.shop-row');
    if (line && row) row.querySelector('.shop-cost').textContent = line.cost > 0 ? repMoney(line.cost) : '';
    const total = getShoppingList().reduce((acc, l) => acc + l.cost, 0);
    const subtitle = document.getElementById('shoppingListSubtitle');
    const n = getShoppingList().length;
    if (subtitle) subtitle.textContent = `${n} ${n === 1 ? 'producto' : 'productos'} · costo estimado ${repMoney(total)}`;
  });
  document.getElementById('btnShoppingCopy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shoppingListText());
      showToast('Lista copiada. Pégala en WhatsApp o en una nota para tu proveedor.', 'success');
    } catch (err) {
      showToast('No pude copiar automáticamente en este equipo. Usa "Descargar".', 'warning');
    }
  });
  document.getElementById('btnShoppingDownload')?.addEventListener('click', async () => {
    const downloads = await getDownloadsNamespace();
    if (!downloads) {
      showToast('Aquí no se puede descargar. Usa "Copiar lista".', 'warning');
      return;
    }
    try {
      await downloads.save({ filename: `lista-de-compras-${localDateStamp()}.txt`, data: shoppingListText() });
      showToast('Lista de compras descargada.', 'success');
    } catch (err) {
      if (err && err.code === 'declined') return;
      showToast('No se pudo descargar aquí. Usa "Copiar lista".', 'warning');
    }
  });
  document.getElementById('btnShoppingReceiveAll')?.addEventListener('click', () => {
    const list = getShoppingList().filter(l => l.qty > 0);
    if (list.length) openPurchaseForm(list.map(l => ({ itemId: l.item.id, qty: l.qty })));
  });
}

// Aviso cuando una venta, merma o ajuste deja un producto en su mínimo o lo agota
let lowStockQueue = [];
function noteLowStockCrossing(item, before, after) {
  if (!item || hasRecipe(item)) return;
  const min = Number(item.minStock) || 0;
  const crossedMin = before > min && after <= min;
  const ranOut = before > 0 && after <= 0;
  if (!crossedMin && !ranOut) return;
  if (!lowStockQueue.some(q => q.id === item.id)) lowStockQueue.push({ id: item.id, name: item.name, stock: after, unit: item.unit, out: after <= 0 });
  if (lowStockQueue.length === 1) setTimeout(flushLowStockAlerts, 0);
}

function flushLowStockAlerts() {
  const queue = lowStockQueue;
  lowStockQueue = [];
  if (!queue.length) return;
  const link = '<button type="button" class="toast-link" data-open-shopping-list>Ver lista de compras</button>';
  let msg;
  if (queue.length === 1) {
    const q = queue[0];
    msg = q.out
      ? `Se acabó <strong>${escapeHtml(q.name)}</strong>.`
      : `Se está acabando <strong>${escapeHtml(q.name)}</strong>: quedan ${escapeHtml(formatQty(q.stock))} ${escapeHtml(q.unit)}.`;
  } else {
    const names = queue.map(q => escapeHtml(q.name));
    msg = `Se están acabando ${queue.length} productos: ${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}.`;
  }
  showToast(`${msg} ${link}`, 'warning', 9000);
}

// =============================================================================
// COMPRAS A PROVEEDORES Y COSTO POR PLATO
// Cada compra suma al inventario, deja el movimiento, actualiza el costo del
// producto con el último precio pagado y, si se pagó con la caja, se anota como
// gasto del día. Con esos costos y las recetas se calcula cuánto cuesta cada
// plato y cuánto se gana con él.
// =============================================================================
let purchaseDraft = { lines: [] };
let purchasesTab = 'pronostico';
const LOW_MARGIN = 0.3; // menos de 30% de ganancia se marca como margen bajo

function singularUnit(unit) {
  const u = String(unit || 'unidad').trim().toLowerCase();
  const map = { unidades: 'unidad', gramos: 'gramo', litros: 'litro', libras: 'libra', piezas: 'pieza', mililitros: 'mililitro', paquetes: 'paquete', botellas: 'botella', cajas: 'caja' };
  return map[u] || u;
}

function getSupplier(id) {
  return (appState.suppliers || []).find(s => s.id === id) || null;
}

function sortedSuppliers() {
  return [...(appState.suppliers || [])].sort((a, b) => a.name.localeCompare(b.name));
}

function addSupplier(name, phone = '', notes = '') {
  const clean = String(name || '').trim().slice(0, 80);
  if (!clean) return null;
  if (!Array.isArray(appState.suppliers)) appState.suppliers = [];
  const existing = appState.suppliers.find(s => s.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const supplier = {
    id: 'PROV-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: clean,
    phone: String(phone || '').trim().slice(0, 30),
    notes: String(notes || '').trim().slice(0, 200),
    createdAt: Date.now()
  };
  appState.suppliers.push(supplier);
  return supplier;
}

// Costo de una unidad (o porción) de un producto: con receta, la suma de sus ingredientes
function unitCostOf(item) {
  if (!item) return { cost: 0, missing: [] };
  if (!hasRecipe(item)) {
    const cost = Number(item.cost) || 0;
    return { cost, missing: cost > 0 ? [] : [item.name] };
  }
  let cost = 0;
  const missing = [];
  getRecipe(item).forEach(r => {
    const ing = getInventoryItem(r.itemId);
    const c = ing ? Number(ing.cost) || 0 : 0;
    if (!c) missing.push(ing ? ing.name : r.itemId);
    cost += c * Number(r.qty);
  });
  return { cost, missing };
}

function soldUnitsByName(days) {
  const start = startOfDayMs(Date.now(), days - 1);
  const map = {};
  getAllSales().filter(s => s.timestamp >= start).forEach(s => saleItems(s).forEach(it => {
    map[it.name] = (map[it.name] || 0) + it.qty;
  }));
  return map;
}

function getDishCosts() {
  const sold = soldUnitsByName(30);
  return (appState.inventory || [])
    .filter(i => i.isForSale)
    .map(item => {
      const { cost, missing } = unitCostOf(item);
      const price = Number(item.salePrice) || 0;
      const profit = price - cost;
      const margin = price > 0 ? profit / price : 0;
      const units = sold[item.name] || 0;
      return { item, cost, missing, price, profit, margin, units, profit30: profit * units };
    })
    .sort((a, b) => a.margin - b.margin);
}

function purchasesThisMonth() {
  const d = new Date();
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  return (appState.purchases || []).filter(p => !p.cancelled && p.timestamp >= start);
}

// ---------- Formulario de compra ----------
function openPurchaseForm(lines = []) {
  if (!canReceivePurchases()) {
    showToast('Solo el administrador puede registrar compras.', 'warning');
    return;
  }
  purchaseDraft = {
    lines: lines.filter(l => getInventoryItem(l.itemId)).map(l => {
      const item = getInventoryItem(l.itemId);
      return { itemId: item.id, qty: Number(l.qty) || 0, unitCost: Number(item.cost) || 0 };
    })
  };
  // Proveedor sugerido: el habitual del primer producto que tenga uno
  const withSupplier = purchaseDraft.lines.map(l => getInventoryItem(l.itemId)).find(i => i.supplierId && getSupplier(i.supplierId));
  fillPurchaseSupplierSelect(withSupplier ? withSupplier.supplierId : '');
  document.getElementById('purNewSupplierName').value = '';
  document.getElementById('purNewSupplierPhone').value = '';
  document.getElementById('purNote').value = '';
  document.getElementById('purAddExpense').checked = true;
  renderPurchaseForm();
  const modal = document.getElementById('modalPurchase');
  if (modal && !modal.open && modal.showModal) modal.showModal();
}
window.openPurchaseForm = openPurchaseForm;

function fillPurchaseSupplierSelect(selectedId) {
  const sel = document.getElementById('purSupplier');
  if (!sel) return;
  sel.innerHTML = `<option value="">Sin proveedor</option>${sortedSuppliers().map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('')}<option value="__new">+ Proveedor nuevo</option>`;
  sel.value = selectedId && getSupplier(selectedId) ? selectedId : '';
  document.getElementById('purNewSupplierBox').hidden = true;
}

function renderPurchaseForm() {
  const list = document.getElementById('purLines');
  if (!list) return;
  if (!purchaseDraft.lines.length) {
    list.innerHTML = '<li class="rep-empty">Agrega los productos que compraste.</li>';
  } else {
    list.innerHTML = purchaseDraft.lines.map((l, idx) => {
      const item = getInventoryItem(l.itemId);
      const step = WHOLE_UNITS.includes(String(item.unit || '').toLowerCase()) ? '1' : '0.5';
      return `
        <li class="pur-line" data-pur-line="${idx}">
          <div class="pur-line-head">
            <span class="shop-name">${escapeHtml(item.name)}</span>
            <button type="button" class="pur-remove" data-pur-remove="${idx}" aria-label="Quitar ${escapeHtml(item.name)}">&times;</button>
          </div>
          <div class="pur-line-inputs">
            <label class="pur-mini"><span>Cantidad (${escapeHtml(item.unit)})</span>
              <input type="number" inputmode="decimal" min="0" step="${step}" value="${l.qty}" data-pur-qty="${idx}"></label>
            <label class="pur-mini"><span>Precio por ${escapeHtml(singularUnit(item.unit))}</span>
              <input type="number" inputmode="decimal" min="0" step="any" value="${l.unitCost}" data-pur-cost="${idx}"></label>
            <span class="pur-line-total" data-pur-line-total="${idx}">${escapeHtml(repMoney(l.qty * l.unitCost))}</span>
          </div>
        </li>`;
    }).join('');
  }
  const add = document.getElementById('purAddItem');
  if (add) {
    const used = new Set(purchaseDraft.lines.map(l => l.itemId));
    const options = (appState.inventory || []).filter(i => !hasRecipe(i) && !used.has(i.id))
      .sort((a, b) => a.name.localeCompare(b.name));
    add.innerHTML = `<option value="">Elige un producto…</option>${options.map(i => `<option value="${escapeHtml(i.id)}">${escapeHtml(i.name)}</option>`).join('')}`;
  }
  updatePurchaseTotal();
}

function updatePurchaseTotal() {
  const total = purchaseDraft.lines.reduce((acc, l) => acc + l.qty * l.unitCost, 0);
  const el = document.getElementById('purTotal');
  if (el) el.textContent = repMoney(total);
  purchaseDraft.lines.forEach((l, idx) => {
    const cell = document.querySelector(`[data-pur-line-total="${idx}"]`);
    if (cell) cell.textContent = repMoney(l.qty * l.unitCost);
  });
}

function savePurchase() {
  if (!canReceivePurchases()) {
    showToast('Solo el administrador puede registrar compras.', 'warning');
    return null;
  }
  const lines = purchaseDraft.lines.filter(l => l.qty > 0);
  if (!lines.length) {
    showToast('Escribe la cantidad de al menos un producto.', 'warning');
    return null;
  }
  const sel = document.getElementById('purSupplier');
  let supplier = null;
  if (sel.value === '__new') {
    const name = document.getElementById('purNewSupplierName').value;
    if (!String(name).trim()) {
      showToast('Escribe el nombre del proveedor nuevo.', 'warning');
      document.getElementById('purNewSupplierName').focus();
      return null;
    }
    supplier = addSupplier(name, document.getElementById('purNewSupplierPhone').value);
  } else if (sel.value) {
    supplier = getSupplier(sel.value);
  }

  const folio = nextFolio('COM');
  const items = [];
  lines.forEach(l => {
    const item = getInventoryItem(l.itemId);
    if (!item) return;
    const prevStock = Number(item.stock) || 0;
    item.stock = parseFloat((prevStock + l.qty).toFixed(2));
    if (l.unitCost > 0) item.cost = l.unitCost; // el costo del producto queda con el último precio pagado
    if (supplier) item.supplierId = supplier.id;
    logStockMovement({ item, type: 'entrada', prevStock, newStock: item.stock, reason: `Compra ${folio}${supplier ? ' a ' + supplier.name : ''}` });
    delete shoppingQtyOverrides[item.id];
    if (appState.plannedPurchases) delete appState.plannedPurchases[item.id];
    items.push({ itemId: item.id, name: item.name, unit: item.unit, qty: l.qty, unitCost: l.unitCost, total: l.qty * l.unitCost });
  });
  const total = items.reduce((acc, i) => acc + i.total, 0);
  const note = document.getElementById('purNote').value.trim().slice(0, 120);
  const purchase = {
    id: 'PUR-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    folio,
    supplierId: supplier ? supplier.id : '',
    supplierName: supplier ? supplier.name : 'Sin proveedor',
    timestamp: Date.now(),
    items,
    total,
    note,
    expenseId: '',
    registeredBy: appState.currentUser ? appState.currentUser.name : 'Administrador'
  };
  if (document.getElementById('purAddExpense').checked && total > 0) {
    if (!Array.isArray(appState.dailyExpenses)) appState.dailyExpenses = [];
    const expense = {
      id: 'EXP-' + Date.now(),
      concept: `Compra ${folio} · ${purchase.supplierName}`,
      category: 'Proveedores',
      amount: total,
      timestamp: Date.now(),
      registeredBy: purchase.registeredBy
    };
    appState.dailyExpenses.unshift(expense);
    purchase.expenseId = expense.id;
  }
  if (!Array.isArray(appState.purchases)) appState.purchases = [];
  appState.purchases.unshift(purchase);
  saveToLocalStorage();
  closeModal('modalPurchase');
  renderAll();
  renderShoppingList();
  playSound('click');
  showToast(`Compra ${(folio)} registrada: ${items.length} ${items.length === 1 ? 'producto' : 'productos'} por ${(repMoney(total))}.`, 'success');
  return purchase;
}

async function cancelPurchase(id) {
  const p = (appState.purchases || []).find(x => x.id === id);
  if (!p || p.cancelled || !canReceivePurchases()) return;
  const ok = await askConfirm(`¿Anular la compra ${p.folio}? Se resta del inventario lo que entró${p.expenseId ? ' y se quita el gasto de la caja' : ''}.`, 'Anular compra');
  if (!ok) return;
  p.items.forEach(line => {
    const item = getInventoryItem(line.itemId);
    if (!item) return;
    const prevStock = Number(item.stock) || 0;
    item.stock = parseFloat(Math.max(0, prevStock - line.qty).toFixed(2));
    logStockMovement({ item, type: 'ajuste', prevStock, newStock: item.stock, reason: `Compra ${p.folio} anulada` });
  });
  if (p.expenseId) appState.dailyExpenses = (appState.dailyExpenses || []).filter(e => e.id !== p.expenseId);
  p.cancelled = true;
  p.cancelledAt = Date.now();
  saveToLocalStorage();
  renderAll();
  showToast(`Compra ${(p.folio)} anulada.`, 'info');
}

// ---------- Ventana "Compras y costos" ----------
function openPurchasesPanel(tab) {
  if (!canReceivePurchases()) {
    showToast('Solo el administrador puede ver compras, costos y pronóstico.', 'warning');
    return;
  }
  if (tab) purchasesTab = tab;
  renderPurchasesPanel();
  const modal = document.getElementById('modalPurchases');
  if (modal && !modal.open && modal.showModal) modal.showModal();
}
window.openPurchasesPanel = openPurchasesPanel;

function refreshOpenPurchaseViews() {
  const modal = document.getElementById('modalPurchases');
  const active = document.activeElement;
  const editing = active && modal && modal.contains(active) && /INPUT|TEXTAREA/.test(active.tagName);
  if (modal && modal.open && !editing) renderPurchasesPanel();
}

function renderPurchasesPanel() {
  const body = document.getElementById('purchasesBody');
  if (!body) return;
  document.querySelectorAll('[data-pur-tab]').forEach(b => {
    const on = b.getAttribute('data-pur-tab') === purchasesTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const canEdit = canReceivePurchases();
  document.querySelectorAll('[data-new-purchase]').forEach(b => { b.hidden = !canEdit; });
  if (purchasesTab === 'pronostico') body.innerHTML = forecastHtml();
  else if (purchasesTab === 'compras') body.innerHTML = purchasesListHtml(canEdit);
  else if (purchasesTab === 'proveedores') body.innerHTML = suppliersHtml(canEdit);
  else body.innerHTML = dishCostsHtml();
}

function dishCostsHtml() {
  const rows = getDishCosts();
  if (!rows.length) return '<p class="rep-empty">No tienes productos para vender en el inventario.</p>';
  const low = rows.filter(r => r.price > 0 && r.margin < LOW_MARGIN).length;
  const intro = `<p class="pur-intro">Ganancia = precio de venta (antes de IVA) menos lo que te cuestan sus ingredientes${low ? `. <strong>${low} ${low === 1 ? 'producto deja' : 'productos dejan'} menos del 30%</strong> y aparecen primero.` : '.'}</p>`;
  return intro + `<ul class="pur-list">${rows.map(r => {
    const pct = Math.round(r.margin * 100);
    const lowFlag = r.price > 0 && r.margin < LOW_MARGIN;
    const recipe = hasRecipe(r.item) ? `
      <details class="pur-details"><summary>Ver ingredientes</summary><ul>${getRecipe(r.item).map(x => {
        const ing = getInventoryItem(x.itemId);
        const c = ing ? (Number(ing.cost) || 0) * Number(x.qty) : 0;
        return `<li>${escapeHtml(formatQty(x.qty))} ${escapeHtml(ing ? ing.unit : '')} de ${escapeHtml(ing ? ing.name : x.itemId)}: ${escapeHtml(repMoney(c))}</li>`;
      }).join('')}</ul></details>` : '';
    return `
      <li class="pur-card${lowFlag ? ' is-low' : ''}">
        <div class="pur-card-head">
          <span class="shop-name">${escapeHtml(r.item.name)}</span>
          <span class="pur-margin">${lowFlag ? '⚠️ ' : ''}${r.price > 0 ? `${pct}%` : 'Sin precio'}</span>
        </div>
        <div class="pur-figures">
          <span>Cuesta <strong>${escapeHtml(repMoney(r.cost))}</strong></span>
          <span>Se vende en <strong>${escapeHtml(repMoney(r.price))}</strong></span>
          <span>Ganas <strong>${escapeHtml(repMoney(r.profit))}</strong></span>
        </div>
        <div class="pur-bar" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, pct))}%"></span></div>
        <p class="pur-sub">${r.units ? `Vendiste ${r.units} en 30 días: ganancia aproximada ${escapeHtml(repMoney(r.profit30))}.` : 'Sin ventas en los últimos 30 días.'}${r.missing.length ? ` Falta el costo de ${escapeHtml(r.missing.join(', '))}.` : ''}</p>
        ${recipe}
      </li>`;
  }).join('')}</ul>`;
}

function purchasesListHtml(canEdit) {
  const month = purchasesThisMonth();
  const monthTotal = month.reduce((a, p) => a + p.total, 0);
  const list = (appState.purchases || []).slice(0, 60);
  const head = `<p class="pur-intro">Este mes: <strong>${escapeHtml(repMoney(monthTotal))}</strong> en ${month.length} ${month.length === 1 ? 'compra' : 'compras'}.</p>`;
  if (!list.length) return head + '<p class="rep-empty">Aún no has registrado compras. Usa "Registrar compra" o "Recibido" en la lista de compras.</p>';
  return head + `<ul class="pur-list">${list.map(p => `
    <li class="pur-card${p.cancelled ? ' is-cancelled' : ''}">
      <div class="pur-card-head">
        <span class="shop-name">${escapeHtml(p.supplierName || 'Sin proveedor')}</span>
        <span class="pur-margin">${escapeHtml(repMoney(p.total))}</span>
      </div>
      <p class="pur-sub">${escapeHtml(p.folio)} · ${escapeHtml(new Date(p.timestamp).toLocaleDateString('es-CO'))} ${escapeHtml(new Date(p.timestamp).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }))}${p.cancelled ? ' · Anulada' : ''}${p.note ? ' · ' + escapeHtml(p.note) : ''}</p>
      <p class="pur-sub">${p.items.map(i => `${escapeHtml(formatQty(i.qty))} ${escapeHtml(i.unit)} de ${escapeHtml(i.name)}`).join(' · ')}</p>
      ${canEdit && !p.cancelled ? `<button type="button" class="btn-text btn-sm" data-cancel-purchase="${escapeHtml(p.id)}">Anular</button>` : ''}
    </li>`).join('')}</ul>`;
}

function suppliersHtml(canEdit) {
  const month = purchasesThisMonth();
  const all = (appState.purchases || []).filter(p => !p.cancelled);
  const form = canEdit ? `
    <form class="pur-supplier-form" id="formSupplier" novalidate>
      <div class="pur-field"><label for="supName">Proveedor nuevo</label><input type="text" id="supName" maxlength="80" placeholder="Nombre" autocomplete="off"></div>
      <div class="pur-field"><label for="supPhone">Teléfono</label><input type="tel" id="supPhone" maxlength="30" placeholder="Opcional" autocomplete="off"></div>
      <button type="submit" class="btn-secondary">Agregar</button>
    </form>` : '';
  const list = sortedSuppliers();
  if (!list.length) return form + '<p class="rep-empty">Aún no tienes proveedores. Agrégalos aquí o al registrar una compra.</p>';
  return form + `<ul class="pur-list">${list.map(s => {
    const mine = month.filter(p => p.supplierId === s.id);
    const last = all.find(p => p.supplierId === s.id);
    const products = (appState.inventory || []).filter(i => i.supplierId === s.id).map(i => i.name);
    return `
      <li class="pur-card">
        <div class="pur-card-head">
          <span class="shop-name">${escapeHtml(s.name)}</span>
          <span class="pur-margin">${escapeHtml(repMoney(mine.reduce((a, p) => a + p.total, 0)))} este mes</span>
        </div>
        <p class="pur-sub">${s.phone ? `Tel. ${escapeHtml(s.phone)} · ` : ''}${last ? `Última compra: ${escapeHtml(new Date(last.timestamp).toLocaleDateString('es-CO'))}` : 'Sin compras todavía'}</p>
        ${products.length ? `<p class="pur-sub">Le compras: ${escapeHtml(products.join(', '))}</p>` : ''}
        ${canEdit ? `<button type="button" class="btn-text btn-sm" data-delete-supplier="${escapeHtml(s.id)}">Eliminar</button>` : ''}
      </li>`;
  }).join('')}</ul>`;
}

let purchaseEventsReady = false;
function setupPurchaseEvents() {
  if (purchaseEventsReady) return;
  purchaseEventsReady = true;
  document.addEventListener('click', async e => {
    if (!e.target.closest) return;
    const t = e.target;
    if (t.closest('[data-open-purchases]')) { openPurchasesPanel(); return; }
    const closer = t.closest('[data-close-modal]');
    if (closer) { closeModal(closer.getAttribute('data-close-modal')); return; }
    const tab = t.closest('[data-pur-tab]');
    if (tab) { purchasesTab = tab.getAttribute('data-pur-tab'); renderPurchasesPanel(); return; }
    if (t.closest('[data-new-purchase]')) { openPurchaseForm([]); return; }
    const hz = t.closest('[data-forecast-horizon]');
    if (hz) { forecastHorizon = hz.getAttribute('data-forecast-horizon'); renderPurchasesPanel(); return; }
    if (t.closest('[data-open-forecast]')) { closeModal('modalShoppingList'); openPurchasesPanel('pronostico'); return; }
    if (t.closest('[data-forecast-to-list]')) {
      const n = addForecastToShoppingList();
      if (n) {
        closeModal('modalPurchases');
        openShoppingList();
        showToast(`Agregué ${n} ${n === 1 ? 'producto' : 'productos'} del pronóstico a la lista de compras.`, 'success');
      }
      return;
    }
    if (t.closest('[data-forecast-clear]') && canReceivePurchases()) {
      appState.plannedPurchases = {};
      saveToLocalStorage();
      renderAll();
      renderPurchasesPanel();
      showToast('Quité el pronóstico de la lista de compras.', 'info');
      return;
    }
    const rm = t.closest('[data-pur-remove]');
    if (rm) { purchaseDraft.lines.splice(Number(rm.getAttribute('data-pur-remove')), 1); renderPurchaseForm(); return; }
    const cancel = t.closest('[data-cancel-purchase]');
    if (cancel) { await cancelPurchase(cancel.getAttribute('data-cancel-purchase')); return; }
    const del = t.closest('[data-delete-supplier]');
    if (del && canReceivePurchases()) {
      const s = getSupplier(del.getAttribute('data-delete-supplier'));
      if (!s) return;
      if (!(await askConfirm(`¿Eliminar a ${s.name} de tus proveedores? Las compras ya registradas se conservan.`, 'Eliminar'))) return;
      appState.suppliers = (appState.suppliers || []).filter(x => x.id !== s.id);
      (appState.inventory || []).forEach(i => { if (i.supplierId === s.id) delete i.supplierId; });
      saveToLocalStorage();
      renderAll();
    }
  });
  document.addEventListener('input', e => {
    const t = e.target;
    if (!t.getAttribute) return;
    const q = t.getAttribute('data-pur-qty');
    const c = t.getAttribute('data-pur-cost');
    if (q === null && c === null) return;
    const idx = Number(q !== null ? q : c);
    const line = purchaseDraft.lines[idx];
    if (!line) return;
    const v = parseFloat(String(t.value).replace(',', '.'));
    if (q !== null) line.qty = isNaN(v) || v < 0 ? 0 : v;
    else line.unitCost = isNaN(v) || v < 0 ? 0 : v;
    updatePurchaseTotal();
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'purAddItem' && t.value) {
      const item = getInventoryItem(t.value);
      if (item) purchaseDraft.lines.push({ itemId: item.id, qty: 0, unitCost: Number(item.cost) || 0 });
      renderPurchaseForm();
      const inputs = document.querySelectorAll('[data-pur-qty]');
      if (inputs.length) inputs[inputs.length - 1].focus();
    } else if (t.id === 'purSupplier') {
      document.getElementById('purNewSupplierBox').hidden = t.value !== '__new';
      if (t.value === '__new') document.getElementById('purNewSupplierName').focus();
    }
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'formPurchase') {
      e.preventDefault();
      savePurchase();
    } else if (e.target.id === 'formSupplier') {
      e.preventDefault();
      if (!canReceivePurchases()) return;
      const name = document.getElementById('supName').value;
      if (!String(name).trim()) { showToast('Escribe el nombre del proveedor.', 'warning'); return; }
      const s = addSupplier(name, document.getElementById('supPhone').value);
      saveToLocalStorage();
      renderPurchasesPanel();
      showToast(`Proveedor ${(s.name)} guardado.`, 'success');
    }
  });
}

// =============================================================================
// PRONÓSTICO DE VENTAS Y COMPRAS (aprendido de tus propias ventas)
// Para cada plato mira cuántas unidades se vendieron cada día de las últimas
// 8 semanas. Para un día futuro usa el promedio de ese mismo día de la semana
// (las semanas recientes pesan más) y lo mezcla con el promedio general cuando
// hay pocos datos. Con las recetas lo convierte en ingredientes y propone qué
// comprar para cubrirlo y quedar con el stock mínimo.
// =============================================================================
const FORECAST_HISTORY_DAYS = 56;
const FORECAST_DECAY = 0.85;   // cada semana hacia atrás pesa 15% menos
const FORECAST_PRIOR = 2;      // cuánto pesa el promedio general frente al del día de la semana
const FORECAST_HORIZONS = {
  manana: { label: 'Mañana' },
  finde: { label: 'Fin de semana' },
  semana: { label: '7 días' }
};
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
let forecastHorizon = 'finde';

function forecastTargetDays(key, now = Date.now()) {
  const days = [];
  for (let i = 1; i <= 7; i++) days.push(startOfDayMs(now, -i));
  if (key === 'manana') return days.slice(0, 1);
  if (key === 'semana') return days;
  // Fin de semana: el primer bloque de viernes, sábado y domingo que viene desde mañana
  const isWeekend = ms => [5, 6, 0].includes(new Date(ms).getDay());
  const start = days.findIndex(isWeekend);
  if (start < 0) return days.slice(0, 1);
  const block = [];
  for (let i = start; i < days.length && isWeekend(days[i]); i++) block.push(days[i]);
  return block;
}

function confidenceFor(historyDays) {
  if (historyDays < 7) return { key: 'nada', label: 'Todavía no es confiable', icon: '⛔' };
  if (historyDays < 14) return { key: 'baja', label: 'Confianza baja', icon: '🟠' };
  if (historyDays < 42) return { key: 'media', label: 'Confianza media', icon: '🟡' };
  return { key: 'buena', label: 'Confianza buena', icon: '🟢' };
}

function buildForecast(horizonKey = forecastHorizon, now = Date.now()) {
  const today = startOfDayMs(now);
  const sales = getAllSales().filter(s => s.timestamp < today);
  const firstSale = sales.reduce((min, s) => Math.min(min, s.timestamp), Infinity);
  const historyStart = Math.max(startOfDayMs(firstSale === Infinity ? today : firstSale), startOfDayMs(now, FORECAST_HISTORY_DAYS));
  const historyDays = firstSale === Infinity ? 0 : Math.round((today - historyStart) / 86400000);

  // Días con historia (aunque no haya vendido nada ese día, cuenta como cero)
  const dayKeys = [];
  for (let ms = historyStart; ms < today; ms = startOfDayMs(ms, -1)) dayKeys.push(ms);
  const units = {};     // nombre -> { díaMs: unidades }
  const revenue = {};   // díaMs -> total vendido
  sales.filter(s => s.timestamp >= historyStart).forEach(s => {
    const day = startOfDayMs(s.timestamp);
    revenue[day] = (revenue[day] || 0) + (Number(s.total) || 0);
    saleItems(s).forEach(it => {
      if (!it.name || !it.qty) return;
      const perDay = units[it.name] || (units[it.name] = {});
      perDay[day] = (perDay[day] || 0) + it.qty;
    });
  });

  const targets = forecastTargetDays(horizonKey, now);
  const dishes = (appState.inventory || []).filter(i => i.isForSale);
  const products = dishes.map(dish => {
    const byDay = units[dish.name] || {};
    const overall = dayKeys.length ? dayKeys.reduce((a, d) => a + (byDay[d] || 0), 0) / dayKeys.length : 0;
    let expected = 0;
    targets.forEach(t => {
      const wd = new Date(t).getDay();
      let wSum = 0, uSum = 0, n = 0;
      dayKeys.filter(d => new Date(d).getDay() === wd).forEach(d => {
        const weeksAgo = Math.max(1, Math.round((today - d) / (7 * 86400000)));
        const w = Math.pow(FORECAST_DECAY, weeksAgo - 1);
        wSum += w; uSum += w * (byDay[d] || 0); n++;
      });
      const wdMean = wSum > 0 ? uSum / wSum : overall;
      expected += (n * wdMean + FORECAST_PRIOR * overall) / (n + FORECAST_PRIOR);
    });
    return { dish, expected, overall };
  }).filter(p => p.expected > 0.05).sort((a, b) => b.expected - a.expected);

  // Ingredientes que harán falta (con receta, sus ingredientes; sin receta, el producto)
  const need = {};
  products.forEach(p => addConsumption(need, p.dish, p.expected));
  const reserved = reservedByOpenTables();
  const ingredients = Object.keys(need).map(id => {
    const item = getInventoryItem(id);
    if (!item) return null;
    const available = (Number(item.stock) || 0) - (reserved[id] || 0);
    const min = Number(item.minStock) || 0;
    const toBuy = roundBuyQty(need[id] + min - available, item.unit);
    return { item, need: need[id], available, min, toBuy };
  }).filter(Boolean).sort((a, b) => b.toBuy - a.toBuy || a.item.name.localeCompare(b.item.name));

  // Promedio vendido por día de la semana (para ver el patrón)
  const weekday = Array.from({ length: 7 }, (_, wd) => {
    const ds = dayKeys.filter(d => new Date(d).getDay() === wd);
    const total = ds.reduce((a, d) => a + (revenue[d] || 0), 0);
    return { key: wd, days: ds.length, avg: ds.length ? total / ds.length : 0 };
  });

  return { targets, historyDays, confidence: confidenceFor(historyDays), products, ingredients, weekday };
}

function weekdayInsight(weekday) {
  const seen = weekday.filter(w => w.days > 0 && w.avg > 0);
  if (seen.length < 4) return '';
  const best = seen.reduce((a, b) => (b.avg > a.avg ? b : a));
  const worst = seen.reduce((a, b) => (b.avg < a.avg ? b : a));
  if (!(worst.avg > 0) || best.key === worst.key) return '';
  const ratio = best.avg / worst.avg;
  if (ratio < 1.2) return 'Vendes parecido todos los días de la semana.';
  const plural = name => (/o$/.test(name) ? name + 's' : name);
  return `Los ${plural(WEEKDAYS_LONG[best.key])} vendes ${ratio.toLocaleString('es-CO', { maximumFractionDigits: 1 })} veces lo de un ${WEEKDAYS_LONG[worst.key]}.`;
}

function forecastHtml() {
  const f = buildForecast(forecastHorizon);
  const chips = Object.keys(FORECAST_HORIZONS).map(k => `
    <button type="button" class="rep-chip${k === forecastHorizon ? ' active' : ''}" data-forecast-horizon="${k}" aria-pressed="${k === forecastHorizon}">${FORECAST_HORIZONS[k].label}</button>`).join('');
  const dates = f.targets.map(t => { const d = new Date(t); return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`; }).join(', ');
  const how = `<details class="pur-details fc-how"><summary>¿Cómo funciona?</summary>
      <p>Miro cuántas unidades vendiste de cada plato cada día de las últimas 8 semanas. Para un sábado, por ejemplo, uso lo que vendiste los sábados anteriores, dándole más peso a las semanas recientes, y lo mezclo con tu promedio de todos los días cuando todavía hay pocos sábados. Así la app aprende tus patrones sin usar internet ni cuentas externas.</p>
    </details>`;
  const conf = f.confidence;
  const confText = conf.key === 'nada'
    ? `Tienes ${f.historyDays} ${f.historyDays === 1 ? 'día' : 'días'} de ventas. Necesito al menos 7 para un primer cálculo; con 2 semanas empieza a notar los días de la semana y con 6 semanas es bastante confiable.`
    : conf.key === 'baja'
      ? `Tienes ${f.historyDays} días de ventas: el pronóstico es aproximado. Con 2 semanas empieza a notar los días de la semana.`
      : conf.key === 'media'
        ? `Basado en ${f.historyDays} días de ventas. Mejora a medida que guardas más semanas.`
        : `Basado en las últimas ${Math.min(f.historyDays, FORECAST_HISTORY_DAYS)} días de ventas.`;
  const head = `
    <div class="rep-chips" role="group" aria-label="Para cuándo">${chips}</div>
    <p class="pur-intro">Para: <strong>${escapeHtml(dates)}</strong></p>
    <div class="fc-conf fc-conf-${conf.key}"><strong>${conf.icon} ${conf.label}.</strong> ${escapeHtml(confText)}</div>
    ${how}`;

  if (conf.key === 'nada' || !f.products.length) {
    return head + `<p class="rep-empty">${f.historyDays ? 'Aún no hay suficientes ventas para pronosticar.' : 'Aún no hay ventas de días completos. El pronóstico aparecerá cuando cobres mesas o entregues domicilios durante algunos días.'}</p>`;
  }

  const insight = f.historyDays >= 14 ? weekdayInsight(f.weekday) : '';
  const wdBuckets = [1, 2, 3, 4, 5, 6, 0].map(wd => ({
    key: wd, total: f.weekday[wd].avg, tickets: f.weekday[wd].days, tick: WEEKDAYS_SHORT[wd],
    label: WEEKDAYS_LONG[wd]
  }));
  const bestWd = wdBuckets.reduce((a, b) => (b.total > a.total ? b : a), wdBuckets[0]);
  const chart = f.historyDays >= 14 ? columnChartHtml('fc-dias', wdBuckets, bestWd.key, 'Promedio vendido por día de la semana', {
    readout: b => `${b.label} · ${repMoney(b.total)} en promedio · ${b.tickets} ${b.tickets === 1 ? 'día' : 'días'} con datos`,
    head: ['Día', 'Días con datos', 'Promedio']
  }) : '';

  const maxUnits = f.products[0].expected || 1;
  const products = f.products.slice(0, 8).map(p => `
    <li class="rep-prod">
      <div class="rep-prod-row">
        <span class="rep-prod-name">${escapeHtml(p.dish.name)}</span>
        <span class="rep-prod-qty">unas ${Math.max(1, Math.round(p.expected))} ${Math.round(p.expected) === 1 ? 'unidad' : 'unidades'}</span>
      </div>
      <div class="rep-prod-track"><span class="rep-prod-fill" style="width:${Math.max(4, Math.round((p.expected / maxUnits) * 100))}%"></span></div>
    </li>`).join('');

  const buy = f.ingredients.filter(i => i.toBuy > 0);
  const planned = appState.plannedPurchases || {};
  const plannedCount = Object.keys(planned).length;
  const ingredients = f.ingredients.slice(0, 12).map(i => `
    <li class="fc-ing">
      <span class="shop-name">${escapeHtml(i.item.name)}</span>
      <span class="pur-sub">Necesitas unas ${escapeHtml(formatQty(WHOLE_UNITS.includes(String(i.item.unit || '').toLowerCase()) ? Math.ceil(i.need - 1e-9) : Math.ceil(i.need * 10) / 10))} · tienes ${escapeHtml(formatQty(Math.max(0, i.available)))} ${escapeHtml(i.item.unit)}</span>
      <span class="fc-buy ${i.toBuy > 0 ? 'is-buy' : ''}">${i.toBuy > 0 ? `Comprar ${escapeHtml(formatQty(i.toBuy))} ${escapeHtml(i.item.unit)}` : 'Alcanza'}</span>
    </li>`).join('');

  return head + (insight ? `<p class="rep-peak-note">📅 ${escapeHtml(insight)}</p>` : '') + chart + `
    <div class="rep-chart-card">
      <h4 class="rep-chart-title">Lo que probablemente venderás</h4>
      <ol class="rep-prod-list">${products}</ol>
    </div>
    <div class="rep-chart-card">
      <h4 class="rep-chart-title">Ingredientes que necesitas</h4>
      <p class="pur-sub">Compra lo que falta para cubrir el pronóstico y quedar con tu stock mínimo.</p>
      <ul class="fc-ing-list">${ingredients}</ul>
      <div class="fc-actions">
        ${buy.length && canReceivePurchases() ? `<button type="button" class="btn-primary" data-forecast-to-list>Agregar ${buy.length} a la lista de compras</button>` : ''}
        ${!buy.length ? '<p class="pur-sub">Con lo que tienes alcanza para el pronóstico.</p>' : ''}
        ${plannedCount && canReceivePurchases() ? `<button type="button" class="btn-text btn-sm" data-forecast-clear>Quitar el pronóstico de la lista (${plannedCount})</button>` : ''}
      </div>
    </div>`;
}

function addForecastToShoppingList() {
  if (!canReceivePurchases()) return 0;
  const f = buildForecast(forecastHorizon);
  const planned = {};
  f.ingredients.filter(i => i.toBuy > 0 && !hasRecipe(i.item)).forEach(i => { planned[i.item.id] = i.toBuy; });
  appState.plannedPurchases = planned;
  shoppingQtyOverrides = {};
  saveToLocalStorage();
  renderAll();
  return Object.keys(planned).length;
}

function openInventoryReportModal() {
  const modal = document.getElementById('modalInventoryReport');
  const tbody = document.getElementById('inventoryReportTableBody');
  const dateEl = document.getElementById('reportDateText');
  const totalCountEl = document.getElementById('reportTotalCount');
  const alertCountEl = document.getElementById('reportAlertCount');

  if (!modal || !tbody) return;

  if (dateEl) dateEl.textContent = dateTimeCO(Date.now());

  const items = appState.inventory || [];
  let alertCount = 0;

  if (items.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; color: var(--text-muted); padding: 2rem;">
          No hay insumos registrados en el inventario.
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = items.map(item => {
      const st = invStatus(item);
      if (st.alert) alertCount++;
      const recipe = hasRecipe(item);
      const stock = Math.max(0, Number(item.stock) || 0);
      const value = recipe ? null : stock * (Number(item.cost) || 0);
      const rowClass = st.level === 'agotado' || st.level === 'critico' ? 'report-row-danger' : (st.level === 'bajo' ? 'report-row-warning' : '');
      return `
        <tr class="${rowClass}">
          <td class="rp-c-name">
            <div class="report-item-name">
              <strong>${escapeHtml(item.name)}</strong>
              <small class="report-item-id">ID: ${escapeHtml(item.id)}</small>
            </div>
          </td>
          <td class="rp-c-cat" data-label="Categoría"><span class="category-tag">${escapeHtml(item.category || '')}</span></td>
          <td class="rp-c-stock" data-label="Stock">
            <span class="stock-value ${st.alert ? 'color-warning' : ''}">
              ${escapeHtml(formatQty(item.stock))} <small class="inv-unit">${escapeHtml(item.unit || '')}</small>
            </span>
          </td>
          <td class="rp-c-status" data-label="Estado"><span class="badge-status ${st.cls}">${st.label}</span></td>
          <td class="rp-c-cost" data-label="Costo unit.">${recipe ? '<small class="inv-unit">según receta</small>' : escapeHtml(repMoney(item.cost))}</td>
          <td class="rp-c-value" data-label="Valor"><strong>${value === null ? '—' : escapeHtml(repMoney(value))}</strong></td>
        </tr>
      `;
    }).join('');
  }

  if (totalCountEl) totalCountEl.textContent = items.length;
  if (alertCountEl) alertCountEl.textContent = alertCount;
  const val = inventoryValue();
  const valEl = document.getElementById('reportStockValue');
  if (valEl) valEl.textContent = repMoney(val.total);
  const noteEl = document.getElementById('reportValueNote');
  if (noteEl) {
    noteEl.textContent = val.missingCost
      ? `Es lo que costó lo que tienes guardado (stock × costo). ${val.missingCost} ${val.missingCost === 1 ? 'producto no tiene' : 'productos no tienen'} costo y no ${val.missingCost === 1 ? 'suma' : 'suman'}.`
      : 'Es lo que costó lo que tienes guardado (stock × costo). Los platos con receta no se suman porque ya están en sus ingredientes.';
  }

  playSound('click');
  if (modal.showModal) modal.showModal();
}

window.openInventoryReportModal = openInventoryReportModal;

function imprimirReporteInventario() {
  const printZone = document.getElementById('zona-impresion');
  if (!printZone) return;
  const items = appState.inventory || [];
  const now = new Date();
  const dateFormatted = now.toLocaleDateString('es-CO', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });

  let alertCount = 0;
  const rows = items.map(item => {
    const st = invStatus(item);
    const tag = st.alert ? ` [${st.label.toUpperCase()}]` : '';
    if (st.alert) alertCount++;
    return `
      <div class="r-item-line">
        <span>${escapeHtml(item.name)} (${escapeHtml(item.category || '')})${tag}</span>
        <strong>${escapeHtml(formatQty(item.stock))} ${escapeHtml(item.unit || '')}</strong>
      </div>
    `;
  }).join('');
  const invVal = inventoryValue();

  printZone.innerHTML = `
    <div class="receipt-paper">
      <div class="receipt-header">
        ${businessHeaderHtml()}
        <div class="receipt-divider">================================</div>
        <h3>REPORTE DE INVENTARIO Y STOCK</h3>
        <div class="receipt-divider">--------------------------------</div>
        <p>Fecha: ${dateFormatted} ${timeFormatted}</p>
        <p>Total ítems: ${items.length} | Alertas: ${alertCount}</p>
        <p>Valor del inventario: ${escapeHtml(repMoney(invVal.total))}</p>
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

  printOrShare(printZone, 'Reporte de inventario', `reporte-inventario-${localDateStamp()}.html`);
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
  document.getElementById('supplyStock').value = numberForInput(item.stock);
  document.getElementById('supplyMin').value = numberForInput(item.minStock);
  supplyFormError('');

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

  document.getElementById('supplyCost').value = item.cost ? numberForInput(item.cost) : '';

  const isForSale = Boolean(item.isForSale);
  const chk = document.getElementById('supplyIsForSale');
  const priceInput = document.getElementById('supplySalePrice');
  const priceBadge = document.getElementById('supplySalePriceBadge');
  const priceHelp = document.getElementById('supplySalePriceHelp');
  const configBox = document.querySelector('.supply-pos-config-box');

  if (chk) chk.checked = isForSale;
  if (priceInput) {
    priceInput.value = isForSale && item.salePrice ? numberForInput(item.salePrice) : '';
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
  resetRecipeForm(item);

  const modal = document.getElementById('modalSupply');
  if (modal.showModal) modal.showModal();
};

// Dónde se está usando un producto ahora mismo: mesas abiertas y domicilios sin terminar
function productInUse(id) {
  const uses = [];
  const usesItem = line => {
    const dish = findInventoryForOrderItem(line);
    if (!dish) return false;
    return dish.id === id || Object.prototype.hasOwnProperty.call(addConsumption({}, dish, 1), id);
  };
  const tables = (appState.tables || []).filter(t => Array.isArray(t.currentOrder) && t.currentOrder.some(usesItem)).map(t => t.name || t.id);
  if (tables.length) uses.push(tables.length === 1 ? `la cuenta abierta de ${tables[0]}` : `las cuentas abiertas de ${tables.join(', ')}`);
  const delivs = (appState.deliveries || []).filter(d => !isFinishedDelivery(d) && (d.items || []).some(usesItem)).map(d => '#' + d.id);
  if (delivs.length) uses.push(delivs.length === 1 ? `el domicilio ${delivs[0]}` : `los domicilios ${delivs.join(', ')}`);
  return uses;
}
window.productInUse = productInUse;

window.deleteSupply = async function (id) {
  const item = appState.inventory.find(i => i.id === id);
  if (!item) return;
  const usedIn = (appState.inventory || []).filter(i => getRecipe(i).some(r => r.itemId === id)).map(i => i.name);
  if (usedIn.length) {
    showToast(`"${item.name}" es ingrediente de: ${usedIn.join(', ')}. Quítalo de esas recetas antes de borrarlo.`, 'warning');
    return;
  }

  // Restricción: Los cocineros no deben tener permisos para borrar productos
  if (appState.currentUser && appState.currentUser.role === 'cocina') {
    showToast('Los cocineros no tienen permisos para borrar insumos del inventario.', 'danger');
    return;
  }

  const inUse = productInUse(id);
  if (inUse.length) {
    await askChoice(`"${item.name}" está en ${inUse.join(' y ')}. Cobra o termina esos pedidos antes de borrarlo, para que no se pierda lo que hay que descontar.`, [{ value: true, label: 'Entendido', primary: true, cancel: true }], 'No se puede borrar todavía');
    return;
  }

  if (await askConfirm(`¿Seguro que deseas eliminar "${item.name}" del inventario?`, 'Eliminar')) {
    if (productInUse(id).length) { showToast(`"${item.name}" se acaba de pedir. No se borró.`, 'warning'); return; }
    if (appState.plannedPurchases && appState.plannedPurchases[id] !== undefined) delete appState.plannedPurchases[id];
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

// -----------------------------------------------------------------------------
// Receta en el formulario de producto
// -----------------------------------------------------------------------------
function recipeIngredientOptions(selectedId, ownId) {
  const items = (appState.inventory || [])
    .filter(i => i.id !== ownId && !hasRecipe(i))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return '<option value="">Elige un ingrediente…</option>' + items.map(i =>
    `<option value="${escapeHtml(i.id)}" data-unit="${escapeHtml(i.unit || 'Unidades')}" ${i.id === selectedId ? 'selected' : ''}>${escapeHtml(i.name)} (${escapeHtml(i.unit || 'Unidades')})</option>`
  ).join('');
}

function addRecipeRow(itemId = '', qty = '') {
  const rows = document.getElementById('supplyRecipeRows');
  if (!rows) return;
  const ownId = document.getElementById('supplyId').value;
  const row = document.createElement('div');
  row.className = 'supply-recipe-row';
  row.innerHTML = `
    <select class="recipe-item" aria-label="Ingrediente">${recipeIngredientOptions(itemId, ownId)}</select>
    <input type="text" class="recipe-qty" inputmode="decimal" autocomplete="off" placeholder="Cantidad" aria-label="Cantidad por plato">
    <span class="recipe-unit"></span>
    <button type="button" class="btn-qty btn-remove-item recipe-remove" aria-label="Quitar ingrediente">✕</button>
  `;
  row.querySelector('.recipe-qty').value = qty === '' ? '' : numberForInput(qty);
  rows.appendChild(row);
  updateRecipeRowUnit(row);
  updateRecipeStockField();
}

function updateRecipeRowUnit(row) {
  const opt = row.querySelector('.recipe-item').selectedOptions[0];
  row.querySelector('.recipe-unit').textContent = opt && opt.value ? opt.dataset.unit : '';
}

function readRecipeRows() {
  return [...document.querySelectorAll('#supplyRecipeRows .supply-recipe-row')]
    .map(row => ({ itemId: row.querySelector('.recipe-item').value, qty: parseQtyInput(row.querySelector('.recipe-qty').value) }))
    .filter(r => r.itemId && r.qty > 0);
}

function updateRecipeStockField() {
  const hasRows = document.querySelectorAll('#supplyRecipeRows .supply-recipe-row').length > 0;
  const stockInput = document.getElementById('supplyStock');
  const hint = document.getElementById('supplyStockRecipeHint');
  if (stockInput) {
    stockInput.disabled = hasRows;
    stockInput.required = !hasRows;
  }
  if (hint) hint.hidden = !hasRows;
}

function resetRecipeForm(item) {
  const box = document.getElementById('supplyRecipeBox');
  const rows = document.getElementById('supplyRecipeRows');
  if (rows) rows.innerHTML = '';
  if (item) getRecipe(item).forEach(r => addRecipeRow(r.itemId, r.qty));
  if (box) box.hidden = !document.getElementById('supplyIsForSale')?.checked;
  updateRecipeStockField();
}
window.resetRecipeForm = resetRecipeForm;

function setupRecipeForm() {
  document.getElementById('btnAddRecipeRow')?.addEventListener('click', () => addRecipeRow());
  const rows = document.getElementById('supplyRecipeRows');
  rows?.addEventListener('change', e => {
    const row = e.target.closest('.supply-recipe-row');
    if (row && e.target.classList.contains('recipe-item')) updateRecipeRowUnit(row);
  });
  rows?.addEventListener('click', e => {
    const btn = e.target.closest('.recipe-remove');
    if (!btn) return;
    btn.closest('.supply-recipe-row').remove();
    updateRecipeStockField();
  });
  document.getElementById('supplyIsForSale')?.addEventListener('change', e => {
    const box = document.getElementById('supplyRecipeBox');
    if (box) box.hidden = !e.target.checked;
  });
}

function supplyFormError(msg, focusId) {
  const el = document.getElementById('supplyFormError');
  if (el) { el.textContent = msg || ''; el.hidden = !msg; }
  if (msg) {
    const f = focusId && document.getElementById(focusId);
    if (f) { f.focus(); f.scrollIntoView({ block: 'center' }); }
    showToast(msg, 'warning');
  }
}

function saveSupplyHandler(e) {
  e.preventDefault();
  supplyFormError('');

  // Restricción: Los cocineros no deben tener permisos para sumar stock ni crear productos
  if (appState.currentUser && appState.currentUser.role === 'cocina') {
    showToast('Los cocineros no tienen permisos para registrar ni modificar insumos.', 'danger');
    return;
  }

  const id = document.getElementById('supplyId').value;
  const name = document.getElementById('supplyName').value.trim();
  const category = document.getElementById('supplyCategory').value;
  const rawStock = document.getElementById('supplyStock').value;
  const rawMin = document.getElementById('supplyMin').value;
  const rawCost = document.getElementById('supplyCost').value;
  const stock = parseQtyInput(rawStock);
  const minStock = String(rawMin).trim() === '' ? 0 : parseQtyInput(rawMin);
  const unit = document.getElementById('supplyUnit').value || 'Unidades';
  const costParsed = String(rawCost).trim() === '' ? 0 : parseMoneyInput(rawCost);
  const cost = isNaN(costParsed) ? 0 : costParsed;

  const isForSale = Boolean(document.getElementById('supplyIsForSale')?.checked);
  const saleParsed = isForSale ? parseMoneyInput(document.getElementById('supplySalePrice')?.value) : 0;
  const salePrice = isNaN(saleParsed) ? 0 : saleParsed;
  const stockDisabled = document.getElementById('supplyStock').disabled;
  if (!stockDisabled && String(rawStock).trim() !== '' && isNaN(parseFloat(String(rawStock).replace(',', '.')))) {
    supplyFormError('Escribe el stock con números, por ejemplo 2,5.', 'supplyStock');
    return;
  }
  if (!stockDisabled && stock < 0) {
    supplyFormError('El stock no puede ser negativo.', 'supplyStock');
    return;
  }
  if (minStock < 0) { supplyFormError('El mínimo no puede ser negativo.', 'supplyMin'); return; }
  if (String(rawCost).trim() !== '' && (isNaN(costParsed) || costParsed < 0)) { supplyFormError('Escribe el costo con números, por ejemplo 12.000.', 'supplyCost'); return; }
  const recipe = isForSale ? readRecipeRows() : [];
  const incompleteRows = document.querySelectorAll('#supplyRecipeRows .supply-recipe-row').length - recipe.length;

  if (!name) return;

  if (isForSale && incompleteRows > 0) {
    showToast('Completa o quita los ingredientes sin producto o sin cantidad.', 'warning');
    return;
  }
  const usedAsIngredient = id && recipe.length > 0 && (appState.inventory || []).some(i => getRecipe(i).some(r => r.itemId === id));
  if (usedAsIngredient) {
    showToast('Este producto es ingrediente de otro plato, así que no puede tener receta propia.', 'warning');
    return;
  }

  if (isForSale && salePrice <= 0) {
    supplyFormError('Escribe el precio de venta para mostrar este producto en el menú, por ejemplo 25.000.', 'supplySalePrice');
    return;
  }

  if (id) {
    const existing = appState.inventory.find(i => i.id === id);
    if (existing) {
      const prevStock = Number(existing.stock) || 0;
      existing.name = name;
      existing.category = category;
      existing.recipe = recipe;
      if (recipe.length === 0) {
        existing.stock = stock;
        logStockMovement({ item: existing, type: 'ajuste', prevStock, newStock: stock, reason: 'Edición del producto' });
      }
      existing.minStock = minStock;
      existing.unit = unit; // Guardado en LocalStorage
      existing.cost = cost;
      existing.isForSale = isForSale;
      existing.salePrice = salePrice;
      showToast(`Producto "${name}" actualizado con éxito`, 'success');
    }
  } else {
    let newId = 'ins_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    while (getInventoryItem(newId)) newId = 'ins_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const newItem = {
      id: newId,
      name,
      category,
      stock,
      minStock,
      unit, // Guardado en LocalStorage
      cost,
      isForSale,
      salePrice,
      recipe
    };
    appState.inventory.push(newItem);
    if (recipe.length === 0) logStockMovement({ item: newItem, type: 'alta', prevStock: 0, newStock: stock, reason: 'Producto nuevo' });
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
            : `<span class="daily-stock-pill pill-disponible"><strong class="stock-digit">${escapeHtml(formatQty(stock))}</strong> ${escapeHtml(dish.unit || 'porciones')} restantes</span>`
          }
        </div>
        <div class="daily-live-card-body">
          <h4 class="daily-live-dish-title">${escapeHtml(dish.name)}</h4>
          <div class="daily-live-dish-meta">
            <span class="daily-live-dish-price">${escapeHtml(repMoney(price))}</span>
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
  const tabBadge = document.getElementById('tabBadgeMesas');
  if (tabBadge) tabBadge.textContent = busyCount;

  // Actualizar también indicadores del Dashboard
  const dashBadgeMesas = document.getElementById('dashModuleBadgeMesas');
  if (dashBadgeMesas) dashBadgeMesas.textContent = `${busyCount} ${busyCount === 1 ? 'ocupada' : 'ocupadas'}`;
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
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openTableOrderModal(table.id);
      }
    };

    const itemsCount = (table.currentOrder || []).reduce((sum, item) => sum + item.qty, 0);
    const { total, isCard } = calcOrderTotals(table.currentOrder || [], table.paymentMethod || 'Efectivo');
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
            ${escapeHtml(table.name)}
          </h3>
          <span class="table-zone-badge">${escapeHtml(table.zone)} • ${escapeHtml(table.capacity)} Personas</span>
        </div>
        <div class="table-top-right">
          <span class="badge-status ${statusBadgeClass}">${statusBadgeText}</span>
          ${isAdminUser() ? `<button type="button" class="btn-delete-table" data-delete-table="${escapeHtml(table.id)}" aria-label="Eliminar ${escapeHtml(table.name)}" title="Eliminar mesa">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>` : ''}
        </div>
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
              <div class="table-note-line">
                📌 "${escapeHtml(table.specialNotes)}"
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

function isAdminUser() {
  return !!(appState.currentUser && appState.currentUser.role === 'admin');
}

// Eliminar una mesa: solo el administrador, solo si está libre y sin pedido, y con confirmación
async function deleteTable(tableId) {
  if (!isAdminUser()) {
    showToast('Solo el administrador puede eliminar mesas.', 'warning');
    return false;
  }
  const table = (appState.tables || []).find(t => t.id === tableId);
  if (!table) return false;
  const hasOrder = (table.currentOrder || []).length > 0 || table.status !== 'libre';
  if (hasOrder) {
    showToast(`${(table.name)} tiene un pedido abierto. Cóbrala o vacía la comanda antes de eliminarla.`, 'warning', 6000);
    return false;
  }
  const ok = await askConfirm(`¿Eliminar ${table.name} (${table.zone})? Ya no aparecerá en Mesas. Las ventas que ya cobraste en ella se conservan.`, 'Eliminar mesa');
  if (!ok) return false;
  // Revisar de nuevo por si cambió mientras se confirmaba (por ejemplo, desde otro equipo)
  const current = (appState.tables || []).find(t => t.id === tableId);
  if (!current) return false;
  if ((current.currentOrder || []).length > 0 || current.status !== 'libre') {
    showToast(`${(current.name)} acaba de recibir un pedido. No la eliminé.`, 'warning', 6000);
    return false;
  }
  appState.tables = appState.tables.filter(t => t.id !== tableId);
  appState.readyTablesToServe = (appState.readyTablesToServe || []).filter(id => id !== tableId);
  appState.kitchenTickets = (appState.kitchenTickets || []).filter(tk => tk.tableId !== tableId);
  saveToLocalStorage();
  renderAll();
  playSound('click');
  showToast(`${(current.name)} eliminada.`, 'success');
  return true;
}
window.deleteTable = deleteTable;

document.addEventListener('click', e => {
  const btn = e.target.closest && e.target.closest('[data-delete-table]');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  deleteTable(btn.getAttribute('data-delete-table'));
}, true);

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

// -----------------------------------------------------------------------------
// Ayudantes del pedido de mesa
// -----------------------------------------------------------------------------
const CATEGORY_ICONS = { 'Bebidas': '🍹', 'Menú del Día': '⭐', 'Desechables': '🥡', 'Insumos/Cocina': '👨‍🍳' };

function getOrderTable() {
  return appState.tables.find(t => t.id === appState.currentTableIdForOrder) || null;
}

function findInventoryForOrderItem(item) {
  const id = item.dishId || item.id;
  return (appState.inventory || []).find(i => i.id === id) ||
    (appState.inventory || []).find(i => i.name === item.name) || null;
}

function calcOrderTotals(order, paymentMethod) {
  const subtotal = (order || []).reduce((sum, item) => sum + item.price * item.qty, 0);
  const { rate } = getTaxConfig();
  const taxed = isTaxed(paymentMethod) && rate > 0;
  const tax = taxed ? subtotal * rate / 100 : 0;
  return { subtotal, tax, total: subtotal + tax, isCard: taxed, rate };
}

// Cuántas unidades de un producto faltan por mandar a cocina
function getSentQty(item) {
  if (typeof item.sentQty === 'number') return Math.min(item.sentQty, item.qty);
  return item.status === 'Pendiente de preparación' ? item.qty : 0;
}

function getPendingQty(item) {
  return Math.max(0, item.qty - getSentQty(item));
}

function money(n) {
  return `$${Number(n || 0).toFixed(2)}`;
}

// Guarda el pedido en curso para no perderlo al cerrar o recargar (y para que llegue al otro equipo)
function saveOrderDraft() {
  saveToLocalStorage();
}

function setPosView(view) {
  const container = document.getElementById('posContainer');
  if (!container) return;
  container.classList.toggle('pos-view-catalog', view !== 'ticket');
  container.classList.toggle('pos-view-ticket', view === 'ticket');
  document.querySelectorAll('#modalTableOrder .pos-tab').forEach(tab => {
    const active = tab.dataset.posView === view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}
window.setPosView = setPosView;

// -----------------------------------------------------------------------------
// Abrir el pedido de una mesa
// -----------------------------------------------------------------------------
function openTableOrderModal(tableId) {
  const table = appState.tables.find(t => t.id === tableId);
  if (!table) return;

  appState.currentTableIdForOrder = tableId;
  if (!Array.isArray(table.currentOrder)) table.currentOrder = [];

  document.getElementById('orderModalTableTitle').textContent = `${table.name} (${table.zone})`;
  document.getElementById('ticketTableRef').textContent = table.name;

  const paymentSelect = document.getElementById('ticketPaymentMethod');
  if (paymentSelect) paymentSelect.value = table.paymentMethod || 'Efectivo';

  const cashInput = document.getElementById('ticketCashReceived');
  if (cashInput) cashInput.value = '';

  const badge = document.getElementById('orderModalStatusBadge');
  const isFree = table.status === 'libre';
  badge.textContent = isFree ? 'Libre' : 'Ocupada';
  badge.className = `badge ${isFree ? 'status-optimal' : 'status-danger'}`;

  // En el celular, si la mesa ya tiene productos se abre en la comanda; si no, en la carta
  setPosView(table.currentOrder.length > 0 ? 'ticket' : 'catalog');

  renderPosCatalog();
  renderPosTicket();

  const modal = document.getElementById('modalTableOrder');
  if (modal.showModal) modal.showModal();
}

// -----------------------------------------------------------------------------
// Carta (productos a la venta, agrupados por categoría)
// -----------------------------------------------------------------------------
function renderPosCatalog() {
  const grid = document.getElementById('catalogItemsGrid');
  if (!grid) return;

  const sellable = getSellableMenuProducts();
  const categories = [...new Set(sellable.map(item => item.category || 'Otros'))];

  if (activeCatalogCategory !== 'all' && !categories.includes(activeCatalogCategory)) {
    activeCatalogCategory = 'all';
  }

  const tabsContainer = document.getElementById('catalogCategories');
  if (tabsContainer) {
    const pill = (value, label, extraClass = '') =>
      `<button type="button" class="cat-pill ${extraClass} ${activeCatalogCategory === value ? 'active' : ''}" data-cat="${escapeHtml(value)}">${label}</button>`;
    tabsContainer.innerHTML = pill('all', `Todos (${sellable.length})`) + categories.map(cat => {
      const count = sellable.filter(p => (p.category || 'Otros') === cat).length;
      const isDaily = cat === 'Menú del Día';
      return pill(cat, `${isDaily ? '⭐ ' : ''}${escapeHtml(cat)} (${count})`, isDaily ? 'cat-pill-daily' : '');
    }).join('');
  }

  const visible = activeCatalogCategory === 'all'
    ? sellable
    : sellable.filter(p => (p.category || 'Otros') === activeCatalogCategory);

  if (visible.length === 0) {
    grid.innerHTML = `
      <div class="catalog-empty">
        <p>No hay productos en esta categoría</p>
        <small>Ve a Inventario y marca <strong>"Es producto para vender (Mostrar en Menú)"</strong> en los productos que quieras vender.</small>
      </div>
    `;
    return;
  }

  const showHeadings = activeCatalogCategory === 'all' && categories.length > 1;
  grid.innerHTML = categories.map(cat => {
    const items = visible.filter(p => (p.category || 'Otros') === cat);
    if (items.length === 0) return '';
    const heading = showHeadings ? `
      <div class="catalog-category-group">
        <div class="catalog-category-heading">
          <div class="catalog-category-heading-left">
            <span>${CATEGORY_ICONS[cat] || '🍽️'}</span>
            <h5>${escapeHtml(cat)}</h5>
          </div>
          <span class="catalog-category-count-badge">${items.length} ${items.length === 1 ? 'producto' : 'productos'}</span>
        </div>
      </div>` : '';
    return heading + items.map(renderCatalogCard).join('');
  }).join('');
}

function renderCatalogCard(dish) {
  const table = getOrderTable();
  const usage = table ? mergeUsage(reservedByOpenTables(table.id), orderConsumption(table.currentOrder)) : {};
  const stock = availableUnits(dish, usage).units;
  const soldOut = stock <= 0;
  const isDaily = dish.category === 'Menú del Día';
  const unit = escapeHtml(dish.unit || 'pzas');
  const status = soldOut
    ? `<span class="catalog-stock-indicator stock-pill-agotado">🔴 AGOTADO</span>`
    : stock <= (dish.minStock || 5)
      ? `<span class="catalog-stock-indicator stock-pill-low">⚠️ Quedan ${stock}${hasRecipe(dish) ? ' (según receta)' : ' ' + unit}</span>`
      : `<span class="catalog-stock-indicator stock-pill-optimal">🟢 Disponibles: ${stock}${hasRecipe(dish) ? ' (según receta)' : ' ' + unit}</span>`;

  return `
    <div class="catalog-item-card ${soldOut ? 'out-of-stock' : ''} ${isDaily ? 'card-is-daily-special' : ''}" data-dish-id="${escapeHtml(dish.id)}">
      <div class="item-top">
        <div class="catalog-item-name-row">
          <span class="catalog-item-name">${escapeHtml(dish.name)}</span>
          ${isDaily ? '<span class="pill-daily-indicator">Especial</span>' : ''}
        </div>
        ${status}
      </div>
      <div class="item-bottom">
        <span class="catalog-item-price">${money(dish.salePrice)}</span>
        ${soldOut
          ? `<button type="button" class="catalog-add-btn btn-agotado" disabled aria-disabled="true">Agotado</button>`
          : `<button type="button" class="catalog-add-btn btn-add-active" aria-label="Agregar ${escapeHtml(dish.name)}">+ Agregar</button>`}
      </div>
    </div>
  `;
}

// -----------------------------------------------------------------------------
// Comanda (productos de la mesa, totales y cobro)
// -----------------------------------------------------------------------------
function renderPosTicket() {
  const table = getOrderTable();
  if (!table) return;

  const itemsContainer = document.getElementById('ticketItemsContainer');
  if (itemsContainer) {
    itemsContainer.innerHTML = table.currentOrder.length === 0 ? `
      <div class="ticket-empty-notice" id="ticketEmptyNotice" style="display: flex;">
        <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5">
          <circle cx="9" cy="21" r="1"></circle>
          <circle cx="20" cy="21" r="1"></circle>
          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
        </svg>
        <p>No hay productos en esta comanda.</p>
        <small>Toca un producto de la carta para agregarlo.</small>
      </div>
    ` : table.currentOrder.map(renderTicketItem).join('');
  }

  const paymentSelect = document.getElementById('ticketPaymentMethod');
  const paymentMethod = paymentSelect ? paymentSelect.value : (table.paymentMethod || 'Efectivo');
  table.paymentMethod = paymentMethod;

  const { subtotal, tax, total, isCard } = calcOrderTotals(table.currentOrder, paymentMethod);
  table.total = total;

  const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  setText('ticketSubtotal', money(subtotal));
  setText('ticketTax', isCard ? `+${money(tax)}` : '$0.00');
  const rateLabel = formatRate(getTaxConfig().rate);
  setText('ticketTaxLabel', isCard ? `IVA (${rateLabel}):` : 'IVA (No aplica):');
  setText('paymentMethodHint', isCard ? `(+${rateLabel} IVA sumado al total)` : '(Sin IVA)');
  setText('ticketTotal', money(total));
  document.getElementById('ticketTaxRow')?.classList.toggle('is-active', isCard);
  document.getElementById('paymentMethodHint')?.classList.toggle('is-active', isCard);

  // Resumen en la pestaña "Comanda" (celular)
  const units = table.currentOrder.reduce((sum, item) => sum + item.qty, 0);
  setText('posTabCount', String(units));
  setText('posTabTotal', money(total));

  // Botón de enviar: cuántas unidades nuevas van a cocina
  const pending = table.currentOrder.reduce((sum, item) => sum + getPendingQty(item), 0);
  const sendLabel = document.querySelector('#btnSendToKitchen span');
  if (sendLabel) sendLabel.textContent = pending > 0 ? `Enviar a Cocina (${pending})` : 'Enviar a Cocina';

  const isCash = paymentMethod === 'Efectivo';
  const cashContainer = document.getElementById('ticketCashContainer');
  if (cashContainer) cashContainer.style.display = isCash ? 'flex' : 'none';
  if (isCash) updateTicketCashChange();
}

function renderTicketItem(item, index) {
  const pending = getPendingQty(item);
  const sent = item.qty - pending;
  let badge;
  if (pending === 0) badge = '<span class="badge-status status-warning ticket-item-badge">🟡 En cocina</span>';
  else if (sent === 0) badge = '<span class="badge-status status-optimal ticket-item-badge">🟢 Por enviar</span>';
  else badge = `<span class="badge-status status-optimal ticket-item-badge">🟢 ${pending} por enviar</span>`;

  return `
    <div class="pos-ticket-item" data-index="${index}">
      <div class="ticket-item-left">
        <div class="ticket-item-title-row">
          <span class="ticket-item-title">${escapeHtml(item.name)}</span>
          ${badge}
        </div>
        <span class="ticket-item-sub">${money(item.price * item.qty)} (${money(item.price)} c/u)</span>
        <input type="text" class="ticket-item-note-input" data-action="note" placeholder="Nota para cocina (ej. sin cebolla)" value="${escapeHtml(item.notes || '')}" aria-label="Nota para cocina de ${escapeHtml(item.name)}">
      </div>
      <div class="ticket-qty-controls">
        <button type="button" class="btn-qty" data-action="dec" aria-label="Quitar uno">−</button>
        <span class="qty-val">${item.qty}</span>
        <button type="button" class="btn-qty" data-action="inc" aria-label="Agregar uno">+</button>
        <button type="button" class="btn-qty btn-remove-item" data-action="remove" aria-label="Eliminar ${escapeHtml(item.name)}">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    </div>
  `;
}

// Eventos del pedido: se conectan una sola vez (delegación)
function setupPosEvents() {
  document.getElementById('catalogCategories')?.addEventListener('click', e => {
    const btn = e.target.closest('.cat-pill');
    if (!btn) return;
    activeCatalogCategory = btn.dataset.cat || 'all';
    renderPosCatalog();
  });

  document.getElementById('catalogItemsGrid')?.addEventListener('click', e => {
    const card = e.target.closest('.catalog-item-card');
    if (!card) return;
    const dish = getSellableMenuProducts().find(p => p.id === card.dataset.dishId);
    if (!dish) return;
    if (addItemToTableOrder(dish)) {
      card.classList.remove('just-added');
      void card.offsetWidth;
      card.classList.add('just-added');
      const tab = document.querySelector('#modalTableOrder .pos-tab[data-pos-view="ticket"]');
      tab?.classList.remove('bump');
      void tab?.offsetWidth;
      tab?.classList.add('bump');
    }
  });

  const items = document.getElementById('ticketItemsContainer');
  items?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-action]');
    const row = e.target.closest('.pos-ticket-item');
    if (!btn || !row) return;
    const index = Number(row.dataset.index);
    if (btn.dataset.action === 'inc') changeOrderQty(index, 1);
    else if (btn.dataset.action === 'dec') changeOrderQty(index, -1);
    else if (btn.dataset.action === 'remove') removeOrderItem(index);
  });
  items?.addEventListener('change', e => {
    if (e.target.dataset.action !== 'note') return;
    const row = e.target.closest('.pos-ticket-item');
    if (row) updateItemNotes(Number(row.dataset.index), e.target.value);
  });

  document.querySelectorAll('#modalTableOrder .pos-tab').forEach(tab => {
    tab.addEventListener('click', () => setPosView(tab.dataset.posView));
  });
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
  const table = getOrderTable();
  if (!table) return false;

  // Revisa el stock (o los ingredientes de la receta) descontando lo apartado por otras mesas
  const reservedOthers = reservedByOpenTables(table.id);
  const usage = mergeUsage(reservedOthers, orderConsumption(table.currentOrder));
  const { units, limiting } = availableUnits(dish, usage);
  if (units < 1) {
    playSound('click');
    showToast(notEnoughMessage(dish, limiting, reservedOthers), 'warning');
    renderPosCatalog();
    return false;
  }

  const existing = table.currentOrder.find(item => item.dishId === dish.id || item.name === dish.name);
  const price = Number(dish.salePrice ?? dish.price ?? 0);
  if (existing) {
    existing.qty += 1;
    existing.price = price;
    if (existing.status === 'Pendiente de preparación' && typeof existing.sentQty !== 'number') {
      existing.sentQty = existing.qty - 1;
    }
  } else {
    if (!table.currentOrder.length || !table.waiter) table.waiter = currentUserRef();
    table.currentOrder.push({
      dishId: dish.id,
      name: dish.name,
      price,
      qty: 1,
      sentQty: 0,
      status: 'Por enviar',
      notes: '',
      isDailyMenu: dish.category === 'Menú del Día' || !!dish.isDailyMenu,
      discounted: false
    });
  }

  playSound('click');
  renderPosTicket();
  renderPosCatalog();
  saveOrderDraft();
  return true;
}

window.changeOrderQty = function (index, delta) {
  const table = getOrderTable();
  const item = table && table.currentOrder[index];
  if (!item) return;

  if (delta > 0) {
    const dish = findInventoryForOrderItem(item);
    if (dish) {
      const reservedOthers = reservedByOpenTables(table.id);
      const { units, limiting } = availableUnits(dish, mergeUsage(reservedOthers, orderConsumption(table.currentOrder)));
      if (units < delta) {
        playSound('click');
        showToast(notEnoughMessage(dish, limiting, reservedOthers), 'warning');
        return;
      }
    }
  }

  const sentBefore = getSentQty(item);
  item.qty += delta;
  item.sentQty = Math.min(sentBefore, Math.max(item.qty, 0));
  if (item.qty <= 0) table.currentOrder.splice(index, 1);

  playSound('click');
  renderPosTicket();
  renderPosCatalog();
  saveOrderDraft();
};

window.updateItemNotes = function (index, text) {
  const table = getOrderTable();
  if (table && table.currentOrder[index]) {
    table.currentOrder[index].notes = String(text || '').trim();
    saveOrderDraft();
  }
};

window.removeOrderItem = function (index) {
  const table = getOrderTable();
  if (!table || !table.currentOrder[index]) return;
  const removedName = table.currentOrder[index].name;
  table.currentOrder.splice(index, 1);
  playSound('click');
  showToast(`"${removedName}" eliminado de la comanda`, 'info');
  renderPosTicket();
  renderPosCatalog();
  saveOrderDraft();
};

// Envía a cocina solo lo nuevo: si ya se mandaron 2 cervezas y se agrega 1, la cocina recibe 1
function sendOrderToKitchen() {
  const table = getOrderTable();
  if (!table) return;

  if (table.currentOrder.length === 0) {
    showToast('Agrega al menos un producto antes de enviar a cocina', 'warning');
    return;
  }

  const ticketItems = table.currentOrder
    .map(item => ({ item, qty: getPendingQty(item) }))
    .filter(x => x.qty > 0)
    .map(({ item, qty }) => ({ name: item.name, qty, notes: item.notes || '', status: 'Pendiente de preparación' }));

  if (ticketItems.length === 0) {
    showToast('Todo lo de esta mesa ya está en cocina. Agrega productos nuevos para enviarlos.', 'info');
    return;
  }

  const generalNotesEl = document.getElementById('ticketSpecialNotes');
  table.specialNotes = generalNotesEl ? generalNotesEl.value.trim() : (table.specialNotes || '');
  table.status = 'ocupada';
  table.currentOrder.forEach(item => {
    item.sentQty = item.qty;
    item.status = 'Pendiente de preparación';
  });

  appState.kitchenTickets.unshift({
    id: 'TC-' + Date.now().toString(36).slice(-5).toUpperCase(),
    tableId: table.id,
    tableName: table.name,
    status: 'Pendiente',
    items: ticketItems,
    specialNotes: table.specialNotes,
    createdAt: Date.now(),
    createdBy: currentUserRef()
  });

  const units = ticketItems.reduce((sum, x) => sum + x.qty, 0);
  playSound('bell');
  showToast(`Enviado a cocina: ${units} producto(s) de ${table.name}.`, 'success');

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

  table.status = 'ocupada';
  if (!table.billFolio) table.billFolio = nextFolio('TC');
  saveToLocalStorage();
  closeModal('modalTableOrder');
  renderTables();
  showReceiptModal(table.id);
  showToast(`Generando pre-cuenta para ${table.name}`, 'info');
}

async function payAndFreeTable() {
  const table = appState.tables.find(t => t.id === appState.currentTableIdForOrder);
  if (!table) return;

  if (!table.currentOrder || table.currentOrder.length === 0) {
    showToast('La mesa no tiene consumos registrados para cobrar', 'warning');
    return;
  }

  // Revisiones antes de cobrar (el cobro no se puede deshacer)
  const checkMethod = table.paymentMethod || 'Efectivo';
  const { total: checkTotal } = calcOrderTotals(table.currentOrder, checkMethod);

  // Efectivo recibido menor que el total
  const cashEl = document.getElementById('ticketCashReceived');
  const cashRaw = cashEl ? String(cashEl.value).trim() : '';
  if (checkMethod === 'Efectivo' && cashRaw !== '') {
    const cash = parseMoneyInput(cashRaw);
    if (isNaN(cash) || cash < checkTotal) {
      showToast(`El efectivo recibido (${isNaN(cash) ? cashRaw : money(cash)}) no alcanza para el total de ${money(checkTotal)}. Revisa el valor o déjalo vacío.`, 'warning', 6000);
      cashEl.focus();
      return;
    }
  }

  // Productos que nunca se enviaron a cocina
  const unsent = table.currentOrder.filter(i => (Number(i.sentQty) || 0) < (Number(i.qty) || 0));
  const unsentUnits = unsent.reduce((sum, i) => sum + ((Number(i.qty) || 0) - (Number(i.sentQty) || 0)), 0);
  let question = `¿Cobrar ${money(checkTotal)} (${checkMethod}) y dejar ${table.name} libre? Esto no se puede deshacer.`;
  if (unsentUnits > 0) {
    question = `Hay ${unsentUnits} producto(s) que NO se enviaron a cocina: ${unsent.map(i => i.name).join(', ')}.\n\n` + question;
  }
  const ok = await askConfirm(question, unsentUnits > 0 ? 'Cobrar de todas formas' : 'Sí, cobrar');
  if (!ok) return;

  // Descontar del inventario lo vendido (platos o, si tienen receta, sus ingredientes)
  const consumed = applySaleConsumption(table.currentOrder, `Cobro de ${table.name}`);
  const totalUnitsDiscounted = table.currentOrder.reduce((sum, item) => sum + item.qty, 0);
  const discountedSummary = Object.keys(consumed).map(id => `${getInventoryItem(id)?.name || id} (-${consumed[id]})`);

  // Registrar venta en Historial de Caja antes de vaciar la cuenta
  const paymentMethod = table.paymentMethod || 'Efectivo';
  const { subtotal, tax, total } = calcOrderTotals(table.currentOrder, paymentMethod);

  const itemsSummary = table.currentOrder.map(i => `${i.qty}x ${i.name}`).join(', ');
  const itemsCount = table.currentOrder.reduce((sum, i) => sum + i.qty, 0);

  registerSale({
    folio: '#' + (table.billFolio || nextFolio('TC')),
    type: 'mesa',
    concept: `${table.name} (${table.zone})`,
    itemsSummary,
    itemsCount,
    items: table.currentOrder,
    paymentMethod,
    subtotal,
    tax,
    total,
    timestamp: Date.now(),
    soldBy: table.waiter || null
  });

  // Las comandas de esta mesa siguen en cocina hasta que salgan (solo se marcan como ya cobradas)
  appState.kitchenTickets.forEach(tk => { if (tk.tableId === table.id) tk.paid = true; });

  table.currentOrder = [];
  table.specialNotes = '';
  table.billFolio = null;
  table.waiter = null;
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
  document.getElementById('receiptFolio').textContent = `Folio: #${table.billFolio || 'TC-(se asigna al cobrar)'}`;

  const body = document.getElementById('receiptItemsList');
  body.innerHTML = '';

  let subtotal = 0;
  table.currentOrder.forEach(item => {
    const itemTotal = item.price * item.qty;
    subtotal += itemTotal;

    const row = document.createElement('div');
    row.className = 'r-item-line';
    row.innerHTML = `
      <span>${item.qty}x ${escapeHtml(item.name)}</span>
      <strong>$${itemTotal.toFixed(2)}</strong>
    `;
    body.appendChild(row);
  });

  const { tax, total: grandTotal, isCard, rate } = calcOrderTotals(table.currentOrder, table.paymentMethod || 'Efectivo');
  renderBusinessInfo();

  document.getElementById('rSubtotal').textContent = `$${subtotal.toFixed(2)}`;
  document.getElementById('rTaxLabel').textContent = isCard ? `IVA (${formatRate(rate)}):` : 'IVA:';
  document.getElementById('rTax').textContent = isCard ? `$${tax.toFixed(2)}` : '$0.00 (No aplica)';
  document.getElementById('rTotal').textContent = `$${grandTotal.toFixed(2)}`;

  const waiterEl = document.getElementById('receiptWaiter');
  if (waiterEl) {
    waiterEl.textContent = `Atendido por: ${table && table.waiter && table.waiter.name ? table.waiter.name : (appState.currentUser ? appState.currentUser.name : 'Mesero')}`;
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
  const dateFormatted = now.toLocaleDateString('es-CO', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeFormatted = now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
  if (!table.billFolio) { table.billFolio = nextFolio('TC'); saveToLocalStorage(); }
  const folio = table.billFolio;
  const attendant = table && table.waiter && table.waiter.name ? table.waiter.name : (appState.currentUser ? appState.currentUser.name : 'Administrador');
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
        <span style="flex: 1; padding-right: 6px;">${qty}x ${escapeHtml(item.name)}${notesStr}</span>
        <strong>$${itemTotal.toFixed(2)}</strong>
      </div>
    `;
  }).join('');

  const { tax, total: grandTotal, isCard, rate } = calcOrderTotals(table.currentOrder, paymentMethod);

  const receiptHtml = `
    <div class="receipt-paper">
      <div class="receipt-header">
        ${businessHeaderHtml()}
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
          <span>${isCard ? `IVA (${formatRate(rate)}):` : 'IVA:'}</span>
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
        ${businessFooterHtml()}
      </div>
    </div>
  `;

  // 1. Insertar HTML puro dentro de #zona-impresion
  printZone.innerHTML = receiptHtml;

  // 2. Ejecutar window.print()

  printOrShare(printZone, 'Cuenta de la mesa', `cuenta-mesa-${localDateStamp()}.html`);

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

  // Total por transferencia (con IVA solo si la configuración lo cobra en todos los pagos)
  const { total: transferTotal, isCard: transferTaxed, rate } = calcOrderTotals(table.currentOrder, 'Transferencia');

  const modalTableTitle = document.getElementById('qrModalTableTitle');
  if (modalTableTitle) {
    modalTableTitle.textContent = `${table.name} • ${transferTaxed ? 'IVA incluido' : 'Sin IVA'}`;
  }

  const amountDisplay = document.getElementById('qrModalAmountDisplay');
  if (amountDisplay) {
    amountDisplay.textContent = repMoney(transferTotal);
  }
  const taxNote = document.getElementById('qrModalTaxNote');
  if (taxNote) taxNote.textContent = transferTaxed ? `Incluye IVA (${formatRate(rate)})` : 'Sin IVA';

  const qrImage = document.getElementById('qrModalImage');
  const qrUrl = getPaymentQr();
  const st = appState.settings || {};
  const missing = document.getElementById('qrModalMissing');
  const showMissing = msg => { if (missing) { missing.hidden = !msg; missing.textContent = msg || ''; } };
  if (qrImage) {
    const card = qrImage.closest('.qr-image-card');
    qrImage.onerror = () => {
      qrImage.onerror = null;
      if (card) card.hidden = true;
      showMissing('No se pudo mostrar el QR. El administrador puede subir la foto otra vez en Configuración > Pagos por transferencia.');
    };
    if (qrUrl) {
      if (card) card.hidden = false;
      showMissing('');
      qrImage.src = qrUrl;
    } else {
      if (card) card.hidden = true;
      qrImage.removeAttribute('src');
      showMissing(st.bankClabe ? '' : 'Todavía no hay QR ni cuenta para transferencias. El administrador los pone en Configuración > Pagos por transferencia.');
    }
  }
  const details = document.getElementById('qrAccountDetails');
  if (details) details.hidden = !(st.bankName || st.accountOwner || st.bankClabe);
  const setText = (id, v) => { const el = document.getElementById(id); if (el) { el.textContent = v || ''; const row = el.closest('.qr-info-row'); if (row) row.hidden = !v; } };
  setText('qrModalBankName', st.bankName);
  setText('qrModalAccountOwner', st.accountOwner);
  setText('qrModalClabe', st.bankClabe);

  const modal = document.getElementById('modalQrPayment');
  if (modal && modal.showModal) modal.showModal();
}

// =============================================================================
// 11.2. CONFIGURACIÓN EXCLUSIVA DEL ADMINISTRADOR (CUENTAS Y QR BANCARIO)
// =============================================================================

function renderAdminConfig() {
  renderRolePinsConfig();
  fillBusinessForm();
  renderBusinessInfo();
  const settings = appState.settings || DEFAULT_SETTINGS;
  const qr = getPaymentQr();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  const urlInput = document.getElementById('configQrImageUrl');
  if (urlInput && document.activeElement !== urlInput) urlInput.value = settings.qrImageUrl && !settings.qrImageUrl.startsWith('data:') ? settings.qrImageUrl : '';
  set('configBankName', settings.bankName);
  set('configAccountOwner', settings.accountOwner);
  set('configBankClabe', settings.bankClabe);
  let hasPhoto = false;
  try { hasPhoto = !!localStorage.getItem(QR_KEY); } catch (e) { hasPhoto = false; }
  const srcHint = document.getElementById('configQrSourceHint');
  if (srcHint) srcHint.textContent = hasPhoto ? 'Ya subiste una foto del QR. Si pegas un enlace, se usa el enlace en su lugar.' : 'Si subes una foto, no hace falta enlace.';

  const livePreview = document.getElementById('configQrLivePreview');
  const empty = document.getElementById('configQrEmpty');
  if (livePreview) {
    if (qr) {
      livePreview.hidden = false;
      if (empty) empty.hidden = true;
      livePreview.onerror = () => {
        livePreview.hidden = true;
        if (empty) { empty.hidden = false; empty.textContent = 'No se pudo mostrar el QR. Sube la foto otra vez.'; }
      };
      livePreview.src = qr;
    } else {
      livePreview.hidden = true;
      livePreview.removeAttribute('src');
      if (empty) { empty.hidden = false; empty.textContent = 'Todavía no has subido tu QR.'; }
    }
  }
  const pb = document.getElementById('previewBankName');
  if (pb) pb.textContent = settings.bankName || 'Sin banco o billetera';
  const po = document.getElementById('previewAccountOwner');
  if (po) po.textContent = settings.accountOwner ? `A nombre de ${settings.accountOwner}` : '';
  const pc = document.getElementById('previewClabe');
  if (pc) { pc.hidden = !settings.bankClabe; pc.textContent = settings.bankClabe ? `Cuenta o Llave: ${settings.bankClabe}` : ''; }

  const pill = document.getElementById('qrStatusPill');
  if (pill) {
    const ready = qr || settings.bankClabe;
    pill.textContent = qr ? 'QR listo' : (settings.bankClabe ? 'Sin QR, con cuenta' : 'Sin QR');
    pill.className = 'qr-status-pill badge-status ' + (ready ? 'status-optimal' : 'status-warning');
  }

  // Sincronizar estado visual del switch de Modo Oscuro
  const isDark = document.body && document.body.classList ? document.body.classList.contains('dark-theme') : false;
  const themeToggle = document.getElementById('themeToggleCheckbox');
  if (themeToggle) themeToggle.checked = isDark;
  const themePill = document.getElementById('themeStatusPill');
  if (themePill) themePill.textContent = isDark ? 'Modo oscuro 🌙' : 'Modo claro ☀️';
}

function saveAdminConfigHandler(e) {
  e.preventDefault();

  const urlInput = document.getElementById('configQrImageUrl');
  const qrUrl = urlInput ? urlInput.value.trim() : '';
  const bankName = document.getElementById('configBankName')?.value.trim() || '';
  const accountOwner = document.getElementById('configAccountOwner')?.value.trim() || '';
  const bankClabe = document.getElementById('configBankClabe')?.value.trim() || '';

  if (!appState.currentUser || appState.currentUser.role !== 'admin') {
    showToast('Solo el administrador puede cambiar los datos de pago.', 'danger');
    return;
  }
  // El campo de enlace solo guarda enlaces; la foto subida ya quedó guardada aparte
  const linkUrl = /^https?:\/\//i.test(qrUrl) ? qrUrl : '';
  let hasPhoto = false;
  try { hasPhoto = !!localStorage.getItem(QR_KEY); } catch (err) { hasPhoto = false; }
  if (!linkUrl && !hasPhoto && !bankClabe) {
    showToast('Sube la foto del QR o escribe tu número de cuenta, celular o Llave.', 'warning');
    return;
  }
  if (linkUrl && hasPhoto) {
    try { localStorage.removeItem(QR_KEY); } catch (err) { /* sin almacenamiento */ }
  }

  appState.settings = Object.assign({}, appState.settings, {
    qrImageUrl: linkUrl,
    bankName: bankName.slice(0, 40),
    accountOwner: accountOwner.slice(0, 60),
    bankClabe: bankClabe.slice(0, 60)
  });

  saveToLocalStorage();
  renderAdminConfig();
  playSound('ready');
  showToast('Datos de pago guardados. Así salen al cobrar por transferencia.', 'success');
}

async function resetDefaultQrHandler() {
  if (!appState.currentUser || appState.currentUser.role !== 'admin') return;
  if (!(await askConfirm('¿Quitar el QR y los datos de pago? Al cobrar por transferencia no saldrá ninguna cuenta hasta que los vuelvas a poner. Los datos del negocio y el IVA no cambian.', 'Quitar'))) return;
  try { localStorage.removeItem(QR_KEY); } catch (e) { /* sin almacenamiento */ }
  appState.settings = Object.assign({}, appState.settings, { qrImageUrl: '', bankName: '', accountOwner: '', bankClabe: '' });
  saveToLocalStorage();
  renderAdminConfig();
  playSound('click');
  showToast('QR y datos de pago quitados.', 'info');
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
    themePill.textContent = isDark ? 'Modo oscuro 🌙' : 'Modo claro ☀️';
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

    if (!appState.currentUser || appState.currentUser.role !== 'admin') {
      showToast('Solo el administrador puede cambiar el QR.', 'danger');
      return;
    }

    const reader = new FileReader();

    reader.onload = async function (event) {
      const original = event.target.result;
      const base64Data = await shrinkQrImage(original);
      if (base64Data.length > 1500000) {
        showToast('La foto es muy pesada para guardarla. Prueba con una captura de pantalla del QR.', 'warning', 7000);
        return;
      }
      try {
        localStorage.setItem(QR_STORAGE_KEY, base64Data);
      } catch (err) {
        warnStorageFull(err);
        showToast('No se pudo guardar la foto del QR: no queda espacio en este equipo.', 'danger', 7000);
        return;
      }
      // La foto se usa en lugar de un enlace
      appState.settings = Object.assign({}, appState.settings, { qrImageUrl: '' });
      if (urlInput) urlInput.value = '';
      saveToLocalStorage();
      renderAdminConfig();
      const modalQrImg = document.getElementById('qrModalImage');
      if (modalQrImg) modalQrImg.src = base64Data;
      playSound('ready');
      showToast('Foto del QR guardada.', 'success');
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
      previewImg.hidden = false;
      const empty = document.getElementById('configQrEmpty');
      if (empty) empty.hidden = true;
      previewImg.src = url;
      previewImg.onerror = () => {
        previewImg.hidden = true;
        if (empty) { empty.hidden = false; empty.textContent = 'Ese enlace no muestra una imagen. Mejor sube la foto del QR.'; }
        showToast('No se pudo cargar la imagen desde ese enlace.', 'warning');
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
  renderWasteToday();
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
    const timer = kdsTimerState(ticket.createdAt);

    const hasEmoji = /^\p{Extended_Pictographic}/u.test(ticket.tableName);
    const tableIcon = hasEmoji ? '' : '🍽️ ';

    let actionButtonHtml = '';
    if (columnStatus === 'Pendiente') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-prepare" data-kds-advance="${escapeHtml(ticket.id)}" data-kds-to="Preparando" title="Comenzar preparación en cocina">
          <span>👨‍🍳 Empezar a preparar</span>
          <span>→</span>
        </button>
      `;
    } else if (columnStatus === 'Preparando') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-ready" data-kds-advance="${escapeHtml(ticket.id)}" data-kds-to="Listo" title="Marcar comanda lista y notificar a sala">
          <span>✅ Marcar como Listo</span>
          <span>🛎️</span>
        </button>
      `;
    } else if (columnStatus === 'Listo') {
      actionButtonHtml = `
        <button type="button" class="btn-kds-advance btn-kds-dismiss" data-kds-dismiss="${escapeHtml(ticket.id)}" title="Retirar comanda de cocina (platos recogidos por mesero)">
          <span>🚀 Despachado / Retirar de Cocina</span>
        </button>
      `;
    }

    card.innerHTML = `
      <div class="kds-ticket-header">
        <div class="ticket-number-box">
          <span class="ticket-table">
            ${tableIcon}${escapeHtml(ticket.tableName)}
          </span>
          <span class="ticket-number">
            Comanda #${escapeHtml(ticket.id)}${ticket.paid ? ' · <span class="kds-paid-chip">Ya cobrada</span>' : ''}
          </span>
        </div>
        <div class="ticket-time-box">
          <div class="ticket-order-time">
            🕒 ${orderTime}
          </div>
          <div class="ticket-timer-badge ${timer.cls}" data-kds-created="${Number(ticket.createdAt) || Date.now()}" title="Tiempo transcurrido desde el pedido">
            <span class="kds-timer-icon">${timer.icon}</span>
            <span class="kds-timer-text">${timer.text}</span>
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
              <span class="kds-item-name">${escapeHtml(item.name)}</span>
              ${item.notes ? `
                <div class="kds-item-notes" role="alert" title="Instrucción especial del cliente">
                  <span class="kds-notes-badge">⚠️ EXCLUSIÓN / NOTA:</span>
                  <span class="kds-notes-text">${escapeHtml(item.notes)}</span>
                </div>
              ` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      ${ticket.specialNotes ? `
        <div class="kds-ticket-notes" role="alert" title="Nota general de la comanda">
          <span class="kds-ticket-notes-badge">⚠️ NOTA GENERAL:</span>
          <span class="kds-ticket-notes-content">${escapeHtml(ticket.specialNotes)}</span>
        </div>
      ` : ''}

      ${columnStatus === 'Listo' ? `
        <div class="ticket-ready-notice">
          <span>🔔</span>
          <span>${ticket.tableId === 'delivery' ? '¡LISTO! Avisado a domicilios' : '¡LISTO! Avisado a la mesa en sala'}</span>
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
  if (!ticket || ticket.status === newStatus) return;

  ticket.status = newStatus;

  if (newStatus === 'Preparando') {
    playSound('click');
    showToast(`🔥 Comanda #${(ticket.id)} (${(ticket.tableName)}) en preparación.`, 'info');
  } else if (newStatus === 'Listo') {
    ticket.readyAt = Date.now();
    if (ticket.tableId && ticket.tableId !== 'delivery') {
      // Avisar a los meseros: la mesa muestra "platos listos" hasta que los recojan
      if (!Array.isArray(appState.readyTablesToServe)) appState.readyTablesToServe = [];
      if (!appState.readyTablesToServe.includes(ticket.tableId)) appState.readyTablesToServe.push(ticket.tableId);
    } else {
      // Domicilio: pasa a "Listo para salir"
      const deliv = deliveryForTicket(ticket);
      if (deliv && deliv.status === 'En cocina') deliv.status = 'Listo';
    }
    playSound('ready');
    showToast(`🛎️ Comanda #${(ticket.id)} de ${(ticket.tableName)} lista.`, 'success');
    // Se queda en "Listos" hasta que la despachen o el mesero la recoja
  }

  saveToLocalStorage();
  renderKitchenKDS();
  renderTables();
  renderDeliveries();
};

// Comanda despachada: sale de cocina y la mesa deja de mostrar "platos listos" si no le queda otra lista
window.dismissKitchenTicket = function (ticketId) {
  const ticket = appState.kitchenTickets.find(t => t.id === ticketId);
  if (!ticket) return;
  appState.kitchenTickets = appState.kitchenTickets.filter(t => t.id !== ticketId);
  if (ticket.tableId && ticket.tableId !== 'delivery') {
    const otherReady = appState.kitchenTickets.some(t => t.tableId === ticket.tableId && t.status === 'Listo');
    if (!otherReady) appState.readyTablesToServe = (appState.readyTablesToServe || []).filter(id => id !== ticket.tableId);
  } else {
    const deliv = deliveryForTicket(ticket);
    if (deliv && deliv.status === 'En cocina') deliv.status = 'Listo';
  }
  playSound('click');
  showToast(`Comanda #${(ticketId)} despachada.`, 'success');
  saveToLocalStorage();
  renderKitchenKDS();
  renderTables();
  renderDeliveries();
};

// El domicilio de una comanda (las comandas antiguas solo lo traen en el nombre)
function deliveryForTicket(ticket) {
  if (!ticket) return null;
  let id = ticket.deliveryId;
  if (!id) {
    const m = String(ticket.tableName || '').match(/(?:Delivery|Domicilio) #(\S+)/);
    id = m ? m[1] : null;
  }
  return id ? (appState.deliveries || []).find(d => d.id === id) || null : null;
}

// Reloj de cada comanda: se actualiza en su lugar, sin volver a dibujar las tarjetas
function kdsTimerState(createdAt) {
  const ms = Math.max(0, Date.now() - (Number(createdAt) || Date.now()));
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  const clock = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  if (mins >= 15) return { cls: 'timer-urgent', icon: '🚨', text: `¡URGENTE! ${clock}` };
  if (mins >= 8) return { cls: 'timer-warn', icon: '⚠️', text: `Atención: ${clock}` };
  return { cls: 'timer-normal', icon: '⏱️', text: `Hace ${clock}` };
}

function updateKdsTimers() {
  document.querySelectorAll('#tab-cocina [data-kds-created]').forEach(el => {
    const t = kdsTimerState(el.getAttribute('data-kds-created'));
    el.classList.remove('timer-normal', 'timer-warn', 'timer-urgent');
    el.classList.add(t.cls);
    const icon = el.querySelector('.kds-timer-icon');
    const text = el.querySelector('.kds-timer-text');
    if (icon && icon.textContent !== t.icon) icon.textContent = t.icon;
    if (text) text.textContent = t.text;
  });
}

document.addEventListener('click', e => {
  if (!e.target.closest) return;
  const adv = e.target.closest('[data-kds-advance]');
  if (adv) { window.advanceTicketStatus(adv.getAttribute('data-kds-advance'), adv.getAttribute('data-kds-to')); return; }
  const dis = e.target.closest('[data-kds-dismiss]');
  if (dis) window.dismissKitchenTicket(dis.getAttribute('data-kds-dismiss'));
});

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

  // Cualquier producto que se compra (no los platos con receta, que se descuentan por sus ingredientes).
  // Primero los de cocina, después el resto por categoría.
  const isKitchen = item => { const cat = (item.category || '').toLowerCase(); return cat.includes('cocina') || cat.includes('materia prima'); };
  const kitchenSupplies = (appState.inventory || []).filter(item => !hasRecipe(item))
    .sort((a, b) => (isKitchen(b) - isKitchen(a)) || String(a.category).localeCompare(String(b.category)) || a.name.localeCompare(b.name));

  if (kitchenSupplies.length === 0) {
    select.innerHTML = '<option value="">(No hay productos en el inventario)</option>';
    updateWasteModalStockDisplay(null);
    return;
  }

  const groups = [];
  kitchenSupplies.forEach(sup => {
    const label = isKitchen(sup) ? 'Cocina' : (sup.category || 'Otros');
    let g = groups.find(x => x.label === label);
    if (!g) { g = { label, items: [] }; groups.push(g); }
    g.items.push(sup);
  });
  select.innerHTML = groups.map(g => `<optgroup label="${escapeHtml(g.label)}">${g.items.map(sup => {
    const stock = Number(sup.stock) || 0;
    const unit = sup.unit || 'Unidades';
    const isAgotado = stock <= 0;
    return `
      <option value="${escapeHtml(sup.id)}" data-stock="${stock}" data-unit="${escapeHtml(unit)}" ${isAgotado ? 'class="option-agotado"' : ''}>
        ${escapeHtml(sup.name)} — Existencia: ${stock} ${escapeHtml(unit)} ${isAgotado ? '🔴 (AGOTADO)' : ''}
      </option>
    `;
  }).join('')}</optgroup>`).join('');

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

// Mermas y consumos de hoy, con su costo (cantidad × costo del producto)
function renderWasteToday() {
  const box = document.getElementById('kdsWasteToday');
  if (!box) return;
  const today = startOfDayMs(Date.now());
  const logs = (appState.wasteLogs || []).filter(l => Number(l.timestamp) >= today);
  if (!logs.length) {
    box.innerHTML = '<h3 class="kds-waste-title">Mermas de hoy</h3><p class="kds-waste-empty">Hoy no hay mermas ni consumos registrados.</p>';
    return;
  }
  let total = 0;
  const rows = logs.map(l => {
    const item = getInventoryItem(l.supplyId);
    const cost = (Number(l.qty) || 0) * (item ? Number(item.cost) || 0 : 0);
    total += cost;
    const time = new Date(l.timestamp).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    return `<li class="kds-waste-row">
        <div class="kds-waste-main"><strong>${escapeHtml(formatQty(l.qty))} ${escapeHtml(l.unit || '')} de ${escapeHtml(l.supplyName || '')}</strong>
          <span>${escapeHtml(l.reason || '')}${l.notes ? ' · ' + escapeHtml(l.notes) : ''} · ${escapeHtml(time)}${l.reportedBy ? ' · ' + escapeHtml(l.reportedBy) : ''}</span></div>
        <span class="kds-waste-cost">${cost > 0 ? escapeHtml(repMoney(cost)) : ''}</span>
      </li>`;
  }).join('');
  box.innerHTML = `<h3 class="kds-waste-title">Mermas de hoy <span>${logs.length} · ${escapeHtml(repMoney(total))}</span></h3><ul class="kds-waste-list">${rows}</ul>`;
}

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
  const qty = parseQtyInput(qtyInput ? qtyInput.value : 0);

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
  wasteFormError('');

  populateKitchenWasteSelect();

  const modal = document.getElementById('modalKitchenWaste');
  if (modal && modal.showModal) {
    modal.showModal();
    playSound('click');
  }
}
window.openKitchenWasteModal = openKitchenWasteModal;

// Acepta coma o punto decimal (en Colombia se escribe 0,5)
// Dinero escrito como en Colombia: 12.000 o 12.000,50 (también 12000 o 12,5)
function parseMoneyInput(value) {
  let t = String(value == null ? '' : value).trim().replace(/[\s$]/g, '');
  if (!t) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  const v = parseFloat(t);
  return isNaN(v) ? NaN : v;
}
window.parseMoneyInput = parseMoneyInput;

// Número para poner en un campo de texto sin que se confunda con miles
function numberForInput(n) {
  const v = Math.round((Number(n) || 0) * 1000) / 1000;
  return String(v).replace('.', ',');
}

function dateTimeCO(ms) {
  const d = new Date(ms);
  return `${d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' })}`;
}

// Estado de un producto para la tabla, el reporte y la impresión
function invStatus(item) {
  const level = stockLevel(item);
  if (level === 'agotado') return { level, cls: 'status-danger', label: 'Agotado', fill: 'fill-danger', alert: true };
  if (level === 'critico') return { level, cls: 'status-danger', label: 'Crítico', fill: 'fill-danger', alert: true };
  if (level === 'bajo') return { level, cls: 'status-warning', label: 'Stock bajo', fill: 'fill-warning', alert: true };
  return { level: 'optimo', cls: 'status-optimal', label: 'Óptimo', fill: 'fill-optimal', alert: false };
}

// Valor del inventario: lo comprado (stock × costo). Los platos con receta no cuentan, ya están en sus ingredientes
function inventoryValue() {
  let total = 0;
  let missingCost = 0;
  (appState.inventory || []).forEach(item => {
    if (hasRecipe(item)) return;
    const stock = Math.max(0, Number(item.stock) || 0);
    const cost = Number(item.cost) || 0;
    if (stock > 0 && cost <= 0) missingCost++;
    total += stock * cost;
  });
  return { total, missingCost };
}

function parseQtyInput(value) {
  const v = parseFloat(String(value == null ? '' : value).trim().replace(',', '.'));
  return isNaN(v) ? 0 : v;
}

function wasteFormError(msg) {
  const el = document.getElementById('wasteFormError');
  if (el) {
    el.textContent = msg || '';
    el.hidden = !msg;
    if (msg) el.scrollIntoView({ block: 'center' });
  }
  if (msg) playSound('click');
}

function submitKitchenWasteHandler(e) {
  e.preventDefault();
  wasteFormError('');

  const select = document.getElementById('wasteSupplySelect');
  const qtyInput = document.getElementById('wasteQtyInput');
  const reasonSelect = document.getElementById('wasteReasonSelect');
  const notesInput = document.getElementById('wasteNotesInput');

  const supplyId = select ? select.value : '';
  const wasteQty = parseQtyInput(qtyInput ? qtyInput.value : 0);
  const reason = reasonSelect ? reasonSelect.value : 'Preparación diaria';
  const notes = notesInput ? notesInput.value.trim() : '';

  if (!supplyId) {
    wasteFormError('Elige el producto que se gastó o se dañó.');
    return;
  }

  const supply = (appState.inventory || []).find(i => i.id === supplyId);
  if (!supply) {
    wasteFormError('Ese producto ya no está en el inventario.');
    return;
  }

  if (wasteQty <= 0) {
    wasteFormError('Escribe la cantidad, por ejemplo 1 o 0,5.');
    if (qtyInput) qtyInput.focus();
    return;
  }

  const currentStock = Number(supply.stock) || 0;
  if (currentStock <= 0) {
    playSound('click');
    wasteFormError(`${supply.name} está agotado en el inventario: no hay nada que descontar.`);
    return;
  }

  if (wasteQty > currentStock) {
    playSound('click');
    wasteFormError(`Solo quedan ${formatQty(currentStock)} ${supply.unit || 'Unidades'} de ${supply.name}. Escribe una cantidad menor o igual.`);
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
    id: 'WST-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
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
  logStockMovement({ item: supply, type: 'merma', prevStock, newStock, reason: notes ? `${reason}: ${notes}` : reason });

  // Guardar en LocalStorage
  saveToLocalStorage();

  // Actualizar vistas del sistema en tiempo real
  renderInventory();
  renderPosCatalog();
  renderDailyMenuLiveWidget();
  renderNotifications();
  renderDashboard();
  renderWasteToday();

  closeModal('modalKitchenWaste');
  playSound('click');

  showToast(`Listo: se descontaron ${(formatQty(wasteQty))} ${(supply.unit || 'Unidades')} de ${(supply.name)} (${(reason)}).`, 'success');
}
window.submitKitchenWasteHandler = submitKitchenWasteHandler;

// =============================================================================
// 13. GESTIÓN Y RENDERIZADO DE PEDIDOS A DOMICILIO (DELIVERY - SECCIÓN 4)
// =============================================================================

// =============================================================================
// REPARTIDORES Y MAPAS DE DOMICILIOS
// =============================================================================

const DRIVER_FILTER_KEY = 'terraza_driver_filter';

function getDrivers() {
  return [...(appState.drivers || [])].sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

function addDriver(name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!clean) return null;
  if (!Array.isArray(appState.drivers)) appState.drivers = [];
  const existing = appState.drivers.find(d => d.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  const driver = { id: 'REP-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: clean, createdAt: Date.now() };
  appState.drivers.push(driver);
  return driver;
}

function canAssignDrivers() {
  const role = appState.currentUser && appState.currentUser.role;
  return role === 'admin' || role === 'repartidor';
}

function getDriverFilter() {
  let v = 'all';
  try { v = localStorage.getItem(DRIVER_FILTER_KEY) || 'all'; } catch (e) { v = 'all'; }
  if (v !== 'all' && v !== 'none' && !(appState.drivers || []).some(d => d.id === v)) v = 'all';
  return v;
}

function setDriverFilter(v) {
  try { localStorage.setItem(DRIVER_FILTER_KEY, v || 'all'); } catch (e) { /* sin almacenamiento */ }
}

function matchesDriverFilter(deliv, filter) {
  if (filter === 'all') return true;
  if (filter === 'none') return !deliv.driverId;
  return deliv.driverId === filter;
}

function renderDriverFilter() {
  const wrap = document.getElementById('delivDriverFilterWrap');
  const sel = document.getElementById('delivDriverFilter');
  if (!wrap || !sel) return;
  const drivers = getDrivers();
  wrap.hidden = drivers.length === 0;
  const current = getDriverFilter();
  sel.innerHTML = `<option value="all">Todos los repartidores</option><option value="none">Sin repartidor</option>` +
    drivers.map(d => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('');
  sel.value = current;
}

// Pide un texto corto en una ventana propia de la app
function askText(message, { title = 'Escribe', placeholder = '', acceptLabel = 'Guardar', maxLength = 40 } = {}) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-modal';
    dialog.innerHTML = `
      <form class="modal-card ask-text-card" method="dialog" style="max-width: 420px;">
        <div class="modal-header"><h3 class="choice-title"></h3></div>
        <div class="ask-text-body">
          <label class="ask-text-label"></label>
          <input type="text" class="ask-text-input" autocomplete="off">
        </div>
        <div class="modal-footer" style="gap: 0.5rem;">
          <button type="button" class="btn-secondary" data-ask="cancel">Cancelar</button>
          <button type="submit" class="btn-primary" data-ask="ok"></button>
        </div>
      </form>
    `;
    dialog.querySelector('.choice-title').textContent = title;
    const label = dialog.querySelector('.ask-text-label');
    label.textContent = message;
    const input = dialog.querySelector('.ask-text-input');
    input.placeholder = placeholder;
    input.maxLength = maxLength;
    input.id = 'askText' + Date.now();
    label.htmlFor = input.id;
    dialog.querySelector('[data-ask="ok"]').textContent = acceptLabel;
    let answered = false;
    const finish = value => {
      if (answered) return;
      answered = true;
      if (dialog.open && dialog.close) dialog.close();
      releaseToastContainer(dialog);
      dialog.remove();
      resolve(value);
    };
    dialog.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const v = input.value.trim();
      if (!v) { input.focus(); return; }
      finish(v);
    });
    dialog.querySelector('[data-ask="cancel"]').addEventListener('click', () => finish(null));
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
    document.body.appendChild(dialog);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    setTimeout(() => input.focus(), 50);
  });
}
window.askText = askText;

async function assignDeliveryDriver(deliveryId, value, selectEl) {
  const deliv = (appState.deliveries || []).find(d => d.id === deliveryId);
  if (!deliv || !canAssignDrivers()) { renderDeliveries(); return; }
  let driver = null;
  if (value === '__new') {
    const name = await askText('Nombre del repartidor', { title: 'Nuevo repartidor', placeholder: 'Ej: Juan', acceptLabel: 'Agregar' });
    if (!name) { renderDeliveries(); return; }
    driver = addDriver(name);
  } else if (value) {
    driver = (appState.drivers || []).find(d => d.id === value) || null;
    if (!driver) { renderDeliveries(); return; }
  }
  if (driver) { deliv.driverId = driver.id; deliv.driverName = driver.name; }
  else { delete deliv.driverId; delete deliv.driverName; }
  saveToLocalStorage();
  renderDeliveries();
  showToast(driver ? `Pedido #${deliv.id} asignado a ${driver.name}.` : `Pedido #${deliv.id} sin repartidor.`, 'info');
}
window.assignDeliveryDriver = assignDeliveryDriver;

// Salir a reparto: si hay repartidores y nadie tiene el pedido, se pregunta quién lo lleva
window.startDeliveryRoute = async function (deliveryId) {
  const deliv = (appState.deliveries || []).find(d => d.id === deliveryId);
  if (!deliv) return;
  const drivers = getDrivers();
  if (!deliv.driverId && drivers.length && canAssignDrivers()) {
    const choices = drivers.map(d => ({ value: d.id, label: d.name }));
    choices.push({ value: '__none', label: 'Sin asignar' });
    choices.unshift({ value: null, label: 'Cancelar', cancel: true });
    const picked = await askChoice(`¿Quién lleva el pedido #${deliv.id} de ${deliv.client}?`, choices, 'Salir a reparto');
    if (picked === null) return;
    const current = (appState.deliveries || []).find(d => d.id === deliveryId);
    if (!current || current.status !== 'Listo') { renderDeliveries(); return; }
    const driver = drivers.find(d => d.id === picked);
    if (driver) { current.driverId = driver.id; current.driverName = driver.name; }
  }
  window.updateDeliveryStatus(deliveryId, 'En Camino');
};

function openDriversManager() {
  if (!appState.currentUser || appState.currentUser.role !== 'admin') return;
  const dialog = document.createElement('dialog');
  dialog.className = 'app-modal';
  dialog.innerHTML = `
    <div class="modal-card drivers-card" style="max-width: 480px;">
      <div class="modal-header">
        <h3>🛵 Repartidores</h3>
        <button type="button" class="btn-close-modal" data-drv="close" aria-label="Cerrar">&times;</button>
      </div>
      <div class="drivers-body">
        <p class="drivers-hint">Lo que cada uno entregó hoy y el efectivo que debe traer.</p>
        <div class="drivers-list"></div>
        <form class="drivers-add">
          <label for="driverNewName" class="sr-only">Nombre del repartidor</label>
          <input type="text" id="driverNewName" maxlength="40" placeholder="Nombre del repartidor" autocomplete="off">
          <button type="submit" class="btn-primary">Agregar</button>
        </form>
      </div>
    </div>
  `;
  const list = dialog.querySelector('.drivers-list');
  const draw = () => {
    const today = startOfDayMs(Date.now());
    const drivers = getDrivers();
    if (!drivers.length) {
      list.innerHTML = '<p class="drivers-empty">Todavía no hay repartidores. Agrega el primero abajo.</p>';
      return;
    }
    list.innerHTML = drivers.map(d => {
      const mine = (appState.deliveries || []).filter(x => x.driverId === d.id);
      const doneToday = mine.filter(x => x.status === 'Entregado' && finishedAt(x) >= today);
      const onRoute = mine.filter(x => x.status === 'En Camino').length;
      const cash = doneToday.filter(x => x.paymentMethod === 'Efectivo').reduce((sum, x) => sum + (Number(x.total) || 0), 0);
      const parts = [`${doneToday.length} ${doneToday.length === 1 ? 'entregado' : 'entregados'} hoy`];
      if (onRoute) parts.push(`${onRoute} en camino`);
      if (cash > 0) parts.push(`efectivo ${repMoney(cash)}`);
      return `
        <div class="driver-row">
          <div class="driver-info">
            <strong>${escapeHtml(d.name)}</strong>
            <small>${escapeHtml(parts.join(' · '))}</small>
          </div>
          <button type="button" class="btn-danger-outline btn-sm" data-drv-delete="${escapeHtml(d.id)}" aria-label="Quitar a ${escapeHtml(d.name)}">Quitar</button>
        </div>`;
    }).join('');
  };
  const close = () => {
    if (dialog.open && dialog.close) dialog.close();
    releaseToastContainer(dialog);
    dialog.remove();
    renderDeliveries();
  };
  dialog.addEventListener('click', async e => {
    if (e.target.closest('[data-drv="close"]')) { close(); return; }
    const del = e.target.closest('[data-drv-delete]');
    if (!del) return;
    const d = (appState.drivers || []).find(x => x.id === del.dataset.drvDelete);
    if (!d) return;
    const active = (appState.deliveries || []).filter(x => x.driverId === d.id && !isFinishedDelivery(x)).length;
    const msg = active
      ? `${d.name} tiene ${active} ${active === 1 ? 'pedido activo' : 'pedidos activos'}. Si lo quitas, esos pedidos quedan sin repartidor.`
      : `¿Quitar a ${d.name} de la lista? Los pedidos que ya entregó conservan su nombre.`;
    if (!(await askConfirm(msg, 'Quitar'))) return;
    appState.drivers = (appState.drivers || []).filter(x => x.id !== d.id);
    (appState.deliveries || []).forEach(x => {
      if (x.driverId === d.id && !isFinishedDelivery(x)) { delete x.driverId; delete x.driverName; }
    });
    saveToLocalStorage();
    draw();
    showToast(`${d.name} ya no está en la lista.`, 'warning');
  });
  dialog.querySelector('.drivers-add').addEventListener('submit', e => {
    e.preventDefault();
    const input = dialog.querySelector('#driverNewName');
    const before = (appState.drivers || []).length;
    const d = addDriver(input.value);
    if (!d) { input.focus(); return; }
    saveToLocalStorage();
    input.value = '';
    draw();
    showToast((appState.drivers || []).length > before ? `${d.name} agregado.` : `${d.name} ya estaba en la lista.`, 'success');
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  draw();
  document.body.appendChild(dialog);
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
}
window.openDriversManager = openDriversManager;

// Dirección lista para el mapa: se añade la ciudad del negocio si no está escrita
function deliveryMapQuery(address) {
  const addr = String(address || '').trim();
  const city = String((appState.settings && appState.settings.businessCity) || '').trim();
  if (!city || addr.toLowerCase().includes(city.toLowerCase())) return addr;
  return `${addr}, ${city}`;
}

function deliveryMapUrl(address, app) {
  const q = encodeURIComponent(deliveryMapQuery(address));
  return app === 'waze'
    ? `https://waze.com/ul?q=${q}&navigate=yes`
    : `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function openDeliveryMap(deliveryId, app) {
  const deliv = (appState.deliveries || []).find(d => d.id === deliveryId);
  if (!deliv || !deliv.address) return;
  const url = deliveryMapUrl(deliv.address, app);
  const appName = app === 'waze' ? 'Waze' : 'Google Maps';
  let opened = null;
  try { opened = window.open(url, '_blank', 'noopener'); } catch (e) { opened = null; }
  if (opened !== null && opened !== undefined) return;
  // Si la página no deja abrir otra app, se ofrece copiar la dirección
  (async () => {
    const choice = await askChoice(
      `No pude abrir ${appName} desde aquí. Puedes copiar la dirección y pegarla en ${appName}.`,
      [{ value: 'close', label: 'Cerrar', cancel: true }, { value: 'copy', label: 'Copiar dirección', primary: true }],
      `Abrir en ${appName}`
    );
    if (choice !== 'copy') return;
    try {
      await navigator.clipboard.writeText(deliveryMapQuery(deliv.address));
      showToast('Dirección copiada.', 'success');
    } catch (e) {
      showToast('No pude copiar automáticamente en este equipo.', 'warning');
    }
  })();
}
window.openDeliveryMap = openDeliveryMap;
window.deliveryMapUrl = deliveryMapUrl;

function deliveryDriverHtml(deliv) {
  const drivers = getDrivers();
  if (isFinishedDelivery(deliv) || !canAssignDrivers()) {
    return deliv.driverName ? `<div class="deliv-driver-line">🛵 Repartidor: <strong>${escapeHtml(deliv.driverName)}</strong></div>` : '';
  }
  const known = drivers.some(d => d.id === deliv.driverId);
  const opts = [`<option value="">Sin asignar</option>`]
    .concat(drivers.map(d => `<option value="${escapeHtml(d.id)}"${d.id === deliv.driverId ? ' selected' : ''}>${escapeHtml(d.name)}</option>`))
    .concat(!known && deliv.driverId ? [`<option value="${escapeHtml(deliv.driverId)}" selected>${escapeHtml(deliv.driverName || 'Repartidor')}</option>`] : [])
    .concat([`<option value="__new">➕ Agregar repartidor…</option>`]);
  return `
    <label class="deliv-driver-row">
      <span>🛵 Repartidor</span>
      <select data-deliv-driver="${escapeHtml(deliv.id)}" aria-label="Repartidor del pedido ${escapeHtml(deliv.id)}">${opts.join('')}</select>
    </label>`;
}

function renderDeliveries() {
  const grid = document.getElementById('domicilios-lista') || document.getElementById('deliveryOrdersGrid');
  const emptyState = document.getElementById('deliveryEmptyState');
  if (!grid) return;

  const filter = appState.deliveryFilter;
  const today = startOfDayMs(Date.now());
  // Los entregados o cancelados de días anteriores ya no se muestran (las ventas siguen en Caja)
  const visible = appState.deliveries.filter(d => !isFinishedDelivery(d) || finishedAt(d) >= today);
  const hiddenOld = appState.deliveries.length - visible.length;
  renderDriverFilter();
  const driverFilter = getDriverFilter();
  const filtered = visible.filter(deliv => (filter === 'all' || deliv.status === filter) && matchesDriverFilter(deliv, driverFilter));
  const historyNote = document.getElementById('delivHistoryNote');
  if (historyNote) {
    historyNote.hidden = hiddenOld === 0;
    historyNote.textContent = hiddenOld ? `${hiddenOld} ${hiddenOld === 1 ? 'domicilio terminado' : 'domicilios terminados'} de días anteriores no se muestran aquí. Sus ventas están en Caja.` : '';
  }

  // KPIs
  const totalActivos = appState.deliveries.filter(d => !isFinishedDelivery(d)).length;
  const enCaminoCount = appState.deliveries.filter(d => d.status === 'En Camino').length;
  const listosCount = appState.deliveries.filter(d => d.status === 'Listo').length;
  const enCocinaCount = appState.deliveries.filter(d => d.status === 'En cocina').length;
  const elCountCocina = document.getElementById('dCountCocina');
  if (elCountCocina) elCountCocina.textContent = enCocinaCount;
  const entregadosCount = appState.deliveries.filter(d => d.status === 'Entregado' && finishedAt(d) >= today).length;

  const cashTotal = appState.deliveries
    .filter(d => !isFinishedDelivery(d) && d.paymentMethod === 'Efectivo')
    .reduce((sum, d) => sum + d.total, 0);

  const elActivos = document.getElementById('kpiDeliveryActivos');
  if (elActivos) elActivos.textContent = totalActivos;
  const elCamino = document.getElementById('kpiDeliveryEnCamino');
  if (elCamino) elCamino.textContent = enCaminoCount;
  const elEntregados = document.getElementById('kpiDeliveryEntregados');
  if (elEntregados) elEntregados.textContent = entregadosCount;
  const elCashTotal = document.getElementById('kpiDeliveryCashTotal');
  if (elCashTotal) elCashTotal.textContent = repMoney(cashTotal);

  // Header metric & Tab badge
  const tabBadgeDeliv = document.getElementById('tabBadgeDelivery');
  if (tabBadgeDeliv) {
    tabBadgeDeliv.textContent = totalActivos;
  }

  // Filtros pills count
  const elCountAll = document.getElementById('dCountAll');
  if (elCountAll) elCountAll.textContent = visible.length;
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
      if (deliv.status === 'En cocina') {
        statusBadge = '<span class="badge-status status-warning">🍳 En cocina</span>';
      } else if (deliv.status === 'Listo') {
        statusBadge = '<span class="badge-status status-warning">Listo para Salir</span>';
      } else if (deliv.status === 'En Camino') {
        statusBadge = '<span class="badge-status status-info-blue">🛵 En Camino</span>';
      } else if (deliv.status === 'Cancelado') {
        statusBadge = '<span class="badge-status status-danger">✖ Cancelado</span>';
      } else {
        statusBadge = '<span class="badge-status status-optimal">✅ Entregado</span>';
      }

      card.innerHTML = `
        <div class="delivery-card-header">
          <div class="delivery-client-wrap">
            <span class="delivery-id-tag">#${escapeHtml(deliv.id)}</span>
            <h3>${escapeHtml(deliv.client)}</h3>
          </div>
          ${statusBadge}
        </div>

        <div class="delivery-address-box">
          <div class="address-row">
            <span>📍</span>
            <strong>${escapeHtml(deliv.address)}</strong>
          </div>
          <div class="phone-row">
            <span>📞</span>
            <a href="tel:${escapeHtml(String(deliv.phone || '').replace(/[^0-9+]/g, ''))}">${escapeHtml(deliv.phone)}</a>
          </div>
          ${deliv.notes ? `<div class="deliv-note-line">📌 "${escapeHtml(deliv.notes)}"</div>` : ''}
          ${deliv.address && !isFinishedDelivery(deliv) ? `
          <div class="deliv-map-buttons">
            <button type="button" class="deliv-map-btn" data-deliv-map="gmaps" data-deliv-id="${escapeHtml(deliv.id)}">🗺️ Google Maps</button>
            <button type="button" class="deliv-map-btn" data-deliv-map="waze" data-deliv-id="${escapeHtml(deliv.id)}">🚗 Waze</button>
          </div>` : ''}
        </div>

        ${deliveryDriverHtml(deliv)}

        <div class="delivery-items-summary">
          ${deliv.items.map(i => `
            <div class="delivery-item-line">
              <span>${Number(i.qty) || 0}x ${escapeHtml(i.name)}</span>
              <strong style="font-family: var(--font-mono);">${escapeHtml(repMoney(i.price * i.qty))}</strong>
            </div>
          `).join('')}
        </div>

        <div class="delivery-payment-box">
          <div>
            <span class="payment-method-badge">${escapeHtml(deliv.paymentMethod)}</span>
            ${deliv.cashChangeNote ? `<small class="deliv-cash-note">${escapeHtml(deliv.cashChangeNote)}</small>` : ''}
            ${(() => { const a = deliveryAmounts(deliv); const parts = []; if (a.tax > 0) parts.push(`IVA ${repMoney(a.tax)}`); if (a.fee > 0) parts.push(`Domicilio ${repMoney(a.fee)}`); return parts.length ? `<small class="deliv-cash-note">${escapeHtml(parts.join(' · '))}</small>` : ''; })()}
          </div>
          <div class="delivery-total">
            ${escapeHtml(repMoney(deliv.total))}
          </div>
        </div>

        <div class="delivery-actions-bar" style="display: flex; flex-direction: column; gap: 0.5rem;">
          <button class="btn-whatsapp" onclick="sendDeliveryWhatsApp('${escapeHtml(deliv.id)}')" title="Enviar resumen por WhatsApp">
            <span>📱 Enviar WhatsApp</span>
          </button>
          ${deliv.status === 'En cocina' ? `
            <p class="deliv-kitchen-note">Se está preparando. Pasa a "Listo para salir" cuando cocina lo marque.</p>
            <button class="btn-secondary btn-block btn-sm" onclick="updateDeliveryStatus('${deliv.id}', 'Listo')">
              <span>✅ Ya está listo</span>
            </button>
          ` : deliv.status === 'Listo' ? `
            <button class="btn-delivery-start" onclick="startDeliveryRoute('${escapeHtml(deliv.id)}')">
              <span>🛵 Salir a Reparto</span>
            </button>
          ` : deliv.status === 'En Camino' ? `
            <button class="btn-delivery-finish" onclick="updateDeliveryStatus('${deliv.id}', 'Entregado')">
              <span>✅ Marcar como Entregado</span>
            </button>
          ` : `
            <button class="btn-secondary btn-block btn-sm" disabled style="opacity: 0.6;">
              <span>${deliv.status === 'Cancelado' ? 'Pedido cancelado' : 'Pedido finalizado'}</span>
            </button>
          `}
          ${!isFinishedDelivery(deliv) && appState.currentUser && appState.currentUser.role === 'admin' ? `
            <button type="button" class="btn-text btn-sm deliv-cancel-btn" onclick="cancelDelivery('${escapeHtml(deliv.id)}')">Cancelar pedido</button>
          ` : ''}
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

// Totales de un domicilio: platos (con IVA según Configuración) + costo del domicilio
function deliveryTotals(items, fee, paymentMethod) {
  const t = calcOrderTotals(items || [], paymentMethod || 'Efectivo');
  const f = Math.max(0, Number(fee) || 0);
  return { subtotal: t.subtotal, tax: t.tax, rate: t.rate, fee: f, total: t.total + f };
}

// Datos de un domicilio guardado (los antiguos no tienen subtotal, IVA ni envío)
function deliveryAmounts(deliv) {
  const subtotal = typeof deliv.subtotal === 'number' ? deliv.subtotal : (deliv.items || []).reduce((a, i) => a + i.price * i.qty, 0);
  return { subtotal, tax: Number(deliv.tax) || 0, fee: Number(deliv.fee) || 0, total: Number(deliv.total) || 0 };
}

// Número para WhatsApp: los celulares de Colombia tienen 10 dígitos y se les antepone 57
function whatsappNumber(phone) {
  let digits = String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length === 10) digits = '57' + digits;
  return digits;
}

function isFinishedDelivery(d) {
  return d.status === 'Entregado' || d.status === 'Cancelado';
}

function finishedAt(d) {
  return Number(d.deliveredAt || d.cancelledAt || d.createdAt) || 0;
}

// Cancelar un domicilio: devuelve al inventario lo que se descontó y lo quita de cocina
window.cancelDelivery = async function (deliveryId) {
  const deliv = (appState.deliveries || []).find(d => d.id === deliveryId);
  if (!deliv || isFinishedDelivery(deliv)) return;
  if (!appState.currentUser || appState.currentUser.role !== 'admin') {
    showToast('Solo el administrador puede cancelar domicilios.', 'warning');
    return;
  }
  const ok = await askConfirm(`¿Cancelar el domicilio #${deliv.id} de ${deliv.client}? Se devuelve al inventario lo que se descontó y se quita de cocina. No se registra como venta.`, 'Cancelar domicilio');
  if (!ok) return;
  const current = (appState.deliveries || []).find(d => d.id === deliveryId);
  if (!current || isFinishedDelivery(current)) return;
  const back = current.consumed && typeof current.consumed === 'object' ? Object.assign({}, current.consumed) : orderConsumption(current.items || []);
  (current.desechables || []).forEach(d => { if (d.supplyId) back[d.supplyId] = (back[d.supplyId] || 0) + (Number(d.qty) || 0); });
  Object.keys(back).forEach(id => {
    const item = getInventoryItem(id);
    if (!item || hasRecipe(item)) return;
    const prevStock = Number(item.stock) || 0;
    item.stock = parseFloat((prevStock + Number(back[id])).toFixed(3));
    logStockMovement({ item, type: 'ajuste', prevStock, newStock: item.stock, reason: `Domicilio ${current.id} cancelado` });
  });
  current.status = 'Cancelado';
  current.cancelledAt = Date.now();
  appState.kitchenTickets = (appState.kitchenTickets || []).filter(tk => {
    const d = tk.tableId === 'delivery' ? deliveryForTicket(tk) : null;
    return !(d && d.id === current.id);
  });
  saveToLocalStorage();
  renderAll();
  showToast(`Domicilio #${(current.id)} cancelado. El inventario quedó como antes.`, 'info');
};

window.sendDeliveryWhatsApp = function (deliveryId) {
  const deliv = appState.deliveries.find(d => d.id === deliveryId);
  if (!deliv) return;

  const number = whatsappNumber(deliv.phone);
  const biz = (appState.settings && appState.settings.businessName) || 'TerrazaControl';
  const a = deliveryAmounts(deliv);
  const fmt = n => repMoney(n);
  const itemsList = deliv.items.map(i => `• ${i.qty}x ${i.name} (${fmt(i.price * i.qty)})`).join('\n');
  const lines = [
    `🛵 *${biz}*: detalle de tu pedido`,
    '',
    `¡Hola *${deliv.client}*! Tu pedido *#${deliv.id}* está en proceso.`,
    '',
    `📋 *Pedido:*`,
    itemsList,
    ''
  ];
  if (a.tax > 0 || a.fee > 0) {
    lines.push(`Subtotal: ${fmt(a.subtotal)}`);
    if (a.tax > 0) lines.push(`IVA: ${fmt(a.tax)}`);
    if (a.fee > 0) lines.push(`Domicilio: ${fmt(a.fee)}`);
  }
  lines.push(`💰 *Total:* ${fmt(a.total)}`);
  lines.push(`💳 *Pago:* ${deliv.paymentMethod}${deliv.cashChangeNote ? ` (${deliv.cashChangeNote})` : ''}`);
  lines.push('', `📍 *Dirección:* ${deliv.address}`);
  if (deliv.notes) lines.push(`📌 *Notas:* ${deliv.notes}`);
  if (deliv.driverName && !isFinishedDelivery(deliv)) lines.push(`🛵 *Te lo lleva:* ${deliv.driverName}`);
  lines.push('', '¡Gracias por tu pedido!');
  const msg = lines.join('\n');

  const waUrl = `https://wa.me/${number}?text=${encodeURIComponent(msg)}`;
  let opened = null;
  try { opened = window.open(waUrl, '_blank', 'noopener'); } catch (e) { opened = null; }
  if (opened !== null && opened !== undefined) {
    showToast(`Abriendo WhatsApp para el pedido #${(deliv.id)}...`, 'info');
    return;
  }
  // Si la página no deja abrir WhatsApp, se ofrece copiar el mensaje
  (async () => {
    const choice = await askChoice(
      `No pude abrir WhatsApp desde aquí. Puedes copiar el mensaje y pegarlo en el chat de ${deliv.client} (+${number}).`,
      [{ value: 'close', label: 'Cerrar', cancel: true }, { value: 'copy', label: 'Copiar mensaje', primary: true }],
      'Enviar por WhatsApp'
    );
    if (choice !== 'copy') return;
    try {
      await navigator.clipboard.writeText(msg);
      showToast('Mensaje copiado. Pégalo en WhatsApp.', 'success');
    } catch (e) {
      showToast('No pude copiar automáticamente en este equipo.', 'warning');
    }
  })();
};

window.updateDeliveryStatus = function (deliveryId, newStatus) {
  const deliv = appState.deliveries.find(d => d.id === deliveryId);
  if (!deliv) return;

  const prevStatus = deliv.status;
  deliv.status = newStatus;

  // Si cocina lo marcó listo pero nadie lo despachó en el tablero, al salir ya no hace falta en cocina
  if (newStatus === 'En Camino' || newStatus === 'Entregado') {
    appState.kitchenTickets = (appState.kitchenTickets || []).filter(tk => {
      const d = tk.tableId === 'delivery' ? deliveryForTicket(tk) : null;
      return !(d && d.id === deliv.id && tk.status === 'Listo');
    });
  }

  if (newStatus === 'Listo') {
    // Marcado a mano desde Domicilios: la comanda de cocina también queda lista
    (appState.kitchenTickets || []).forEach(tk => {
      const d = tk.tableId === 'delivery' ? deliveryForTicket(tk) : null;
      if (d && d.id === deliv.id && tk.status !== 'Listo') { tk.status = 'Listo'; tk.readyAt = Date.now(); }
    });
    playSound('click');
    showToast(`Domicilio #${(deliveryId)} listo para salir.`, 'success');
  } else if (newStatus === 'En Camino') {
    playSound('delivery');
    showToast(`Pedido #${deliveryId} en camino para entrega`, 'info');
  } else if (newStatus === 'Entregado') {
    // Si no estaba registrado previamente como entregado, registrar en Historial de Ventas
    if (prevStatus !== 'Entregado') {
      deliv.deliveredAt = Date.now();
      const amounts = deliveryAmounts(deliv);
      const itemsSummary = deliv.items.map(i => `${i.qty}x ${i.name}`).join(', ');
      const itemsCount = deliv.items.reduce((sum, i) => sum + i.qty, 0);

      registerSale({
        folio: `#${deliv.id}`,
        type: 'delivery',
        concept: `Domicilio: ${deliv.client} (${deliv.phone})`,
        itemsSummary,
        itemsCount,
        items: deliv.items,
        paymentMethod: deliv.paymentMethod || 'Efectivo',
        subtotal: amounts.subtotal + amounts.fee,
        tax: amounts.tax,
        fee: amounts.fee,
        total: amounts.total,
        timestamp: Date.now(),
        soldBy: deliv.createdBy || null
      });
    }

    playSound('ready');
    showToast(`¡Pedido #${deliveryId} entregado con éxito! Cobro liquidado y guardado en Caja.`, 'success');
  }

  saveToLocalStorage();
  renderDeliveries();
  renderKitchenKDS();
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

  const reserved = reservedByOpenTables(null);
  select.innerHTML = sellable.map(d => {
    const stock = availableUnits(d, reserved).units;
    const isAgotado = stock <= 0;
    const price = Number(d.salePrice ?? d.price ?? 0).toFixed(2);
    return `
      <option value="${escapeHtml(d.id)}" ${isAgotado ? 'disabled' : ''}>
        ${escapeHtml(d.name)} - $${price} ${isAgotado ? '🔴 [AGOTADO]' : `[Disponibles: ${stock}]`}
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

  const reservedTables = reservedByOpenTables(null);
  const { units, limiting } = availableUnits(dish, mergeUsage(reservedTables, orderConsumption(appState.newDeliveryTempItems)));
  if (units < qty) {
    playSound('click');
    showToast(units > 0 ? `Solo puedes agregar ${units} más de "${dish.name}".` : notEnoughMessage(dish, limiting, reservedTables), 'warning');
    return;
  }

  const existing = appState.newDeliveryTempItems.find(i => i.dishId === dish.id);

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
  const detail = document.getElementById('delivTotalDetail');
  const items = appState.newDeliveryTempItems || [];
  const payment = (document.getElementById('delivPayment') || {}).value || 'Efectivo';
  const fee = parseQtyInput((document.getElementById('delivFee') || {}).value);
  const t = deliveryTotals(items, fee, payment);

  if (!container || !totalDisplay) return;
  if (items.length === 0) {
    container.innerHTML = '<p class="deliv-items-empty">No se han agregado platillos.</p>';
  } else {
    container.innerHTML = items.map((item, idx) => `
      <div class="deliv-temp-line">
        <span><strong>${Number(item.qty) || 0}x</strong> ${escapeHtml(item.name)}</span>
        <span class="deliv-temp-right">
          <strong>${escapeHtml(repMoney(item.price * item.qty))}</strong>
          <button type="button" class="deliv-temp-remove" onclick="removeTempDeliveryItem(${idx})" aria-label="Quitar ${escapeHtml(item.name)}" title="Quitar platillo">&times;</button>
        </span>
      </div>`).join('');
  }
  totalDisplay.textContent = repMoney(items.length ? t.total : fee);
  if (detail) {
    const parts = [];
    if (t.tax > 0) parts.push(`IVA ${formatRate ? formatRate(t.rate) : t.rate + '%'}: ${repMoney(t.tax)}`);
    if (t.fee > 0) parts.push(`Domicilio: ${repMoney(t.fee)}`);
    detail.textContent = parts.length ? `Platos ${repMoney(t.subtotal)} · ${parts.join(' · ')}` : '';
  }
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

  // Sin clientes guardados todavía: la lista empieza vacía
  return [];
}

function saveClientesDomicilio(clientes) {
  try {
    localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(clientes || []));
  } catch (err) {
    console.error('Error al guardar clientesDomicilio en LocalStorage:', err);
  }
  if (typeof scheduleCloudPush === 'function') scheduleCloudPush();
}

// Teléfonos iguales aunque se escriban distinto (espacios, guiones, +57)
function samePhone(a, b) {
  const da = normalizePhoneForCrm(a), db = normalizePhoneForCrm(b);
  if (!da || !db) return false;
  if (da === db) return true;
  return da.length >= 10 && db.length >= 10 && da.slice(-10) === db.slice(-10);
}

// Cuántos pedidos ha hecho un cliente y cuándo fue el último
function clientOrderStats(telefono) {
  const list = (appState.deliveries || []).filter(d => d.status !== 'Cancelado' && samePhone(d.phone, telefono));
  const last = list.reduce((m, d) => Math.max(m, Number(d.createdAt) || 0), 0);
  return { count: list.length, last };
}

function shortDateLabel(ms) {
  if (!ms) return '';
  const today = startOfDayMs(Date.now());
  const day = startOfDayMs(ms);
  const diff = Math.round((today - day) / 86400000);
  if (diff <= 0) return 'hoy';
  if (diff === 1) return 'ayer';
  if (diff < 7) return `hace ${diff} días`;
  return new Date(ms).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
}

// Llena las referencias del cliente solo si el campo está vacío
function fillClientNotes(cliente) {
  const notesInput = document.getElementById('delivNotes');
  if (notesInput && !notesInput.value.trim() && cliente && cliente.referencias) {
    notesInput.value = cliente.referencias;
    triggerFieldHighlight(notesInput);
  }
}

function refreshClientNameSuggestions() {
  const list = document.getElementById('delivClientNames');
  if (!list) return;
  const seen = new Set();
  list.innerHTML = getClientesDomicilio().filter(c => {
    const k = (c.nombre || '').trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).map(c => `<option value="${escapeHtml(c.nombre)}">${escapeHtml(c.telefono || '')}</option>`).join('');
}

// Al escribir un nombre guardado se completan teléfono, dirección y referencias
function checkNameAutocomplete() {
  const clientInput = document.getElementById('delivClient');
  const phoneInput = document.getElementById('delivPhone');
  if (!clientInput || !phoneInput) return;
  const name = clientInput.value.trim().toLowerCase();
  if (!name) return;
  const matches = getClientesDomicilio().filter(c => (c.nombre || '').trim().toLowerCase() === name);
  if (matches.length !== 1) return; // dos clientes con el mismo nombre: que elijan en Clientes Guardados
  const c = matches[0];
  if (phoneInput.value.trim() && !samePhone(phoneInput.value, c.telefono)) return; // ya hay otro teléfono escrito
  window.seleccionarClienteCrm(c.telefono, { quiet: true });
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
  const referencias = (datosCliente.referencias || '').trim();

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
      direccion,
      referencias: referencias || clientes[existingIndex].referencias || ''
    };
    // Reordenar para posicionar al cliente más recientemente atendido al principio
    const [updated] = clientes.splice(existingIndex, 1);
    clientes.unshift(updated);
  } else {
    // Registrar nuevo perfil de cliente en el directorio
    clientes.unshift({
      nombre,
      telefono,
      direccion,
      referencias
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

    fillClientNotes(match);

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
  refreshClientNameSuggestions();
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

  container.innerHTML = filtered.map(c => {
    const st = clientOrderStats(c.telefono);
    const statsText = st.count ? `${st.count} ${st.count === 1 ? 'pedido' : 'pedidos'} · último ${shortDateLabel(st.last)}` : 'Sin pedidos registrados todavía';
    return `
    <div class="crm-client-card" data-crm-phone="${escapeHtml(c.telefono)}" role="button" tabindex="0" title="Tocar para autocompletar este cliente">
      <div class="crm-client-info">
        <div class="crm-client-header">
          <span class="crm-client-name">${escapeHtml(c.nombre)}</span>
          <span class="crm-client-phone">📞 ${escapeHtml(c.telefono)}</span>
        </div>
        <div class="crm-client-address" title="${escapeHtml(c.direccion)}">
          <span>📍</span>
          <span>${escapeHtml(c.direccion || 'Sin dirección registrada')}</span>
        </div>
        ${c.referencias ? `<div class="crm-client-refs">📌 ${escapeHtml(c.referencias)}</div>` : ''}
        <div class="crm-client-stats">${escapeHtml(statsText)}</div>
      </div>
      <button type="button" class="crm-btn-delete-client" title="Eliminar de guardados" aria-label="Eliminar a ${escapeHtml(c.nombre)} de guardados" data-crm-delete="${escapeHtml(c.telefono)}">
        🗑️
      </button>
    </div>
  `;
  }).join('');
}

window.seleccionarClienteCrm = function(telefono, opts = {}) {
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

  fillClientNotes(cliente);

  const badge = document.getElementById('delivPhoneMatchBadge');
  if (badge) {
    badge.textContent = `✨ ${cliente.nombre}`;
    badge.style.display = 'inline-flex';
  }

  closeCrmClientsDropdown();
  if (opts.quiet) { playSound('click'); return; }
  playSound('bell');
  showToast(`Cliente "${cliente.nombre}" cargado correctamente`, 'info');
};

window.eliminarClienteCrm = async function(e, telefono) {
  if (e && e.stopPropagation) e.stopPropagation();
  if (!(await askConfirm(`¿Eliminar al cliente con teléfono ${telefono} del directorio de guardados?`, 'Eliminar'))) return;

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
    direccion: address,
    referencias: notes
  });

  const feeInput = document.getElementById('delivFee');
  const totals = deliveryTotals(appState.newDeliveryTempItems, parseQtyInput(feeInput ? feeInput.value : 0), paymentMethod);
  const total = totals.total;
  const delivId = nextFolio('DEL');

  // 1. Descontar platos y bebidas (o los ingredientes de su receta); se guarda para poder devolverlo si se cancela
  const consumed = applySaleConsumption(appState.newDeliveryTempItems, `Domicilio ${delivId}`);
  const totalDishesDiscounted = appState.newDeliveryTempItems.reduce((sum, item) => sum + item.qty, 0);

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
        logStockMovement({ item: supply, type: 'venta', prevStock, newStock: supply.stock, reason: `Desechables del domicilio ${delivId}` });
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
    status: 'En cocina', // pasa a 'Listo' cuando cocina lo marca listo
    createdAt: Date.now(),
    subtotal: totals.subtotal,
    tax: totals.tax,
    fee: totals.fee,
    consumed,
    total,
    createdBy: currentUserRef()
  };

  appState.deliveries.unshift(newDelivery);

  // Comandero de cocina para preparar empaque
  const desechablesSummaryNote = selectedDesechables.length > 0 
    ? ' | Empaques: ' + selectedDesechables.map(d => `${d.qty}x ${d.name}`).join(', ')
    : '';

  // La cocina no necesita la dirección del cliente: solo que es para llevar y los empaques
  const kitchenTicket = {
    id: 'TC-' + delivId,
    tableId: 'delivery',
    deliveryId: delivId,
    tableName: `🛵 Domicilio #${delivId} (${client})`,
    status: 'Pendiente',
    items: newDelivery.items.map(i => ({ name: i.name, qty: i.qty, notes: i.notes || '' })),
    specialNotes: `Para llevar${desechablesSummaryNote}`,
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
    id: 'SALE-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    folio: saleData.folio || '#' + nextFolio('TC'),
    type: saleData.type || 'mesa', // 'mesa' | 'delivery'
    concept: saleData.concept || 'Consumo en Sala',
    itemsSummary: saleData.itemsSummary || '',
    itemsCount: saleData.itemsCount || 1,
    // Detalle por plato para el reporte de ventas (nombre, cantidad e importe antes de IVA)
    items: (Array.isArray(saleData.items) ? saleData.items : []).map(i => ({
      name: String(i.name || ''),
      qty: Number(i.qty) || 0,
      total: Number(i.price || 0) * (Number(i.qty) || 0)
    })),
    paymentMethod: saleData.paymentMethod || 'Efectivo',
    subtotal: Number(saleData.subtotal || saleData.total || 0),
    tax: Number(saleData.tax || 0),
    fee: Number(saleData.fee || 0),
    total: Number(saleData.total || 0),
    timestamp: saleData.timestamp || Date.now(),
    closedBy: appState.currentUser ? appState.currentUser.name : 'Administrador',
    closedById: currentUserRef().id,
    // Quién hizo la venta: el que atendió la mesa o tomó el domicilio (si no se sabe, quien cobró)
    soldBy: saleData.soldBy && saleData.soldBy.name ? { id: saleData.soldBy.id || '', name: String(saleData.soldBy.name) } : currentUserRef()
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
  const amount = parseMoneyInput(montoInput.value);
  const paidWith = document.getElementById('gastoPagadoCon')?.value === 'Transferencia' ? 'Transferencia' : 'Efectivo';

  if (!concept) {
    showToast('Por favor ingresa el concepto o descripción del gasto', 'warning');
    conceptoInput.focus();
    return;
  }

  if (isNaN(amount) || amount <= 0) {
    showToast('Escribe el monto con números, por ejemplo 12.000.', 'warning');
    montoInput.focus();
    return;
  }

  if (!appState.dailyExpenses) {
    appState.dailyExpenses = [];
  }

  const newExpense = {
    id: 'EXP-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    concept: concept.slice(0, 120),
    category,
    amount,
    paidWith,
    timestamp: Date.now(),
    registeredBy: appState.currentUser ? appState.currentUser.name : 'Administrador'
  };

  appState.dailyExpenses.unshift(newExpense);
  saveToLocalStorage();
  renderCajaReportes();

  conceptoInput.value = '';
  montoInput.value = '';
  categoriaSelect.value = 'Carnes';
  const paidSel = document.getElementById('gastoPagadoCon');
  if (paidSel) paidSel.value = 'Efectivo';

  playSound('ready');
  showToast(`Gasto "${concept}" por ${repMoney(amount)} registrado.`, 'success');
}

window.deleteGasto = async function (gastoId) {
  const exp = (appState.dailyExpenses || []).find(e => e.id === gastoId);
  if (!exp || exp.deletedAt) return;
  if (!(await askConfirm(`¿Borrar el gasto "${exp.concept}" de ${repMoney(exp.amount)}? Deja de sumar, pero queda tachado en la lista para que se sepa quién lo borró.`, 'Borrar gasto'))) return;
  const current = (appState.dailyExpenses || []).find(e => e.id === gastoId);
  if (!current || current.deletedAt) return;
  current.deletedAt = Date.now();
  current.deletedBy = appState.currentUser ? appState.currentUser.name : 'Administrador';
  saveToLocalStorage();
  renderCajaReportes();
  showToast('Gasto borrado. Queda tachado en la lista.', 'info');
};

window.setExpensePaidWith = function (gastoId, value) {
  const exp = (appState.dailyExpenses || []).find(e => e.id === gastoId);
  if (!exp || exp.deletedAt) return;
  exp.paidWith = value === 'Transferencia' ? 'Transferencia' : 'Efectivo';
  saveToLocalStorage();
  renderCajaReportes();
};

// Anular una venta cobrada por error: no suma, queda tachada con el motivo
window.voidSale = async function (saleId) {
  if (!appState.currentUser || appState.currentUser.role !== 'admin') { showToast('Solo el administrador puede anular ventas.', 'warning'); return; }
  const sale = (appState.salesHistory || []).find(x => x.id === saleId);
  if (!sale || sale.voided) return;
  const reason = await askText(`Motivo para anular ${sale.folio} (${repMoney(sale.total)}). La venta deja de sumar y queda tachada. El inventario no se devuelve; si hace falta, usa "Entrada" en Inventario.`, { title: 'Anular venta', placeholder: 'Ej: Se cobró dos veces', acceptLabel: 'Anular venta', maxLength: 120 });
  if (!reason) return;
  const current = (appState.salesHistory || []).find(x => x.id === saleId);
  if (!current || current.voided) return;
  current.voided = { at: Date.now(), by: appState.currentUser.name, reason };
  saveToLocalStorage();
  renderAll();
  showToast(`Venta ${current.folio} anulada.`, 'info');
};

// =============================================================================
// 13.2. REPORTE DE VENTAS: HOY, 7 DÍAS Y 30 DÍAS
// Lee las ventas del turno y las guardadas en cada cierre de caja, así no se
// pierden al cerrar el turno. No crea datos nuevos: se sincroniza solo.
// =============================================================================
const REPORT_PERIODS = {
  hoy: { label: 'Hoy', days: 1, prevLabel: 'ayer' },
  semana: { label: '7 días', days: 7, prevLabel: 'los 7 días anteriores' },
  mes: { label: '30 días', days: 30, prevLabel: 'los 30 días anteriores' }
};
const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
let reportPeriod = 'hoy';

// Todas las ventas registradas (turno actual + cierres anteriores), sin repetir
function getAllSales() {
  const seen = new Set();
  const out = [];
  const add = sale => {
    if (!sale || !sale.timestamp || sale.voided) return;
    const key = sale.id || `${sale.folio}|${sale.timestamp}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(sale);
  };
  (appState.salesHistory || []).forEach(add);
  (appState.monthlyClosuresHistory || []).forEach(c => (c.salesSnapshot || []).forEach(add));
  return out;
}

// Platos de una venta. Las ventas antiguas solo traen el texto "2x Plato, 1x Otro".
function saleItems(sale) {
  if (Array.isArray(sale.items) && sale.items.length) {
    return sale.items.map(i => ({ name: String(i.name || '').trim(), qty: Number(i.qty) || 0, total: Number(i.total) || 0 }));
  }
  const out = [];
  const re = /(\d+)x\s*([^,]+)/g;
  let m;
  while ((m = re.exec(sale.itemsSummary || ''))) out.push({ name: m[2].trim(), qty: Number(m[1]), total: 0 });
  return out;
}

function startOfDayMs(ms, daysBack = 0) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysBack);
  return d.getTime();
}

function hourLabel(h) {
  const suffix = h < 12 ? 'a. m.' : 'p. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}

function hourTick(h) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${h < 12 ? 'am' : 'pm'}`;
}

function sumSales(list) {
  return list.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
}

function buildSalesReport(periodKey, now = Date.now()) {
  const period = REPORT_PERIODS[periodKey] || REPORT_PERIODS.hoy;
  const start = startOfDayMs(now, period.days - 1);
  const prevStart = startOfDayMs(now, period.days * 2 - 1);
  const all = getAllSales();
  const sales = all.filter(s => s.timestamp >= start && s.timestamp <= now);
  // Mismo tramo del período anterior (por ejemplo, ayer hasta esta misma hora)
  const prevEnd = now - (start - prevStart);
  const prevSales = all.filter(s => s.timestamp >= prevStart && s.timestamp <= prevEnd);

  const total = sumSales(sales);
  const prevTotal = sumSales(prevSales);
  const tickets = sales.length;

  // Ventas por hora del día (horas pico)
  const hours = Array.from({ length: 24 }, (_, h) => ({ key: h, total: 0, tickets: 0 }));
  sales.forEach(s => {
    const h = new Date(s.timestamp).getHours();
    hours[h].total += Number(s.total) || 0;
    hours[h].tickets += 1;
  });
  const usedHours = hours.filter(h => h.tickets > 0).map(h => h.key);
  let fromH = usedHours.length ? Math.min(...usedHours) : 12;
  let toH = usedHours.length ? Math.max(...usedHours) : 22;
  while (toH - fromH < 5) {
    if (toH < 23) toH++; else fromH--;
  }
  const hourBuckets = hours.slice(fromH, toH + 1).map(h => ({
    ...h,
    tick: hourTick(h.key),
    label: `${hourLabel(h.key)} a ${hourLabel((h.key + 1) % 24)}`
  }));

  // Ventas por día (solo para 7 y 30 días)
  const dayBuckets = [];
  if (period.days > 1) {
    for (let i = period.days - 1; i >= 0; i--) {
      const dayStart = startOfDayMs(now, i);
      const d = new Date(dayStart);
      const daySales = sales.filter(s => s.timestamp >= dayStart && s.timestamp < startOfDayMs(dayStart, -1));
      dayBuckets.push({
        key: dayStart,
        total: sumSales(daySales),
        tickets: daySales.length,
        tick: period.days <= 7 ? WEEKDAYS_SHORT[d.getDay()] : String(d.getDate()),
        label: `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`
      });
    }
  }

  // Platos más vendidos
  const products = {};
  sales.forEach(s => saleItems(s).forEach(it => {
    if (!it.name || !it.qty) return;
    const p = products[it.name] || (products[it.name] = { name: it.name, qty: 0, total: 0 });
    p.qty += it.qty;
    p.total += it.total;
  }));
  const topProducts = Object.values(products).sort((a, b) => b.qty - a.qty || b.total - a.total).slice(0, 5);

  const peakHour = hours.reduce((best, h) => (h.total > (best ? best.total : 0) ? h : best), null);

  return {
    periodKey,
    period,
    total,
    prevTotal,
    tickets,
    average: tickets ? total / tickets : 0,
    hourBuckets,
    dayBuckets,
    topProducts,
    peakHour: peakHour ? { ...peakHour, label: `${hourLabel(peakHour.key)} a ${hourLabel((peakHour.key + 1) % 24)}` } : null
  };
}

function repMoney(n) {
  const raw = Number(n || 0);
  const v = Math.abs(raw);
  const decimals = Number.isInteger(Math.round(v * 100) / 100) ? 0 : 2;
  const sign = raw < 0 && Math.round(v * 100) > 0 ? '-' : '';
  return sign + '$' + v.toLocaleString('es-CO', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

// Versión corta para la etiqueta encima de la columna (por ejemplo $1,5 M)
function repMoneyShort(n) {
  const v = Number(n || 0);
  if (v < 10000) return repMoney(v);
  return '$' + new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
}

function bucketReadout(b) {
  return `${b.label} · ${repMoney(b.total)} · ${b.tickets} ${b.tickets === 1 ? 'venta' : 'ventas'}`;
}

// Gráfica de columnas en HTML: una columna por hora o por día. Tocar una columna muestra su detalle.
function columnChartHtml(chartId, buckets, highlightKey, title, opts = {}) {
  const readout = opts.readout || bucketReadout;
  const head = opts.head || ['Cuándo', 'Ventas', 'Total'];
  const max = Math.max(...buckets.map(b => b.total), 0);
  const tickEvery = buckets.length > 14 ? 5 : buckets.length > 9 ? 2 : 1;
  const cols = buckets.map((b, i) => {
    const pct = max > 0 ? Math.max(b.total > 0 ? 3 : 0, Math.round((b.total / max) * 100)) : 0;
    const isPeak = b.key === highlightKey && b.total > 0;
    const showTick = i % tickEvery === 0 || i === buckets.length - 1;
    return `
      <button type="button" class="rep-col${isPeak ? ' is-peak' : ''}" data-chart="${chartId}" data-readout="${escapeHtml(readout(b))}" aria-label="${escapeHtml(readout(b))}">
        <span class="rep-col-plot">
          ${isPeak ? `<span class="rep-col-value">${escapeHtml(repMoneyShort(b.total))}</span>` : ''}
          <span class="rep-col-bar" style="height:${pct}%"></span>
        </span>
        <span class="rep-col-tick">${showTick ? escapeHtml(b.tick) : ''}</span>
      </button>`;
  }).join('');
  const peak = buckets.find(b => b.key === highlightKey && b.total > 0);
  const rows = buckets.filter(b => b.tickets > 0).map(b => `<tr><td>${escapeHtml(b.label)}</td><td>${b.tickets}</td><td>${escapeHtml(repMoney(b.total))}</td></tr>`).join('');
  return `
    <div class="rep-chart-card">
      <h4 class="rep-chart-title">${escapeHtml(title)}</h4>
      <div class="rep-cols" style="--rep-cols:${buckets.length}">${cols}</div>
      <p class="rep-readout" id="readout-${chartId}" aria-live="polite">${peak ? escapeHtml(readout(peak)) : 'Toca una columna para ver su detalle.'}</p>
      <details class="rep-table-toggle">
        <summary>Ver como tabla</summary>
        <table class="rep-table"><thead><tr>${head.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows || '<tr><td colspan="3">Sin ventas</td></tr>'}</tbody></table>
      </details>
    </div>`;
}

function renderSalesReport() {
  const box = document.getElementById('salesReportContainer');
  if (!box) return;
  const r = buildSalesReport(reportPeriod);

  const chips = Object.keys(REPORT_PERIODS).map(k => `
    <button type="button" class="rep-chip${k === reportPeriod ? ' active' : ''}" data-report-period="${k}" aria-pressed="${k === reportPeriod}">${REPORT_PERIODS[k].label}</button>`).join('');

  const pill = document.getElementById('cajaSummaryReportePill');
  if (pill) pill.textContent = `${r.period.label}: ${repMoney(r.total)}`;

  if (!r.tickets) {
    box.innerHTML = `
      <div class="rep-chips" role="group" aria-label="Período del reporte">${chips}</div>
      <div class="rep-empty">Aún no hay ventas en este período. Cuando cobres una mesa o entregues un domicilio, aparecerán aquí.</div>`;
    return;
  }

  let compare = '';
  if (r.prevTotal > 0) {
    const change = Math.round(((r.total - r.prevTotal) / r.prevTotal) * 100);
    const arrow = change > 0 ? '▲' : change < 0 ? '▼' : '=';
    compare = `${arrow} ${Math.abs(change)}% frente a ${r.period.prevLabel}`;
  } else {
    compare = `Sin ventas en ${r.period.prevLabel} para comparar`;
  }

  const maxQty = r.topProducts.length ? r.topProducts[0].qty : 1;
  const products = r.topProducts.map((p, i) => `
    <li class="rep-prod">
      <div class="rep-prod-row">
        <span class="rep-prod-name"><span class="rep-prod-rank">${i + 1}</span>${escapeHtml(p.name)}</span>
        <span class="rep-prod-qty">${p.qty} ${p.qty === 1 ? 'unidad' : 'unidades'}${p.total > 0 ? ` · ${escapeHtml(repMoney(p.total))}` : ''}</span>
      </div>
      <div class="rep-prod-track"><span class="rep-prod-fill" style="width:${Math.max(4, Math.round((p.qty / maxQty) * 100))}%"></span></div>
    </li>`).join('');

  const peakText = r.peakHour
    ? `Tu hora con más ventas es de ${escapeHtml(r.peakHour.label)}: ${escapeHtml(repMoney(r.peakHour.total))} en ${r.peakHour.tickets} ${r.peakHour.tickets === 1 ? 'venta' : 'ventas'}.`
    : '';

  box.innerHTML = `
    <div class="rep-chips" role="group" aria-label="Período del reporte">${chips}</div>
    <div class="rep-kpis">
      <div class="rep-kpi rep-kpi-main">
        <span class="rep-kpi-label">Ventas · ${escapeHtml(r.period.label)}</span>
        <span class="rep-kpi-value">${escapeHtml(repMoney(r.total))}</span>
        <span class="rep-kpi-sub">${escapeHtml(compare)}</span>
      </div>
      <div class="rep-kpi">
        <span class="rep-kpi-label">Cuentas cobradas</span>
        <span class="rep-kpi-value">${r.tickets}</span>
      </div>
      <div class="rep-kpi">
        <span class="rep-kpi-label">Ticket promedio</span>
        <span class="rep-kpi-value">${escapeHtml(repMoney(r.average >= 1000 ? Math.round(r.average) : r.average))}</span>
      </div>
    </div>
    ${r.dayBuckets.length ? columnChartHtml('dias', r.dayBuckets, r.dayBuckets.reduce((b, d) => (d.total > b.total ? d : b), r.dayBuckets[0]).key, 'Ventas por día') : ''}
    ${columnChartHtml('horas', r.hourBuckets, r.peakHour ? r.peakHour.key : null, r.period.days > 1 ? 'Horas pico (suma del período)' : 'Ventas por hora')}
    ${peakText ? `<p class="rep-peak-note">⏰ ${peakText}</p>` : ''}
    <div class="rep-chart-card">
      <h4 class="rep-chart-title">Platos más vendidos</h4>
      <ol class="rep-prod-list">${products || '<li class="rep-empty">Sin detalle de platos</li>'}</ol>
    </div>`;
}

let salesReportEventsReady = false;
function setupSalesReportEvents() {
  if (salesReportEventsReady) return;
  salesReportEventsReady = true;
  document.addEventListener('click', e => {
    const chip = e.target.closest && e.target.closest('[data-report-period]');
    if (chip) {
      reportPeriod = chip.getAttribute('data-report-period');
      renderSalesReport();
      return;
    }
    const col = e.target.closest && e.target.closest('.rep-col');
    if (col) showColumnReadout(col);
  });
  document.addEventListener('mouseover', e => {
    const col = e.target.closest && e.target.closest('.rep-col');
    if (col) showColumnReadout(col);
  });
}

function showColumnReadout(col) {
  const chartId = col.getAttribute('data-chart');
  const out = document.getElementById('readout-' + chartId);
  if (out) out.textContent = col.getAttribute('data-readout');
  col.parentElement.querySelectorAll('.rep-col.is-selected').forEach(c => c.classList.remove('is-selected'));
  col.classList.add('is-selected');
}

function isCashPayment(method) {
  return String(method || '').toLowerCase() === 'efectivo';
}

// Costo de domicilio de una venta (las ventas viejas no lo guardaban: se busca en el domicilio)
function saleFee(sale) {
  if (typeof sale.fee === 'number') return sale.fee;
  if (sale.type !== 'delivery') return 0;
  const id = String(sale.folio || '').replace(/^#/, '');
  const d = (appState.deliveries || []).find(x => x.id === id);
  return d ? Number(d.fee) || 0 : 0;
}

function getCashFloat() {
  const v = Number(appState.settings && appState.settings.cashFloat);
  return v > 0 ? v : 0;
}

// Todo lo que muestra Caja sale de aquí, para que pantalla, cierre e impresión digan lo mismo
function cajaTotals(salesIn, expensesIn, cashFloat = getCashFloat()) {
  const sales = (salesIn || []).filter(x => !x.voided);
  const expenses = (expensesIn || []).filter(x => !x.deletedAt);
  const sum = (list, f) => list.reduce((acc, x) => acc + (Number(f(x)) || 0), 0);
  const byMethod = m => sum(sales.filter(x => String(x.paymentMethod || '').toLowerCase() === m), x => x.total);
  const total = sum(sales, x => x.total);
  const tax = sum(sales, x => x.tax);
  const fees = sum(sales, saleFee);
  const net = total - tax - fees;
  const gastos = sum(expenses, x => x.amount);
  const gastosEfectivo = sum(expenses.filter(x => x.paidWith !== 'Transferencia'), x => x.amount);
  const profit = net - gastos;
  const efectivo = byMethod('efectivo');
  const stamps = (salesIn || []).concat(expensesIn || []).map(x => Number(x.timestamp) || 0).filter(Boolean);
  return {
    sales, expenses, total, tax, fees, net, gastos, gastosEfectivo, profit,
    margin: net > 0 ? profit / net * 100 : 0,
    efectivo, tarjeta: byMethod('tarjeta'), transferencia: byMethod('transferencia'),
    cashFloat, expectedCash: cashFloat + efectivo - gastosEfectivo,
    voidedCount: (salesIn || []).length - sales.length,
    deletedCount: (expensesIn || []).length - expenses.length,
    since: stamps.length ? Math.min(...stamps) : 0
  };
}
window.cajaTotals = cajaTotals;

function shortDateCO(ms) {
  return new Date(ms).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
}
function timeCO(ms) {
  return new Date(ms).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
}

function paymentBadge(method) {
  const m = String(method || 'Efectivo').toLowerCase();
  if (m.includes('tarjeta')) return { slug: 'tarjeta', icon: '💳' };
  if (m.includes('transferencia')) return { slug: 'transferencia', icon: '📱' };
  return { slug: 'efectivo', icon: '💵' };
}

function renderCajaReportes() {
  renderSalesReport();
  const allSales = appState.salesHistory || [];
  const allExpenses = appState.dailyExpenses || [];
  const closures = appState.monthlyClosuresHistory || [];
  const t = cajaTotals(allSales, allExpenses);
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  const isAdmin = appState.currentUser && appState.currentUser.role === 'admin';
  renderCajaByEmployee(t);

  // Desde cuándo cuenta el turno
  const sinceEl = document.getElementById('cajaTurnSince');
  if (sinceEl) {
    if (!t.since) {
      sinceEl.hidden = true;
    } else {
      const old = t.since < startOfDayMs(Date.now());
      sinceEl.hidden = false;
      sinceEl.className = 'caja-turn-since' + (old ? ' is-old' : '');
      sinceEl.textContent = old
        ? `⚠️ Este turno está abierto desde el ${dateTimeCO(t.since)}. Las ventas y gastos de esos días se suman aquí hasta que cierres la caja.`
        : `Turno abierto desde las ${timeCO(t.since)} de hoy.`;
    }
  }

  // ----- Ventas -----
  set('kpiCajaTotalVendido', repMoney(t.total));
  set('kpiCajaEfectivo', repMoney(t.efectivo));
  set('kpiCajaTarjeta', repMoney(t.tarjeta));
  set('kpiCajaTransferencia', repMoney(t.transferencia));
  set('cajaSummaryVentasPill', `Ingresos: ${repMoney(t.total)}`);

  const currentFilter = appState.cajaFilterMethod || 'all';
  const searchTerm = (appState.cajaSearchTerm || '').toLowerCase().trim();
  const filteredSales = allSales.filter(s => {
    const matchFilter = currentFilter === 'all' || (s.paymentMethod || '').toLowerCase() === currentFilter.toLowerCase();
    const hay = [s.folio, s.concept, saleSummaryText(s), s.paymentMethod, s.closedBy].map(v => String(v || '').toLowerCase());
    return matchFilter && (!searchTerm || hay.some(v => v.includes(searchTerm)));
  });
  set('kpiCajaTicketsCount', `${filteredSales.length} ${filteredSales.length === 1 ? 'venta' : 'ventas'}`);

  const tableBody = document.getElementById('cajaSalesTableBody');
  const emptyState = document.getElementById('cajaEmptyState');
  if (tableBody) {
    tableBody.innerHTML = '';
    if (emptyState) emptyState.style.display = filteredSales.length ? 'none' : 'flex';
    filteredSales.forEach(sale => {
      const row = document.createElement('tr');
      const isDelivery = sale.type === 'delivery';
      const pb = paymentBadge(sale.paymentMethod);
      const ts = sale.timestamp || Date.now();
      const extra = [];
      if (sale.tax > 0) extra.push(`IVA ${repMoney(sale.tax)}`);
      const fee = saleFee(sale);
      if (fee > 0) extra.push(`Domicilio ${repMoney(fee)}`);
      if (sale.voided) row.className = 'caja-row-voided';
      row.innerHTML = `
        <td class="cj-c-folio">
          <span class="sale-folio-tag">${escapeHtml(sale.folio)}</span>
          <div class="caja-when">${escapeHtml(timeCO(ts))} • ${escapeHtml(shortDateCO(ts))}</div>
        </td>
        <td class="cj-c-concept">
          <div class="caja-concept-wrap">
            <span class="badge-type ${isDelivery ? 'type-delivery' : 'type-mesa'}">${isDelivery ? '🛵 Domicilio' : '🍽️ Mesa'}</span>
            <span class="caja-concept">${escapeHtml(sale.concept)}</span>
          </div>
          ${sale.voided ? `<div class="caja-void-note">Anulada por ${escapeHtml(sale.voided.by || '')} · ${escapeHtml(sale.voided.reason || '')}</div>` : ''}
        </td>
        <td class="cj-c-items" data-label="Detalle">
          <div class="sale-items-preview">${escapeHtml(saleSummaryText(sale) || 'Consumo general')}</div>
          <small class="caja-muted">${Number(sale.itemsCount) || 1} producto(s)</small>
        </td>
        <td class="cj-c-pay" data-label="Pago">
          <span class="sale-payment-badge badge-${pb.slug}">${pb.icon} ${escapeHtml(sale.paymentMethod || 'Efectivo')}</span>
          ${extra.length ? `<small class="caja-tax-note">${escapeHtml(extra.join(' · '))}</small>` : ''}
        </td>
        <td class="cj-c-total text-right" data-label="Total">
          <span class="sale-amount">${escapeHtml(repMoney(sale.total))}</span>
        </td>
        <td class="cj-c-user" data-label="Cobró">
          <span class="caja-muted">${escapeHtml(sale.closedBy || 'Admin')}</span>
        </td>
        <td class="cj-c-action text-center">
          ${!sale.voided && isAdmin ? `<button type="button" class="btn-secondary btn-sm caja-void-btn" data-void-sale="${escapeHtml(sale.id)}">Anular</button>` : (sale.voided ? '<span class="badge-status status-danger">Anulada</span>' : '')}
        </td>
      `;
      tableBody.appendChild(row);
    });
  }

  // ----- Gastos -----
  const activeExp = t.expenses;
  set('cajaSummaryGastosPill', `Gastos: ${repMoney(t.gastos)}`);
  set('kpiCajaTotalGastos', repMoney(t.gastos));
  set('kpiGastosCountBadge', `${activeExp.length} compra${activeExp.length !== 1 ? 's' : ''}`);
  set('cajaGastosListLegend', `${activeExp.length} ${activeExp.length === 1 ? 'gasto' : 'gastos'}${t.deletedCount ? ` · ${t.deletedCount} ${t.deletedCount === 1 ? 'borrado' : 'borrados'}` : ''}`);
  const catTotal = cats => activeExp.filter(e => cats(e.category)).reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  set('chipGastoCarnes', `🥩 Carnes: ${repMoney(catTotal(c => c === 'Carnes'))}`);
  set('chipGastoVerduras', `🥬 Verduras: ${repMoney(catTotal(c => c === 'Verduras'))}`);
  set('chipGastoAbarrotes', `🥫 Abarrotes: ${repMoney(catTotal(c => c === 'Abarrotes'))}`);
  set('chipGastoOtros', `📦 Otros y proveedores: ${repMoney(catTotal(c => !['Carnes', 'Verduras', 'Abarrotes'].includes(c)))}`);

  const gastosTableBody = document.getElementById('cajaGastosTableBody');
  const gastosEmptyState = document.getElementById('cajaGastosEmptyState');
  if (gastosTableBody) {
    gastosTableBody.innerHTML = '';
    // Los borrados al final
    const list = allExpenses.filter(e => !e.deletedAt).concat(allExpenses.filter(e => e.deletedAt));
    if (gastosEmptyState) gastosEmptyState.style.display = list.length ? 'none' : 'flex';
    list.forEach(exp => {
      const row = document.createElement('tr');
      const ts = exp.timestamp || Date.now();
      const cat = exp.category || 'Otros';
      const catInfo = { Carnes: ['cat-carnes', '🥩'], Verduras: ['cat-verduras', '🥬'], Abarrotes: ['cat-abarrotes', '🥫'], Proveedores: ['cat-otros', '🧾'] }[cat] || ['cat-otros', '📦'];
      const paid = exp.paidWith === 'Transferencia' ? 'Transferencia' : 'Efectivo';
      if (exp.deletedAt) row.className = 'caja-row-voided';
      row.innerHTML = `
        <td class="cg-c-when">
          <span class="caja-time">${escapeHtml(timeCO(ts))}</span>
          <div class="caja-muted">${escapeHtml(shortDateCO(ts))}</div>
        </td>
        <td class="cg-c-concept">
          <strong class="caja-concept">${escapeHtml(exp.concept)}</strong>
          ${exp.deletedAt ? `<div class="caja-void-note">Borrado por ${escapeHtml(exp.deletedBy || '')} a las ${escapeHtml(timeCO(exp.deletedAt))}</div>` : ''}
        </td>
        <td class="cg-c-cat" data-label="Categoría"><span class="gasto-subchip ${catInfo[0]}">${catInfo[1]} ${escapeHtml(cat)}</span></td>
        <td class="cg-c-paid" data-label="Pagado con">
          ${exp.deletedAt ? escapeHtml(paid) : `<select class="caja-paid-select" data-exp-paid="${escapeHtml(exp.id)}" aria-label="Pagado con">
            <option value="Efectivo"${paid === 'Efectivo' ? ' selected' : ''}>💵 Efectivo</option>
            <option value="Transferencia"${paid === 'Transferencia' ? ' selected' : ''}>📱 Transferencia</option>
          </select>`}
        </td>
        <td class="cg-c-user" data-label="Registró"><span class="caja-muted">${escapeHtml(exp.registeredBy || 'Admin')}</span></td>
        <td class="cg-c-amount text-right" data-label="Monto"><span class="caja-expense-amount">${escapeHtml(repMoney(exp.amount))}</span></td>
        <td class="cg-c-action text-center">
          ${exp.deletedAt ? '<span class="badge-status status-danger">Borrado</span>' : `<button type="button" class="btn-icon-danger caja-del-btn" data-del-expense="${escapeHtml(exp.id)}" aria-label="Borrar gasto ${escapeHtml(exp.concept)}">🗑️</button>`}
        </td>
      `;
      gastosTableBody.appendChild(row);
    });
  }

  // ----- Balance -----
  set('cajaSummaryBalancePill', `Ganancia: ${repMoney(t.profit)}`);
  set('balanceTotalVentas', repMoney(t.net));
  set('balanceVentasSub', `Cobrado ${repMoney(t.total)} en ${t.sales.length} ${t.sales.length === 1 ? 'venta' : 'ventas'}, sin IVA ni domicilios`);
  set('balanceTotalGastos', repMoney(t.gastos));
  set('balanceGastosSub', `${activeExp.length} ${activeExp.length === 1 ? 'compra' : 'compras'} o gastos`);
  const netoEl = document.getElementById('balanceGananciaNeta');
  const healthBadge = document.getElementById('balanceHealthBadge');
  if (netoEl) {
    netoEl.textContent = repMoney(t.profit);
    netoEl.className = 'balance-large-metric ' + (t.profit >= 0 ? 'text-emerald' : 'text-rose');
    set('balanceNetoSub', t.profit >= 0 ? 'Lo que queda después de los gastos' : 'Los gastos superan las ventas netas');
    if (healthBadge) {
      healthBadge.textContent = t.profit >= 0 ? 'Con ganancia' : 'Con pérdida';
      healthBadge.className = 'badge-status ' + (t.profit >= 0 ? 'status-optimal' : 'status-danger');
    }
  }
  set('balanceMargenPct', `${t.margin.toLocaleString('es-CO', { maximumFractionDigits: 1 })}%`);
  set('balanceCashInHand', repMoney(t.expectedCash));
  set('balanceCashHint', t.expectedCash < 0
    ? `Sale negativo: los gastos en efectivo (${repMoney(t.gastosEfectivo)}) superan la base más las ventas en efectivo. Revisa la base o cuáles gastos se pagaron por transferencia.`
    : `Base ${repMoney(t.cashFloat)} + ventas en efectivo ${repMoney(t.efectivo)} − gastos en efectivo ${repMoney(t.gastosEfectivo)}`);
  set('balanceCashFloat', repMoney(t.cashFloat));
  set('balanceBankInHand', repMoney(t.tarjeta + t.transferencia));
  set('balanceTaxDue', repMoney(t.tax));
  set('balanceFeesTotal', repMoney(t.fees));

  renderClosuresHistory();
}

const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function closureMonthKey(cl) {
  if (cl.monthKey) return cl.monthKey;
  const d = new Date(cl.timestamp || Date.parse(cl.date) || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function closureWhen(cl) {
  return cl.timestamp ? dateTimeCO(cl.timestamp) : String(cl.closedAt || cl.date || '');
}

function renderClosuresHistory() {
  const closures = appState.monthlyClosuresHistory || [];
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('closuresHistoryCountBadge', `${closures.length} cierre${closures.length !== 1 ? 's' : ''} guardado${closures.length !== 1 ? 's' : ''}`);

  // Totales por mes
  const months = {};
  closures.forEach(cl => {
    const k = closureMonthKey(cl);
    const m = months[k] || (months[k] = { count: 0, sales: 0, expenses: 0, profit: 0 });
    m.count++;
    m.sales += Number(cl.totalSales) || 0;
    m.expenses += Number(cl.totalExpenses) || 0;
    m.profit += Number(cl.netProfit) || 0;
  });
  const monthList = document.getElementById('closuresMonthList');
  if (monthList) {
    monthList.innerHTML = Object.keys(months).sort().reverse().slice(0, 12).map(k => {
      const [y, mm] = k.split('-');
      const m = months[k];
      return `
        <div class="closure-month-card">
          <strong>${escapeHtml((MONTH_NAMES[Number(mm) - 1] || mm) + ' de ' + y)}</strong>
          <span class="caja-muted">${m.count} ${m.count === 1 ? 'cierre' : 'cierres'}</span>
          <div class="closure-month-figures">
            <span>Ventas <b>${escapeHtml(repMoney(m.sales))}</b></span>
            <span>Gastos <b>${escapeHtml(repMoney(m.expenses))}</b></span>
            <span>Ganancia <b>${escapeHtml(repMoney(m.profit))}</b></span>
          </div>
        </div>`;
    }).join('');
  }

  const usage = storageUsage();
  const note = document.getElementById('storageUsageNote');
  if (note) {
    note.className = 'storage-usage-note' + (usage.pct >= 80 ? ' is-high' : '');
    note.textContent = usage.pct >= 80
      ? `⚠️ La app ya usa el ${usage.pct}% del espacio del navegador. Descarga una copia de seguridad en Configuración para no perder datos.`
      : `Espacio usado en este equipo: ${usage.pct}%.`;
  }

  const body = document.getElementById('closuresHistoryTableBody');
  if (!body) return;
  if (!closures.length) {
    body.innerHTML = `<tr><td colspan="8" class="caja-empty-cell">Todavía no hay cierres. Cuando cierres la caja, el turno se guarda aquí.</td></tr>`;
    return;
  }
  body.innerHTML = closures.map(cl => {
    const diff = typeof cl.cashDifference === 'number' ? cl.cashDifference : null;
    const diffText = diff === null ? 'Sin contar' : (Math.abs(diff) < 0.5 ? 'Cuadró' : (diff > 0 ? `Sobró ${repMoney(diff)}` : `Faltó ${repMoney(-diff)}`));
    const diffCls = diff === null ? 'caja-muted' : (Math.abs(diff) < 0.5 ? 'caja-ok' : 'caja-bad');
    return `
      <tr>
        <td class="ch-c-folio"><span class="sale-folio-tag">${escapeHtml(cl.folio || cl.id)}</span></td>
        <td class="ch-c-when" data-label="Fecha"><strong>${escapeHtml(closureWhen(cl))}</strong></td>
        <td class="ch-c-user" data-label="Cerró"><span class="caja-muted">${escapeHtml(cl.closedBy || 'Admin')}</span></td>
        <td class="ch-c-sales text-right" data-label="Ventas"><span class="caja-money-in">${escapeHtml(repMoney(cl.totalSales))}</span></td>
        <td class="ch-c-exp text-right" data-label="Gastos"><span class="caja-money-out">${escapeHtml(repMoney(cl.totalExpenses))}</span></td>
        <td class="ch-c-profit text-right" data-label="Ganancia"><strong>${escapeHtml(repMoney(cl.netProfit))}</strong></td>
        <td class="ch-c-diff text-right" data-label="Cuadre"><span class="${diffCls}">${escapeHtml(diffText)}</span></td>
        <td class="ch-c-action text-center"><button type="button" class="btn-secondary btn-sm" data-closure-view="${escapeHtml(cl.id)}">Ver</button></td>
      </tr>`;
  }).join('');
}

// Ventana con el detalle de un cierre guardado
function openClosureDetail(id) {
  const cl = (appState.monthlyClosuresHistory || []).find(x => x.id === id);
  if (!cl) return;
  const sales = cl.salesSnapshot || [];
  const expenses = cl.expensesSnapshot || [];
  const line = (label, value, cls = '') => `<div class="cd-line ${cls}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const parts = [];
  parts.push(line('Ventas cobradas', repMoney(cl.totalSales)));
  parts.push(line('Efectivo', repMoney(cl.totalCash)));
  parts.push(line('Tarjeta', repMoney(cl.totalCard)));
  parts.push(line('Transferencia', repMoney(cl.totalTransfer)));
  if (typeof cl.taxTotal === 'number') parts.push(line('IVA por pagar', repMoney(cl.taxTotal)));
  if (typeof cl.feesTotal === 'number') parts.push(line('Domicilios', repMoney(cl.feesTotal)));
  parts.push(line('Gastos', repMoney(cl.totalExpenses)));
  parts.push(line('Ganancia', repMoney(cl.netProfit), 'cd-strong'));
  if (typeof cl.countedCash === 'number') {
    parts.push('<div class="cd-sep"></div>');
    parts.push(line('Base de caja', repMoney(cl.cashFloat)));
    parts.push(line('Efectivo esperado', repMoney(cl.expectedCash)));
    parts.push(line('Efectivo contado', repMoney(cl.countedCash)));
    const d = cl.cashDifference;
    parts.push(line('Diferencia', Math.abs(d) < 0.5 ? 'Cuadró' : (d > 0 ? `Sobró ${repMoney(d)}` : `Faltó ${repMoney(-d)}`), Math.abs(d) < 0.5 ? 'cd-ok' : 'cd-bad'));
    if (cl.closeNote) parts.push(line('Nota', cl.closeNote));
  }
  const salesHtml = sales.length ? sales.map(sv => `
    <div class="cd-row${sv.voided ? ' is-voided' : ''}">
      <div><strong>${escapeHtml(sv.folio)}</strong> · ${escapeHtml(timeCO(sv.timestamp))}<br><span class="caja-muted">${escapeHtml(sv.concept || '')} · ${escapeHtml(saleSummaryText(sv))}</span>${sv.voided ? `<br><span class="caja-void-note">Anulada: ${escapeHtml(sv.voided.reason || '')}</span>` : ''}</div>
      <div class="cd-amount">${escapeHtml(repMoney(sv.total))}<br><span class="caja-muted">${escapeHtml(sv.paymentMethod || '')}</span></div>
    </div>`).join('') : '<p class="caja-muted">Sin ventas.</p>';
  const expHtml = expenses.length ? expenses.map(ex => `
    <div class="cd-row${ex.deletedAt ? ' is-voided' : ''}">
      <div><strong>${escapeHtml(ex.concept)}</strong><br><span class="caja-muted">${escapeHtml(ex.category || '')} · ${escapeHtml(ex.paidWith === 'Transferencia' ? 'Transferencia' : 'Efectivo')}${ex.deletedAt ? ' · borrado' : ''}</span></div>
      <div class="cd-amount">${escapeHtml(repMoney(ex.amount))}</div>
    </div>`).join('') : '<p class="caja-muted">Sin gastos.</p>';

  const dialog = document.createElement('dialog');
  dialog.className = 'app-modal';
  dialog.innerHTML = `
    <div class="modal-card closure-detail-card" style="max-width: 560px;">
      <div class="modal-header">
        <div><h3>Cierre ${escapeHtml(cl.folio || '')}</h3><p class="modal-subtitle">${escapeHtml(closureWhen(cl))} · ${escapeHtml(cl.closedBy || '')}</p></div>
        <button type="button" class="btn-close-modal" data-cd-close aria-label="Cerrar">&times;</button>
      </div>
      <div class="closure-detail-body">
        <div class="cd-summary">${parts.join('')}</div>
        <h4>Ventas (${sales.length})</h4>
        <div class="cd-list">${salesHtml}</div>
        <h4>Gastos (${expenses.length})</h4>
        <div class="cd-list">${expHtml}</div>
      </div>
      <div class="modal-footer"><button type="button" class="btn-secondary" data-cd-close>Cerrar</button></div>
    </div>`;
  const close = () => { if (dialog.open && dialog.close) dialog.close(); releaseToastContainer(dialog); dialog.remove(); };
  dialog.addEventListener('click', e => { if (e.target.closest('[data-cd-close]')) close(); });
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  document.body.appendChild(dialog);
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
}
window.openClosureDetail = openClosureDetail;

async function editCashFloat() {
  if (!appState.currentUser || appState.currentUser.role !== 'admin') return;
  const v = await askText('¿Con cuánto efectivo abres la caja? Se usa para saber cuánto debería haber al cerrar.', { title: 'Base de caja', placeholder: 'Ej: 150.000', acceptLabel: 'Guardar', maxLength: 20 });
  if (v === null) return;
  const n = parseMoneyInput(v);
  if (isNaN(n) || n < 0) { showToast('Escribe la base con números, por ejemplo 150.000.', 'warning'); return; }
  appState.settings = Object.assign({}, appState.settings, { cashFloat: Math.round(n * 100) / 100 });
  saveToLocalStorage();
  renderCajaReportes();
  showToast(`Base de caja: ${repMoney(n)}.`, 'success');
}
window.editCashFloat = editCashFloat;

// Mesas con cuenta abierta y domicilios sin terminar
function openServiceItems() {
  const tables = (appState.tables || []).filter(tb => Array.isArray(tb.currentOrder) && tb.currentOrder.length).map(tb => tb.name || tb.id);
  const delivs = (appState.deliveries || []).filter(d => !isFinishedDelivery(d)).map(d => '#' + d.id);
  return { tables, delivs };
}

async function closeCajaTurnoHandler() {
  const sales = appState.salesHistory || [];
  const expenses = appState.dailyExpenses || [];

  if (sales.length === 0 && expenses.length === 0) {
    showToast('No hay ventas ni gastos en este turno para cerrar la caja.', 'warning');
    return;
  }
  const t = cajaTotals(sales, expenses);
  const open = openServiceItems();
  const warn = [];
  if (open.tables.length) warn.push(`${open.tables.length === 1 ? 'La cuenta de' : 'Las cuentas de'} ${open.tables.join(', ')} ${open.tables.length === 1 ? 'sigue abierta' : 'siguen abiertas'}.`);
  if (open.delivs.length) warn.push(`${open.delivs.length === 1 ? 'El domicilio' : 'Los domicilios'} ${open.delivs.join(', ')} no ${open.delivs.length === 1 ? 'se ha entregado' : 'se han entregado'}.`);

  const line = (label, value, cls = '') => `<div class="cd-line ${cls}"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const dialog = document.createElement('dialog');
  dialog.className = 'app-modal';
  dialog.innerHTML = `
    <form class="modal-card close-caja-card" style="max-width: 500px;">
      <div class="modal-header"><h3>🔒 Cerrar caja</h3><button type="button" class="btn-close-modal" data-cc="cancel" aria-label="Cerrar">&times;</button></div>
      <div class="close-caja-body">
        ${warn.length ? `<div class="close-caja-warn">${warn.map(w => `<p>${escapeHtml(w)}</p>`).join('')}<p>Lo que cobres después entra en el próximo turno.</p></div>` : ''}
        <div class="cd-summary">
          ${line(`Ventas cobradas (${t.sales.length})`, repMoney(t.total))}
          ${line('Efectivo', repMoney(t.efectivo))}
          ${line('Tarjeta', repMoney(t.tarjeta))}
          ${line('Transferencia', repMoney(t.transferencia))}
          ${t.tax > 0 ? line('IVA por pagar', repMoney(t.tax)) : ''}
          ${t.fees > 0 ? line('Domicilios', repMoney(t.fees)) : ''}
          ${line(`Gastos (${t.expenses.length})`, repMoney(t.gastos))}
          ${line('Ganancia', repMoney(t.profit), 'cd-strong')}
        </div>
        <div class="close-caja-cash">
          ${line('Efectivo que debería haber', repMoney(t.expectedCash), 'cd-strong')}
          <small class="caja-muted">Base ${escapeHtml(repMoney(t.cashFloat))} + ventas en efectivo ${escapeHtml(repMoney(t.efectivo))} − gastos en efectivo ${escapeHtml(repMoney(t.gastosEfectivo))}</small>
          ${t.expectedCash < 0 ? '<p class="close-caja-warn">Sale negativo porque los gastos en efectivo superan lo que entró en efectivo. Revisa la base de caja o marca como "Transferencia" los gastos que no salieron de la caja.</p>' : ''}
          <label for="closeCountedCash">¿Cuánto efectivo contaste en la caja?</label>
          <input type="text" id="closeCountedCash" inputmode="decimal" autocomplete="off" placeholder="Ej: 250.000">
          <p class="close-caja-diff" aria-live="polite"></p>
          <label for="closeNote">Nota (opcional)</label>
          <input type="text" id="closeNote" maxlength="120" autocomplete="off" placeholder="Ej: Faltante por cambio mal dado">
          <p class="inv-form-error" role="alert" hidden></p>
        </div>
        <p class="caja-muted close-caja-after">Al cerrar, las ventas y gastos se guardan en el historial de cierres y la caja empieza en cero.</p>
      </div>
      <div class="modal-footer" style="gap: 0.5rem;">
        <button type="button" class="btn-secondary" data-cc="cancel">Cancelar</button>
        <button type="submit" class="btn-primary">Cerrar caja</button>
      </div>
    </form>`;
  const counted = dialog.querySelector('#closeCountedCash');
  const diffEl = dialog.querySelector('.close-caja-diff');
  const errEl = dialog.querySelector('.inv-form-error');
  const showDiff = () => {
    const raw = counted.value.trim();
    const n = parseMoneyInput(raw);
    if (!raw || isNaN(n)) { diffEl.textContent = ''; diffEl.className = 'close-caja-diff'; return; }
    const d = n - t.expectedCash;
    diffEl.className = 'close-caja-diff ' + (Math.abs(d) < 0.5 ? 'is-ok' : 'is-bad');
    diffEl.textContent = Math.abs(d) < 0.5 ? '✓ La caja cuadra.' : (d > 0 ? `Sobran ${repMoney(d)}.` : `Faltan ${repMoney(-d)}.`);
  };
  counted.addEventListener('input', showDiff);

  const result = await new Promise(resolve => {
    let done = false;
    const finish = v => {
      if (done) return;
      done = true;
      if (dialog.open && dialog.close) dialog.close();
      releaseToastContainer(dialog);
      dialog.remove();
      resolve(v);
    };
    dialog.addEventListener('click', e => { if (e.target.closest('[data-cc="cancel"]')) finish(null); });
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(null); });
    dialog.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const n = parseMoneyInput(counted.value);
      if (!counted.value.trim() || isNaN(n) || n < 0) {
        errEl.textContent = 'Escribe cuánto efectivo contaste (0 si no hay nada).';
        errEl.hidden = false;
        counted.focus();
        return;
      }
      finish({ counted: n, note: dialog.querySelector('#closeNote').value.trim() });
    });
    document.body.appendChild(dialog);
    if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
    setTimeout(() => counted.focus(), 50);
  });
  if (!result) return;

  // Se vuelve a calcular por si entró algo mientras la ventana estaba abierta
  const sales2 = appState.salesHistory || [];
  const expenses2 = appState.dailyExpenses || [];
  const t2 = cajaTotals(sales2, expenses2);
  const now = new Date();
  const closureRecord = {
    id: 'CIERRE-' + Date.now(),
    folio: '#' + timeStampFolio('CIERRE', now),
    date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    monthKey: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    closedAt: dateTimeCO(now.getTime()),
    timestamp: now.getTime(),
    openedAt: t2.since || null,
    closedBy: appState.currentUser ? appState.currentUser.name : 'Administrador',
    totalSales: t2.total,
    totalExpenses: t2.gastos,
    netProfit: t2.profit,
    netSales: t2.net,
    taxTotal: t2.tax,
    feesTotal: t2.fees,
    totalCash: t2.efectivo,
    totalCard: t2.tarjeta,
    totalTransfer: t2.transferencia,
    ticketsCount: t2.sales.length,
    salesByEmployee: salesByEmployee(t2.sales),
    expensesCount: t2.expenses.length,
    voidedCount: t2.voidedCount,
    cashFloat: t2.cashFloat,
    expectedCash: t2.expectedCash,
    countedCash: result.counted,
    cashDifference: Math.round((result.counted - t2.expectedCash) * 100) / 100,
    closeNote: result.note,
    salesSnapshot: JSON.parse(JSON.stringify(sales2)).map(compactArchivedSale),
    expensesSnapshot: JSON.parse(JSON.stringify(expenses2))
  };

  if (!Array.isArray(appState.monthlyClosuresHistory)) appState.monthlyClosuresHistory = [];
  appState.monthlyClosuresHistory.unshift(closureRecord);
  appState.salesHistory = [];
  appState.dailyExpenses = [];
  saveToLocalStorage();
  renderAll();
  playSound('bell');
  const d = closureRecord.cashDifference;
  showToast(`Caja cerrada. ${Math.abs(d) < 0.5 ? 'El efectivo cuadró.' : (d > 0 ? `Sobraron ${repMoney(d)}.` : `Faltaron ${repMoney(-d)}.`)} El cierre quedó en el historial.`, Math.abs(d) < 0.5 ? 'success' : 'warning', 7000);
}

function closeCajaDayHandler() {
  closeCajaTurnoHandler();
}

// Ventas del turno agrupadas por quien las hizo (sin las anuladas)
function salesByEmployee(sales) {
  const map = new Map();
  (sales || []).forEach(s => {
    if (!s || s.voided) return;
    const name = (s.soldBy && s.soldBy.name) || s.closedBy || 'Sin nombre';
    const key = (s.soldBy && s.soldBy.id) || name;
    const row = map.get(key) || { name, count: 0, total: 0 };
    row.count += 1;
    row.total += Number(s.total) || 0;
    map.set(key, row);
  });
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function renderCajaByEmployee(t) {
  const box = document.getElementById('cajaByEmployee');
  if (!box) return;
  const rows = salesByEmployee(t.sales);
  if (!rows.length) { box.hidden = true; box.innerHTML = ''; return; }
  const max = rows[0].total || 1;
  box.hidden = false;
  box.innerHTML = `
    <h4 class="caja-by-employee-title">Ventas por empleado</h4>
    ${rows.map(r => `
      <div class="caja-emp-row">
        <div class="caja-emp-top">
          <strong>${escapeHtml(r.name)}</strong>
          <span>${r.count} ${r.count === 1 ? 'venta' : 'ventas'} · <b>${escapeHtml(repMoney(r.total))}</b></span>
        </div>
        <div class="caja-emp-bar" aria-hidden="true"><span style="width:${Math.max(4, Math.round(r.total / max * 100))}%"></span></div>
      </div>`).join('')}`;
}

function cajaReceiptBodyHtml(t, signerName) {
  const line = (label, value, style = '') => `<div class="r-item-line"${style ? ` style="${style}"` : ''}><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const byEmp = salesByEmployee(t.sales);
  return `
    <div class="r-section-title">--- INGRESOS ---</div>
    ${line('Ventas en efectivo:', repMoney(t.efectivo))}
    ${line('Ventas con tarjeta:', repMoney(t.tarjeta))}
    ${line('Ventas con transferencia:', repMoney(t.transferencia))}
    ${line(`Total cobrado (${t.sales.length} ventas):`, repMoney(t.total), 'font-weight: 800; border-top: 1px dashed #94a3b8; padding-top: 3px; margin-top: 3px;')}
    ${t.tax > 0 ? line('IVA por pagar:', repMoney(t.tax)) : ''}
    ${t.fees > 0 ? line('Domicilios:', repMoney(t.fees)) : ''}
    ${line('Ventas netas:', repMoney(t.net))}
    ${t.voidedCount ? line('Ventas anuladas:', String(t.voidedCount)) : ''}
    ${byEmp.length ? `<div class="receipt-divider">--------------------------------</div>
    <div class="r-section-title">--- POR EMPLEADO ---</div>
    ${byEmp.map(r => line(`${r.name} (${r.count}):`, repMoney(r.total))).join('')}` : ''}
    <div class="receipt-divider">--------------------------------</div>
    <div class="r-section-title">--- EGRESOS ---</div>
    ${line(`Gastos (${t.expenses.length}):`, repMoney(t.gastos))}
    ${line('  pagados en efectivo:', repMoney(t.gastosEfectivo))}
    <div class="receipt-divider">--------------------------------</div>
    <div class="r-section-title">--- BALANCE ---</div>
    <div class="r-item-line r-grand-total"><span>GANANCIA DEL TURNO:</span><strong>${escapeHtml(repMoney(t.profit))}</strong></div>
    ${line('Base de caja:', repMoney(t.cashFloat))}
    ${line('Efectivo que debería haber:', repMoney(t.expectedCash), 'margin-top: 4px; font-weight: 800;')}
    ${line('Efectivo contado:', '____________')}
    <div class="receipt-divider">================================</div>
    <div class="caja-receipt-signature">
      <p>Firma del responsable del turno:</p>
      <div class="signature-line">___________________________</div>
      <p>${escapeHtml(signerName)}</p>
    </div>`;
}

function openCajaReceiptModal() {
  const t = cajaTotals(appState.salesHistory || [], appState.dailyExpenses || []);
  const now = new Date();
  const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
  set('cajaReceiptDate', `Fecha: ${dateTimeCO(now.getTime())}`);
  set('cajaReceiptFolio', `Folio corte: #${timeStampFolio('CC', now)}`);
  const signer = userLabel(appState.currentUser);
  set('cajaReceiptUser', `Responsable: ${signer}`);
  const body = document.getElementById('cajaReceiptBody');
  if (body) body.innerHTML = cajaReceiptBodyHtml(t, signer);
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
  if (!printZone) return;
  const t = cajaTotals(appState.salesHistory || [], appState.dailyExpenses || []);
  const now = new Date();
  const folio = timeStampFolio('CC', now);
  const signerName = userLabel(appState.currentUser);
  printZone.innerHTML = `
    <div class="receipt-paper">
      <div class="receipt-header">
        ${businessHeaderHtml()}
        <div class="receipt-divider">================================</div>
        <h3>CORTE DE CAJA / TURNO</h3>
        <div class="receipt-divider">--------------------------------</div>
        <p>Fecha: ${escapeHtml(dateTimeCO(now.getTime()))}</p>
        ${t.since ? `<p>Turno desde: ${escapeHtml(dateTimeCO(t.since))}</p>` : ''}
        <p>Folio corte: #${escapeHtml(folio)}</p>
        <p>Responsable: ${escapeHtml(signerName)}</p>
        <div class="receipt-divider">--------------------------------</div>
      </div>
      <div class="receipt-body">${cajaReceiptBodyHtml(t, signerName)}</div>
    </div>
  `;
  printOrShare(printZone, 'Cierre de caja', `cierre-caja-${localDateStamp()}.html`);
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

  const sameName = appState.tables.some(t => String(t.name || '').trim().toLowerCase() === name.toLowerCase());
  if (sameName) {
    showToast(`Ya existe una mesa llamada "${name}". Usa otro nombre, por ejemplo "${name} B".`, 'warning', 5000);
    document.getElementById('newTableName').focus();
    return;
  }

  const newTable = {
    id: 'tbl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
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
  showToast(`Mesa "${(name)}" agregada con éxito`, 'success');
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
    supplyFormError('');
    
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
    resetRecipeForm(null);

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
  document.getElementById('categoriesListContainer')?.addEventListener('click', e => {
    const b = e.target.closest('[data-cat-delete]');
    if (b) window.deleteCategoryHandler(b.dataset.catDelete);
  });
  const invTbody = document.getElementById('inventoryTableBody');
  invTbody?.addEventListener('click', e => {
    const entry = e.target.closest('[data-inv-entry]');
    if (entry) { openStockEntry(entry.dataset.invEntry); return; }
    const edit = e.target.closest('[data-inv-edit]');
    if (edit) { window.editSupply(edit.dataset.invEdit); return; }
    const del = e.target.closest('[data-inv-delete]');
    if (del) window.deleteSupply(del.dataset.invDelete);
  });
  document.getElementById('alertTagsList')?.addEventListener('click', e => {
    const entry = e.target.closest('[data-inv-entry]');
    if (entry) openStockEntry(entry.dataset.invEntry);
  });
  document.getElementById('btnCloseManageCategoriesModal')?.addEventListener('click', () => closeModal('modalManageCategories'));
  document.getElementById('btnDoneManageCategories')?.addEventListener('click', () => closeModal('modalManageCategories'));
  document.getElementById('formAddCategory')?.addEventListener('submit', addCategoryHandler);

  // Modal Historial de Movimientos de Inventario
  document.getElementById('btnOpenStockMovementsModal')?.addEventListener('click', openStockMovementsModal);
  document.getElementById('btnCloseStockMovementsModal')?.addEventListener('click', () => closeModal('modalStockMovements'));
  document.getElementById('btnCancelStockMovementsModal')?.addEventListener('click', () => closeModal('modalStockMovements'));
  document.getElementById('stockMovementsTypeFilter')?.addEventListener('change', renderStockMovements);
  document.getElementById('stockMovementsSearch')?.addEventListener('input', renderStockMovements);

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
  document.getElementById('btnGoChangePins')?.addEventListener('click', () => {
    const d = document.getElementById('accordionPins');
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setTimeout(() => document.getElementById('pinNewAdmin')?.focus(), 350);
  });
  document.getElementById('formRolePins')?.addEventListener('submit', saveRolePinsHandler);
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
  document.getElementById('delivPayment')?.addEventListener('change', updateDeliverySummaryDisplay);
  document.getElementById('delivFee')?.addEventListener('input', updateDeliverySummaryDisplay);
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

  // CRM: tocar un cliente lo carga; la papelera lo borra
  const crmList = document.getElementById('crmDropdownList');
  if (crmList) {
    crmList.addEventListener('click', (e) => {
      const del = e.target.closest('[data-crm-delete]');
      if (del) { e.preventDefault(); window.eliminarClienteCrm(e, del.dataset.crmDelete); return; }
      const card = e.target.closest('[data-crm-phone]');
      if (card) window.seleccionarClienteCrm(card.dataset.crmPhone);
    });
    crmList.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('[data-crm-phone]');
      if (card && e.target === card) { e.preventDefault(); window.seleccionarClienteCrm(card.dataset.crmPhone); }
    });
  }
  const delivClientInput = document.getElementById('delivClient');
  if (delivClientInput) {
    delivClientInput.addEventListener('change', checkNameAutocomplete);
    delivClientInput.addEventListener('input', () => {
      // Al elegir una sugerencia del teclado el valor llega completo de una vez
      if (getClientesDomicilio().some(c => (c.nombre || '').trim().toLowerCase() === delivClientInput.value.trim().toLowerCase())) checkNameAutocomplete();
    });
  }

  // Repartidores: asignar, filtrar y administrar
  const delivGrid = document.getElementById('domicilios-lista');
  if (delivGrid) {
    delivGrid.addEventListener('change', (e) => {
      const sel = e.target.closest('select[data-deliv-driver]');
      if (sel) assignDeliveryDriver(sel.dataset.delivDriver, sel.value, sel);
    });
    delivGrid.addEventListener('click', (e) => {
      const mapBtn = e.target.closest('[data-deliv-map]');
      if (mapBtn) { e.preventDefault(); openDeliveryMap(mapBtn.dataset.delivId, mapBtn.dataset.delivMap); }
    });
  }
  document.getElementById('delivDriverFilter')?.addEventListener('change', (e) => {
    setDriverFilter(e.target.value);
    renderDeliveries();
  });
  document.getElementById('btnManageDrivers')?.addEventListener('click', () => openDriversManager());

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
    wasteFormError('');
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
  releaseToastContainer(modal);
}

// =============================================================================
// 16. FILTROS Y EVENT LISTENERS
// =============================================================================

function setupFiltersAndEvents() {
  // Autenticación por Roles y PIN
  document.getElementById('formLogin')?.addEventListener('submit', handleFormLogin);
  document.getElementById('btnLogout')?.addEventListener('click', logout);

  // Tocar una tarjeta elige esa cuenta
  document.getElementById('loginRolesCardsGrid')?.addEventListener('click', e => {
    const card = e.target.closest('.role-card');
    if (card) selectRoleQuick(card.getAttribute('data-role'));
  });
  // Las tarjetas de rol también se eligen con las flechas del teclado
  document.getElementById('loginRolesCardsGrid')?.addEventListener('keydown', e => {
    if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(e.key)) return;
    const cards = [...document.querySelectorAll('#loginRolesCardsGrid .role-card')];
    const i = cards.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const next = cards[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : cards.length - 1)) % cards.length];
    next.focus();
    selectRoleQuick(next.getAttribute('data-role'));
    next.focus();
  });
  updateLoginLockUI();

  // El logo lleva a la pantalla de inicio de cada rol
  const brand = document.getElementById('brandHomeLink');
  const goHome = () => { if (appState.currentUser) window.switchTab(homeTabFor(appState.currentUser)); };
  brand?.addEventListener('click', goHome);
  brand?.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); } });

  setupEmployeeControls();
  renderLoginAccounts();

  // Empezar de cero (Configuración)
  document.getElementById('btnRemoveSampleData')?.addEventListener('click', () => startOverHandler('sample'));
  document.getElementById('btnStartOverAll')?.addEventListener('click', () => startOverHandler('all'));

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
  setupShoppingListEvents();
  setupPurchaseEvents();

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
  document.getElementById('btnEditCashFloat')?.addEventListener('click', () => editCashFloat());
  document.getElementById('cajaSalesTableBody')?.addEventListener('click', e => {
    const b = e.target.closest('[data-void-sale]');
    if (b) window.voidSale(b.dataset.voidSale);
  });
  const gastosBody = document.getElementById('cajaGastosTableBody');
  gastosBody?.addEventListener('click', e => {
    const b = e.target.closest('[data-del-expense]');
    if (b) window.deleteGasto(b.dataset.delExpense);
  });
  gastosBody?.addEventListener('change', e => {
    const sel = e.target.closest('select[data-exp-paid]');
    if (sel) window.setExpensePaidWith(sel.dataset.expPaid, sel.value);
  });
  document.getElementById('closuresHistoryTableBody')?.addEventListener('click', e => {
    const b = e.target.closest('[data-closure-view]');
    if (b) openClosureDetail(b.dataset.closureView);
  });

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
    syncSoundButton();
    if (appState.soundEnabled) {
      playSound('click');
      showToast('Sonidos activados', 'info');
    } else {
      showToast('Sonidos silenciados', 'info');
    }
    saveToLocalStorage();
  });

  // Notificaciones flotantes
  document.getElementById('btnNotificationsToggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const dd = document.getElementById('notificationsDropdown');
    if (dd) {
      const isVisible = dd.style.display === 'block';
      dd.style.display = isVisible ? 'none' : 'block';
      e.currentTarget.setAttribute('aria-expanded', isVisible ? 'false' : 'true');
      playSound('click');
    }
  });

  // Cerrar menús desplegables al hacer clic fuera
  document.addEventListener('click', (e) => {
    const notifDropdown = document.getElementById('notificationsDropdown');
    const notifBtn = document.getElementById('btnNotificationsToggle');
    if (notifDropdown && notifDropdown.style.display === 'block') {
      if (!notifDropdown.contains(e.target) && !notifBtn?.contains(e.target)) {
        closeNotifDropdown();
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
  const dateStr = new Date().toLocaleDateString('es-CO', options);
  dateEl.textContent = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
}

// Los números de las pestañas solo se muestran cuando hay algo (un "0" no dice nada)
function hideZeroTabBadges() {
  document.querySelectorAll('.tab-badge').forEach(b => {
    const empty = !b.textContent.trim() || b.textContent.trim() === '0';
    b.classList.toggle('is-empty', empty);
  });
}
(function watchTabBadges() {
  if (typeof MutationObserver !== 'function') return;
  const start = () => {
    const obs = new MutationObserver(hideZeroTabBadges);
    document.querySelectorAll('.tab-badge').forEach(b => obs.observe(b, { childList: true, characterData: true, subtree: true }));
    hideZeroTabBadges();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

function syncSoundButton() {
  const btn = document.getElementById('btnSoundToggle');
  if (!btn) return;
  const on = appState.soundEnabled !== false;
  btn.classList.toggle('sound-muted', !on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  const t = btn.querySelector('.sound-text');
  if (t) t.textContent = on ? 'Sonido' : 'Silencio';
}

// Productos que necesitan compra (los platos con receta no: dependen de sus ingredientes)
function lowStockItems() {
  return (appState.inventory || []).filter(item => !hasRecipe(item) && stockLevel(item));
}

function renderNotifications() {
  const badge = document.getElementById('topbarNotifBadge');
  const dropdownCount = document.getElementById('notifDropdownCount');
  const itemsList = document.getElementById('notifItemsList');
  if (!itemsList) return;

  const role = appState.currentUser ? appState.currentUser.role : '';
  const notifs = [];

  // 1. Stock bajo (lo ve quien compra: el administrador)
  if (role === 'admin') {
    lowStockItems().forEach(item => {
      notifs.push({
        icon: '⚠️',
        title: `${stockLevel(item) === 'agotado' ? 'Agotado' : 'Stock bajo'}: ${item.name}`,
        detail: `Quedan ${formatQty(Number(item.stock) || 0)} ${item.unit} (mínimo ${formatQty(Number(item.minStock) || 0)})`,
        tab: 'tab-inventario'
      });
    });
  }

  // 2. Pedidos en cocina con más de 10 minutos
  if (role === 'admin' || role === 'cocina' || role === 'mesero') {
    (appState.kitchenTickets || []).forEach(ticket => {
      if (ticket.status === 'Listo') return;
      const elapsedMins = Math.floor((Date.now() - (Number(ticket.createdAt) || Date.now())) / 60000);
      if (elapsedMins < 10) return;
      const n = (ticket.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0);
      notifs.push({
        icon: '⏱️',
        title: `Demora en cocina: ${ticket.tableName || 'pedido'}`,
        detail: `${n} ${n === 1 ? 'producto' : 'productos'}, pedido hace ${elapsedMins} minutos`,
        tab: role === 'mesero' ? 'tab-mesas' : 'tab-cocina'
      });
    });
  }

  // 3. Domicilios listos para salir
  if (role === 'admin' || role === 'repartidor') {
    (appState.deliveries || []).forEach(delivery => {
      if (delivery.status !== 'Listo') return;
      notifs.push({
        icon: '🛵',
        title: `Domicilio listo: ${delivery.client || ''}`,
        detail: String(delivery.address || '').split(',')[0],
        tab: 'tab-delivery'
      });
    });
  }

  const total = notifs.length;
  if (badge) {
    badge.textContent = total > 99 ? '99+' : String(total);
    badge.style.display = total > 0 ? 'flex' : 'none';
  }
  const btn = document.getElementById('btnNotificationsToggle');
  if (btn) btn.setAttribute('aria-label', total ? `Avisos: ${total}` : 'Avisos');
  if (dropdownCount) {
    dropdownCount.textContent = `${total} ${total === 1 ? 'aviso' : 'avisos'}`;
  }

  if (total === 0) {
    itemsList.innerHTML = `<div class="notif-empty">No hay avisos por ahora.</div>`;
    return;
  }
  itemsList.innerHTML = notifs.map(n => `
    <button type="button" class="notif-item-row" data-notif-tab="${escapeHtml(n.tab)}">
      <span class="notif-icon-circle" aria-hidden="true">${n.icon}</span>
      <span class="notif-item-text">
        <strong>${escapeHtml(n.title)}</strong>
        <small>${escapeHtml(n.detail)}</small>
      </span>
    </button>
  `).join('');
  itemsList.querySelectorAll('[data-notif-tab]').forEach(row => {
    row.addEventListener('click', () => {
      closeNotifDropdown();
      window.switchTab(row.getAttribute('data-notif-tab'));
    });
  });
}

function closeNotifDropdown() {
  const dd = document.getElementById('notificationsDropdown');
  if (dd) dd.style.display = 'none';
  document.getElementById('btnNotificationsToggle')?.setAttribute('aria-expanded', 'false');
}

function setupGlobalSearch() {
  const input = document.getElementById('globalSearchInput');
  const dropdown = document.getElementById('globalSearchResults');
  if (!input || !dropdown) return;

  // Atajo de teclado en computador: Ctrl+K (o ⌘K) y Escape
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && appState.currentUser) {
      e.preventDefault();
      input.focus();
      input.select();
    }
    if (e.key === 'Escape') {
      dropdown.style.display = 'none';
    }
  });

  input.addEventListener('input', () => renderGlobalSearch(input.value));
  input.addEventListener('focus', () => { if (input.value.trim()) renderGlobalSearch(input.value); });

  dropdown.addEventListener('click', e => {
    const row = e.target.closest('[data-search-tab]');
    if (!row) return;
    selectSearchResult(row.getAttribute('data-search-tab'), row.getAttribute('data-search-id') || '', row.getAttribute('data-search-name') || '');
  });
}

// Busca solo en lo que el rol puede abrir
function renderGlobalSearch(raw) {
  const dropdown = document.getElementById('globalSearchResults');
  if (!dropdown) return;
  const q = String(raw || '').trim().toLowerCase();
  if (!q) {
    dropdown.style.display = 'none';
    dropdown.innerHTML = '';
    return;
  }
  const user = appState.currentUser;
  const can = tab => !!(user && (user.allowedTabs || []).includes(tab));
  const has = v => String(v || '').toLowerCase().includes(q);
  const groups = [];

  if (can('tab-inventario')) {
    const found = (appState.inventory || []).filter(i => !i.isForSale && (has(i.name) || has(i.category))).slice(0, 4);
    if (found.length) groups.push({ title: 'Insumos', rows: found.map(i => {
      const st = invStatus(i);
      return { tab: 'tab-inventario', id: i.id, name: i.name, main: i.name, sub: `Stock: ${formatQty(Number(i.stock) || 0)} ${i.unit} • ${i.category || ''}`, badge: st.label, badgeCls: st.cls };
    }) });
  }
  if (can('tab-inventario') || can('tab-mesas')) {
    const found = (appState.inventory || []).filter(i => i.isForSale && (has(i.name) || has(i.category))).slice(0, 4);
    if (found.length) groups.push({ title: 'Productos a la venta', rows: found.map(d => ({
      tab: can('tab-inventario') ? 'tab-inventario' : 'tab-mesas', id: d.id, name: d.name, main: d.name, sub: d.category || '', price: repMoney(Number(d.salePrice) || 0)
    })) });
  }
  if (can('tab-mesas')) {
    const found = (appState.tables || []).filter(t => has(t.name) || has(t.zone)).slice(0, 4);
    if (found.length) groups.push({ title: 'Mesas', rows: found.map(t => {
      const busy = t.status !== 'libre' || (t.currentOrder || []).length > 0;
      return { tab: 'tab-mesas', id: t.id, name: t.name, main: t.name, sub: `${t.zone || ''}${t.capacity ? ` • ${t.capacity} personas` : ''}`, badge: busy ? 'Ocupada' : 'Libre', badgeCls: busy ? 'status-danger' : 'status-optimal' };
    }) });
  }
  if (can('tab-delivery')) {
    const found = (appState.deliveries || []).filter(d => !isFinishedDelivery(d) && (has(d.client) || has(d.id) || has(d.address) || has(d.phone))).slice(0, 4);
    if (found.length) groups.push({ title: 'Domicilios en curso', rows: found.map(d => ({
      tab: 'tab-delivery', id: d.id, name: d.client, main: d.client || d.id, sub: d.address || '', badge: d.status, badgeCls: 'status-info'
    })) });
  }

  if (!groups.length) {
    dropdown.innerHTML = '<div class="search-empty"></div>';
    dropdown.firstChild.textContent = `No encontré nada con "${String(raw).trim()}".`;
    dropdown.style.display = 'block';
    return;
  }
  dropdown.innerHTML = groups.map(g => `
    <div class="search-result-group-title">${escapeHtml(g.title)}</div>
    ${g.rows.map(r => `
      <button type="button" class="search-result-item" data-search-tab="${escapeHtml(r.tab)}" data-search-id="${escapeHtml(r.id || '')}" data-search-name="${escapeHtml(r.name || '')}">
        <span class="search-result-text">
          <strong>${escapeHtml(r.main)}</strong>
          ${r.sub ? `<small>${escapeHtml(r.sub)}</small>` : ''}
        </span>
        ${r.price ? `<strong class="search-result-price">${escapeHtml(r.price)}</strong>` : ''}
        ${r.badge ? `<span class="badge-status ${r.badgeCls}">${escapeHtml(r.badge)}</span>` : ''}
      </button>`).join('')}
  `).join('');
  dropdown.style.display = 'block';
}

window.selectSearchResult = function (tabId, targetId, targetName) {
  const dropdown = document.getElementById('globalSearchResults');
  const input = document.getElementById('globalSearchInput');
  if (dropdown) dropdown.style.display = 'none';
  if (input) { input.value = ''; input.blur(); }

  window.switchTab(tabId);

  if (tabId === 'tab-mesas' && targetId && (appState.tables || []).some(t => t.id === targetId)) {
    setTimeout(() => {
      if (typeof openTableOrderModal === 'function') openTableOrderModal(targetId);
    }, 250);
  } else if (tabId === 'tab-inventario' && targetName) {
    const invInput = document.getElementById('inventorySearchInput');
    if (invInput) {
      invInput.value = targetName;
      renderInventory();
    }
  }
};

function renderDashboard() {
  const user = appState.currentUser;

  // 1. Saludo según la hora, con el nombre del negocio si lo escribiste
  const hour = new Date().getHours();
  const greetingWord = hour >= 5 && hour < 12 ? '¡Buenos días' : (hour >= 12 && hour < 19 ? '¡Buenas tardes' : '¡Buenas noches');
  const biz = ((appState.settings && appState.settings.businessName) || '').trim();
  const titleEl = document.getElementById('dashboardGreetingTitle');
  if (titleEl) titleEl.textContent = `${greetingWord}!`;
  const todayEl = document.getElementById('dashboardTodayLabel');
  if (todayEl) {
    const d = new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
    todayEl.textContent = d.charAt(0).toUpperCase() + d.slice(1);
  }

  // 2. Indicadores
  const today = new Date();
  const todaySales = (appState.salesHistory || []).filter(s => {
    if (s.voided) return false;
    const d = new Date(s.timestamp);
    return d.getDate() === today.getDate() && d.getMonth() === today.getMonth() && d.getFullYear() === today.getFullYear();
  });
  const totalSalesVal = todaySales.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
  const salesCount = todaySales.length;
  const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

  setText('dashKpiSales', repMoney(totalSalesVal));
  setText('dashKpiSalesDesc', `${salesCount} ${salesCount === 1 ? 'venta cobrada' : 'ventas cobradas'}`);

  const kitchenPending = (appState.kitchenTickets || []).filter(k => k.status !== 'Listo').length;
  const deliveryActive = (appState.deliveries || []).filter(d => !isFinishedDelivery(d)).length;
  const totalActiveOrders = kitchenPending + deliveryActive;
  setText('dashKpiOrders', String(totalActiveOrders));
  setText('dashKpiOrdersDesc', `${kitchenPending} en cocina • ${deliveryActive} ${deliveryActive === 1 ? 'domicilio' : 'domicilios'}`);

  const totalTables = (appState.tables || []).length;
  const busyTables = (appState.tables || []).filter(t => t.status === 'ocupada' || t.status === 'cuenta').length;
  const occupiedPct = totalTables > 0 ? Math.round((busyTables / totalTables) * 100) : 0;
  setText('dashKpiTables', `${busyTables} / ${totalTables}`);
  setText('dashKpiTablesPct', `${occupiedPct}%`);
  setText('dashKpiTablesDesc', totalTables ? `${totalTables - busyTables} ${totalTables - busyTables === 1 ? 'mesa libre' : 'mesas libres'}` : 'Aún no has creado mesas');

  // Efectivo en caja: el mismo cálculo que Caja (base + efectivo cobrado − gastos en efectivo, desde el último cierre)
  const t = cajaTotals(appState.salesHistory || [], appState.dailyExpenses || []);
  setText('dashKpiCaja', repMoney(t.expectedCash));
  setText('dashKpiCajaDesc', t.since ? `Desde ${t.since < startOfDayMs(Date.now()) ? 'el ' + dateTimeCO(t.since) : 'las ' + timeCO(t.since)} · Base ${repMoney(getCashFloat())}` : `Base ${repMoney(getCashFloat())}, sin ventas en este turno`);

  const subEl = document.getElementById('dashboardGreetingSubtitle');
  if (subEl) {
    subEl.textContent = (biz && biz !== 'TerrazaControl' ? `${biz}: ` : '') +
      `${totalActiveOrders} ${totalActiveOrders === 1 ? 'pedido en curso' : 'pedidos en curso'}, ${busyTables} ${busyTables === 1 ? 'mesa ocupada' : 'mesas ocupadas'} y ${repMoney(totalSalesVal)} vendidos hoy.`;
  }

  // 3. Etiquetas de las tarjetas de secciones
  const alertItems = lowStockItems();
  const badgeInv = document.getElementById('dashModuleBadgeInventario');
  if (badgeInv) {
    badgeInv.textContent = alertItems.length ? `${alertItems.length} con stock bajo` : 'Stock al día';
    badgeInv.className = `mod-status-badge ${alertItems.length ? 'badge-warning' : 'badge-green'}`;
  }
  setText('dashModuleBadgeMesas', `${busyTables} ${busyTables === 1 ? 'ocupada' : 'ocupadas'}`);
  const badgeCocina = document.getElementById('dashModuleBadgeCocina');
  if (badgeCocina) {
    badgeCocina.textContent = `${kitchenPending} ${kitchenPending === 1 ? 'pendiente' : 'pendientes'}`;
    badgeCocina.classList.toggle('pulse', kitchenPending > 0);
  }
  setText('dashModuleBadgeDelivery', `${deliveryActive} en curso`);

  renderDashboardSetup();
  renderDashboardAlerts(alertItems);
  renderDashboardActivity();
  renderTopProducts();
}

// Primeros pasos (app vacía) y aviso de datos de ejemplo guardados de versiones anteriores
function renderDashboardSetup() {
  const box = document.getElementById('dashSetupCard');
  if (!box) return;
  const sample = countSampleData();
  const inv = (appState.inventory || []).length;
  const tables = (appState.tables || []).length;
  const bizSet = !!(appState.settings && appState.settings.businessName && appState.settings.businessName !== 'TerrazaControl');
  const pinsSet = !isUsingFactoryPin('admin');
  const hasTeam = getEmployees().length > 0;
  const steps = [];
  if (!bizSet) steps.push({ label: 'Escribe el nombre y los datos de tu negocio', tab: 'tab-configuracion', open: 'accordionBusiness', btn: 'Datos del negocio' });
  if (!inv) steps.push({ label: 'Agrega tus productos e insumos', tab: 'tab-inventario', btn: 'Ir a Inventario' });
  if (!tables) steps.push({ label: 'Crea tus mesas', tab: 'tab-mesas', btn: 'Ir a Mesas' });
  if (!hasTeam) steps.push({ label: 'Crea las cuentas de tu equipo', tab: 'tab-configuracion', open: 'accordionPins', btn: 'Empleados' });
  if (!pinsSet) steps.push({ label: 'Cambia tu PIN de fábrica', tab: 'tab-configuracion', open: 'accordionPins', btn: 'Cambiar PIN' });

  if (!sample.total && (inv && tables && bizSet && pinsSet && hasTeam)) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  let html = '';
  if (sample.total) {
    html += `
      <div class="setup-sample">
        <div>
          <strong>Todavía hay datos de ejemplo guardados</strong>
          <p>Son de las pruebas anteriores. Puedes quitarlos sin tocar lo que tú creaste.</p>
        </div>
        <button type="button" class="btn-secondary btn-sm" data-setup-tab="tab-configuracion" data-setup-open="accordionStartOver">Quitarlos</button>
      </div>`;
  }
  if (steps.length) {
    html += `
      <div class="setup-steps">
        <strong>${inv || tables ? 'Te falta poco para dejar la app lista' : 'Empieza a usar la app con tus datos'}</strong>
        <ol>
          ${steps.map(st => `<li><span>${escapeHtml(st.label)}</span><button type="button" class="btn-text btn-sm" data-setup-tab="${st.tab}"${st.open ? ` data-setup-open="${st.open}"` : ''}>${escapeHtml(st.btn)}</button></li>`).join('')}
        </ol>
      </div>`;
  }
  box.innerHTML = html;
  box.hidden = false;
  box.querySelectorAll('[data-setup-tab]').forEach(b => b.addEventListener('click', () => {
    window.switchTab(b.getAttribute('data-setup-tab'));
    const openId = b.getAttribute('data-setup-open');
    if (openId) {
      const det = document.getElementById(openId);
      if (det) { det.open = true; setTimeout(() => det.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
    }
  }));
}

function renderDashboardAlerts(alertItems) {
  const countEl = document.getElementById('dashAlertsCount');
  const listEl = document.getElementById('dashAlertsList');
  if (!listEl) return;

  if (countEl) countEl.textContent = String(alertItems.length);

  if (alertItems.length === 0) {
    listEl.innerHTML = `
      <div class="dash-empty-note">
        <span aria-hidden="true">✨</span>
        ${(appState.inventory || []).length ? 'Todo tiene stock por encima del mínimo.' : 'Cuando agregues productos, aquí verás los que se están acabando.'}
      </div>
    `;
    return;
  }

  const order = { agotado: 0, critico: 1, bajo: 2 };
  const sorted = [...alertItems].sort((a, b) => order[stockLevel(a)] - order[stockLevel(b)]);
  listEl.innerHTML = sorted.slice(0, 5).map(item => `
    <div class="sidebar-alert-item">
      <div class="alert-info-left">
        <span class="alert-item-name">${escapeHtml(item.name)}</span>
        <span class="alert-item-stock">Quedan <strong>${escapeHtml(formatQty(Number(item.stock) || 0))}</strong> ${escapeHtml(item.unit)} · mínimo ${escapeHtml(formatQty(Number(item.minStock) || 0))}</span>
      </div>
      <button type="button" class="btn-alert-restock" data-restock-id="${escapeHtml(item.id)}" aria-label="Registrar entrada de ${escapeHtml(item.name)}">
        Registrar entrada
      </button>
    </div>
  `).join('') + (sorted.length > 5 ? `<p class="dash-more-note">Y ${sorted.length - 5} más en Inventario.</p>` : '');
  listEl.querySelectorAll('[data-restock-id]').forEach(b => b.addEventListener('click', () => openStockEntry(b.getAttribute('data-restock-id'))));
}

function renderDashboardActivity() {
  const container = document.getElementById('dashActivityTimeline');
  if (!container) return;

  const events = [];
  (appState.salesHistory || []).forEach(s => {
    events.push({
      iconClass: s.voided ? 'timeline-voided' : 'timeline-sale',
      iconEmoji: s.voided ? '↩️' : '💰',
      title: `${s.voided ? 'Venta anulada' : 'Venta cobrada'} ${s.folio || ''}`,
      desc: `${s.concept || 'Venta'} • ${repMoney(Number(s.total) || 0)} (${s.paymentMethod || 'Efectivo'})`,
      timestamp: Number(s.timestamp) || 0
    });
  });
  (appState.kitchenTickets || []).forEach(k => {
    const items = k.items || [];
    events.push({
      iconClass: 'timeline-order',
      iconEmoji: '👨‍🍳',
      title: `Pedido a cocina: ${k.tableName || ''}`,
      desc: `${items.slice(0, 2).map(i => `${i.qty}x ${i.name}`).join(', ')}${items.length > 2 ? '…' : ''} • ${k.status || 'Pendiente'}`,
      timestamp: Number(k.createdAt) || 0
    });
  });
  (appState.deliveries || []).forEach(d => {
    events.push({
      iconClass: 'timeline-delivery',
      iconEmoji: '🛵',
      title: `Domicilio de ${d.client || 'cliente'}`,
      desc: `${repMoney(Number(d.total) || 0)} • ${d.status || ''}`,
      timestamp: Number(d.createdAt) || 0
    });
  });

  const topEvents = events.filter(e => e.timestamp).sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);

  if (topEvents.length === 0) {
    container.innerHTML = `<div class="dash-empty-note">Aquí verás las últimas ventas, pedidos y domicilios.</div>`;
    return;
  }

  container.innerHTML = topEvents.map(evt => `
      <div class="timeline-item">
        <div class="timeline-icon-dot ${evt.iconClass}" aria-hidden="true">${evt.iconEmoji}</div>
        <div class="timeline-body">
          <span class="timeline-title">${escapeHtml(evt.title)}</span>
          <span class="timeline-desc">${escapeHtml(evt.desc)}</span>
          <span class="timeline-time">${escapeHtml(formatTimeAgo(evt.timestamp))}</span>
        </div>
      </div>
    `).join('');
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

  // Datos reales: platos vendidos hoy (mismo cálculo que el reporte de ventas)
  const top = buildSalesReport('hoy').topProducts;
  if (!top.length) {
    container.innerHTML = '<p class="rep-empty">Aún no hay ventas hoy. Aquí verás los platos que más se venden.</p>';
    return;
  }
  const maxUnits = top[0].qty || 1;
  const fillClasses = ['fill-amber', 'fill-blue', 'fill-purple', 'fill-amber', 'fill-blue'];

  container.innerHTML = top.map((item, index) => {
    const rank = index + 1;
    const rankClass = rank <= 3 ? `rank-${rank}` : '';
    const percent = Math.max(12, Math.min(100, Math.round((item.qty / maxUnits) * 100)));
    const dish = MENU_CATALOG.find(d => d.name === item.name);
    return `
      <div class="product-progress-item">
        <div class="product-progress-row">
          <div class="product-rank-wrap">
            <span class="product-rank-badge ${rankClass}">${rank}</span>
            <span class="product-name-bold">${escapeHtml(item.name)}</span>
            ${dish && dish.category ? `<span class="product-category-chip">${escapeHtml(dish.category)}</span>` : ''}
          </div>
          <div class="product-stats-right">
            <span class="product-units">${item.qty} uds.</span>
            ${item.total > 0 ? `<span class="product-revenue">${escapeHtml(repMoney(item.total))}</span>` : ''}
          </div>
        </div>
        <div class="progress-bar-track">
          <div class="progress-bar-fill ${fillClasses[index % fillClasses.length]}" style="width: ${percent}%;"></div>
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
      clockEl.textContent = now.toLocaleTimeString('es-CO', { hour12: false });
    }

    const kdsPane = document.getElementById('tab-cocina');
    if (kdsPane && kdsPane.classList.contains('active')) {
      updateKdsTimers();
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
  renderStartOverPanel();
  syncSoundButton();
  updateTopbarDate();
  updateCrmBadgeCount();
  refreshOpenPurchaseViews();
}

document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  loadState();
  setupTabs();
  setupModals();
  setupFiltersAndEvents();
  setupQrFileUpload();
  setupBackupControls();
  setupPosEvents();
  setupRecipeForm();
  document.getElementById('formBusiness')?.addEventListener('submit', saveBusinessHandler);
  document.getElementById('bizTaxRate')?.addEventListener('input', updateTaxExample);
  document.getElementById('bizTaxAppliesTo')?.addEventListener('change', updateTaxExample);
  setupSalesReportEvents();
  startCloudSync();
  applyUserSession();
  startLiveTimers();
  updateTopbarDate();
  console.log('TerrazaControl listo.');
});

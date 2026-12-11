const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'store.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function defaultState() {
  return {
    mesas: [
      { id: 1, numero: 1, capacidad: 4, estado: 'Libre', bloqueadaPor: null },
      { id: 2, numero: 2, capacidad: 4, estado: 'Libre', bloqueadaPor: null },
      { id: 3, numero: 3, capacidad: 6, estado: 'Libre', bloqueadaPor: null },
      { id: 4, numero: 4, capacidad: 2, estado: 'Libre', bloqueadaPor: null }
    ],
    productos: [
      { id: 1, nombre: 'Trucha Frita', categoria: 'Platos', precio: 28.00, stock: 20 },
      { id: 2, nombre: 'Chicharrón de Chancho', categoria: 'Platos', precio: 32.00, stock: 15 },
      { id: 3, nombre: 'Caldo de Gallina', categoria: 'Sopas', precio: 18.00, stock: 25 },
      { id: 4, nombre: 'Chicha Morada (Jarra)', categoria: 'Bebidas', precio: 12.00, stock: 30 }
    ],
    pedidos: [],
    comprobantes: []
  };
}

function loadStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const initial = defaultState();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveStore(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', servicio: 'Restaurante Los Álamos POS' });
});

app.get('/api/estado', (_req, res) => {
  res.json(loadStore());
});

app.post('/api/mesas/:id/bloquear', (req, res) => {
  const { usuario } = req.body;
  const db = loadStore();
  const mesa = db.mesas.find((m) => m.id === Number(req.params.id));
  if (!mesa) return res.status(404).json({ error: 'Mesa no encontrada' });
  if (mesa.bloqueadaPor && mesa.bloqueadaPor !== usuario) {
    return res.status(409).json({ error: `Mesa en uso por ${mesa.bloqueadaPor}` });
  }
  mesa.bloqueadaPor = usuario || 'Mesero';
  saveStore(db);
  res.json(mesa);
});

app.post('/api/pedidos', (req, res) => {
  const { id_mesa, mesero, items } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'El pedido debe tener al menos un ítem' });
  }

  const db = loadStore();
  const mesa = db.mesas.find((m) => m.id === Number(id_mesa));
  if (!mesa) return res.status(404).json({ error: 'Mesa no encontrada' });

  let total = 0;
  const detalles = [];

  for (const item of items) {
    const prod = db.productos.find((p) => p.id === Number(item.id_producto));
    const cant = Number(item.cantidad);
    if (!prod || cant <= 0) {
      return res.status(400).json({ error: 'Producto o cantidad inválida' });
    }
    if (prod.stock < cant) {
      return res.status(409).json({ error: `Stock insuficiente para ${prod.nombre}` });
    }
    prod.stock -= cant;
    const subtotal = Number((prod.precio * cant).toFixed(2));
    total = Number((total + subtotal).toFixed(2));
    detalles.push({
      id_producto: prod.id,
      nombre: prod.nombre,
      cantidad: cant,
      precio_unitario: prod.precio,
      subtotal
    });
  }

  const pedido = {
    id_pedido: db.pedidos.length + 1,
    id_mesa: mesa.id,
    numero_mesa: mesa.numero,
    mesero: mesero || 'Mesero',
    fecha_hora: new Date().toISOString(),
    estado: 'Abierto',
    total,
    detalles
  };

  mesa.estado = 'Ocupada';
  mesa.bloqueadaPor = null;
  db.pedidos.push(pedido);
  saveStore(db);
  res.status(201).json(pedido);
});

app.post('/api/pedidos/:id/cobrar', (req, res) => {
  const { tipo_comprobante, metodo_pago } = req.body;
  const db = loadStore();
  const pedido = db.pedidos.find((p) => p.id_pedido === Number(req.params.id));
  if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado' });
  if (pedido.estado === 'Pagado') {
    return res.status(400).json({ error: 'El pedido ya fue cobrado' });
  }

  pedido.estado = 'Pagado';
  const mesa = db.mesas.find((m) => m.id === pedido.id_mesa);
  if (mesa) {
    mesa.estado = 'Libre';
    mesa.bloqueadaPor = null;
  }

  const comprobante = {
    id_comprobante: db.comprobantes.length + 1,
    id_pedido: pedido.id_pedido,
    tipo_comprobante: tipo_comprobante || 'Boleta',
    metodo_pago: metodo_pago || 'Efectivo',
    monto_total: pedido.total,
    fecha_emision: new Date().toISOString()
  };

  db.comprobantes.push(comprobante);
  saveStore(db);
  res.status(201).json({ pedido, comprobante });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
}

module.exports = app;

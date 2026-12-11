const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'alamos-test-'));
const app = require('./server');

test('flujo de pedido, descuento de stock y cobro', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const pedidoRes = await fetch(`${baseUrl}/api/pedidos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id_mesa: 1,
        mesero: 'Joel',
        items: [{ id_producto: 1, cantidad: 2 }]
      })
    });
    assert.equal(pedidoRes.status, 201);
    const pedido = await pedidoRes.json();
    assert.equal(pedido.total, 56);

    const estadoRes = await fetch(`${baseUrl}/api/estado`);
    const estado = await estadoRes.json();
    const trucha = estado.productos.find((p) => p.id === 1);
    assert.equal(trucha.stock, 18);

    const cobroRes = await fetch(`${baseUrl}/api/pedidos/${pedido.id_pedido}/cobrar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo_comprobante: 'Boleta', metodo_pago: 'Yape' })
    });
    assert.equal(cobroRes.status, 201);
  } finally {
    server.close();
  }
});

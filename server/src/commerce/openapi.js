import express from 'express';
import swaggerDist from 'swagger-ui-dist';
const address = {
  type: 'object',
  required: ['name', 'email', 'address', 'city', 'postalCode'],
  properties: {
    name: { type: 'string', example: 'Demo Reader' },
    email: { type: 'string', format: 'email', example: 'reader@example.com' },
    address: { type: 'string', example: '123 Storybook Lane' },
    city: { type: 'string', example: 'Booktown' },
    postalCode: { type: 'string', pattern: '^\\d{5}(-\\d{4})?$', example: '10001' },
    country: { type: 'string', enum: ['US'] },
  },
};
const checkout = {
  type: 'object',
  properties: {
    addressId: { type: 'string' },
    address: { $ref: '#/components/schemas/Address' },
    shippingMethod: { type: 'string', enum: ['standard', 'express'], default: 'standard' },
    paymentMethod: {
      type: 'string',
      enum: ['demo_card', 'demo_bank', 'wallet', 'gift_balance'],
      default: 'demo_card',
    },
    couponCode: { type: 'string', example: 'READ10' },
    points: { type: 'integer', minimum: 0, example: 100 },
    items: {
      type: 'array',
      maxItems: 20,
      items: {
        type: 'object',
        required: ['bookId', 'quantity'],
        properties: {
          bookId: { type: 'string', example: 'meditations' },
          quantity: { type: 'integer', minimum: 1, maximum: 5 },
        },
      },
    },
  },
};
const policies = {
  type: 'object',
  required: ['shippingCents', 'freeShippingCents', 'cancelHours', 'returnDays'],
  properties: {
    shippingCents: { type: 'integer', example: 399 },
    freeShippingCents: { type: 'integer', example: 3500 },
    cancelHours: { type: 'integer', maximum: 48, example: 48 },
    returnDays: { type: 'integer', example: 14 },
  },
};
export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Chapterhouse Commerce API',
    version: '2.0.0',
    description:
      'Complete local demo commerce. Payments, gift balances, wallet, and carriers are simulators: no real money or shipment. Register/sign in using Auth endpoints; HTTP-only session cookies are sent automatically by this same-origin Swagger UI. Administrator accounts must be bootstrapped with npm run admin:create. Legacy /orders endpoints are retained for compatibility; use /checkout/orders for the full payment journey.',
  },
  servers: [{ url: '/api' }],
  tags: [
    'Auth',
    'Member',
    'Catalog',
    'Checkout',
    'Order',
    'Payment',
    'Shipping',
    'Admin',
    'Legacy',
    'Agent',
  ].map((name) => ({ name })),
  components: {
    securitySchemes: {
      memberSession: {
        type: 'apiKey',
        in: 'cookie',
        name: 'chapterhouse_auth',
        description: 'Set automatically by login/register; never paste passwords/tokens into URLs.',
      },
    },
    schemas: {
      Address: address,
      Checkout: checkout,
      Policies: policies,
      Error: { type: 'object', properties: { error: { type: 'string' } } },
    },
  },
  paths: {},
};
const obj = (properties) => ({ type: 'object', properties });
const str = { type: 'string' };
const bool = { type: 'boolean' };
const integer = { type: 'integer' };
function operation(method, path, tag, summary, body, secured = false) {
  const params = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => ({
    name: m[1],
    in: 'path',
    required: true,
    schema: str,
  }));
  const result = {
    tags: [tag],
    summary,
    operationId: method + '_' + path.replace(/[^a-z0-9]/gi, '_'),
    parameters: params,
    responses: {
      200: {
        description: 'Successful result (all money in integer USD cents).',
        content: { 'application/json': { schema: { type: 'object' } } },
      },
      400: { description: 'Validation failure' },
      401: { description: 'Sign-in/signature required' },
      403: { description: 'Not permitted' },
      404: { description: 'Resource not found or not accessible' },
      409: { description: 'Stock/state/balance conflict' },
    },
  };
  if (method === 'post')
    result.responses[201] = { description: 'Resource created where applicable' };
  if (body)
    result.requestBody = { required: true, content: { 'application/json': { schema: body } } };
  if (secured) result.security = [{ memberSession: [] }];
  if (path.startsWith('/admin'))
    result.description = 'Administrator role required; enforced on the server.';
  openapi.paths[path] ??= {};
  openapi.paths[path][method] = result;
  return result;
}
operation('get', '/health', 'Catalog', 'API/database health');
operation(
  'get',
  '/commerce/bootstrap',
  'Member',
  'Visible stores, catalog entitlements, brands and current member',
);
operation('get', '/auth/me', 'Auth', 'Current member or null');
operation('post', '/auth/register', 'Auth', 'Register a customer; merge this guest bag', {
  type: 'object',
  required: ['name', 'email', 'password'],
  properties: {
    name: str,
    email: { type: 'string', format: 'email' },
    password: { type: 'string', format: 'password', minLength: 10, maxLength: 128 },
  },
});
operation('post', '/auth/login', 'Auth', 'Sign in and rotate session cookies', {
  type: 'object',
  required: ['email', 'password'],
  properties: {
    email: { type: 'string', format: 'email' },
    password: { type: 'string', format: 'password' },
  },
});
operation('post', '/auth/logout', 'Auth', 'Invalidate this login and rotate guest cookie');
for (const [method, path, summary] of [
  ['get', '/addresses', 'List own saved addresses'],
  ['post', '/addresses', 'Save own address'],
  ['put', '/addresses/{id}', 'Edit own address'],
  ['delete', '/addresses/{id}', 'Delete own address'],
])
  operation(
    method,
    path,
    'Member',
    summary,
    method === 'post' || method === 'put'
      ? { ...address, properties: { ...address.properties, label: str, isDefault: bool } }
      : null,
    true,
  );
const books = operation('get', '/books', 'Catalog', 'Search only entitled books');
books.parameters.push(
  ...['q', 'genre', 'sort', 'storeId', 'catalogId', 'brand', 'maxPrice', 'newOnly'].map((name) => ({
    name,
    in: 'query',
    schema: name === 'maxPrice' ? { type: 'number' } : str,
  })),
);
operation('get', '/books/{id}', 'Catalog', 'Read an entitled book');
operation('get', '/brands', 'Catalog', 'Browse publishers/brands');
operation('get', '/catalogs', 'Catalog', 'Browse accessible catalogs');
operation('get', '/books/{id}/related', 'Catalog', 'Related/upsell and cross-sell books');
const eta = operation('get', '/books/{id}/delivery', 'Shipping', 'Product tentative delivery date');
eta.parameters.push(
  { name: 'postalCode', in: 'query', schema: { type: 'string', example: '10001' } },
  { name: 'method', in: 'query', schema: { type: 'string', enum: ['standard', 'express'] } },
);
operation(
  'get',
  '/recommendations',
  'Catalog',
  'Recommendations based on paid order history; popularity fallback',
);
operation('get', '/session', 'Member', 'Hydrated current bag/wishlist');
operation(
  'put',
  '/cart/{id}',
  'Member',
  'Set quantity (zero removes)',
  obj({ quantity: { type: 'integer', minimum: 0, maximum: 5 } }),
);
operation('put', '/wishlist/{id}', 'Member', 'Save or unsave a title', obj({ saved: bool }));
operation('get', '/wallet', 'Member', 'Demo wallet/gift/points balance and ledger', null, true);
const ship = operation(
  'get',
  '/shipping/quote',
  'Shipping',
  'Destination and service-based demo shipping quote',
);
ship.parameters.push(
  ...['postalCode', 'method', 'storeId'].map((name) => ({ name, in: 'query', schema: str })),
);
operation(
  'post',
  '/checkout/quote',
  'Checkout',
  'Price books, selected address, shipping, coupon and points',
  { $ref: '#/components/schemas/Checkout' },
);
const place = operation(
  'post',
  '/checkout/orders',
  'Checkout',
  'Create unpaid order and stock/points hold',
  { $ref: '#/components/schemas/Checkout' },
);
place.parameters.push({
  name: 'Idempotency-Key',
  in: 'header',
  required: true,
  schema: { type: 'string', format: 'uuid' },
});
operation('get', '/account/orders', 'Order', 'Own order history across all lifecycle states');
operation(
  'get',
  '/account/orders/{id}',
  'Order',
  'Own order, payment, refund, shipments and return',
);
operation(
  'patch',
  '/account/orders/{id}',
  'Order',
  'Modify unpaid order items/address/payment choice',
  { $ref: '#/components/schemas/Checkout' },
);
operation(
  'post',
  '/account/orders/{id}/buy-again',
  'Order',
  'Re-add order with current stock/entitlement validation',
);
operation(
  'post',
  '/account/orders/{id}/cancel',
  'Order',
  'Cancel unshipped order within server-enforced policy window',
);
operation(
  'post',
  '/account/orders/{id}/returns',
  'Order',
  'Request a delivered-order return',
  obj({ reason: { type: 'string', minLength: 5, maxLength: 500 } }),
);
operation(
  'post',
  '/payments/{id}/confirm',
  'Payment',
  'Complete or decline a local sandbox payment',
  obj({ outcome: { type: 'string', enum: ['approved', 'declined'] } }),
);
const webhook = operation(
  'post',
  '/payments/webhook',
  'Payment',
  'Verify HMAC signature and apply an idempotent sandbox event',
  obj({
    id: str,
    intentId: str,
    amountCents: integer,
    currency: { type: 'string', enum: ['USD'] },
    outcome: { type: 'string', enum: ['approved', 'declined'] },
  }),
);
webhook.parameters.push({ name: 'X-Payment-Signature', in: 'header', required: true, schema: str });
operation('get', '/shipments/{id}', 'Shipping', 'Read only an owned order shipment');
operation(
  'get',
  '/admin/overview',
  'Admin',
  'Store/catalog/member/order/return administration data',
  null,
  true,
);
const store = obj({
  _id: str,
  name: str,
  description: str,
  active: bool,
  policies: { $ref: '#/components/schemas/Policies' },
});
operation('post', '/admin/stores', 'Admin', 'Create a store', store, true);
operation(
  'put',
  '/admin/stores/{id}',
  'Admin',
  'Edit store and policies',
  obj({
    name: str,
    description: str,
    active: bool,
    policies: { $ref: '#/components/schemas/Policies' },
  }),
  true,
);
operation(
  'post',
  '/admin/catalogs',
  'Admin',
  'Create a store catalog',
  obj({ _id: str, storeId: str, name: str, public: bool, active: bool }),
  true,
);
operation(
  'put',
  '/admin/catalogs/{id}',
  'Admin',
  'Edit catalog visibility and policy',
  obj({ storeId: str, name: str, public: bool, active: bool }),
  true,
);
const bookProperties = {
  title: str,
  author: str,
  genre: str,
  publisher: str,
  storeId: str,
  catalogId: str,
  priceCents: integer,
  stock: integer,
  description: str,
  pages: integer,
  coverId: str,
};
operation(
  'post',
  '/admin/books',
  'Admin',
  'Create a product using an original cover template',
  obj({ _id: str, ...bookProperties }),
  true,
);
operation('put', '/admin/books/{id}', 'Admin', 'Edit a product', obj(bookProperties), true);
operation(
  'put',
  '/admin/coupons/{code}',
  'Admin',
  'Create/edit a coupon',
  obj({
    percent: integer,
    minSubtotalCents: integer,
    maxDiscountCents: integer,
    active: bool,
    expiresAt: { type: 'string', format: 'date-time' },
  }),
  true,
);
operation(
  'patch',
  '/admin/members/{id}',
  'Admin',
  'Set role and explicit catalog entitlements',
  obj({
    role: { type: 'string', enum: ['customer', 'admin'] },
    entitlements: { type: 'array', items: str },
  }),
  true,
);
operation(
  'post',
  '/admin/shipments/{id}/advance',
  'Admin',
  'Simulate shipment dispatch/delivery',
  obj({ status: { type: 'string', enum: ['shipped', 'delivered'] } }),
  true,
);
operation(
  'post',
  '/admin/returns/{id}/receive',
  'Admin',
  'Receive return and issue one demo refund',
  null,
  true,
);
operation(
  'post',
  '/agent/chat',
  'Agent',
  'Read-only catalog/authorized history concierge',
  obj({
    message: str,
    history: {
      type: 'array',
      items: obj({ role: { type: 'string', enum: ['user', 'assistant'] }, content: str }),
    },
  }),
);
for (const [method, path, summary, body] of [
  ['post', '/orders', 'Legacy quick DEMO checkout (no payment)', address],
  ['get', '/orders', 'Legacy confirmed demo history'],
  ['get', '/orders/{id}', 'Legacy confirmed order lookup'],
]) {
  const o = operation(method, path, 'Legacy', summary, body);
  o.deprecated = true;
  if (method === 'post')
    o.parameters.push({
      name: 'Idempotency-Key',
      in: 'header',
      required: true,
      schema: { type: 'string', format: 'uuid' },
    });
}
export function mountSwagger(app) {
  app.get('/api/openapi.json', (req, res) => res.json(openapi));
  app.get('/api-docs', (req, res, next) => {
    if (req.path.endsWith('/')) return next();
    res.redirect('/api-docs/');
  });
  app.get('/api-docs/', (req, res) =>
    res
      .type('html')
      .send(
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chapterhouse API — Swagger</title><link rel="stylesheet" href="/api-docs/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="/api-docs/swagger-ui-bundle.js"></script><script src="/api-docs/init.js"></script></body></html>',
      ),
  );
  app.get('/api-docs/init.js', (req, res) =>
    res
      .type('application/javascript')
      .send(
        'window.addEventListener("load",()=>SwaggerUIBundle({url:"/api/openapi.json",dom_id:"#swagger-ui",withCredentials:true,validatorUrl:null,persistAuthorization:false}));',
      ),
  );
  app.use('/api-docs', express.static(swaggerDist.getAbsoluteFSPath(), { index: false }));
}

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from './helpers.js';

const DELIVERY = { name: 'Alice K.', phone: '+229 01 97 00 00 00', department: 'Littoral', commune: 'Cotonou', district: 'Fidjrossè', address: 'Rue 123, maison bleue', landmark: 'Près de la pharmacie', lat: 6.36, lng: 2.39 };
let t, admin, alice, bob;
before(async () => {
  t = await boot();
  admin = await t.login('boss'); alice = await t.login('alice'); bob = await t.login('bob');
});
after(async () => { await t.close(); });

const getProducts = async () => (await t.call('GET', '/api/products')).data;

test('auth : jeton Pi vérifié côté serveur, rôle admin depuis la configuration', async () => {
  assert.equal((await t.call('POST', '/api/auth/pi', { json: { accessToken: 'bad_token_value' } })).status, 401);
  assert.equal((await t.call('GET', '/api/me', { token: admin })).data.user.role, 'admin');
  assert.equal((await t.call('GET', '/api/me', { token: alice })).data.user.role, 'client');
  assert.equal((await t.call('GET', '/api/me')).status, 401);
});

test('catalogue public et droits admin', async () => {
  assert.ok((await t.call('GET', '/api/courses')).data.length >= 4);
  assert.ok((await getProducts()).length >= 5);
  assert.equal((await t.call('GET', '/api/admin/stats', { token: alice })).status, 403);
  assert.equal((await t.call('GET', '/api/admin/stats')).status, 401);
  assert.equal((await t.call('GET', '/api/admin/stats', { token: admin })).status, 200);
  assert.equal((await t.call('GET', '/api/settings/public')).data.appName, 'MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B');
});

test('commande boutique : stock réservé, paiement vérifié, idempotence, pas de double paiement', async () => {
  const scarf = (await getProducts()).find((p) => p.name.startsWith('Écharpe'));
  const stock0 = scarf.stockQty;
  const o = await t.call('POST', '/api/orders', { token: alice, json: { delivery: DELIVERY, items: [{ productId: scarf.id, qty: 2 }] } });
  assert.equal(o.status, 201);
  assert.equal(o.data.totalPi, scarf.pricePi * 2);
  assert.equal((await getProducts()).find((p) => p.id === scarf.id).stockQty, stock0 - 2);

  // un autre utilisateur ne voit pas la commande
  assert.equal((await t.call('GET', `/api/orders/${o.data.id}`, { token: bob })).status, 404);
  assert.equal((await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'order', id: o.data.id } })).status, 404);

  // le montant payé chez Pi doit être celui décidé par le serveur
  const wrongAmount = await t.pay(alice, 'alice', 'order', o.data.id, { amountOverride: 0.0001 });
  assert.equal(wrongAmount.approve.status, 400);

  // un paiement créé par bob avec la référence d'alice est refusé
  const intent = await t.call('POST', '/api/payments/intent', { token: alice, json: { kind: 'order', id: o.data.id } });
  const stolen = t.mock.create({ username: 'bob', amount: intent.data.amount, metadata: { paymentRef: intent.data.paymentRef } });
  assert.equal((await t.call('POST', '/api/payments/approve', { token: bob, json: { piPaymentId: stolen } })).status, 404);

  // le navigateur prétend avoir réussi sans transaction chez Pi : refusé
  const piId = t.mock.create({ username: 'alice', amount: intent.data.amount, metadata: { paymentRef: intent.data.paymentRef } });
  assert.equal((await t.call('POST', '/api/payments/approve', { token: alice, json: { piPaymentId: piId } })).status, 200);
  const fake = await t.call('POST', '/api/payments/complete', { token: alice, json: { piPaymentId: piId, txid: 'tx_forged_by_browser' } });
  assert.equal(fake.status, 400);
  assert.equal((await t.call('GET', `/api/orders/${o.data.id}`, { token: alice })).data.status, 'pending_payment');

  // vrai parcours
  const txid = t.mock.sign(piId);
  const done = await t.call('POST', '/api/payments/complete', { token: alice, json: { piPaymentId: piId, txid } });
  assert.equal(done.status, 200);
  const after1 = (await t.call('GET', `/api/orders/${o.data.id}`, { token: alice })).data;
  assert.equal(after1.status, 'confirmed');
  assert.equal(after1.paidPi, o.data.totalPi);
  // rappel en double : idempotent, pas de double crédit
  const again = await t.call('POST', '/api/payments/complete', { token: alice, json: { piPaymentId: piId, txid } });
  assert.equal(again.status, 200);
  assert.equal((await t.call('GET', `/api/orders/${o.data.id}`, { token: alice })).data.paidPi, o.data.totalPi);
  // la liste « mes commandes » fonctionne
  const mine = await t.call('GET', '/api/orders/mine', { token: alice });
  assert.equal(mine.status, 200);
  assert.ok(mine.data.some((x) => x.id === o.data.id));
  // plus rien à payer
  assert.equal((await t.call('POST', '/api/payments/intent', { token: alice, json: { kind: 'order', id: o.data.id } })).status, 409);
  const notifs = (await t.call('GET', '/api/notifications', { token: alice })).data;
  assert.ok(notifs.items.some((n) => n.type === 'payment_confirmed'));

  // l'atelier voit où livrer, puis suit la commande jusqu'à la livraison
  const adminOrder = (await t.call('GET', '/api/admin/orders', { token: admin })).data.find((x) => x.id === o.data.id);
  assert.equal(adminOrder.delivery.commune, 'Cotonou');
  assert.equal(adminOrder.delivery.phone, DELIVERY.phone);
  for (const st of ['in_production', 'ready', 'shipped', 'completed']) {
    assert.equal((await t.call('PATCH', `/api/admin/orders/${o.data.id}/status`, { token: admin, json: { status: st } })).status, 200, st);
  }
  assert.equal((await t.call('GET', `/api/orders/${o.data.id}`, { token: alice })).data.status, 'completed');
  assert.ok((await t.call('GET', '/api/notifications', { token: alice })).data.items.some((n) => n.type === 'order_shipped'));
  assert.equal((await t.call('PATCH', `/api/admin/orders/${o.data.id}/schedule`, { token: admin, json: { date: '2027-02-01' } })).status, 409); // pas une prestation
});

test('commande boutique : la localisation de livraison est obligatoire et valide', async () => {
  const hat = (await getProducts()).find((p) => p.name.startsWith('Chemin'));
  const items = [{ productId: hat.id, qty: 1 }];
  assert.equal((await t.call('POST', '/api/orders', { token: bob, json: { items } })).status, 400);
  assert.equal((await t.call('POST', '/api/orders', { token: bob, json: { items, delivery: { ...DELIVERY, department: 'Paris' } } })).status, 400);
  assert.equal((await t.call('POST', '/api/orders', { token: bob, json: { items, delivery: { ...DELIVERY, phone: 'abc' } } })).status, 400);
  assert.equal((await t.call('POST', '/api/orders', { token: bob, json: { items, delivery: { ...DELIVERY, address: '' } } })).status, 400);
  const ok = await t.call('POST', '/api/orders', { token: bob, json: { items, delivery: { ...DELIVERY, lat: null, lng: null } } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.delivery.department, 'Littoral');
  await t.call('POST', `/api/orders/${ok.data.id}/cancel`, { token: bob });
});

test('stock insuffisant, annulation et remise en stock', async () => {
  const bag = (await getProducts()).find((p) => p.name.startsWith('Sets'));
  const tooMany = await t.call('POST', '/api/orders', { token: bob, json: { delivery: DELIVERY, items: [{ productId: bag.id, qty: bag.stockQty + 1 }] } });
  assert.equal(tooMany.status, 409);
  const o = await t.call('POST', '/api/orders', { token: bob, json: { delivery: DELIVERY, items: [{ productId: bag.id, qty: 1 }] } });
  assert.equal((await getProducts()).find((p) => p.id === bag.id).stockQty, bag.stockQty - 1);
  assert.equal((await t.call('POST', `/api/orders/${o.data.id}/cancel`, { token: bob })).data.status, 'cancelled');
  assert.equal((await getProducts()).find((p) => p.id === bag.id).stockQty, bag.stockQty);
});

test('intent : une seule tentative ouverte (pas de doublon)', async () => {
  const hat = (await getProducts()).find((p) => p.name.startsWith('Chemin'));
  const o = await t.call('POST', '/api/orders', { token: bob, json: { delivery: DELIVERY, items: [{ productId: hat.id, qty: 1 }] } });
  const a = await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'order', id: o.data.id } });
  const b = await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'order', id: o.data.id } });
  assert.equal(a.data.paymentRef, b.data.paymentRef);
  const piId = t.mock.create({ username: 'bob', amount: a.data.amount, metadata: { paymentRef: a.data.paymentRef } });
  await t.call('POST', '/api/payments/approve', { token: bob, json: { piPaymentId: piId } });
  assert.equal((await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'order', id: o.data.id } })).status, 409);
  // l'utilisateur annule dans le portefeuille Pi
  assert.equal((await t.call('POST', '/api/payments/cancel', { token: bob, json: { piPaymentId: piId } })).status, 200);
  const retry = await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'order', id: o.data.id } });
  assert.equal(retry.status, 201);
  assert.notEqual(retry.data.paymentRef, a.data.paymentRef);
});

test('paiement incomplet : repris à la reconnexion (transaction déjà signée)', async () => {
  const hat = (await getProducts()).find((p) => p.name.startsWith('Chemin'));
  const o = await t.call('POST', '/api/orders', { token: alice, json: { delivery: DELIVERY, items: [{ productId: hat.id, qty: 1 }] } });
  const intent = await t.call('POST', '/api/payments/intent', { token: alice, json: { kind: 'order', id: o.data.id } });
  const piId = t.mock.create({ username: 'alice', amount: intent.data.amount, metadata: { paymentRef: intent.data.paymentRef } });
  await t.call('POST', '/api/payments/approve', { token: alice, json: { piPaymentId: piId } });
  t.mock.sign(piId); // l'app a planté avant /complete
  const r = await t.call('POST', '/api/payments/incomplete', { token: alice, json: { payment: { identifier: piId } } });
  assert.equal(r.data.resolved, 'completed');
  assert.equal((await t.call('GET', `/api/orders/${o.data.id}`, { token: alice })).data.status, 'confirmed');
});

test('devis : demande → proposition → acompte → fabrication → solde', async () => {
  const svc = (await t.call('GET', '/api/services')).data[0];
  const created = await t.call('POST', '/api/quotes', { token: alice, json: { serviceId: svc.id, description: 'Un pagne bleu et blanc de 2 mètres', quantity: 3, colors: 'bleu, blanc' } });
  assert.equal(created.status, 201);
  assert.equal(created.data.status, 'pending_fee'); // facturée : pas encore transmise à l'atelier
  assert.equal(created.data.feePi, 1);
  const qid = created.data.id;
  assert.equal((await t.call('GET', `/api/quotes/${qid}`, { token: bob })).status, 404);
  assert.equal((await t.call('GET', `/api/admin/quotes/${qid}`, { token: admin })).status, 404);
  assert.equal((await t.call('GET', '/api/admin/quotes', { token: admin })).data.length, 0);
  assert.equal((await t.call('POST', '/api/messages', { token: alice, json: { quoteId: qid, body: 'bonjour' } })).status, 400);
  const fee = await t.pay(alice, 'alice', 'quote_fee', qid);
  assert.equal(fee.intent.data.amount, 1);
  assert.equal(fee.complete.status, 200);
  assert.equal((await t.pay(alice, 'alice', 'quote_fee', qid)).intent.status, 409); // frais déjà réglés
  assert.equal((await t.call('GET', `/api/quotes/${qid}`, { token: alice })).data.status, 'new');
  assert.equal((await t.call('GET', '/api/admin/quotes', { token: admin })).data.length, 1);

  // l'ouverture par l'admin passe la demande « en cours d'étude »
  assert.equal((await t.call('GET', `/api/admin/quotes/${qid}`, { token: admin })).data.status, 'under_review');
  // le client ne peut pas accepter avant la proposition
  assert.equal((await t.call('POST', `/api/quotes/${qid}/respond`, { token: alice, json: { action: 'accept' } })).status, 409);
  assert.equal((await t.call('PUT', `/api/admin/quotes/${qid}/proposal`, { token: alice, json: { pricePi: 1, leadTimeDays: 1 } })).status, 403);
  const sent = await t.call('PUT', `/api/admin/quotes/${qid}/proposal`, { token: admin, json: { pricePi: 20, leadTimeDays: 14, conditions: 'Acompte 50 %', depositPercent: 50 } });
  assert.equal(sent.data.status, 'quote_sent');

  // demande de modification puis nouvelle proposition (modifiable tant que non accepté)
  assert.equal((await t.call('POST', `/api/quotes/${qid}/respond`, { token: alice, json: { action: 'revise', message: 'Moins cher ?' } })).data.status, 'under_review');
  const msgs = (await t.call('GET', `/api/messages?quoteId=${qid}`, { token: admin })).data;
  assert.equal(msgs[0].body, 'Moins cher ?');
  assert.equal((await t.call('POST', '/api/messages', { token: admin, json: { quoteId: qid, body: 'Voici un nouveau prix.' } })).status, 201);
  assert.equal((await t.call('POST', '/api/messages', { token: bob, json: { quoteId: qid, body: 'intrus' } })).status, 403);
  await t.call('PUT', `/api/admin/quotes/${qid}/proposal`, { token: admin, json: { pricePi: 18, leadTimeDays: 14, conditions: 'Acompte 50 %', depositPercent: 50 } });

  const acc = await t.call('POST', `/api/quotes/${qid}/respond`, { token: alice, json: { action: 'accept' } });
  assert.equal(acc.data.status, 'quote_accepted');
  const orderId = acc.data.orderId;
  assert.ok(orderId);
  // un devis accepté n'est plus modifiable ; une demande de devis n'est pas une commande payée
  assert.equal((await t.call('PUT', `/api/admin/quotes/${qid}/proposal`, { token: admin, json: { pricePi: 1, leadTimeDays: 1 } })).status, 409);
  let order = (await t.call('GET', `/api/orders/${orderId}`, { token: alice })).data;
  assert.equal(order.status, 'pending_payment');
  assert.equal(order.depositPi, 9);
  assert.equal((await t.call('PATCH', `/api/admin/orders/${orderId}/status`, { token: admin, json: { status: 'in_production' } })).status, 409);

  const dep = await t.pay(alice, 'alice', 'order', orderId);
  assert.equal(dep.complete.status, 200);
  assert.equal(dep.intent.data.amount, 9);
  order = (await t.call('GET', `/api/orders/${orderId}`, { token: alice })).data;
  assert.equal(order.status, 'confirmed'); assert.equal(order.paidPi, 9);
  assert.equal((await t.call('GET', `/api/quotes/${qid}`, { token: alice })).data.status, 'order_confirmed');

  // l'atelier programme la prestation, le client est prévenu
  assert.equal((await t.call('PATCH', `/api/admin/orders/${orderId}/schedule`, { token: admin, json: { date: 'pas-une-date' } })).status, 400);
  assert.equal((await t.call('PATCH', `/api/admin/orders/${orderId}/schedule`, { token: admin, json: { date: '2027-02-01', note: 'Passage à l\'atelier' } })).status, 200);
  const sch = (await t.call('GET', `/api/quotes/${qid}`, { token: alice })).data;
  assert.ok(String(sch.scheduledFor).startsWith('2027-02-01'));
  assert.ok((await t.call('GET', '/api/notifications', { token: alice })).data.items.some((n) => n.type === 'service_scheduled'));

  assert.equal((await t.call('PATCH', `/api/admin/orders/${orderId}/status`, { token: admin, json: { status: 'in_production' } })).status, 200);
  assert.equal((await t.call('GET', `/api/quotes/${qid}`, { token: alice })).data.status, 'in_production');
  await t.call('PATCH', `/api/admin/orders/${orderId}/status`, { token: admin, json: { status: 'ready' } });

  const bal = await t.pay(alice, 'alice', 'order', orderId);
  assert.equal(bal.intent.data.amount, 9); // solde
  assert.equal(bal.complete.status, 200);
  assert.equal((await t.call('GET', `/api/orders/${orderId}`, { token: alice })).data.paidPi, 18);
  assert.equal((await t.call('POST', '/api/payments/intent', { token: alice, json: { kind: 'order', id: orderId } })).status, 409);
  await t.call('PATCH', `/api/admin/orders/${orderId}/status`, { token: admin, json: { status: 'completed' } });
  assert.equal((await t.call('GET', `/api/quotes/${qid}`, { token: alice })).data.status, 'delivered');
});

test('formations : inscription payante, gratuite, places limitées, formateur', async () => {
  const courses = (await t.call('GET', '/api/courses')).data;
  const paid = courses.find((c) => c.pricePi > 0);
  const free = courses.find((c) => c.pricePi === 0);
  const e = await t.call('POST', '/api/enrollments', { token: alice, json: { courseId: paid.id } });
  assert.equal(e.status, 201); assert.equal(e.data.status, 'pending_payment');
  assert.equal((await t.call('POST', '/api/enrollments', { token: alice, json: { courseId: paid.id } })).data.id, e.data.id); // reprise
  const p = await t.pay(alice, 'alice', 'enrollment', e.data.id);
  assert.equal(p.complete.status, 200);
  assert.equal((await t.call('GET', '/api/enrollments/mine', { token: alice })).data.find((x) => x.id === e.data.id).status, 'confirmed');
  assert.equal((await t.call('POST', '/api/enrollments', { token: alice, json: { courseId: paid.id } })).status, 409);

  const f = await t.call('POST', '/api/enrollments', { token: bob, json: { courseId: free.id, message: 'Hâte !' } });
  assert.equal(f.data.status, 'pending');
  assert.equal((await t.call('POST', '/api/payments/intent', { token: bob, json: { kind: 'enrollment', id: f.data.id } })).status, 409);
  assert.equal((await t.call('PATCH', `/api/admin/enrollments/${f.data.id}`, { token: bob, json: { status: 'confirmed' } })).status, 403);
  assert.equal((await t.call('PATCH', `/api/admin/enrollments/${f.data.id}`, { token: admin, json: { status: 'confirmed' } })).status, 200);

  // places limitées
  const small = await t.call('POST', '/api/admin/courses', { token: admin, json: { title: 'Atelier test', seats: 1, pricePi: 0, published: true, images: [] } });
  assert.equal(small.status, 201);
  assert.equal((await t.call('POST', '/api/enrollments', { token: alice, json: { courseId: small.data.id } })).status, 201);
  assert.equal((await t.call('POST', '/api/enrollments', { token: bob, json: { courseId: small.data.id } })).data.error, 'Cette formation est complète.');

  // formateur : ne voit et ne modifie que ses formations
  const carl = await t.login('carl');
  const carlId = (await t.call('GET', '/api/me', { token: carl })).data.user.id;
  await t.call('PATCH', `/api/admin/users/${carlId}`, { token: admin, json: { role: 'trainer' } });
  assert.equal((await t.call('GET', '/api/admin/courses', { token: carl })).data.length, 0);
  const mine = await t.call('POST', '/api/admin/courses', { token: carl, json: { title: 'Cours de Carl', trainerId: null, published: true, images: [] } });
  assert.equal(mine.data.trainerId, carlId);
  assert.equal((await t.call('PATCH', `/api/admin/courses/${small.data.id}`, { token: carl, json: { seats: 99 } })).status, 404);
  assert.equal((await t.call('GET', '/api/admin/products', { token: carl })).status, 403);
  // l'admin ne peut pas modifier son propre rôle
  const adminId = (await t.call('GET', '/api/me', { token: admin })).data.user.id;
  assert.equal((await t.call('PATCH', `/api/admin/users/${adminId}`, { token: admin, json: { role: 'client' } })).status, 403);
});

test('administration : produits, validation, suppression, statistiques, paramètres', async () => {
  assert.equal((await t.call('POST', '/api/admin/products', { token: admin, json: { name: 'x', pricePi: -1 } })).status, 400);
  const p = await t.call('POST', '/api/admin/products', { token: admin, json: { name: 'Écharpe test', pricePi: 4, availability: 'in_stock', stockQty: 3, images: [], published: true } });
  assert.equal(p.status, 201);
  assert.equal((await t.call('PATCH', `/api/admin/products/${p.data.id}`, { token: admin, json: { images: ['javascript:alert(1)'] } })).status, 400);
  assert.equal((await t.call('PATCH', `/api/admin/products/${p.data.id}`, { token: admin, json: { pricePi: 5 } })).data.pricePi, 5);
  assert.equal((await t.call('DELETE', `/api/admin/products/${p.data.id}`, { token: admin })).status, 200);
  const s = (await t.call('GET', '/api/admin/stats', { token: admin })).data;
  assert.ok(s.revenuePi > 0 && s.confirmedPayments >= 4);
  assert.equal((await t.call('PUT', '/api/admin/settings', { token: admin, json: { appName: 'Nom Officiel' } })).data.appName, 'Nom Officiel');
  assert.equal((await t.call('GET', '/api/settings/public')).data.appName, 'Nom Officiel');
  assert.ok((await t.call('GET', '/api/admin/audit', { token: admin })).data.length > 0);
});

test('marketing : carrousel et promotions gérés par l\'administrateur', async () => {
  const promos0 = (await t.call('GET', '/api/promotions')).data.length;
  assert.ok(promos0 >= 5, 'le carrousel de départ est rempli');
  assert.equal((await t.call('POST', '/api/admin/promotions', { token: alice, json: { title: 'x' } })).status, 403);
  assert.equal((await t.call('POST', '/api/admin/promotions', { token: admin, json: { title: 'Piège', link: 'javascript:alert(1)' } })).status, 400);
  const a = await t.call('POST', '/api/admin/promotions', { token: admin, json: { title: 'Soldes de saison', kind: 'carousel', link: '/shop', ctaLabel: 'Voir', images: [], published: true } });
  assert.equal(a.status, 201);
  const old = await t.call('POST', '/api/admin/promotions', { token: admin, json: { title: 'Offre terminée', kind: 'promo', endsAt: '2020-01-01', images: [], published: true } });
  const hidden = await t.call('POST', '/api/admin/promotions', { token: admin, json: { title: 'Brouillon', kind: 'news', images: [], published: false } });
  const pub = (await t.call('GET', '/api/promotions')).data;
  assert.equal(pub.length, promos0 + 1);
  assert.ok(pub.some((x) => x.title === 'Soldes de saison' && x.kind === 'carousel'));
  assert.ok(!pub.some((x) => x.title === 'Offre terminée' || x.title === 'Brouillon'));
  assert.equal((await t.call('DELETE', `/api/admin/promotions/${hidden.data.id}`, { token: admin })).status, 200);
  assert.equal((await t.call('DELETE', `/api/admin/promotions/${old.data.id}`, { token: admin })).status, 200);
});

test('frais de demande de devis : réglable, 0 = gratuit', async () => {
  assert.equal((await t.call('PUT', '/api/admin/settings', { token: admin, json: { quoteFeePi: 'abc' } })).status, 400);
  assert.equal((await t.call('PUT', '/api/admin/settings', { token: admin, json: { quoteFeePi: '0' } })).status, 200);
  const free = await t.call('POST', '/api/quotes', { token: bob, json: { description: 'Une écharpe en laine bleue', quantity: 1 } });
  assert.equal(free.data.status, 'new');
  assert.equal((await t.call('PUT', '/api/admin/settings', { token: admin, json: { quoteFeePi: '2,5' } })).status, 200);
  const paid = await t.call('POST', '/api/quotes', { token: bob, json: { description: 'Une écharpe en laine rouge', quantity: 1 } });
  assert.equal(paid.data.feePi, 2.5);
  assert.equal((await t.call('POST', `/api/quotes/${paid.data.id}/cancel`, { token: bob })).data.status, 'cancelled');
  await t.call('PUT', '/api/admin/settings', { token: admin, json: { quoteFeePi: '1' } });
});

test('téléversement : seules les vraies images sont acceptées', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==', 'base64');
  const mk = (buf, name, type) => { const f = new FormData(); f.append('files', new Blob([buf], { type }), name); return f; };
  const ok = await t.call('POST', '/api/uploads', { token: alice, form: mk(png, 'a.png', 'image/png') });
  assert.equal(ok.status, 201);
  const file = await fetch(t.base + ok.data[0].url);
  assert.equal(file.headers.get('content-type'), 'image/png');
  assert.equal((await t.call('POST', '/api/uploads', { token: alice, form: mk(Buffer.from('<script>alert(1)</script>'), 'x.png', 'image/png') })).status, 400);
  assert.equal((await t.call('POST', '/api/uploads', { form: mk(png, 'a.png', 'image/png') })).status, 401);
});

test('catalogue de départ : aucune fiche sans photo, chargé une seule fois, modifiable par l\'administrateur', async () => {
  const { seedCatalogue, PRODUCTS, SERVICES, COURSES, PROMOS } = await import('../src/db/catalogue.js');
  const lists = await Promise.all(['/api/products', '/api/services', '/api/courses', '/api/promotions'].map((u) => t.call('GET', u)));
  const expected = [PRODUCTS.map((x) => x[0]), SERVICES.map((x) => x[0]), COURSES.map((x) => x[0]), PROMOS.map((x) => x[0])];
  lists.forEach((r, i) => {
    assert.equal(r.status, 200);
    for (const name of expected[i]) {
      const x = r.data.find((y) => (y.name || y.title) === name);
      assert.ok(x, `fiche absente : ${name}`);
      assert.ok(x.images?.length > 0 && x.images[0].startsWith('/catalogue/'), `photo manquante : ${name}`);
    }
  });
  assert.equal(await seedCatalogue(), false); // ne recharge jamais par-dessus les modifications
  const prod = lists[0].data.find((p) => p.name === PRODUCTS[0][0]);
  const up = await t.call('PATCH', `/api/admin/products/${prod.id}`, { token: admin, json: { pricePi: 99, images: ['/api/files/00000000-0000-0000-0000-000000000000', ...prod.images] } });
  assert.equal(up.status, 200);
  const after = (await getProducts()).find((p) => p.id === prod.id);
  assert.equal(after.pricePi, 99);
  assert.equal(after.images.length, prod.images.length + 1);
  assert.equal((await t.call('PATCH', `/api/admin/products/${prod.id}`, { token: alice, json: { pricePi: 1 } })).status, 403);
});

test('sans connexion Pi : aucune donnée du catalogue, avec connexion : tout s\'affiche', async () => {
  for (const u of ['/api/products', '/api/courses', '/api/services', '/api/promotions', '/api/categories', '/api/testimonials', '/api/products/inexistant']) {
    const r = await t.call('GET', u, { anon: true });
    assert.equal(r.status, 401, u);
  }
  assert.equal((await t.call('GET', '/api/health', { anon: true })).status, 200);
  assert.equal((await t.call('GET', '/api/settings/public', { anon: true })).status, 200); // nom et logo pour la page de bienvenue
  assert.equal((await t.call('GET', '/api/products')).status, 200);
});

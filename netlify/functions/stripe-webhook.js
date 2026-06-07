const Stripe = require('stripe');
const { json, upsert } = require('./_shared');

function unixToIso(v) {
  return v ? new Date(v * 1000).toISOString() : null;
}

async function saveSubscription(stripe, subscription, fallbackEmail = '') {
  let email = fallbackEmail || '';
  let customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id;
  if (!email && customerId) {
    try {
      const customer = await stripe.customers.retrieve(customerId);
      email = customer.email || '';
      await upsert('btc_paid_customers', [{ email: email.toLowerCase(), stripe_customer_id: customerId, updated_at: new Date().toISOString() }], 'email');
    } catch {}
  }
  if (!email) return;
  await upsert('btc_paid_subscriptions', [{
    email: email.toLowerCase(),
    stripe_customer_id: customerId || null,
    stripe_subscription_id: subscription.id,
    status: subscription.status,
    trial_start: unixToIso(subscription.trial_start),
    trial_end: unixToIso(subscription.trial_end),
    current_period_start: unixToIso(subscription.current_period_start),
    current_period_end: unixToIso(subscription.current_period_end),
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    updated_at: new Date().toISOString(),
  }], 'stripe_subscription_id');
}

exports.handler = async function (event) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeKey || !webhookSecret) return json(500, { error: 'Missing Stripe webhook env vars' });
  const stripe = new Stripe(stripeKey, { apiVersion: '2024-06-20' });
  let stripeEvent;
  try {
    const signature = event.headers['stripe-signature'];
    stripeEvent = stripe.webhooks.constructEvent(event.body, signature, webhookSecret);
  } catch (err) {
    return json(400, { error: `Webhook signature failed: ${err.message}` });
  }
  try {
    const obj = stripeEvent.data.object;
    if (stripeEvent.type === 'checkout.session.completed') {
      const email = String(obj.customer_details?.email || obj.customer_email || '').toLowerCase();
      if (email) {
        await upsert('btc_paid_customers', [{ email, stripe_customer_id: obj.customer || null, updated_at: new Date().toISOString() }], 'email');
      }
      if (obj.subscription) {
        const sub = await stripe.subscriptions.retrieve(obj.subscription);
        await saveSubscription(stripe, sub, email);
      }
    }
    if (['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'].includes(stripeEvent.type)) {
      await saveSubscription(stripe, obj);
    }
    return json(200, { received: true });
  } catch (err) {
    return json(500, { error: err.message || 'Webhook handling failed' });
  }
};

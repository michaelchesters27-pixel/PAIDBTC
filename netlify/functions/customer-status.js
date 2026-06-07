const { json, verifyUserFromBearer, activeAccessForEmail } = require('./_shared');

exports.handler = async function (event) {
  try {
    const user = await verifyUserFromBearer(event.headers.authorization || '');
    if (!user?.email) return json(401, { active: false, message: 'Not logged in.' });
    const sub = await activeAccessForEmail(user.email);
    if (!sub) return json(200, { active: false, email: user.email, message: 'No active subscription found for this email.' });
    return json(200, { active: true, email: user.email, subscription: sub });
  } catch (err) {
    return json(500, { active: false, error: err.message });
  }
};

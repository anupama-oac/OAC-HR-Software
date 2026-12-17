const crypto = require('crypto');
const { Op } = require('sequelize');
const SsoTicket = require('../models/ssoTicket');
const { User, UserPosition } = require('../models');

exports.createTicket = async (req, res) => {
  try {
    const secret = process.env.LEEDS_SSO_REDEEM_SECRET;
    if (!secret || secret.length < 32) {
      return res.status(503).json({ message: 'LeedsWebapp SSO is not configured.' });
    }
    const user = req.user;
    if (!user?.id || !user?.empNo || !user?.email) {
      return res.status(401).json({ message: 'AeroHR user identity is incomplete.' });
    }
    const code = crypto.randomBytes(32).toString('base64url');
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + 60_000);
    await SsoTicket.destroy({ where: { expiresAt: { [Op.lt]: new Date() } } });
    await SsoTicket.create({ codeHash, userId: user.id, expiresAt });
    return res.json({ code, expiresAt });
  } catch (error) {
    console.error('Could not create LeedsWebapp SSO ticket:', error.message);
    return res.status(500).json({ message: 'Could not start LeedsWebapp sign-in.' });
  }
};

exports.redeemTicket = async (req, res) => {
  try {
    const configuredSecret = process.env.LEEDS_SSO_REDEEM_SECRET;
    const suppliedSecret = req.get('x-leeds-sso-secret') || '';
    if (!configuredSecret || configuredSecret.length < 32 || suppliedSecret.length !== configuredSecret.length ||
        !crypto.timingSafeEqual(Buffer.from(suppliedSecret), Buffer.from(configuredSecret))) {
      return res.status(401).json({ message: 'Unauthorized SSO exchange.' });
    }
    const code = String(req.body?.code || '');
    if (!/^[A-Za-z0-9_-]{40,50}$/.test(code)) return res.status(400).json({ message: 'Invalid SSO code.' });
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const now = new Date();
    const [consumed] = await SsoTicket.update({ usedAt: now }, {
      where: { codeHash, usedAt: null, expiresAt: { [Op.gt]: now } }
    });
    if (!consumed) return res.status(401).json({ message: 'SSO code has expired or was already used.' });
    const ticket = await SsoTicket.findByPk(codeHash);
    const user = ticket && await User.findByPk(ticket.userId);
    if (!user || !user.status || user.separated) return res.status(401).json({ message: 'AeroHR account is inactive.' });
    const position = await UserPosition.findOne({ where: { userId: user.id } });
    return res.json({ empNo: user.empNo, email: String(position?.officialMailId || user.email).trim().toLowerCase() });
  } catch (error) {
    console.error('Could not redeem LeedsWebapp SSO ticket:', error.message);
    return res.status(500).json({ message: 'Could not complete SSO exchange.' });
  }
};

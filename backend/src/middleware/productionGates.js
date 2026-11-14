export function requireSandboxWallet(req, res, next) {
  if (process.env.NODE_ENV !== 'production' && process.env.DEMO_MODE === 'true') return next();
  return res.status(404).json({
    code: 'SANDBOX_WALLET_UNAVAILABLE',
    message: 'Sandbox wallet tools are available only in non-production environments.',
  });
}

export function requireInternalWalletCredits(req, res, next) {
  const enabled = process.env.NODE_ENV === 'production'
    ? process.env.INTERNAL_WALLET_CREDITS_ENABLED === 'true'
    : process.env.DEMO_MODE === 'true';
  if (enabled) return next();
  return res.status(404).json({
    code: 'WALLET_CREDITING_UNAVAILABLE',
    message: 'Administrative wallet crediting is disabled.',
  });
}

export function requireApprovedProductionContent(req, res, next) {
  if (process.env.NODE_ENV !== 'production' || process.env.PRODUCTION_CONTENT_APPROVED === 'true') return next();
  return res.status(503).json({
    code: 'PRODUCTION_CONTENT_NOT_APPROVED',
    message: 'Production giveaway content has not been approved and configured.',
  });
}

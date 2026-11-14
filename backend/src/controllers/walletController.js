import { getWalletSnapshot } from '../services/walletService.js';

export async function getWallet(req, res, next) {
  try {
    return res.json(await getWalletSnapshot(req.user, req.requestId));
  } catch (error) {
    return next(error);
  }
}

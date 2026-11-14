import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';
import FraudEvent from '../models/FraudEvent.js';
import { fraudReviewSchema } from '../validators/schemas.js';
import { maskUserId } from '../services/security.js';

export async function listAdminFraudEvents(req, res, next) {
  try {
    const events = await FraudEvent.find()
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('giveawayId', 'title eventId')
      .select('userId giveawayId riskScore reason signals action reviewStatus reviewedAt requestId createdAt');
    return res.json({
      events: events.map((event) => ({
        id: event.id,
        userId: event.userId ? maskUserId(event.userId) : 'Unknown account',
        giveaway: event.giveawayId?.title ?? 'Removed giveaway',
        eventId: event.giveawayId?.eventId ?? null,
        riskScore: event.riskScore,
        reason: event.reason,
        signals: event.signals,
        action: event.action,
        reviewStatus: event.reviewStatus,
        reviewedAt: event.reviewedAt,
        requestId: event.requestId,
        createdAt: event.createdAt,
      })),
    });
  } catch (error) {
    return next(error);
  }
}

export async function reviewAdminFraudEvent(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.eventId)) {
      return res.status(404).json({ code: 'FRAUD_EVENT_NOT_FOUND', message: 'This review item could not be found.' });
    }
    const { status } = fraudReviewSchema.parse(req.body);
    const event = await FraudEvent.findByIdAndUpdate(
      req.params.eventId,
      { $set: { reviewStatus: status, reviewedBy: req.user.id, reviewedAt: new Date() } },
      { new: true, runValidators: true },
    );
    if (!event) return res.status(404).json({ code: 'FRAUD_EVENT_NOT_FOUND', message: 'This review item could not be found.' });
    await AuditLog.create({
      userId: req.user.id,
      action: 'FRAUD_EVENT_REVIEWED',
      giveawayId: event.giveawayId,
      result: status,
      requestId: req.requestId,
    });
    return res.json({ event: { id: event.id, reviewStatus: event.reviewStatus, reviewedAt: event.reviewedAt } });
  } catch (error) {
    return next(error);
  }
}

const express = require('express');
const { body, validationResult } = require('express-validator');
const Payment = require('../models/Payment');
const Purchase = require('../models/Purchase');
const { authenticateToken } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(authenticateToken);

// @route   POST /api/payments
// @desc    Créer un nouveau paiement
// @access  Private
router.post('/', [
  body('purchaseId').isMongoId().withMessage('ID d\'achat invalide'),
  body('methodePaiement').isIn(['orange_money', 'mobile_money', 'carte_bancaire']).withMessage('Méthode de paiement invalide'),
  body('montant').isFloat({ min: 0.01 }).withMessage('Le montant doit être supérieur à 0'),
  body('devise').isIn(['XOF', 'EUR', 'USD']).withMessage('Devise invalide'),
  body('detailsPaiement').optional().isObject().withMessage('Détails de paiement invalides')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { purchaseId, methodePaiement, montant, devise, detailsPaiement } = req.body;

  // Vérifier que l'achat existe et appartient à l'utilisateur
  const purchase = await Purchase.findOne({
    _id: purchaseId,
    utilisateur: req.user.id
  });

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé'
    });
  }

  // Vérifier que l'achat n'a pas déjà été payé
  if (purchase.statutPaiement === 'complete') {
    return res.status(400).json({
      success: false,
      message: 'Cet achat a déjà été payé'
    });
  }

  // Générer la référence de paiement
  const referencePaiement = `PAY-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  
  // Créer le paiement
  const payment = await Payment.create({
    achat: purchaseId,
    utilisateur: req.user.id,
    methodePaiement,
    montant,
    devise,
    montantTotal: montant, // Initialiser le montant total
    referencePaiement, // Ajouter la référence générée
    statut: 'en_attente',
    detailsPaiement: detailsPaiement || {},
    metadata: {
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip
    },
    historique: [{
      action: 'creation',
      date: new Date(),
      details: 'Paiement créé',
      utilisateur: req.user.id
    }]
  });

  res.status(201).json({
      success: true,
    message: 'Paiement créé avec succès',
      data: {
      payment: {
        id: payment._id,
        montant: payment.montant,
        devise: payment.devise,
        statut: payment.statut,
        methodePaiement: payment.methodePaiement
      }
    }
  });
}));

// @route   POST /api/payments/:id/process
// @desc    Traiter un paiement
// @access  Private
router.post('/:id/process', [
  body('transactionId').notEmpty().withMessage('ID de transaction requis'),
  body('statut').isIn(['success', 'failed', 'pending']).withMessage('Statut invalide'),
  body('details').optional().isObject().withMessage('Détails invalides')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { transactionId, statut, details } = req.body;
  const payment = await Payment.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  });

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: 'Paiement non trouvé'
    });
  }

  // Mettre à jour le statut du paiement
  payment.statut = statut === 'success' ? 'complete' : (statut === 'failed' ? 'echoue' : 'en_cours');
  payment.transactionId = transactionId;
  payment.datePaiement = new Date();
  payment.details = { ...payment.details, ...details };

  await payment.save();

  // Si le paiement est réussi, mettre à jour l'achat
  if (statut === 'success') {
    const purchase = await Purchase.findById(payment.achat);
    if (purchase) {
      purchase.statutPaiement = 'complete';
      // Vérifier si le transactionId n'existe pas déjà
      const existingPurchase = await Purchase.findOne({ transactionId });
      if (!existingPurchase) {
        purchase.transactionId = transactionId;
      } else {
        // Générer un nouveau transactionId unique
        purchase.transactionId = `TXN${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      }
      purchase.paiement.datePaiement = new Date();
      await purchase.save();
    }
  }

  res.json({
    success: true,
    message: `Paiement ${statut === 'success' ? 'traité avec succès' : 'échoué'}`,
    data: {
      payment: {
        id: payment._id,
        statut: payment.statut,
        transactionId: payment.transactionId
      }
    }
  });
}));

// @route   GET /api/payments/:id/status
// @desc    Vérifier le statut d'un paiement
// @access  Private
router.get('/:id/status', asyncErrorHandler(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  });

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: 'Paiement non trouvé'
    });
  }

  res.json({
    success: true,
    data: {
      statut: payment.statut,
      montant: payment.montant,
      devise: payment.devise,
      methodePaiement: payment.methodePaiement,
      dateCreation: payment.createdAt,
      datePaiement: payment.datePaiement
    }
  });
}));

// @route   GET /api/payments/history
// @desc    Obtenir l'historique des paiements de l'utilisateur
// @access  Private
router.get('/history', asyncErrorHandler(async (req, res) => {
  const { page = 1, limit = 10, statut } = req.query;
  const skip = (page - 1) * limit;

  const filter = { utilisateur: req.user.id };
  if (statut) filter.statut = statut;

  const payments = await Payment.find(filter)
    .populate('achat', 'livre prix devise')
    .sort('-createdAt')
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Payment.countDocuments(filter);

  res.json({
    success: true,
    data: {
      payments,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   GET /api/payments/:id
// @desc    Obtenir les détails d'un paiement
// @access  Private
router.get('/:id', asyncErrorHandler(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  }).populate('achat', 'livre prix devise methodePaiement');

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: 'Paiement non trouvé'
    });
  }

  res.json({
    success: true,
    data: payment
  });
}));

// @route   POST /api/payments/:id/cancel
// @desc    Annuler un paiement
// @access  Private
router.post('/:id/cancel', asyncErrorHandler(async (req, res) => {
  const payment = await Payment.findOne({
    _id: req.params.id,
    utilisateur: req.user.id,
    statut: 'en_attente'
  });

  if (!payment) {
    return res.status(404).json({
      success: false,
      message: 'Paiement non trouvé ou non annulable'
    });
  }

  payment.statut = 'annule';
  payment.dateAnnulation = new Date();
  await payment.save();

  res.json({
    success: true,
    message: 'Paiement annulé avec succès'
  });
}));

// @route   GET /api/payments/stats/summary
// @desc    Obtenir un résumé des paiements de l'utilisateur
// @access  Private
router.get('/stats/summary', asyncErrorHandler(async (req, res) => {
  const stats = await Payment.aggregate([
    { $match: { utilisateur: req.user.id } },
    {
      $group: {
        _id: null,
        totalPayments: { $sum: 1 },
        totalAmount: { $sum: '$montant' },
        averageAmount: { $avg: '$montant' },
        successfulPayments: {
          $sum: { $cond: [{ $eq: ['$statut', 'complete'] }, 1, 0] }
        },
        failedPayments: {
          $sum: { $cond: [{ $eq: ['$statut', 'echoue'] }, 1, 0] }
        },
        pendingPayments: {
          $sum: { $cond: [{ $eq: ['$statut', 'en_attente'] }, 1, 0] }
        }
      }
    }
  ]);

  const monthlyStats = await Payment.aggregate([
    { $match: { utilisateur: req.user.id } },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' }
        },
        count: { $sum: 1 },
        total: { $sum: '$montant' }
      }
    },
    { $sort: { '_id.year': -1, '_id.month': -1 } },
    { $limit: 12 }
  ]);

  res.json({
    success: true,
    data: {
      summary: stats[0] || {
        totalPayments: 0,
        totalAmount: 0,
        averageAmount: 0,
        successfulPayments: 0,
        failedPayments: 0,
        pendingPayments: 0
      },
      monthlyStats
    }
  });
}));

module.exports = router; 
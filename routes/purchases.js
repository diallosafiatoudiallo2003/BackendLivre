const express = require('express');
const { body, validationResult } = require('express-validator');
const Purchase = require('../models/Purchase');
const Book = require('../models/Book');
const User = require('../models/User');
const { authenticateToken, checkBookOwnership } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');
const { sendTemplatedEmail } = require('../utils/sendEmail');

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(authenticateToken);

// @route   POST /api/purchases
// @desc    Créer un nouvel achat
// @access  Private
router.post('/', [
  body('bookId').isMongoId().withMessage('ID de livre invalide'),
  body('methodePaiement').isIn(['orange_money', 'mobile_money', 'carte_bancaire']).withMessage('Méthode de paiement invalide'),
  body('adresseLivraison').optional().isObject().withMessage('Adresse de livraison invalide'),
  body('adresseFacturation').optional().isObject().withMessage('Adresse de facturation invalide')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { bookId, methodePaiement, adresseLivraison, adresseFacturation } = req.body;

  // Vérifier que le livre existe et est disponible
  const book = await Book.findById(bookId);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  if (!book.estVisible || book.statut !== 'publie') {
    return res.status(400).json({
      success: false,
      message: 'Ce livre n\'est pas disponible à l\'achat'
    });
  }

  // Vérifier que l'utilisateur n'a pas déjà acheté ce livre
  const existingPurchase = await Purchase.findOne({
    utilisateur: req.user.id,
    livre: bookId,
    statutPaiement: { $in: ['complete', 'en_cours'] }
  });

  if (existingPurchase) {
    return res.status(400).json({
      success: false,
      message: 'Vous avez déjà acheté ce livre'
    });
  }

  // Calculer le prix final (avec promotions si applicable)
  const prixFinal = book.getPrixActuel();

  // Générer une référence de paiement unique
  const referencePaiement = `PUR-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Créer l'achat
  const purchase = await Purchase.create({
    utilisateur: req.user.id,
    livre: bookId,
    prix: prixFinal,
    devise: book.devise === 'GNF' ? 'XOF' : (book.devise || 'XOF'),
    methodePaiement,
    statutPaiement: 'en_attente',
    referencePaiement: referencePaiement,
    paiement: {
      montant: prixFinal,
      frais: 0,
      montantTotal: prixFinal
    },
    adresseLivraison: adresseLivraison || {},
    adresseFacturation: adresseFacturation || {},
    metadata: {
      userAgent: req.get('User-Agent'),
      ipAddress: req.ip
    }
  });

  // Générer un lien de paiement
  const paymentUrl = await generatePaymentUrl(purchase, methodePaiement);

  res.status(201).json({
    success: true,
    message: 'Achat créé avec succès',
    data: {
      purchase: {
        id: purchase._id,
        prix: purchase.prix,
        devise: purchase.devise,
        statutPaiement: purchase.statutPaiement,
        referencePaiement: purchase.referencePaiement
      },
      paymentUrl,
      book: {
        titre: book.titre,
        auteur: book.auteur,
        couverture: book.couverture
      }
    }
  });
}));

// @route   GET /api/purchases
// @desc    Obtenir tous les achats de l'utilisateur
// @access  Private
router.get('/', asyncErrorHandler(async (req, res) => {
  const { page = 1, limit = 10, status, sort = '-createdAt' } = req.query;
  const skip = (page - 1) * limit;

  const filter = { utilisateur: req.user.id };
  if (status) filter.statutPaiement = status;

  const purchases = await Purchase.find(filter)
    .populate('livre', 'titre auteur couverture.url prix devise')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Purchase.countDocuments(filter);

  res.json({
    success: true,
    data: {
      purchases,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   GET /api/purchases/:id
// @desc    Obtenir les détails d'un achat spécifique
// @access  Private
router.get('/:id', asyncErrorHandler(async (req, res) => {
  const purchase = await Purchase.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  }).populate('livre', 'titre auteur description couverture.url nombrePages');

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé'
    });
  }

  res.json({
    success: true,
    data: purchase
  });
}));

// @route   POST /api/purchases/:id/process-payment
// @desc    Traiter le paiement d'un achat
// @access  Private
router.post('/:id/process-payment', [
  body('transactionId').notEmpty().withMessage('ID de transaction requis'),
  body('paymentStatus').isIn(['success', 'failed', 'pending']).withMessage('Statut de paiement invalide')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { transactionId, paymentStatus } = req.body;
  const purchase = await Purchase.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  });

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé'
    });
  }

  if (purchase.statutPaiement === 'complete') {
    return res.status(400).json({
      success: false,
      message: 'Cet achat a déjà été payé'
    });
  }

  // Mettre à jour le statut du paiement
  purchase.statutPaiement = paymentStatus === 'success' ? 'complete' : 'echoue';
  purchase.transactionId = transactionId;
  purchase.paiement.datePaiement = new Date();

  if (paymentStatus === 'success') {
    // Ajouter le livre à la bibliothèque de l'utilisateur
    const user = await User.findById(req.user.id);
    await user.ajouterLivreBibliotheque(purchase.livre);

    // Incrémenter les ventes du livre
    const book = await Book.findById(purchase.livre);
    await book.incrementerVentes();

    // Envoyer un email de confirmation
    try {
      await sendTemplatedEmail(user, 'purchaseConfirmation', { purchase, book });
    } catch (error) {
      console.error('Erreur envoi email de confirmation:', error);
    }
  }

  await purchase.save();

  res.json({
    success: true,
    message: `Paiement ${paymentStatus === 'success' ? 'traité avec succès' : 'échoué'}`,
    data: {
      purchase: {
        id: purchase._id,
        statutPaiement: purchase.statutPaiement,
        transactionId: purchase.transactionId
      }
    }
  });
}));

// @route   POST /api/purchases/:id/cancel
// @desc    Annuler un achat
// @access  Private
router.post('/:id/cancel', asyncErrorHandler(async (req, res) => {
  const purchase = await Purchase.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  });

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé'
    });
  }

  if (purchase.statutPaiement === 'complete') {
    return res.status(400).json({
      success: false,
      message: 'Impossible d\'annuler un achat déjà payé'
    });
  }

  purchase.statutPaiement = 'annule';
  purchase.historiqueStatuts.push({
    statut: 'annule',
    date: new Date(),
    raison: 'Annulation par l\'utilisateur'
  });

  await purchase.save();

  res.json({
    success: true,
    message: 'Achat annulé avec succès'
  });
}));

// @route   POST /api/purchases/:id/refund
// @desc    Demander un remboursement
// @access  Private
router.post('/:id/refund', [
  body('reason').notEmpty().withMessage('Raison du remboursement requise')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { reason } = req.body;
  const purchase = await Purchase.findOne({
    _id: req.params.id,
    utilisateur: req.user.id
  });

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé'
    });
  }

  if (!purchase.peutEtreRembourse()) {
    return res.status(400).json({
      success: false,
      message: 'Ce achat ne peut pas être remboursé'
    });
  }

  await purchase.demanderRemboursement(reason);

  res.json({
    success: true,
    message: 'Demande de remboursement envoyée'
  });
}));

// @route   GET /api/purchases/:id/download-link
// @desc    Générer un lien de téléchargement sécurisé
// @access  Private
router.get('/:id/download-link', asyncErrorHandler(async (req, res) => {
  const purchase = await Purchase.findOne({
    _id: req.params.id,
    utilisateur: req.user.id,
    statutPaiement: 'complete'
  });

  if (!purchase) {
    return res.status(404).json({
      success: false,
      message: 'Achat non trouvé ou non payé'
    });
  }

  const downloadLink = await purchase.genererLienTelechargement();

  res.json({
    success: true,
    data: {
      downloadLink,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 heures
    }
  });
}));

// @route   GET /api/purchases/stats/summary
// @desc    Obtenir un résumé des achats de l'utilisateur
// @access  Private
router.get('/stats/summary', asyncErrorHandler(async (req, res) => {
  const stats = await Purchase.aggregate([
    { $match: { utilisateur: req.user.id } },
    {
      $group: {
        _id: null,
        totalPurchases: { $sum: 1 },
        totalSpent: { $sum: '$prix' },
        averagePurchase: { $avg: '$prix' },
        completedPurchases: {
          $sum: { $cond: [{ $eq: ['$statutPaiement', 'complete'] }, 1, 0] }
        },
        pendingPurchases: {
          $sum: { $cond: [{ $eq: ['$statutPaiement', 'en_attente'] }, 1, 0] }
        }
      }
    }
  ]);

  const monthlyStats = await Purchase.aggregate([
    { $match: { utilisateur: req.user.id } },
    {
      $group: {
        _id: {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' }
        },
        count: { $sum: 1 },
        total: { $sum: '$prix' }
      }
    },
    { $sort: { '_id.year': -1, '_id.month': -1 } },
    { $limit: 12 }
  ]);

  res.json({
    success: true,
    data: {
      summary: stats[0] || {
        totalPurchases: 0,
        totalSpent: 0,
        averagePurchase: 0,
        completedPurchases: 0,
        pendingPurchases: 0
      },
      monthlyStats
    }
  });
}));

// Fonction utilitaire pour générer un lien de paiement
async function generatePaymentUrl(purchase, methodePaiement) {
  const baseUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  
  switch (methodePaiement) {
    case 'orange_money':
      return `${baseUrl}/payment/orange-money?purchaseId=${purchase._id}&amount=${purchase.prix}&currency=${purchase.devise}`;
    
    case 'mobile_money':
      return `${baseUrl}/payment/mobile-money?purchaseId=${purchase._id}&amount=${purchase.prix}&currency=${purchase.devise}`;
    
    case 'carte_bancaire':
      return `${baseUrl}/payment/card?purchaseId=${purchase._id}&amount=${purchase.prix}&currency=${purchase.devise}`;
    
    default:
      throw new Error('Méthode de paiement non supportée');
  }
}

module.exports = router; 
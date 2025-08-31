const express = require('express');
const { body, validationResult } = require('express-validator');
const { sendTemplatedEmail } = require('../utils/sendEmail');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');
const User = require('../models/User');
const Purchase = require('../models/Purchase');
const Book = require('../models/Book');

const router = express.Router();

// @route   GET /api/reading-emails/debug-purchases/:userId/:bookId
// @desc    Debug: Vérifier les achats d'un utilisateur pour un livre
// @access  Admin only
router.get('/debug-purchases/:userId/:bookId', [
  authenticateToken,
  requireAdmin
], asyncErrorHandler(async (req, res) => {
  const { userId, bookId } = req.params;

  try {
    // Vérifier que l'utilisateur existe
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    // Vérifier que le livre existe
    const book = await Book.findById(bookId);
    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Livre non trouvé'
      });
    }

    // Trouver tous les achats de cet utilisateur pour ce livre
    const purchases = await Purchase.find({
      utilisateur: userId,
      livre: bookId
    }).populate('livre', 'titre auteur');

    // Vérifier si l'utilisateur a le livre dans sa bibliothèque
    const hasInLibrary = user.bibliotheque.some(item => 
      item.livre.toString() === bookId
    );

    res.json({
      success: true,
      data: {
        user: {
          id: user._id,
          nom: user.nom,
          prenom: user.prenom,
          email: user.email
        },
        book: {
          id: book._id,
          titre: book.titre,
          auteur: book.auteur
        },
        purchases: purchases.map(p => ({
          id: p._id,
          statutPaiement: p.statutPaiement,
          prix: p.prix,
          devise: p.devise,
          referencePaiement: p.referencePaiement,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt
        })),
        hasInLibrary,
        totalPurchases: purchases.length,
        completedPurchases: purchases.filter(p => p.statutPaiement === 'complete').length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la vérification des achats',
      error: error.message
    });
  }
}));

// @route   POST /api/reading-emails/send-reading-progress
// @desc    Envoyer un email de suivi de lecture à un utilisateur
// @access  Admin only
router.post('/send-reading-progress', [
  authenticateToken,
  requireAdmin,
  body('userId').isMongoId().withMessage('ID utilisateur invalide'),
  body('bookId').isMongoId().withMessage('ID livre invalide'),
  body('progressPercentage').isFloat({ min: 0, max: 100 }).withMessage('Pourcentage de progression invalide')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { userId, bookId, progressPercentage } = req.body;

  try {
    // Vérifier que l'utilisateur existe
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    // Vérifier que le livre existe
    const book = await Book.findById(bookId);
    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Livre non trouvé'
      });
    }

    // Vérifier que l'utilisateur a acheté ce livre
    const purchase = await Purchase.findOne({
      utilisateur: userId,
      livre: bookId,
      statutPaiement: 'complete'
    });

    if (!purchase) {
      return res.status(400).json({
        success: false,
        message: 'Cet utilisateur n\'a pas acheté ce livre'
      });
    }

    // Envoyer l'email de suivi de lecture
    await sendTemplatedEmail(user, 'readingProgress', {
      book,
      progressPercentage,
      purchase
    });

    res.json({
      success: true,
      message: 'Email de suivi de lecture envoyé avec succès',
      data: {
        user: {
          id: user._id,
          nom: user.nom,
          prenom: user.prenom,
          email: user.email
        },
        book: {
          id: book._id,
          titre: book.titre,
          auteur: book.auteur
        },
        progressPercentage
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l\'envoi de l\'email de suivi',
      error: error.message
    });
  }
}));

// @route   POST /api/reading-emails/fix-purchase-status
// @desc    Corriger le statut d'un achat et ajouter le livre à la bibliothèque
// @access  Admin only
router.post('/fix-purchase-status', [
  authenticateToken,
  requireAdmin,
  body('userId').isMongoId().withMessage('ID utilisateur invalide'),
  body('bookId').isMongoId().withMessage('ID livre invalide'),
  body('forceComplete').optional().isBoolean().withMessage('forceComplete doit être un booléen')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { userId, bookId, forceComplete = false } = req.body;

  try {
    // Vérifier que l'utilisateur existe
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    // Vérifier que le livre existe
    const book = await Book.findById(bookId);
    if (!book) {
      return res.status(404).json({
        success: false,
        message: 'Livre non trouvé'
      });
    }

    // Trouver l'achat le plus récent pour ce livre
    const purchase = await Purchase.findOne({
      utilisateur: userId,
      livre: bookId
    }).sort({ createdAt: -1 });

    if (!purchase) {
      return res.status(404).json({
        success: false,
        message: 'Aucun achat trouvé pour cet utilisateur et ce livre'
      });
    }

    let actions = [];

    // Si forceComplete est true, marquer l'achat comme complet
    if (forceComplete && purchase.statutPaiement !== 'complete') {
      purchase.statutPaiement = 'complete';
      purchase.paiement.datePaiement = new Date();
      await purchase.save();
      actions.push('Statut de paiement mis à jour vers "complete"');
    }

    // Vérifier si le livre est dans la bibliothèque
    const hasInLibrary = user.bibliotheque.some(item => 
      item.livre.toString() === bookId
    );

    // Si le livre n'est pas dans la bibliothèque, l'ajouter
    if (!hasInLibrary) {
      await user.ajouterLivreBibliotheque(bookId);
      actions.push('Livre ajouté à la bibliothèque');
    }

    // Incrémenter les ventes du livre si nécessaire
    if (purchase.statutPaiement === 'complete' && !hasInLibrary) {
      await book.incrementerVentes();
      actions.push('Ventes du livre incrémentées');
    }

    res.json({
      success: true,
      message: 'Statut d\'achat corrigé avec succès',
      data: {
        user: {
          id: user._id,
          nom: user.nom,
          prenom: user.prenom,
          email: user.email
        },
        book: {
          id: book._id,
          titre: book.titre,
          auteur: book.auteur
        },
        purchase: {
          id: purchase._id,
          statutPaiement: purchase.statutPaiement,
          referencePaiement: purchase.referencePaiement,
          createdAt: purchase.createdAt
        },
        actions,
        hasInLibrary: true
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la correction du statut d\'achat',
      error: error.message
    });
  }
}));

module.exports = router;

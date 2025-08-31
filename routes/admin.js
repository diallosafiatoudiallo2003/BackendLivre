const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const Book = require('../models/Book');
const Purchase = require('../models/Purchase');
const Review = require('../models/Review');
const { authenticateToken, requireAdmin, requireModerationPermission } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');
const { uploadConfigs, handleUploadError, cleanupFiles } = require('../middleware/upload');

const router = express.Router();

// Appliquer l'authentification admin à toutes les routes
router.use(authenticateToken);
router.use(requireAdmin);

// @route   GET /api/admin/dashboard
// @desc    Obtenir les statistiques du dashboard admin
// @access  Admin
router.get('/dashboard', asyncErrorHandler(async (req, res) => {
  // Statistiques des utilisateurs
  const userStats = await User.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        verifiedUsers: { $sum: { $cond: ['$emailVerifie', 1, 0] } },
        activeUsers: { $sum: { $cond: ['$estActif', 1, 0] } }
      }
    }
  ]);

  // Statistiques des livres
  const bookStats = await Book.aggregate([
    {
      $group: {
        _id: null,
        totalBooks: { $sum: 1 },
        approvedBooks: { $sum: { $cond: [{ $eq: ['$statut', 'approuve'] }, 1, 0] } },
        pendingBooks: { $sum: { $cond: [{ $eq: ['$statut', 'en_attente'] }, 1, 0] } },
        totalSales: { $sum: '$statistiques.ventes' },
        totalRevenue: { $sum: { $multiply: ['$prix', '$statistiques.ventes'] } }
      }
    }
  ]);

  // Statistiques des achats
  const purchaseStats = await Purchase.aggregate([
    {
      $group: {
        _id: null,
        totalPurchases: { $sum: 1 },
        completedPurchases: { $sum: { $cond: [{ $eq: ['$statutPaiement', 'complete'] }, 1, 0] } },
        totalRevenue: { $sum: { $cond: [{ $eq: ['$statutPaiement', 'complete'] }, '$prix', 0] } }
      }
    }
  ]);

  // Achats récents
  const recentPurchases = await Purchase.find()
    .populate('utilisateur', 'nom prenom email')
    .populate('livre', 'titre auteur')
    .sort({ createdAt: -1 })
    .limit(10);

  // Livres en attente de modération
  const pendingBooks = await Book.find({ statut: 'en_attente' })
    .populate('uploader', 'nom prenom email')
    .sort({ createdAt: -1 })
    .limit(10);

  res.json({
    success: true,
    data: {
      userStats: userStats[0] || { totalUsers: 0, verifiedUsers: 0, activeUsers: 0 },
      bookStats: bookStats[0] || { totalBooks: 0, approvedBooks: 0, pendingBooks: 0, totalSales: 0, totalRevenue: 0 },
      purchaseStats: purchaseStats[0] || { totalPurchases: 0, completedPurchases: 0, totalRevenue: 0 },
      recentPurchases,
      pendingBooks
    }
  });
}));

// @route   GET /api/admin/users
// @desc    Obtenir tous les utilisateurs avec pagination et filtres
// @access  Admin
router.get('/users', asyncErrorHandler(async (req, res) => {
  const { page = 1, limit = 20, role, status, search, sort = '-createdAt' } = req.query;
  const skip = (page - 1) * limit;

  const filter = {};
  if (role) filter.role = role;
  if (status === 'active') filter.estActif = true;
  if (status === 'inactive') filter.estActif = false;
  if (search) {
    filter.$or = [
      { nom: { $regex: search, $options: 'i' } },
      { prenom: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  const users = await User.find(filter)
    .select('-password -resetPasswordToken -resetPasswordExpire')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));

  const total = await User.countDocuments(filter);

  res.json({
    success: true,
    data: {
      users,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   PUT /api/admin/books/:id/approve
// @desc    Approuver un livre
// @access  Admin
router.put('/books/:id/approve', requireModerationPermission, asyncErrorHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);

  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  if (book.statut === 'approuve') {
    return res.status(400).json({
      success: false,
      message: 'Ce livre est déjà approuvé'
    });
  }

  book.statut = 'approuve';
  book.moderateur = req.user.id;
  book.dateModeration = new Date();
  await book.save();

  res.json({
    success: true,
    message: 'Livre approuvé avec succès',
    data: book
  });
}));

module.exports = router; 
const express = require('express');
const { body, validationResult } = require('express-validator');
const asyncHandler = require('express-async-handler');
const User = require('../models/User');
const { authenticateToken, authorize, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// @desc    Obtenir tous les utilisateurs (Admin seulement)
// @route   GET /api/users
// @access  Private/Admin
router.get('/', requireAdmin, asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const users = await User.find()
    .select('-password -emailVerificationToken -resetPasswordToken')
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 });

  const total = await User.countDocuments();

  res.json({
    success: true,
    count: users.length,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    },
    data: users
  });
}));

// @desc    Obtenir un utilisateur par ID
// @route   GET /api/users/:id
// @access  Private
router.get('/:id', authenticateToken, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .select('-password -emailVerificationToken -resetPasswordToken');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  // Vérifier que l'utilisateur peut voir ce profil
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  res.json({
    success: true,
    data: user
  });
}));

// @desc    Mettre à jour le profil utilisateur
// @route   PUT /api/users/:id
// @access  Private
router.put('/:id', [
  authenticateToken,
  body('nom').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Le nom doit contenir entre 2 et 50 caractères'),
  body('prenom').optional().trim().isLength({ min: 2, max: 50 }).withMessage('Le prénom doit contenir entre 2 et 50 caractères'),
  body('email').optional().isEmail().normalizeEmail().withMessage('Email invalide'),
  body('preferences.genres').optional().isArray().withMessage('Les genres doivent être un tableau'),
  body('preferences.langue').optional().isIn(['français', 'anglais', 'espagnol']).withMessage('Langue non supportée')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: errors.array()
    });
  }

  // Vérifier que l'utilisateur peut modifier ce profil
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  // Mettre à jour les champs autorisés
  const updateFields = ['nom', 'prenom', 'preferences'];
  updateFields.forEach(field => {
    if (req.body[field] !== undefined) {
      user[field] = req.body[field];
    }
  });

  // Seuls les admins peuvent changer l'email
  if (req.body.email && req.user.role === 'admin') {
    const emailExists = await User.findOne({ email: req.body.email, _id: { $ne: req.params.id } });
    if (emailExists) {
      return res.status(400).json({
        success: false,
        message: 'Cet email est déjà utilisé'
      });
    }
    user.email = req.body.email;
  }

  await user.save();

  res.json({
    success: true,
    message: 'Profil mis à jour avec succès',
    data: {
      id: user._id,
      nom: user.nom,
      prenom: user.prenom,
      email: user.email,
      role: user.role,
      avatar: user.avatar,
      preferences: user.preferences
    }
  });
}));

// @desc    Supprimer un utilisateur (Admin seulement)
// @route   DELETE /api/users/:id
// @access  Private/Admin
router.delete('/:id', requireAdmin, asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  // Empêcher la suppression de son propre compte
  if (req.user.id === req.params.id) {
    return res.status(400).json({
      success: false,
      message: 'Vous ne pouvez pas supprimer votre propre compte'
    });
  }

  await user.remove();

  res.json({
    success: true,
    message: 'Utilisateur supprimé avec succès'
  });
}));

// @desc    Obtenir la bibliothèque de l'utilisateur
// @route   GET /api/users/:id/bibliotheque
// @access  Private
router.get('/:id/bibliotheque', authenticateToken, asyncHandler(async (req, res) => {
  // Vérifier que l'utilisateur peut voir cette bibliothèque
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id)
    .populate({
      path: 'bibliotheque.livre',
      select: 'titre auteur couverture nombrePages statistiques'
    });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  res.json({
    success: true,
    data: {
      bibliotheque: user.bibliotheque,
      totalLivres: user.bibliotheque.length
    }
  });
}));

// @desc    Obtenir les favoris de l'utilisateur
// @route   GET /api/users/:id/favoris
// @access  Private
router.get('/:id/favoris', authenticateToken, asyncHandler(async (req, res) => {
  // Vérifier que l'utilisateur peut voir ces favoris
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id)
    .populate({
      path: 'favoris',
      select: 'titre auteur couverture prix statistiques'
    });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  res.json({
    success: true,
    data: {
      favoris: user.favoris,
      totalFavoris: user.favoris.length
    }
  });
}));

// @desc    Ajouter un livre aux favoris
// @route   POST /api/users/:id/favoris
// @access  Private
router.post('/:id/favoris', [
  authenticateToken,
  body('livreId').notEmpty().withMessage('ID du livre requis')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'ID du livre requis',
      errors: errors.array()
    });
  }

  // Vérifier que l'utilisateur peut modifier ses favoris
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  await user.ajouterFavori(req.body.livreId);

  res.json({
    success: true,
    message: 'Livre ajouté aux favoris'
  });
}));

// @desc    Retirer un livre des favoris
// @route   DELETE /api/users/:id/favoris/:livreId
// @access  Private
router.delete('/:id/favoris/:livreId', authenticateToken, asyncHandler(async (req, res) => {
  // Vérifier que l'utilisateur peut modifier ses favoris
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  await user.retirerFavori(req.params.livreId);

  res.json({
    success: true,
    message: 'Livre retiré des favoris'
  });
}));

// @desc    Mettre à jour la progression de lecture
// @route   PUT /api/users/:id/bibliotheque/:livreId/progression
// @access  Private
router.put('/:id/bibliotheque/:livreId/progression', [
  authenticateToken,
  body('progression').isFloat({ min: 0, max: 100 }).withMessage('La progression doit être entre 0 et 100'),
  body('dernierePage').isInt({ min: 1 }).withMessage('La dernière page doit être un nombre positif')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors: errors.array()
    });
  }

  // Vérifier que l'utilisateur peut modifier sa progression
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  try {
    await user.mettreAJourProgression(
      req.params.livreId,
      req.body.progression,
      req.body.dernierePage
    );

    res.json({
      success: true,
      message: 'Progression mise à jour'
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
}));

// @desc    Obtenir l'historique des achats
// @route   GET /api/users/:id/historique-achats
// @access  Private
router.get('/:id/historique-achats', authenticateToken, asyncHandler(async (req, res) => {
  // Vérifier que l'utilisateur peut voir cet historique
  if (req.user.role !== 'admin' && req.user.id !== req.params.id) {
    return res.status(403).json({
      success: false,
      message: 'Accès non autorisé'
    });
  }

  const user = await User.findById(req.params.id)
    .populate({
      path: 'historiqueAchats.livre',
      select: 'titre auteur couverture prix'
    });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  res.json({
    success: true,
    data: {
      historiqueAchats: user.historiqueAchats,
      totalAchats: user.historiqueAchats.length
    }
  });
}));

// @desc    Désactiver/Activer un utilisateur (Admin seulement)
// @route   PATCH /api/users/:id/status
// @access  Private/Admin
router.patch('/:id/status', [
  requireAdmin,
  body('isActive').isBoolean().withMessage('Le statut doit être un booléen')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Statut invalide',
      errors: errors.array()
    });
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'Utilisateur non trouvé'
    });
  }

  user.isActive = req.body.isActive;
  await user.save();

  res.json({
    success: true,
    message: `Utilisateur ${user.isActive ? 'activé' : 'désactivé'} avec succès`,
    data: {
      id: user._id,
      nom: user.nom,
      prenom: user.prenom,
      email: user.email,
      isActive: user.isActive
    }
  });
}));

module.exports = router; 
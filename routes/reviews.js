const express = require('express');
const { body, validationResult } = require('express-validator');
const Review = require('../models/Review');
const Book = require('../models/Book');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const { asyncErrorHandler } = require('../middleware/errorHandler');

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(authenticateToken);

// @route   POST /api/reviews
// @desc    Créer un nouvel avis
// @access  Private
router.post('/', [
  body('livre').isMongoId().withMessage('ID de livre invalide'),
  body('note').isInt({ min: 1, max: 5 }).withMessage('La note doit être comprise entre 1 et 5'),
  body('titre').isLength({ min: 1, max: 100 }).withMessage('Le titre doit contenir entre 1 et 100 caractères'),
  body('commentaire').isLength({ min: 1, max: 1000 }).withMessage('Le commentaire doit contenir entre 1 et 1000 caractères'),
  body('criteres.qualiteEcriture').optional().isInt({ min: 1, max: 5 }),
  body('criteres.originalite').optional().isInt({ min: 1, max: 5 }),
  body('criteres.rythme').optional().isInt({ min: 1, max: 5 }),
  body('criteres.personnages').optional().isInt({ min: 1, max: 5 }),
  body('criteres.intrigue').optional().isInt({ min: 1, max: 5 })
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { livre, note, titre, commentaire, criteres, metadata } = req.body;

  // Vérifier que le livre existe
  const book = await Book.findById(livre);
  if (!book) {
    return res.status(404).json({
      success: false,
      message: 'Livre non trouvé'
    });
  }

  // Vérifier que l'utilisateur n'a pas déjà laissé un avis pour ce livre
  const existingReview = await Review.findOne({
    livre,
    utilisateur: req.user.id
  });

  if (existingReview) {
    return res.status(400).json({
      success: false,
      message: 'Vous avez déjà laissé un avis pour ce livre'
    });
  }

  const review = await Review.create({
    utilisateur: req.user.id,
    livre,
    note,
    titre,
    commentaire,
    criteres,
    metadata: {
      ...metadata,
      plateforme: req.get('User-Agent')?.includes('Mobile') ? 'mobile' : 'web'
    }
  });

  await review.populate('utilisateur', 'nom prenom avatar');

  res.status(201).json({
    success: true,
    message: 'Avis créé avec succès',
    data: review
  });
}));

// @route   GET /api/reviews
// @desc    Obtenir tous les avis (avec filtres)
// @access  Private
router.get('/', asyncErrorHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 10, 
    livre, 
    utilisateur, 
    statut, 
    note,
    sort = '-createdAt' 
  } = req.query;
  
  const skip = (page - 1) * limit;
  const filter = {};

  if (livre) filter.livre = livre;
  if (utilisateur) filter.utilisateur = utilisateur;
  if (statut) filter.statut = statut;
  if (note) filter.note = parseInt(note);

  const reviews = await Review.find(filter)
    .populate('utilisateur', 'nom prenom avatar')
    .populate('livre', 'titre auteur couverture.url')
    .sort(sort)
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Review.countDocuments(filter);

  res.json({
    success: true,
    data: {
      reviews,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   GET /api/reviews/:id
// @desc    Obtenir un avis spécifique
// @access  Private
router.get('/:id', asyncErrorHandler(async (req, res) => {
  const review = await Review.findById(req.params.id)
    .populate('utilisateur', 'nom prenom avatar')
    .populate('livre', 'titre auteur couverture.url description');

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  res.json({
    success: true,
    data: review
  });
}));

// @route   PUT /api/reviews/:id
// @desc    Modifier un avis
// @access  Private
router.put('/:id', [
  body('note').optional().isInt({ min: 1, max: 5 }),
  body('titre').optional().isLength({ min: 1, max: 100 }),
  body('commentaire').optional().isLength({ min: 1, max: 1000 }),
  body('criteres.qualiteEcriture').optional().isInt({ min: 1, max: 5 }),
  body('criteres.originalite').optional().isInt({ min: 1, max: 5 }),
  body('criteres.rythme').optional().isInt({ min: 1, max: 5 }),
  body('criteres.personnages').optional().isInt({ min: 1, max: 5 }),
  body('criteres.intrigue').optional().isInt({ min: 1, max: 5 })
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  // Vérifier que l'utilisateur est le propriétaire de l'avis ou un admin
  if (review.utilisateur.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Vous n\'êtes pas autorisé à modifier cet avis'
    });
  }

  // Vérifier que l'avis n'est pas modéré
  if (review.statut === 'approuve' && req.user.role !== 'admin') {
    return res.status(400).json({
      success: false,
      message: 'Impossible de modifier un avis approuvé'
    });
  }

  const updatedReview = await Review.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  ).populate('utilisateur', 'nom prenom avatar');

  res.json({
    success: true,
    message: 'Avis modifié avec succès',
    data: updatedReview
  });
}));

// @route   DELETE /api/reviews/:id
// @desc    Supprimer un avis
// @access  Private
router.delete('/:id', asyncErrorHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  // Vérifier que l'utilisateur est le propriétaire de l'avis ou un admin
  if (review.utilisateur.toString() !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({
      success: false,
      message: 'Vous n\'êtes pas autorisé à supprimer cet avis'
    });
  }

  await Review.findByIdAndDelete(req.params.id);

  res.json({
    success: true,
    message: 'Avis supprimé avec succès'
  });
}));

// @route   POST /api/reviews/:id/like
// @desc    Ajouter un like à un avis
// @access  Private
router.post('/:id/like', asyncErrorHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  await review.ajouterLike(req.user.id);

  res.json({
    success: true,
    message: 'Like ajouté avec succès',
    data: {
      likes: review.likes.length,
      dislikes: review.dislikes.length
    }
  });
}));

// @route   POST /api/reviews/:id/dislike
// @desc    Ajouter un dislike à un avis
// @access  Private
router.post('/:id/dislike', asyncErrorHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  await review.ajouterDislike(req.user.id);

  res.json({
    success: true,
    message: 'Dislike ajouté avec succès',
    data: {
      likes: review.likes.length,
      dislikes: review.dislikes.length
    }
  });
}));

// @route   POST /api/reviews/:id/report
// @desc    Signaler un avis
// @access  Private
router.post('/:id/report', [
  body('raison').isIn(['inapproprié', 'spam', 'offensant', 'faux', 'autre']).withMessage('Raison de signalement invalide'),
  body('description').optional().isLength({ max: 500 }).withMessage('La description ne peut pas dépasser 500 caractères')
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { raison, description } = req.body;
  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  await review.signaler(req.user.id, raison, description);

  res.json({
    success: true,
    message: 'Avis signalé avec succès'
  });
}));

// @route   GET /api/reviews/book/:bookId
// @desc    Obtenir tous les avis d'un livre
// @access  Public
router.get('/book/:bookId', asyncErrorHandler(async (req, res) => {
  const { page = 1, limit = 10, sort = '-createdAt' } = req.query;
  const skip = (page - 1) * limit;

  const reviews = await Review.find({
    livre: req.params.bookId,
    statut: 'approuve'
  })
  .populate('utilisateur', 'nom prenom avatar')
  .sort(sort)
  .skip(skip)
  .limit(parseInt(limit));

  const total = await Review.countDocuments({
    livre: req.params.bookId,
    statut: 'approuve'
  });

  // Obtenir les statistiques du livre
  const stats = await Review.getStatistiquesLivre(req.params.bookId);

  res.json({
    success: true,
    data: {
      reviews,
      stats: stats[0] || {
        nombreAvis: 0,
        noteMoyenne: 0,
        distributionNotes: []
      },
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   GET /api/reviews/book/:bookId/stats
// @desc    Obtenir les statistiques d'un livre
// @access  Public
router.get('/book/:bookId/stats', asyncErrorHandler(async (req, res) => {
  const stats = await Review.getStatistiquesLivre(req.params.bookId);

  res.json({
    success: true,
    data: stats[0] || {
      nombreAvis: 0,
      noteMoyenne: 0,
      distributionNotes: []
    }
  });
}));

// Routes d'administration (admin seulement)
// @route   GET /api/reviews/admin/pending
// @desc    Obtenir les avis en attente de modération
// @access  Admin
router.get('/admin/pending', requireAdmin, asyncErrorHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  const reviews = await Review.find({ statut: 'en_attente' })
    .populate('utilisateur', 'nom prenom email')
    .populate('livre', 'titre auteur')
    .sort('-createdAt')
    .skip(skip)
    .limit(parseInt(limit));

  const total = await Review.countDocuments({ statut: 'en_attente' });

  res.json({
    success: true,
    data: {
      reviews,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / limit),
        hasNext: skip + parseInt(limit) < total,
        hasPrev: page > 1
      }
    }
  });
}));

// @route   POST /api/reviews/admin/:id/moderate
// @desc    Modérer un avis
// @access  Admin
router.post('/admin/:id/moderate', [
  requireAdmin,
  body('statut').isIn(['approuve', 'rejete']).withMessage('Statut invalide'),
  body('raisonRejet').optional().isLength({ max: 500 })
], asyncErrorHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      errors: errors.array()
    });
  }

  const { statut, raisonRejet } = req.body;
  const review = await Review.findById(req.params.id);

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Avis non trouvé'
    });
  }

  await review.moderer(req.user.id, statut, raisonRejet);

  res.json({
    success: true,
    message: `Avis ${statut} avec succès`,
    data: review
  });
}));

module.exports = router; 